import {
  ATTEMPT_WINDOW_MS,
  MAX_ATTEMPTS,
  PREMIUM_SECRET_STORAGE_KEY,
  STORAGE_KEY_PREFIX,
  isValidCode,
  isValidEmail,
  toSortedObject,
} from './shared';

const DEFAULT_CHECK_PERIOD_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const LEMON_VALIDATE_PRIMARY = 'https://api.lemonsqueezy.com/v1/licenses/validate';
const LEMON_VALIDATE_PROXY = 'https://api-cors-anywhere.lemonsqueezy.com/v1/licenses/validate';

interface InMemoryAttempt {
  count: number;
  timestamp: number;
}

interface StoredPremiumStatusBase {
  isPremium: boolean;
  email: string;
  lastChecked: number;
  checkPeriodDays: number;
  attempts: number[];
}

interface StoredPremiumStatus extends StoredPremiumStatusBase {
  signature: string;
}

interface LemonValidateResponse {
  valid?: boolean;
  error?: string | null;
  meta?: {
    customer_email?: string;
  };
  license_key?: {
    expires_at?: string | null;
  };
}

interface ValidateRequestResult {
  response: Response;
  data: LemonValidateResponse | null;
}

function toFormUrlEncoded(params: Record<string, string>): string {
  return Object.entries(params)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
}

export interface PremiumCheckResult {
  success: boolean;
  isPremium: boolean;
  message?: string;
  error?: string;
  lastChecked?: number;
  checkPeriodDays?: number;
}

export interface PremiumStatusResult {
  success: boolean;
  isPremium?: boolean;
  email?: string;
  lastChecked?: number;
  checkPeriodDays?: number;
  error?: string;
}

