import type { Response } from 'express';

export const DELIVERED_LOCK_MESSAGE = 'This job is delivered. No further changes can be made.';

/** Sends 409 and returns true when the job is already delivered. */
export function rejectIfDelivered(res: Response, stage: string | null | undefined): boolean {
  if (stage === 'delivered') {
    res.status(409).json({ error: 'Locked', message: DELIVERED_LOCK_MESSAGE });
    return true;
  }
  return false;
}
