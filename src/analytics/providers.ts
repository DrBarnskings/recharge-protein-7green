import type { AnalyticsConfig, AnalyticsProvider, QueuedEvent } from './types';

/**
 * Provider Adapter Registry
 *
 * Internal events flow into Firestore by default, and can simultaneously fan out
 * to future external platforms (Meta Pixel, Google Ads, TikTok Events, etc.)
 * without modifying the core Analytics SDK or application tracking calls.
 */
const registeredProviders: AnalyticsProvider[] = [];

export function registerAnalyticsProvider(provider: AnalyticsProvider): void {
  const exists = registeredProviders.some((p) => p.name === provider.name);
  if (!exists) {
    registeredProviders.push(provider);
  }
}

export function initProviders(config: AnalyticsConfig): void {
  for (const provider of registeredProviders) {
    try {
      provider.init?.(config);
    } catch {
      // External adapter failures must never break core analytics
    }
  }
}

export function dispatchToProviders(event: QueuedEvent): void {
  for (const provider of registeredProviders) {
    try {
      void provider.track(event);
    } catch {
      // Isolate provider errors from Firestore pipeline
    }
  }
}

/**
 * Reference blueprint for adding Meta Pixel later (NOT active by default).
 *
 * Example usage:
 *   registerAnalyticsProvider(createMetaPixelAdapter('YOUR_PIXEL_ID'));
 */
export function createMetaPixelEventMap(): Record<string, string> {
  return {
    page_view: 'PageView',
    product_view: 'ViewContent',
    add_to_cart: 'AddToCart',
    checkout_start: 'InitiateCheckout',
    purchase: 'Purchase',
    signup: 'CompleteRegistration',
    search: 'Search',
  };
}
