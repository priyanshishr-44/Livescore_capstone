import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

// Ephemeral secure in-memory signing keys when env vars are not provided
const fallbackAccessSecret = crypto.randomBytes(32).toString('hex');
const fallbackRefreshSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: (process.env.MONGODB_URI || '').trim(),
  jwtAccessSecret: (process.env.JWT_ACCESS_SECRET || '').trim() || fallbackAccessSecret,
  jwtRefreshSecret: (process.env.JWT_REFRESH_SECRET || '').trim() || fallbackRefreshSecret,
  jwtAccessExpiresIn: '15m',
  jwtRefreshExpiresDays: 7,
  adminPasscode: (process.env.ADMIN_PASSCODE || '').trim(),
  appUrl: (process.env.APP_URL || '').trim(),
};
