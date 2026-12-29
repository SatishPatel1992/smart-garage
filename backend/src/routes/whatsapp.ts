import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../lib/dbError.js';
import {
  getWhatsAppConfig,
  normalizeWhatsAppPhone,
  sendWhatsAppDocument,
  uploadWhatsAppMedia,
} from '../lib/metaWhatsApp.js';

const router = Router();
router.use(requireAuth);

const sendDocumentBody = z.object({
  jobCardId: z.string().uuid(),
  documentType: z.enum(['estimate', 'invoice']),
  documentNumber: z.string().min(1).max(100),
  fileName: z.string().min(1).max(255),
  mimeType: z.literal('application/pdf'),
  base64: z.string().min(1).max(30_000_000),
  caption: z.string().max(1000).optional(),
});

router.post('/send-document', asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  if (!user.organizationId) {
    res.status(400).json({ error: 'No organization', message: 'User has no organization.' });
    return;
  }

  const parsed = sendDocumentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const body = parsed.data;
  const job = await prisma.jobCard.findFirst({
    where: {
      id: body.jobCardId,
      deletedAt: null,
      organizationId: user.organizationId,
    },
    include: { customer: { select: { name: true, phone: true } } },
  });
  if (!job) {
    res.status(404).json({ error: 'Not found', message: 'Job card not found.' });
    return;
  }

  const organization = await prisma.organization.findUnique({
    where: { id: user.organizationId },
    select: { name: true, settings: true },
  });
  if (!organization) {
    res.status(404).json({ error: 'Not found', message: 'Organization not found.' });
    return;
  }

  const to = normalizeWhatsAppPhone(job.customer.phone);
  if (to.length < 10) {
    res.status(400).json({ error: 'Missing phone', message: 'The customer has no valid mobile number on this job card.' });
    return;
  }

  const config = getWhatsAppConfig(organization.settings);
  if (!config.whatsappEnabled) {
    res.status(503).json({ error: 'WhatsApp not enabled', message: 'Enable Meta WhatsApp Business in Organization Settings.' });
    return;
  }
  if (!config.accessToken) {
    res.status(503).json({ error: 'WhatsApp not configured', message: 'META_WHATSAPP_ACCESS_TOKEN is not configured on the server.' });
    return;
  }
  if (!config.phoneNumberId) {
    res.status(503).json({ error: 'WhatsApp not configured', message: 'No WhatsApp Phone Number ID is configured for this garage.' });
    return;
  }

  let mediaId: string;
  let messageId: string;
  try {
    mediaId = await uploadWhatsAppMedia({
      accessToken: config.accessToken,
      apiVersion: config.apiVersion,
      phoneNumberId: config.phoneNumberId,
      fileName: body.fileName,
      mimeType: body.mimeType,
      base64: body.base64,
    });
    const defaultCaption =
      `${organization.name} - ${body.documentType === 'estimate' ? 'Estimate' : 'Invoice'} ${body.documentNumber}`;
    messageId = await sendWhatsAppDocument({
      accessToken: config.accessToken,
      apiVersion: config.apiVersion,
      phoneNumberId: config.phoneNumberId,
      to,
      mediaId,
      fileName: body.fileName,
      caption: body.caption?.trim() || defaultCaption,
    });
  } catch (error) {
    res.status(502).json({
      error: 'WhatsApp send failed',
      message: error instanceof Error ? error.message : 'Meta WhatsApp could not send the document.',
    });
    return;
  }

  res.json({
    ok: true,
    messageId,
    recipient: to,
  });
}));

export default router;
