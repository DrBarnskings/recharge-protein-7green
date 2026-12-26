import type { Timestamp } from 'firebase/firestore';
import type { AnalyticsEventRecord } from '../analytics';

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0s';
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return `${h}h ${remM}m`;
}

export function formatRelativeTime(
  ts?: Timestamp | null,
  fallbackClientMs?: number,
  nowMs: number = Date.now()
): string {
  const targetMs = ts?.toMillis?.() ?? fallbackClientMs ?? 0;
  if (!targetMs) return 'just now';
  const diffSec = Math.max(0, Math.round((nowMs - targetMs) / 1000));
  if (diffSec < 5) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(targetMs).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function formatTimeDelta(prevMs: number, currentMs: number): string {
  const diffSec = Math.max(0, Math.round((currentMs - prevMs) / 1000));
  if (diffSec === 0) return '+0s';
  if (diffSec < 60) return `+${diffSec}s`;
  const m = Math.floor(diffSec / 60);
  const rem = diffSec % 60;
  return rem > 0 ? `+${m}m ${rem}s` : `+${m}m`;
}

export function formatEventSummary(event: AnalyticsEventRecord): string {
  const label =
    event.label ||
    (typeof event.properties?.productName === 'string'
      ? event.properties.productName
      : '');
  switch (event.eventType) {
    case 'page_view':
      return `Viewed ${event.path || '/'}`;
    case 'product_view':
      return label ? `Viewed ${label}` : 'Viewed product';
    case 'vendor_view':
      return label ? `Viewed vendor ${label}` : 'Viewed vendor';
    case 'button_click':
      return label ? `Clicked "${label}"` : 'Clicked button';
    case 'link_click':
      return label ? `Opened "${label}"` : 'Clicked link';
    case 'form_start':
      return label || 'Started order form';
    case 'form_submit':
      return 'Submitted order form';
    case 'search': {
      const q = typeof event.properties?.query === 'string' ? event.properties.query : label;
      return q ? `Searched "${q}"` : 'Performed search';
    }
    case 'add_to_cart':
      return label ? `Added ${label} to cart` : 'Updated cart quantity (+)';
    case 'remove_from_cart':
      return label ? `Removed ${label} from cart` : 'Updated cart quantity (−)';
    case 'checkout_start':
      return 'Started checkout';
    case 'purchase': {
      const val = typeof event.properties?.value === 'number' ? event.properties.value : 0;
      const cur = typeof event.properties?.currency === 'string' ? event.properties.currency : 'NGN';
      return val > 0
        ? `Confirmed order (${cur} ${val.toLocaleString('en-NG')})`
        : 'Confirmed order';
    }
    case 'login':
      return 'Signed in';
    case 'signup':
      return 'Created account';
    case 'logout':
      return 'Signed out';
    default:
      return label ? `${event.eventType.replace(/_/g, ' ')}: ${label}` : event.eventType.replace(/_/g, ' ');
  }
}

export function visitorCode(visitorId: string): string {
  return visitorId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-4).padStart(4, '0');
}

export function formatShortDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-GB', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function formatCompactCurrency(value: number, currency = 'NGN'): string {
  if (!Number.isFinite(value) || value === 0) return currency === 'NGN' ? '₦0' : `${currency} 0`;
  const symbol = currency === 'NGN' ? '₦' : `${currency} `;
  return `${symbol}${value.toLocaleString('en-NG')}`;
}
