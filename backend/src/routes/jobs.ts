import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { rejectIfDelivered } from '../lib/deliveredLock.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, describeDbError, isUniqueConflict } from '../lib/dbError.js';
import { branchWhere, resolveBranchScope, writeBranchId } from '../lib/branches.js';

const router = Router();
router.use(requireAuth);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const createJobBody = z.object({
  customerId: z.string().uuid(),
  vehicleId: z.string().uuid(),
  complaints: z.string().min(1).max(5000),
  odometerReading: z.number().int().min(0),
  assignedMechanicId: z.string().optional().nullable(),
  insuranceCompanyId: z.string().uuid().optional().nullable(),
  photoPaths: z.array(z.string().max(500)).optional().default([]),
  intakeMode: z.enum(['walk_in', 'booking']).optional().default('walk_in'),
  scheduledAt: z.string().optional().nullable(),
}).transform((data) => ({
  ...data,
  assignedMechanicId: data.assignedMechanicId && UUID_REGEX.test(data.assignedMechanicId) ? data.assignedMechanicId : undefined,
  insuranceCompanyId: data.insuranceCompanyId && UUID_REGEX.test(data.insuranceCompanyId) ? data.insuranceCompanyId : undefined,
}));

async function getNextJobNumber(organizationId: string | null): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `JC-${year}-`;
  return prisma.$transaction(async (tx) => {
    const taken = await tx.jobCard.findMany({
      where: { jobNumber: { startsWith: prefix } },
      select: { jobNumber: true },
    });
    const highest = taken.reduce((max, job) => {
      const n = Number(job.jobNumber.slice(prefix.length));
      return Number.isInteger(n) && n > max ? n : max;
    }, 0);
    const existing = await tx.sequence.findFirst({
      where: {
        organizationId: organizationId ?? null,
        name: 'job_number',
        year,
      },
    });
    const next = Math.max(existing?.value ?? 0, highest) + 1;
    if (existing) {
      await tx.sequence.update({
        where: { id: existing.id },
        data: { value: next },
      });
    } else {
      await tx.sequence.create({
        data: {
          organizationId: organizationId ?? undefined,
          name: 'job_number',
          year,
          value: next,
        },
      });
    }
    return `${prefix}${String(next).padStart(3, '0')}`;
  });
}

