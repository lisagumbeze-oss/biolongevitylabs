import type { CartItem } from "@/store/useCart";
import { getUnitPrice, getWholesaleConfig, priceCartLines } from "@/lib/wholesale";
import { useSettings } from "@/store/useSettings";

const CURRENCY = "USD";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

function gtag(...args: unknown[]) {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  window.gtag(...args);
}

/** Unit price after volume discounts (delegates to the centralized wholesale pricing engine). */
export function getDiscountedUnitPrice(item: CartItem): number {
  const cfg = getWholesaleConfig(useSettings.getState().settings);
  return getUnitPrice(
    {
      id: item.id,
      name: item.name,
      price: item.price,
      category: item.category,
      originalPrice: item.originalPrice,
      isSale: item.isSale,
      stockStatus: item.stockStatus,
    },
    item.quantity,
    cfg
  ).unitPrice;
}

function formatVariant(item: Pick<CartItem, "frequency" | "selectedOptions">): string | undefined {
  const parts: string[] = [];
  if (item.frequency && item.frequency !== "one-time") {
    parts.push(item.frequency);
  }
  if (item.selectedOptions && Object.keys(item.selectedOptions).length > 0) {
    parts.push(
      ...Object.entries(item.selectedOptions).map(([k, v]) => `${k}: ${v}`)
    );
  }
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

export function cartItemsToGa4Items(items: CartItem[]) {
  const cfg = getWholesaleConfig(useSettings.getState().settings);
  const priced = priceCartLines(items, cfg);
  return priced.lines.map(({ item, pricing }) => ({
    item_id: item.id,
    item_name: item.name,
    price: pricing.unitPrice,
    quantity: item.quantity,
    ...(formatVariant(item) ? { item_variant: formatVariant(item) } : {}),
  }));
}

function cartItemsValue(items: CartItem[]): number {
  const cfg = getWholesaleConfig(useSettings.getState().settings);
  return priceCartLines(items, cfg).subtotal;
}

export function trackAddToCart(item: CartItem, quantityAdded: number) {
  const unitPrice = getDiscountedUnitPrice(item);
  gtag("event", "add_to_cart", {
    currency: CURRENCY,
    value: unitPrice * quantityAdded,
    items: [
      {
        item_id: item.id,
        item_name: item.name,
        price: unitPrice,
        quantity: quantityAdded,
        ...(formatVariant(item) ? { item_variant: formatVariant(item) } : {}),
      },
    ],
  });
}

export function trackBeginCheckout(
  items: CartItem[],
  value: number,
  coupon?: string
) {
  gtag("event", "begin_checkout", {
    currency: CURRENCY,
    value,
    ...(coupon ? { coupon } : {}),
    items: cartItemsToGa4Items(items),
  });
}

export function trackWholesalePageView() {
  gtag("event", "wholesale_page_view", {
    page_location: typeof window !== "undefined" ? window.location.href : "/wholesale",
  });
}

export function trackBulkTierReached(
  productId: string,
  productName: string,
  tierLabel: string,
  discountPercent: number,
  quantity: number
) {
  gtag("event", "bulk_tier_reached", {
    item_id: productId,
    item_name: productName,
    tier_label: tierLabel,
    discount_percent: discountPercent,
    quantity,
  });
}

export function trackBulkAddToCart(itemCount: number, totalUnits: number, value: number) {
  gtag("event", "bulk_add_to_cart", {
    currency: CURRENCY,
    item_count: itemCount,
    total_units: totalUnits,
    value,
  });
}

export function trackWholesaleInquirySubmit(estimatedQuantity?: string) {
  gtag("event", "wholesale_inquiry_submit", {
    estimated_quantity: estimatedQuantity || "unspecified",
  });
}

export function trackWholesaleNavClick(location: string) {
  gtag("event", "wholesale_nav_click", {
    link_location: location,
  });
}

const AI_REFERRER_SOURCES: Array<{ pattern: RegExp; source: string }> = [
  { pattern: /(^|\.)chatgpt\.com$/i, source: "chatgpt" },
  { pattern: /(^|\.)chat\.openai\.com$/i, source: "chatgpt" },
  { pattern: /(^|\.)perplexity\.ai$/i, source: "perplexity" },
  { pattern: /(^|\.)gemini\.google\.com$/i, source: "gemini" },
  { pattern: /(^|\.)copilot\.microsoft\.com$/i, source: "copilot" },
  { pattern: /(^|\.)claude\.ai$/i, source: "claude" },
  { pattern: /(^|\.)you\.com$/i, source: "you" },
];

const AI_REFERRAL_SENT_KEY = "biolongevity_ai_referral_tracked";

/** Track landing sessions referred from AI answer/search engines once per session. */
export function trackAiReferralLanding() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (!document.referrer) return;
  if (sessionStorage.getItem(AI_REFERRAL_SENT_KEY)) return;

  try {
    const refHost = new URL(document.referrer).hostname;
    const matched = AI_REFERRER_SOURCES.find((entry) => entry.pattern.test(refHost));
    if (!matched) return;

    gtag("event", "ai_referral_landing", {
      ai_source: matched.source,
      referrer_host: refHost,
      landing_path: window.location.pathname,
    });
    sessionStorage.setItem(AI_REFERRAL_SENT_KEY, matched.source);
  } catch {
    // Ignore malformed referrer URLs
  }
}

