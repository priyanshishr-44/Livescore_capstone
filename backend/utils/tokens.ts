import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.ts';
import { UserRole } from '../models/User.ts';

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  name: string;
  email: string;
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
}

export function signAccessToken(payload: AccessTokenPayload): string {
  const options: jwt.SignOptions = {
    expiresIn: env.jwtAccessExpiresIn as jwt.SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.jwtAccessSecret, options);
}

export function signRefreshToken(userId: string): {
  token: string;
  tokenHash: string;
  expiresAt: Date;
} {
  const jti = crypto.randomUUID();
  const options: jwt.SignOptions = {
    expiresIn: `${env.jwtRefreshExpiresDays}d` as jwt.SignOptions['expiresIn'],
  };
  const token = jwt.sign({ sub: userId, jti }, env.jwtRefreshSecret, options);
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + env.jwtRefreshExpiresDays * 24 * 60 * 60 * 1000);
  return { token, tokenHash, expiresAt };
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.jwtAccessSecret) as AccessTokenPayload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, env.jwtRefreshSecret) as RefreshTokenPayload;
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