router.post('/', asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { id: string; organizationId: string | null } }).user;
  const parsed = createJobBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const { customerId, vehicleId, complaints, odometerReading, assignedMechanicId, insuranceCompanyId, photoPaths, intakeMode, scheduledAt } = parsed.data;
  let scheduledDate: Date | null = null;
  if (scheduledAt) {
    scheduledDate = new Date(scheduledAt);
    if (Number.isNaN(scheduledDate.getTime())) {
      res.status(400).json({ error: 'Validation failed', message: 'Scheduled date is invalid.' });
      return;
    }
  }
  if (intakeMode === 'booking' && !scheduledDate) {
    res.status(400).json({ error: 'Validation failed', message: 'A booking needs a date and time.' });
    return;
  }

  const customer = await prisma.customer.findFirst({
    where: {
      id: customerId,
      deletedAt: null,
      ...(user.organizationId ? { organizationId: user.organizationId } : {}),
    },
  });
  if (!customer) {
    res.status(404).json({ error: 'Not found', message: 'Customer not found.' });
    return;
  }

  const vehicle = await prisma.vehicle.findFirst({
    where: {
      id: vehicleId,
      customerId: customerId,
      deletedAt: null,
    },
  });
  if (!vehicle) {
    res.status(404).json({ error: 'Not found', message: 'Vehicle not found for this customer.' });
    return;
  }

  let resolvedAssignedMechanicId: string | undefined = assignedMechanicId ?? undefined;
  if (assignedMechanicId) {
    let mechanic = await prisma.mechanic.findFirst({
      where: {
        id: assignedMechanicId,
        ...(user.organizationId ? { organizationId: user.organizationId } : {}),
      },
      select: { id: true, isActive: true },
    });

    // Backward-compatible bridge:
    // UI currently sends user IDs for "mechanic" role. If there's no mechanic row
    // but a matching mechanic user exists in the same organization, create a profile.
    if (!mechanic) {
      const mechanicUser = await prisma.user.findFirst({
        where: {
          id: assignedMechanicId,
          role: 'mechanic',
          isActive: true,
          ...(user.organizationId ? { organizationId: user.organizationId } : {}),
        },
        select: { id: true, name: true, email: true },
      });

      if (mechanicUser) {
        const created = await prisma.mechanic.create({
          data: {
            id: mechanicUser.id,
            organizationId: user.organizationId ?? undefined,
            name: mechanicUser.name?.trim() || mechanicUser.email,
            isActive: true,
          },
          select: { id: true, isActive: true },
        });
        mechanic = created;
      }
    }

    if (!mechanic) {
      res.status(400).json({ error: 'Validation failed', message: 'Assigned mechanic is invalid for this organization.' });
      return;
    }
    if (!mechanic.isActive) {
      res.status(400).json({ error: 'Validation failed', message: 'Assigned mechanic is inactive.' });
      return;
    }
    resolvedAssignedMechanicId = mechanic.id;
  }

  if (insuranceCompanyId) {
    const company = await prisma.insuranceCompany.findUnique({
      where: { id: insuranceCompanyId },
      select: { id: true, organizationId: true },
    });
    if (!company || (user.organizationId && company.organizationId !== user.organizationId)) {
      res.status(400).json({ error: 'Validation failed', message: 'Insurance company is invalid.' });
      return;
    }
  }

  let jobNumber = await getNextJobNumber(user.organizationId);

  let job;
  try {
    job = await prisma.jobCard.create({
      data: {
        organizationId: user.organizationId ?? undefined,
        branchId: writeBranchId(await resolveBranchScope(req)),
        jobNumber,
        customerId,
        vehicleId,
        complaints: complaints.trim(),
        odometerReading,
        intakeMode,
        scheduledAt: scheduledDate,
        assignedMechanicId: resolvedAssignedMechanicId,
        insuranceCompanyId: insuranceCompanyId ?? undefined,
        stage: 'pending',
        photos: {
          create: (photoPaths ?? []).map((filePath, i) => ({ filePath, sortOrder: i })),
        },
      },
      include: {
        customer: true,
        vehicle: true,
        mechanic: true,
        insuranceCompany: true,
        photos: { orderBy: { sortOrder: 'asc' } },
      },
    });
  } catch (error) {
    console.error('Create job failed', error);
    if (isUniqueConflict(error)) {
      try {
        jobNumber = await getNextJobNumber(user.organizationId);
        job = await prisma.jobCard.create({
          data: {
            organizationId: user.organizationId ?? undefined,
            branchId: writeBranchId(await resolveBranchScope(req)),
            jobNumber,
            customerId,
            vehicleId,
            complaints: complaints.trim(),
            odometerReading,
            intakeMode,
            scheduledAt: scheduledDate,
            assignedMechanicId: resolvedAssignedMechanicId,
            insuranceCompanyId: insuranceCompanyId ?? undefined,
            stage: 'pending',
            photos: {
              create: (photoPaths ?? []).map((filePath, i) => ({ filePath, sortOrder: i })),
            },
          },
          include: {
            customer: true,
            vehicle: true,
            mechanic: true,
            insuranceCompany: true,
            photos: { orderBy: { sortOrder: 'asc' } },
          },
        });
      } catch (retryError) {
        console.error('Create job retry failed', retryError);
        res.status(400).json({ error: 'Validation failed', message: describeDbError(retryError) });
        return;
      }
    } else {
      res.status(400).json({ error: 'Validation failed', message: describeDbError(error) });
      return;
    }
  }

  res.status(201).json({
    id: job.id,
    jobNumber: job.jobNumber,
    customer: {
      id: job.customer.id,
      name: job.customer.name,
      phone: job.customer.phone,
      email: job.customer.email ?? undefined,
      address: job.customer.address ?? undefined,
      gstin: job.customer.gstin ?? undefined,
    },
    vehicle: {
      id: job.vehicle.id,
      registrationNo: job.vehicle.registrationNo,
      make: job.vehicle.make,
      model: job.vehicle.model,
      year: job.vehicle.year ?? undefined,
      vin: job.vehicle.vin ?? undefined,
      type: job.vehicle.type ?? undefined,
      fuel: job.vehicle.fuel ?? undefined,
    },
    insuranceCompanyId: job.insuranceCompanyId ?? undefined,
    insuranceCompany: job.insuranceCompany ? { id: job.insuranceCompany.id, name: job.insuranceCompany.name } : undefined,
    complaints: job.complaints,
    odometerReading: job.odometerReading,
    photos: job.photos.map((p) => p.filePath),
    stage: job.stage,
    intakeMode: job.intakeMode,
    scheduledAt: job.scheduledAt?.toISOString() ?? null,
    assignedMechanicId: job.assignedMechanicId ?? undefined,
    assignedMechanicName: job.mechanic?.name ?? undefined,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  });
}));

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  const scope = await resolveBranchScope(req);
  const where: { deletedAt: null; organizationId?: string | null; branchId?: string } = { deletedAt: null, ...branchWhere(scope) };
  if (user.organizationId) where.organizationId = user.organizationId;

  const jobs = await prisma.jobCard.findMany({
    where,
    include: {
      customer: true,
      vehicle: true,
      mechanic: true,
      insuranceCompany: true,
      photos: { orderBy: { sortOrder: 'asc' } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({
    jobs: jobs.map((j) => ({
      id: j.id,
      jobNumber: j.jobNumber,
      customer: {
        id: j.customer.id,
        name: j.customer.name,
        phone: j.customer.phone,
        email: j.customer.email ?? undefined,
        address: j.customer.address ?? undefined,
        gstin: j.customer.gstin ?? undefined,
      },
      vehicle: {
        id: j.vehicle.id,
        registrationNo: j.vehicle.registrationNo,
        make: j.vehicle.make,
        model: j.vehicle.model,
        year: j.vehicle.year ?? undefined,
        vin: j.vehicle.vin ?? undefined,
        type: j.vehicle.type ?? undefined,
        fuel: j.vehicle.fuel ?? undefined,
      },
      insuranceCompanyId: j.insuranceCompanyId ?? undefined,
      insuranceCompany: j.insuranceCompany ? { id: j.insuranceCompany.id, name: j.insuranceCompany.name } : undefined,
      complaints: j.complaints,
      odometerReading: j.odometerReading,
      photos: j.photos.map((p) => p.filePath),
      stage: j.stage,
      intakeMode: j.intakeMode,
      scheduledAt: j.scheduledAt?.toISOString() ?? null,
      assignedMechanicId: j.assignedMechanicId ?? undefined,
      assignedMechanicName: j.mechanic?.name ?? undefined,
      createdAt: j.createdAt.toISOString(),
      updatedAt: j.updatedAt.toISOString(),
    })),
  });
});

router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  const id = req.params.id;

  const job = await prisma.jobCard.findFirst({
    where: {
      id,
      deletedAt: null,
      ...(user.organizationId ? { organizationId: user.organizationId } : {}),
    },
    include: {
      customer: true,
      vehicle: true,
      mechanic: true,
      insuranceCompany: true,
      branch: true,
      photos: { orderBy: { sortOrder: 'asc' } },
    },
  });

  if (!job) {
    res.status(404).json({ error: 'Not found', message: 'Job card not found.' });
    return;
  }

  res.json({
    id: job.id,
    jobNumber: job.jobNumber,
    customer: {
      id: job.customer.id,
      name: job.customer.name,
      phone: job.customer.phone,
      email: job.customer.email ?? undefined,
      address: job.customer.address ?? undefined,
      gstin: job.customer.gstin ?? undefined,
    },
    vehicle: {
      id: job.vehicle.id,
      registrationNo: job.vehicle.registrationNo,
      make: job.vehicle.make,
      model: job.vehicle.model,
      year: job.vehicle.year ?? undefined,
      vin: job.vehicle.vin ?? undefined,
      type: job.vehicle.type ?? undefined,
      fuel: job.vehicle.fuel ?? undefined,
    },
    insuranceCompanyId: job.insuranceCompanyId ?? undefined,
    insuranceCompany: job.insuranceCompany ? { id: job.insuranceCompany.id, name: job.insuranceCompany.name } : undefined,
    branch: job.branch
      ? {
          id: job.branch.id,
          name: job.branch.name,
          address: job.branch.address,
          phone: job.branch.phone,
          gstin: job.branch.gstin,
        }
      : undefined,
    complaints: job.complaints,
    odometerReading: job.odometerReading,
    photos: job.photos.map((p) => p.filePath),
    stage: job.stage,
    intakeMode: job.intakeMode,
    scheduledAt: job.scheduledAt?.toISOString() ?? null,
    assignedMechanicId: job.assignedMechanicId ?? undefined,
    assignedMechanicName: job.mechanic?.name ?? undefined,
    createdAt: job.createdAt.toISOString(),
    updatedAt: job.updatedAt.toISOString(),
  });
});

