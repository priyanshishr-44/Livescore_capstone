import mongoose from 'mongoose';

export function isValidObjectId(value: unknown): value is string {
  return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);
}

export function sanitizeString(value: unknown, maxLen = 300): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().slice(0, maxLen);
}

export function assertSafeString(value: unknown, fieldName: string, minLen = 1, maxLen = 300): string {
  if (typeof value !== 'string') {
    throw Object.assign(new Error(`${fieldName} must be a valid text string`), { statusCode: 400 });
  }
  const trimmed = value.trim();
  if (trimmed.length < minLen || trimmed.length > maxLen) {
    throw Object.assign(
      new Error(`${fieldName} must be between ${minLen} and ${maxLen} characters`),
      { statusCode: 400 }
    );
  }
  return trimmed;
}

export function isValidHttpUrl(value: unknown): boolean {
  if (!value || typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
