import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { copySampleVehicleCatalog } from '../lib/vehicleCatalog.js';
import { ensureDefaultServiceItemCatalog } from '../lib/serviceItemCatalog.js';
import { randomBytes } from 'crypto';

const router = Router();

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-min-32-characters-long';
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret-min-32-characters-long';
const ACCESS_EXPIRY = (process.env.JWT_ACCESS_EXPIRY ?? '24h') as SignOptions['expiresIn'];
const REFRESH_EXPIRY = (process.env.JWT_REFRESH_EXPIRY ?? '3650d') as SignOptions['expiresIn'];
const REFRESH_DAYS = 3650;

function refreshExpiryDate(): Date {
  const expires = new Date();
  expires.setDate(expires.getDate() + REFRESH_DAYS);
  return expires;
}

const loginBody = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const registerGarageBody = z.object({
  garageName: z.string().trim().min(2).max(200),
  ownerName: z.string().trim().min(2).max(120),
  email: z.string().email(),
  phone: z.string().trim().min(6).max(30),
  password: z.string().min(8).max(128),
});

function slugifyGarageName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || 'garage';
}

async function generateUniqueOrgSlug(garageName: string): Promise<string> {
  const base = slugifyGarageName(garageName);
  let attempt = 0;
  while (attempt < 10) {
    const suffix = attempt === 0 ? '' : `-${Math.floor(Math.random() * 10000).toString().padStart(4, '0')}`;
    const slug = `${base}${suffix}`;
    const existing = await prisma.organization.findUnique({ where: { slug }, select: { id: true } });
    if (!existing) return slug;
    attempt += 1;
  }
  return `${base}-${Date.now()}`;
}

router.post('/login', async (req: Request, res: Response): Promise<void> => {
  const parsed = loginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({
    where: { email: email.trim().toLowerCase(), isActive: true },
  });
  if (!user) {
    res.status(401).json({ error: 'Invalid credentials', message: 'Email or password is incorrect.' });
    return;
  }
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid credentials', message: 'Email or password is incorrect.' });
    return;
  }
  const accessToken = jwt.sign(
    { sub: user.id, email: user.email },
    ACCESS_SECRET,
    { expiresIn: ACCESS_EXPIRY }
  );
  const refreshTokenValue = randomBytes(32).toString('hex');
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      token: refreshTokenValue,
      expiresAt: refreshExpiryDate(),
    },
  });
  const refreshToken = jwt.sign(
    { sub: user.id, jti: refreshTokenValue },
    REFRESH_SECRET,
    { expiresIn: REFRESH_EXPIRY }
  );
  res.json({
    accessToken,
    refreshToken,
    expiresIn: ACCESS_EXPIRY,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
  });
});

router.post('/register-garage', async (req: Request, res: Response): Promise<void> => {
  const parsed = registerGarageBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const garageName = parsed.data.garageName.trim();
  const ownerName = parsed.data.ownerName.trim();
  const email = parsed.data.email.trim().toLowerCase();
  const phone = parsed.data.phone.trim();
  const password = parsed.data.password;

  const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existingUser) {
    res.status(409).json({ error: 'Conflict', message: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const slug = await generateUniqueOrgSlug(garageName);

  const created = await prisma.$transaction(async (tx) => {
    const organization = await tx.organization.create({
      data: {
        name: garageName,
        slug,
        phone,
      },
    });

    await copySampleVehicleCatalog(tx, organization.id);
    await ensureDefaultServiceItemCatalog(tx.serviceItem, organization.id);
    await tx.branch.create({
      data: {
        organizationId: organization.id,
        name: garageName,
        code: 'MAIN',
        phone,
        isDefault: true,
        isActive: true,
      },
    });

    const user = await tx.user.create({
      data: {
        email,
        passwordHash,
        name: ownerName,
        role: 'admin',
        organizationId: organization.id,
      },
    });

    return { organization, user };
  });

  const accessToken = jwt.sign(
    { sub: created.user.id, email: created.user.email },
    ACCESS_SECRET,
    { expiresIn: ACCESS_EXPIRY }
  );

  const refreshTokenValue = randomBytes(32).toString('hex');

  await prisma.refreshToken.create({
    data: {
      userId: created.user.id,
      token: refreshTokenValue,
      expiresAt: refreshExpiryDate(),
    },
  });

  const refreshToken = jwt.sign(
    { sub: created.user.id, jti: refreshTokenValue },
    REFRESH_SECRET,
    { expiresIn: REFRESH_EXPIRY }
  );

  res.status(201).json({
    accessToken,
    refreshToken,
    expiresIn: ACCESS_EXPIRY,
    user: {
      id: created.user.id,
      email: created.user.email,
      name: created.user.name,
      role: created.user.role,
    },
    organization: {
      id: created.organization.id,
      name: created.organization.name,
      slug: created.organization.slug,
    },
  });
});

const refreshBody = z.object({
  refreshToken: z.string().min(1),
});

router.post('/refresh', async (req: Request, res: Response): Promise<void> => {
  const parsed = refreshBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }
  try {
    const decoded = jwt.verify(parsed.data.refreshToken, REFRESH_SECRET) as { sub: string; jti?: string };
    const tokenId = decoded.jti ?? decoded.sub;
    const stored = await prisma.refreshToken.findFirst({
      where: { token: tokenId, expiresAt: { gt: new Date() } },
      include: { user: true },
    });
    if (!stored || !stored.user.isActive) {
      res.status(401).json({ error: 'Invalid refresh token', message: 'Token expired or revoked.' });
      return;
    }
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { expiresAt: refreshExpiryDate() },
    });
    const accessToken = jwt.sign(
      { sub: stored.user.id, email: stored.user.email },
      ACCESS_SECRET,
      { expiresIn: ACCESS_EXPIRY }
    );
    res.json({
      accessToken,
      expiresIn: ACCESS_EXPIRY,
      user: {
        id: stored.user.id,
        email: stored.user.email,
        name: stored.user.name,
        role: stored.user.role,
      },
    });
  } catch {
    res.status(401).json({ error: 'Invalid refresh token', message: 'Token invalid or expired.' });
  }
});

export default router;
