import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';

export function describeDbError(error: unknown): string {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') return 'That number is already in use. Please try again.';
    if (error.code === 'P2003') return 'A linked customer, vehicle, mechanic, or insurance company is no longer valid.';
    if (error.code === 'P2021' || error.code === 'P2022') {
      return 'The database schema is out of date. On the API server run: npx prisma migrate deploy, then restart the API.';
    }
  }
  if (error instanceof Prisma.PrismaClientInitializationError) {
    return 'The API could not reach the database.';
  }
  return 'The server could not save this record.';
}

export function isUniqueConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** Sends a JSON error instead of leaving the request open until Nginx times out. */
export function asyncHandler(
  fn: (req: Request, res: Response) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res).catch((error: unknown) => {
      console.error(error);
      if (res.headersSent) {
        next(error);
        return;
      }
      res.status(500).json({ error: 'Server error', message: describeDbError(error) });
    });
  };
}