const updateStageBody = z.object({
  stage: z.enum(['pending', 'work_in_progress', 'delivered']),
});

const updateJobBody = z.object({
  stage: z.enum(['pending', 'work_in_progress', 'delivered']).optional(),
  insuranceCompanyId: z.string().uuid().nullable().optional(),
  assignedMechanicId: z.string().uuid().nullable().optional(),
});

/** PATCH /jobs/:id – update job stage and/or insurance company */
router.patch('/:id', async (req: Request, res: Response): Promise<void> => {
  const user = (req as Request & { user: { organizationId: string | null } }).user;
  const id = req.params.id;
  const parsed = updateJobBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const { stage, insuranceCompanyId, assignedMechanicId } = parsed.data;

  const job = await prisma.jobCard.findFirst({
    where: {
      id,
      deletedAt: null,
      ...(user.organizationId ? { organizationId: user.organizationId } : {}),
    },
    include: {
      customer: true,
      vehicle: true,
      mechanic: true,
      insuranceCompany: true,
      branch: true,
      photos: { orderBy: { sortOrder: 'asc' } },
    },
  });

  if (!job) {
    res.status(404).json({ error: 'Not found', message: 'Job card not found.' });
    return;
  }

  if (rejectIfDelivered(res, job.stage)) return;

  const data: { stage?: string; insuranceCompanyId?: string | null; assignedMechanicId?: string | null } = {};
  if (stage !== undefined) data.stage = stage;
  if (assignedMechanicId !== undefined) {
    if (assignedMechanicId === null) {
      data.assignedMechanicId = null;
    } else {
      let mechanic = await prisma.mechanic.findFirst({
        where: {
          id: assignedMechanicId,
          ...(user.organizationId ? { organizationId: user.organizationId } : {}),
        },
        select: { id: true, isActive: true },
      });
      if (!mechanic) {
        const mechanicUser = await prisma.user.findFirst({
          where: {
            id: assignedMechanicId,
            role: 'mechanic',
            isActive: true,
            ...(user.organizationId ? { organizationId: user.organizationId } : {}),
          },
          select: { id: true, name: true, email: true },
        });
        if (mechanicUser) {
          mechanic = await prisma.mechanic.create({
            data: {
              id: mechanicUser.id,
              organizationId: user.organizationId ?? undefined,
              name: mechanicUser.name?.trim() || mechanicUser.email,
              isActive: true,
            },
            select: { id: true, isActive: true },
          });
        }
      }
      if (!mechanic || !mechanic.isActive) {
        res.status(400).json({ error: 'Validation failed', message: 'Assigned mechanic is invalid for this organization.' });
        return;
      }
      data.assignedMechanicId = mechanic.id;
    }
  }
  if (insuranceCompanyId !== undefined) {
    if (insuranceCompanyId) {
      const company = await prisma.insuranceCompany.findUnique({
        where: { id: insuranceCompanyId },
        select: { id: true, organizationId: true },
      });
      if (!company || (user.organizationId && company.organizationId !== user.organizationId)) {
        res.status(400).json({ error: 'Validation failed', message: 'Insurance company is invalid.' });
        return;
      }
    }
    data.insuranceCompanyId = insuranceCompanyId ?? null;
  }

  const updated = await prisma.jobCard.update({
    where: { id },
    data,
    include: {
      customer: true,
      vehicle: true,
      mechanic: true,
      insuranceCompany: true,
      branch: true,
      photos: { orderBy: { sortOrder: 'asc' } },
    },
  });

  res.json({
    id: updated.id,
    jobNumber: updated.jobNumber,
    customer: {
      id: updated.customer.id,
      name: updated.customer.name,
      phone: updated.customer.phone,
      email: updated.customer.email ?? undefined,
      address: updated.customer.address ?? undefined,
      gstin: updated.customer.gstin ?? undefined,
    },
    vehicle: {
      id: updated.vehicle.id,
      registrationNo: updated.vehicle.registrationNo,
      make: updated.vehicle.make,
      model: updated.vehicle.model,
      year: updated.vehicle.year ?? undefined,
      vin: updated.vehicle.vin ?? undefined,
      type: updated.vehicle.type ?? undefined,
      fuel: updated.vehicle.fuel ?? undefined,
    },
    insuranceCompanyId: updated.insuranceCompanyId ?? undefined,
    insuranceCompany: updated.insuranceCompany ? { id: updated.insuranceCompany.id, name: updated.insuranceCompany.name } : undefined,
    branch: updated.branch
      ? {
          id: updated.branch.id,
          name: updated.branch.name,
          address: updated.branch.address,
          phone: updated.branch.phone,
          gstin: updated.branch.gstin,
        }
      : undefined,
    complaints: updated.complaints,
    odometerReading: updated.odometerReading,
    photos: updated.photos.map((p) => p.filePath),
    stage: updated.stage,
    intakeMode: updated.intakeMode,
    scheduledAt: updated.scheduledAt?.toISOString() ?? null,
    assignedMechanicId: updated.assignedMechanicId ?? undefined,
    assignedMechanicName: updated.mechanic?.name ?? undefined,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  });
});

export default router;
