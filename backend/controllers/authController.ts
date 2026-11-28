import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Request, Response } from 'express';
import { env } from '../config/env.ts';
import { User, UserRole } from '../models/User.ts';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/tokens.ts';
import { assertSafeString, sanitizeString } from '../utils/validation.ts';

const COOKIE_NAME = 'ls_refresh_token';

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: env.jwtRefreshExpiresDays * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/api/auth',
  });
}

export async function getAdminBootstrapStatus(_req: Request, res: Response): Promise<void> {
  const adminCount = await User.countDocuments({ role: 'admin' });
  res.json({
    success: true,
    data: {
      adminExists: adminCount > 0,
      passcodeConfigured: Boolean(env.adminPasscode),
    },
  });
}

export async function register(req: Request, res: Response): Promise<void> {
  const name = assertSafeString(req.body?.name, 'Full name', 2, 80);
  const email = assertSafeString(req.body?.email, 'Email', 5, 120).toLowerCase();
  const password = assertSafeString(req.body?.password, 'Password', 6, 128);
  const requestedRole = sanitizeString(req.body?.role || 'viewer', 20) as UserRole;
  const adminPasscode = sanitizeString(req.body?.adminPasscode || '', 120);

  const allowedPublicRoles: UserRole[] = ['viewer', 'organiser', 'scorer'];
  let assignedRole: UserRole = 'viewer';

  if (requestedRole === 'admin') {
    const adminCount = await User.countDocuments({ role: 'admin' });
    if (env.adminPasscode) {
      const providedDigest = crypto.createHash('sha256').update(adminPasscode).digest();
      const expectedDigest = crypto.createHash('sha256').update(env.adminPasscode).digest();
      if (!adminPasscode || !crypto.timingSafeEqual(providedDigest, expectedDigest)) {
        throw Object.assign(
          new Error('Valid ADMIN_PASSCODE is required to register an Administrator account'),
          { statusCode: 403 }
        );
      }
      assignedRole = 'admin';
    } else if (adminCount === 0) {
      // First-run bootstrap when ADMIN_PASSCODE is not configured
      assignedRole = 'admin';
    } else {
      throw Object.assign(
        new Error('Admin registration requires an existing admin or configured ADMIN_PASSCODE'),
        { statusCode: 403 }
      );
    }
  } else if (allowedPublicRoles.includes(requestedRole)) {
    assignedRole = requestedRole;
  } else {
    throw Object.assign(new Error('Invalid user role selected'), { statusCode: 400 });
  }

  const existing = await User.findOne({ email }).lean();
  if (existing) {
    throw Object.assign(new Error('An account with this email already exists'), {
      statusCode: 409,
    });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = new User({
    name,
    email,
    passwordHash,
    role: assignedRole,
    isActive: true,
  });

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    role: user.role,
    name: user.name,
    email: user.email,
  });
  const refresh = signRefreshToken(user._id.toString());

  user.refreshTokens.push({
    tokenHash: refresh.tokenHash,
    expiresAt: refresh.expiresAt,
    createdAt: new Date(),
  });
  await user.save();

  setRefreshCookie(res, refresh.token);

  res.status(201).json({
    success: true,
    data: {
      accessToken,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    },
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  const email = assertSafeString(req.body?.email, 'Email', 5, 120).toLowerCase();
  const password = assertSafeString(req.body?.password, 'Password', 1, 128);

  const user = await User.findOne({ email }).select('+passwordHash +refreshTokens');
  if (!user) {
    throw Object.assign(new Error('Invalid email or password'), { statusCode: 401 });
  }

  if (!user.isActive) {
    throw Object.assign(new Error('This account has been suspended'), { statusCode: 403 });
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw Object.assign(new Error('Invalid email or password'), { statusCode: 401 });
  }

  const now = new Date();
  user.refreshTokens = user.refreshTokens
    .filter((rt) => rt.expiresAt > now)
    .slice(-4);

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    role: user.role,
    name: user.name,
    email: user.email,
  });
  const refresh = signRefreshToken(user._id.toString());
  user.refreshTokens.push({
    tokenHash: refresh.tokenHash,
    expiresAt: refresh.expiresAt,
    createdAt: now,
  });
  await user.save();

  setRefreshCookie(res, refresh.token);

  res.json({
    success: true,
    data: {
      accessToken,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    },
  });
}

export async function refreshToken(req: Request, res: Response): Promise<void> {
  const rawToken =
    (typeof req.cookies?.[COOKIE_NAME] === 'string' && req.cookies[COOKIE_NAME]) ||
    (typeof req.body?.refreshToken === 'string' && req.body.refreshToken) ||
    '';

  if (!rawToken) {
    throw Object.assign(new Error('Refresh token is missing'), { statusCode: 401 });
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(rawToken);
  } catch {
    clearRefreshCookie(res);
    throw Object.assign(new Error('Invalid or expired refresh token'), { statusCode: 401 });
  }

  const user = await User.findById(decoded.sub).select('+refreshTokens');
  if (!user || !user.isActive) {
    clearRefreshCookie(res);
    throw Object.assign(new Error('Account unavailable'), { statusCode: 401 });
  }

  const incomingHash = hashToken(rawToken);
  const now = new Date();
  const matchedIdx = user.refreshTokens.findIndex(
    (rt) => rt.tokenHash === incomingHash && rt.expiresAt > now
  );

  if (matchedIdx === -1) {
    // Possible refresh token reuse — revoke active sessions
    user.refreshTokens = [];
    await user.save();
    clearRefreshCookie(res);
    throw Object.assign(new Error('Refresh token revoked or already rotated'), {
      statusCode: 401,
    });
  }

  // Rotate refresh token
  user.refreshTokens.splice(matchedIdx, 1);
  user.refreshTokens = user.refreshTokens.filter((rt) => rt.expiresAt > now).slice(-4);

  const newRefresh = signRefreshToken(user._id.toString());
  user.refreshTokens.push({
    tokenHash: newRefresh.tokenHash,
    expiresAt: newRefresh.expiresAt,
    createdAt: now,
  });
  await user.save();

  const accessToken = signAccessToken({
    sub: user._id.toString(),
    role: user.role,
    name: user.name,
    email: user.email,
  });

  setRefreshCookie(res, newRefresh.token);

  res.json({
    success: true,
    data: {
      accessToken,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      },
    },
  });
}

export async function logout(req: Request, res: Response): Promise<void> {
  const rawToken =
    (typeof req.cookies?.[COOKIE_NAME] === 'string' && req.cookies[COOKIE_NAME]) || '';

  if (rawToken) {
    try {
      const decoded = verifyRefreshToken(rawToken);
      const tokenHash = hashToken(rawToken);
      await User.findByIdAndUpdate(decoded.sub, {
        $pull: { refreshTokens: { tokenHash } },
      });
    } catch {
      // Ignore expired token during logout
    }
  }

  clearRefreshCookie(res);
  res.json({ success: true, message: 'Logged out successfully' });
}

export async function getMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw Object.assign(new Error('Authentication required'), { statusCode: 401 });
  }
  res.json({
    success: true,
    data: { user: req.user },
  });
}