export type PurchasePayload = {
  transactionId: string;
  value: number;
  shipping: number;
  tax?: number;
  coupon?: string;
  items: CartItem[];
};

const PURCHASE_STORAGE_PREFIX = "biolongevity_ga_purchase_";
const PURCHASE_SENT_PREFIX = "biolongevity_ga_purchase_sent_";

export function persistPurchaseForConfirmation(payload: PurchasePayload) {
  if (typeof window === "undefined") return;
  const key = `${PURCHASE_STORAGE_PREFIX}${payload.transactionId}`;
  sessionStorage.setItem(key, JSON.stringify(payload));
}

export function trackPurchase(payload: PurchasePayload) {
  const { transactionId, value, shipping, tax = 0, coupon, items } = payload;
  const sentKey = `${PURCHASE_SENT_PREFIX}${transactionId}`;

  if (typeof window !== "undefined" && sessionStorage.getItem(sentKey)) {
    return;
  }

  gtag("event", "purchase", {
    transaction_id: transactionId,
    value,
    tax,
    shipping,
    currency: CURRENCY,
    ...(coupon ? { coupon } : {}),
    items: cartItemsToGa4Items(items),
  });

  if (typeof window !== "undefined") {
    sessionStorage.setItem(sentKey, "1");
    sessionStorage.removeItem(`${PURCHASE_STORAGE_PREFIX}${transactionId}`);
  }
}

/** Backup on order-confirmation if purchase fired before gtag loaded. */
export function trackPurchaseFromSession(transactionId: string) {
  if (typeof window === "undefined" || !transactionId) return;

  const sentKey = `${PURCHASE_SENT_PREFIX}${transactionId}`;
  if (sessionStorage.getItem(sentKey)) return;

  const raw = sessionStorage.getItem(`${PURCHASE_STORAGE_PREFIX}${transactionId}`);
  if (!raw) return;

  try {
    const payload = JSON.parse(raw) as PurchasePayload;
    trackPurchase(payload);
  } catch {
    // ignore invalid storage
  }
}

export function getCartSubtotal(items: CartItem[]): number {
  return cartItemsValue(items);
}

export interface ContactClickEvent {
  channel: "whatsapp" | "telegram";
  location: string;
  productId?: string;
  category?: string;
  pageType?: string;
}

/** Tracks contact icon clicks without storing any phone number, username, or message content. */
export function trackContactClick(payload: ContactClickEvent) {
  gtag("event", "contact_click", {
    channel: payload.channel,
    location: payload.location,
    ...(payload.productId ? { product_id: payload.productId } : {}),
    ...(payload.category ? { category: payload.category } : {}),
    ...(payload.pageType ? { page_type: payload.pageType } : {}),
  });
}
