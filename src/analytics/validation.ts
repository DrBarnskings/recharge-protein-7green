import type { EventProperties } from './types';

// Exact schema boundaries synchronized with firebase-blueprint.json & firestore.rules
export const LIMITS = {
  projectId: 64,
  visitorId: 80,
  sessionId: 80,
  eventId: 96,
  eventType: 48,
  page: 160,
  path: 240,
  referrer: 500,
  browser: 64,
  screenSize: 32,
  label: 120,
  utmSource: 100,
  utmMedium: 100,
  utmCampaign: 120,
  utmTerm: 120,
  utmContent: 120,
  currency: 8,
  propertyKeys: 20,
  propertyString: 180,
  pagesVisited: 50,
} as const;

const PII_KEY_PATTERN =
  /(password|passwd|secret|token|card|cvv|cvc|ssn|nin|bvn|email|phone|tel|mobile|whatsapp|address|street)/i;

const PROJECT_ID_REGEX = /^[a-z0-9][a-z0-9_-]{1,63}$/;
const EVENT_TYPE_REGEX = /^[a-z0-9_]{2,48}$/;

export function truncate(value: string | undefined | null, maxLen: number): string {
  if (!value) return '';
  return value.length > maxLen ? value.slice(0, maxLen) : value;
}

export function isValidProjectId(projectId: string): boolean {
  return PROJECT_ID_REGEX.test(projectId);
}

export function sanitizeEventType(eventType: string): string {
  const normalized = eventType
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, LIMITS.eventType);
  if (!EVENT_TYPE_REGEX.test(normalized)) {
    return 'custom_event';
  }
  return normalized;
}

export function sanitizeProperties(
  props?: EventProperties
): Record<string, string | number | boolean> {
  if (!props || typeof props !== 'object') return {};
  const clean: Record<string, string | number | boolean> = {};
  let count = 0;

  for (const [rawKey, rawVal] of Object.entries(props)) {
    if (count >= LIMITS.propertyKeys) break;
    const key = rawKey.trim().slice(0, 48).replace(/[^a-zA-Z0-9_]/g, '_');
    if (!key || PII_KEY_PATTERN.test(key)) continue;
    if (rawVal === undefined || rawVal === null) continue;

    if (typeof rawVal === 'string') {
      clean[key] = truncate(rawVal, LIMITS.propertyString);
      count++;
    } else if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
      clean[key] = rawVal;
      count++;
    } else if (typeof rawVal === 'boolean') {
      clean[key] = rawVal;
      count++;
    }
  }

  return clean;
}

export function toSafeSlug(raw: string, fallback = 'unknown', maxLen = 80): string {
  const slug = raw
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);
  return slug.length >= 2 ? slug : fallback;
}

export function toDateKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function toVisitorShortCode(visitorId: string): string {
  const cleaned = visitorId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return cleaned.slice(-4).padStart(4, '0');
}

export function generateId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}_${rand}`;
}

export function normalizePath(rawPath: string): string {
  if (!rawPath) return '/';
  const withoutOrigin = rawPath.replace(/^https?:\/\/[^/]+/i, '');
  const pathOnly = withoutOrigin.split('#')[0].split('?')[0] || '/';
  const normalized = pathOnly.startsWith('/') ? pathOnly : `/${pathOnly}`;
  return truncate(normalized, LIMITS.path);
}

export function parseSourceFromReferrer(referrer: string): string {
  if (!referrer) return 'direct';
  try {
    const url = new URL(referrer);
    const host = url.hostname.replace(/^www\./i, '').toLowerCase();
    return truncate(host || 'direct', LIMITS.utmSource);
  } catch {
    return 'direct';
  }
}

export function sanitizeConversionValue(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.min(value, 100000000);
  }
  if (typeof value === 'string') {
    const parsed = parseFloat(value);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return Math.min(parsed, 100000000);
    }
  }
  return 0;
}