const inMemoryAttempts = new Map<string, InMemoryAttempt>();

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function getStorageKey(email: string): string {
  return `${STORAGE_KEY_PREFIX}${normalizeEmail(email)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeAttempts(value: unknown, now: number): number[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    attempt =>
      typeof attempt === 'number' &&
      Number.isFinite(attempt) &&
      attempt > 0 &&
      now - attempt <= ATTEMPT_WINDOW_MS
  );
}

function checkInMemoryRateLimit(email: string): boolean {
  const now = Date.now();
  const attempt = inMemoryAttempts.get(email);
  if (attempt) {
    if (now - attempt.timestamp < ATTEMPT_WINDOW_MS) {
      if (attempt.count >= MAX_ATTEMPTS) {
        return false;
      }
    } else {
      inMemoryAttempts.delete(email);
    }
  }
  return true;
}

function incrementInMemoryAttempts(email: string): void {
  const now = Date.now();
  const attempt = inMemoryAttempts.get(email);
  if (!attempt || now - attempt.timestamp > ATTEMPT_WINDOW_MS) {
    inMemoryAttempts.set(email, { count: 1, timestamp: now });
    return;
  }
  attempt.count += 1;
}

async function getPremiumSecret(): Promise<string> {
  const existing = await figma.clientStorage.getAsync(PREMIUM_SECRET_STORAGE_KEY);
  if (typeof existing === 'string' && existing.length > 0) {
    return existing;
  }

  let generated = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    generated = Array.from(bytes)
      .map(byte => byte.toString(16).padStart(2, '0'))
      .join('');
  } else {
    // Fallback for runtimes without Web Crypto random API.
    for (let i = 0; i < 64; i += 1) {
      generated += Math.floor(Math.random() * 16)
        .toString(16)
        .padStart(1, '0');
    }
  }

  await figma.clientStorage.setAsync(PREMIUM_SECRET_STORAGE_KEY, generated);
  return generated;
}

function fnv1a32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function weakHashHex(input: string): string {
  const p1 = fnv1a32(input, 0x811c9dc5);
  const p2 = fnv1a32(`a:${input}`, 0x9e3779b1);
  const p3 = fnv1a32(`b:${input}`, 0x85ebca77);
  const p4 = fnv1a32(`c:${input}`, 0xc2b2ae3d);
  const chunks = [p1, p2, p3, p4, p1 ^ p3, p2 ^ p4, (p1 + p2) >>> 0, (p3 + p4) >>> 0];
  return chunks.map(value => value.toString(16).padStart(8, '0')).join('');
}

async function premiumHmacSign(key: string, message: string): Promise<string> {
  const encodeUtf8 = (value: string): Uint8Array => {
    const bytes: number[] = [];
    for (let i = 0; i < value.length; i++) {
      let codePoint = value.charCodeAt(i);

      if (codePoint >= 0xd800 && codePoint <= 0xdbff && i + 1 < value.length) {
        const next = value.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          codePoint = ((codePoint - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
          i += 1;
        }
      }

      if (codePoint <= 0x7f) {
        bytes.push(codePoint);
      } else if (codePoint <= 0x7ff) {
        bytes.push(0xc0 | (codePoint >> 6));
        bytes.push(0x80 | (codePoint & 0x3f));
      } else if (codePoint <= 0xffff) {
        bytes.push(0xe0 | (codePoint >> 12));
        bytes.push(0x80 | ((codePoint >> 6) & 0x3f));
        bytes.push(0x80 | (codePoint & 0x3f));
      } else {
        bytes.push(0xf0 | (codePoint >> 18));
        bytes.push(0x80 | ((codePoint >> 12) & 0x3f));
        bytes.push(0x80 | ((codePoint >> 6) & 0x3f));
        bytes.push(0x80 | (codePoint & 0x3f));
      }
    }
    return new Uint8Array(bytes);
  };

  const keyBytes = encodeUtf8(key);
  const messageBytes = encodeUtf8(message);
  const keyBuffer = keyBytes.buffer as ArrayBuffer;
  const messageBuffer = messageBytes.buffer as ArrayBuffer;

  try {
    if (
      typeof crypto !== 'undefined' &&
      crypto.subtle &&
      typeof crypto.subtle.importKey === 'function' &&
      typeof crypto.subtle.sign === 'function'
    ) {
      const cryptoKey = await crypto.subtle.importKey(
        'raw',
        keyBuffer,
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );

      const signature = await crypto.subtle.sign('HMAC', cryptoKey, messageBuffer);
      return Array.from(new Uint8Array(signature))
        .map(byte => byte.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fall back below.
  }

  // Fallback signer to keep status mechanism functional in limited runtimes.
  return weakHashHex(`${key}::${message}`);
}

async function deleteStoredStatusByKey(storageKey: string): Promise<void> {
  await figma.clientStorage.deleteAsync(storageKey);
  const normalizedEmail = storageKey.replace(STORAGE_KEY_PREFIX, '');
  if (normalizedEmail) {
    inMemoryAttempts.delete(normalizedEmail);
  }
}

async function verifyStoredStatus(
  storageKey: string,
  rawStatus: unknown
): Promise<StoredPremiumStatus | null> {
  if (!isRecord(rawStatus)) {
    return null;
  }

  const signature = rawStatus.signature;
  if (typeof signature !== 'string' || signature.length === 0) {
    await deleteStoredStatusByKey(storageKey);
    return null;
  }

  const unsigned = { ...rawStatus };
  delete unsigned.signature;
  const sortedData = toSortedObject(unsigned);
  const secret = await getPremiumSecret();
  const expectedSignature = await premiumHmacSign(secret, JSON.stringify(sortedData));

  if (expectedSignature !== signature) {
    await deleteStoredStatusByKey(storageKey);
    return null;
  }

  const now = Date.now();
  const isPremium = Boolean(rawStatus.isPremium);
  const email =
    typeof rawStatus.email === 'string' && rawStatus.email.trim().length > 0
      ? rawStatus.email
      : storageKey.replace(STORAGE_KEY_PREFIX, '');
  const lastChecked =
    typeof rawStatus.lastChecked === 'number' && Number.isFinite(rawStatus.lastChecked)
      ? rawStatus.lastChecked
      : now;
  const checkPeriodDays =
    typeof rawStatus.checkPeriodDays === 'number' &&
    Number.isFinite(rawStatus.checkPeriodDays) &&
    rawStatus.checkPeriodDays > 0
      ? Math.floor(rawStatus.checkPeriodDays)
      : DEFAULT_CHECK_PERIOD_DAYS;
  const attempts = sanitizeAttempts(rawStatus.attempts, now);

  return {
    isPremium,
    email,
    lastChecked,
    checkPeriodDays,
    attempts,
    signature,
  };
}

async function getStoredStatus(email: string): Promise<StoredPremiumStatus | null> {
  const storageKey = getStorageKey(email);
  const stored = await figma.clientStorage.getAsync(storageKey);
  return verifyStoredStatus(storageKey, stored);
}

async function writeSignedStatus(email: string, status: StoredPremiumStatusBase): Promise<void> {
  const storageKey = getStorageKey(email);
  const sortedData = toSortedObject(status as unknown as Record<string, unknown>);
  const secret = await getPremiumSecret();
  const signature = await premiumHmacSign(secret, JSON.stringify(sortedData));
  const signedStatus: StoredPremiumStatus = { ...status, signature };
  await figma.clientStorage.setAsync(storageKey, signedStatus);
}

function resolveCheckPeriodDays(data: LemonValidateResponse, now: number): number {
  const expiresAt = data.license_key?.expires_at;
  if (!expiresAt) {
    return DEFAULT_CHECK_PERIOD_DAYS;
  }

  const expiresAtTime = Date.parse(expiresAt);
  if (Number.isNaN(expiresAtTime) || expiresAtTime <= now) {
    return DEFAULT_CHECK_PERIOD_DAYS;
  }

  return Math.ceil((expiresAtTime - now) / DAY_MS);
}

async function requestLicenseValidation(licenseKey: string): Promise<ValidateRequestResult> {
  const requestInit: RequestInit = {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: toFormUrlEncoded({ license_key: licenseKey }),
  };

  const attempt = async (url: string): Promise<ValidateRequestResult> => {
    const response = await fetch(url, requestInit);
    let data: LemonValidateResponse | null = null;
    try {
      data = (await response.json()) as LemonValidateResponse;
    } catch {
      data = null;
    }
    return { response, data };
  };

  try {
    const primary = await attempt(LEMON_VALIDATE_PRIMARY);
    // If primary endpoint is blocked for sandboxed null-origin clients, retry proxy endpoint.
    if (!primary.response.ok && primary.response.status === 403) {
      return attempt(LEMON_VALIDATE_PROXY);
    }
    return primary;
  } catch {
    return attempt(LEMON_VALIDATE_PROXY);
  }
}

export async function checkPremiumStatus(email: string, code: string): Promise<PremiumCheckResult> {
  const normalizedEmail = normalizeEmail(email);
  const normalizedCode = code.trim();

  if (!normalizedEmail || !normalizedCode) {
    return { success: false, isPremium: false, error: 'Missing email or code' };
  }
  if (!isValidEmail(normalizedEmail)) {
    return { success: false, isPremium: false, error: 'Invalid email' };
  }
  if (!isValidCode(normalizedCode)) {
    return { success: false, isPremium: false, error: 'Invalid license format' };
  }

  const now = Date.now();
  const storedStatus = await getStoredStatus(normalizedEmail);
  const checkPeriodMs = (storedStatus?.checkPeriodDays ?? DEFAULT_CHECK_PERIOD_DAYS) * DAY_MS;
  if (
    storedStatus?.isPremium &&
    typeof storedStatus.lastChecked === 'number' &&
    now - storedStatus.lastChecked < checkPeriodMs
  ) {
    return {
      success: true,
      isPremium: true,
      message: 'Already verified',
      lastChecked: storedStatus.lastChecked,
      checkPeriodDays: storedStatus.checkPeriodDays,
    };
  }

  if (!checkInMemoryRateLimit(normalizedEmail)) {
    return { success: false, isPremium: false, error: 'Too many attempts. Try again later.' };
  }
  incrementInMemoryAttempts(normalizedEmail);

  const attempts = sanitizeAttempts(storedStatus?.attempts ?? [], now);
  if (attempts.length >= MAX_ATTEMPTS) {
    return { success: false, isPremium: false, error: 'Too many attempts. Try again later.' };
  }

  try {
    const { response, data } = await requestLicenseValidation(normalizedCode);

    if (!response.ok) {
      return {
        success: false,
        isPremium: false,
        error: data?.error || `License API error (${response.status})`,
      };
    }

    if (!data || typeof data.valid !== 'boolean') {
      return { success: false, isPremium: false, error: 'Unexpected API response' };
    }

    if (!data.valid) {
      const nextStatus: StoredPremiumStatusBase = {
        isPremium: false,
        email: normalizedEmail,
        lastChecked: now,
        checkPeriodDays: storedStatus?.checkPeriodDays ?? DEFAULT_CHECK_PERIOD_DAYS,
        attempts: [...attempts, now],
      };
      await writeSignedStatus(normalizedEmail, nextStatus);

      return {
        success: true,
        isPremium: false,
        message: data.error || 'Pending approval or inactive',
        lastChecked: now,
        checkPeriodDays: nextStatus.checkPeriodDays,
      };
    }

    const customerEmail = data.meta?.customer_email;
    if (customerEmail && customerEmail.toLowerCase() !== normalizedEmail) {
      return { success: false, isPremium: false, error: 'Email and license key mismatch' };
    }

    const checkPeriodDays = resolveCheckPeriodDays(data, now);
    const nextStatus: StoredPremiumStatusBase = {
      isPremium: true,
      email: normalizedEmail,
      lastChecked: now,
      checkPeriodDays,
      attempts: [...attempts, now],
    };
    await writeSignedStatus(normalizedEmail, nextStatus);

    return {
      success: true,
      isPremium: true,
      message: 'Access granted',
      lastChecked: now,
      checkPeriodDays,
    };
  } catch (error) {
    return {
      success: false,
      isPremium: false,
      error: error instanceof Error ? error.message : 'Failed to check premium status',
    };
  }
}

export async function getPremiumStatus(): Promise<PremiumStatusResult> {
  const keys = await figma.clientStorage.keysAsync();
  const verifiedStatuses: StoredPremiumStatus[] = [];

  for (const key of keys) {
    if (!key.startsWith(STORAGE_KEY_PREFIX)) {
      continue;
    }

    const stored = await figma.clientStorage.getAsync(key);
    const verified = await verifyStoredStatus(key, stored);
    if (!verified) {
      continue;
    }
    verifiedStatuses.push(verified);
  }

  if (verifiedStatuses.length === 0) {
    return {
      success: true,
      isPremium: undefined,
    };
  }

  const latestPremium = verifiedStatuses
    .filter(item => item.isPremium)
    .sort((a, b) => b.lastChecked - a.lastChecked)[0];

  const fallbackLatest = verifiedStatuses.sort((a, b) => b.lastChecked - a.lastChecked)[0];
  const resolved = latestPremium || fallbackLatest;

  return {
    success: true,
    isPremium: resolved.isPremium,
    email: resolved.email,
    lastChecked: resolved.lastChecked,
    checkPeriodDays: resolved.checkPeriodDays,
  };
}

export async function clearPremiumStatus(email: string): Promise<void> {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) {
    return;
  }
  await deleteStoredStatusByKey(getStorageKey(normalizedEmail));
}
