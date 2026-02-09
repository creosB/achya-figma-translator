// Shared Premium helpers: constants, validators, and small utils.

export const STORAGE_KEY_PREFIX = 'premium_auth_status_v3_';
export const PREMIUM_SECRET_STORAGE_KEY = 'premium_hmac_secret_v1';
export const MAX_ATTEMPTS = 3;
export const ATTEMPT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LICENSE_KEY_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email);
}

export function isValidCode(code: string): boolean {
  return LICENSE_KEY_PATTERN.test(code);
}

export function toSortedObject(obj: Record<string, unknown>): Record<string, unknown> {
  return Object.keys(obj)
    .sort()
    .reduce<Record<string, unknown>>((acc, key) => {
      acc[key] = obj[key];
      return acc;
    }, {});
}
