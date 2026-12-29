import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { verifyWebhookSignature } from '../lib/razorpay.js';
import { fulfillPaidOrder } from './subscriptions.js';
import crypto from 'node:crypto';

const router = Router();

router.get('/whatsapp', (req: Request, res: Response): void => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const verifyToken = process.env.META_WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim();

  if (mode === 'subscribe' && verifyToken && token === verifyToken) {
    res.status(200).send(String(challenge ?? ''));
    return;
  }
  res.status(403).json({ error: 'Invalid webhook verification' });
});

router.post('/whatsapp', (req: Request, res: Response): void => {
  const appSecret = process.env.META_WHATSAPP_APP_SECRET?.trim();
  if (appSecret) {
    const signature = req.header('x-hub-signature-256');
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body ?? {}));
    const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
    if (!signature || signature.length !== expected.length) {
      res.status(400).json({ error: 'Invalid webhook signature' });
      return;
    }
    if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
      res.status(400).json({ error: 'Invalid webhook signature' });
      return;
    }
  }
  res.sendStatus(200);
});

router.post('/razorpay', async (req: Request, res: Response): Promise<void> => {
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body ?? {}));
  const signature = req.header('x-razorpay-signature') ?? undefined;
  if (!verifyWebhookSignature(rawBody, signature)) {
    res.status(400).json({ error: 'Invalid signature' });
    return;
  }

  const payload = JSON.parse(rawBody.toString('utf8')) as {
    event?: string;
    payload?: { payment?: { entity?: { id?: string; order_id?: string; status?: string } } };
    id?: string;
  };
  const eventId = payload.id ?? `${payload.event ?? 'unknown'}:${payload.payload?.payment?.entity?.id ?? Date.now()}`;

  try {
    await prisma.paymentWebhookEvent.create({
      data: {
        gateway: 'razorpay',
        eventId,
        eventType: payload.event ?? 'unknown',
        payload,
      },
    });
  } catch {
    res.json({ ok: true, duplicate: true });
    return;
  }

  const payment = payload.payload?.payment?.entity;
  if ((payload.event === 'payment.captured' || payload.event === 'order.paid') && payment?.order_id && payment.id) {
    await fulfillPaidOrder(payment.order_id, payment.id);
  }

  await prisma.paymentWebhookEvent.updateMany({
    where: { gateway: 'razorpay', eventId },
    data: { processedAt: new Date() },
  });

  res.json({ ok: true });
});

export default router;
