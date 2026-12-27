import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { resolveBranchScope } from '../lib/branches.js';
import { buildGstReport } from '../lib/gstReport.js';

const router = Router();
router.use(requireAuth);

function isYmd(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** GET /reports/gst?from=YYYY-MM-DD&to=YYYY-MM-DD */
router.get('/gst', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  if (!user.organizationId) {
    res.status(403).json({ error: 'Forbidden', message: 'No organization on this account.' });
    return;
  }
  const from = String(req.query.from ?? '');
  const to = String(req.query.to ?? '');
  if (!isYmd(from) || !isYmd(to) || from > to) {
    res.status(400).json({ error: 'Validation failed', message: 'Use from and to dates as YYYY-MM-DD.' });
    return;
  }
  const scope = await resolveBranchScope(req);
  const report = await buildGstReport({
    organizationId: user.organizationId,
    scope,
    from,
    to,
  });
  res.json(report);
});

export default router;
