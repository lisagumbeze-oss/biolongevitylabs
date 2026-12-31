import rawConfig from "../../contact-channels.config.json";

export type ContactChannel = "whatsapp" | "telegram";
export type ContactLocation =
  | "product_page"
  | "shop_card"
  | "dock"
  | "cart"
  | "contact_page"
  | "wholesale"
  | "order"
  | "footer"
  | "not_found"
  | "empty_search"
  | "email";

export type ContactContextType =
  | "product"
  | "cart"
  | "wholesale"
  | "order"
  | "general";

export type IconStyle = "brand" | "mono" | "themed";

export interface ContactChannelsConfig {
  enabled: boolean;
  linkMode: "server" | "direct";
  brandName: string;
  whatsapp: { enabled: boolean };
  telegram: { enabled: boolean };
  dock: {
    side: "left" | "right";
    backToTop: boolean;
    showAfterScrollPx: number;
  };
  iconStyle: IconStyle;
  showPriceInMessage: boolean;
  messageTemplates: {
    product: { en: string };
    cart: { en: string };
    wholesale: { en: string; empty: string };
    order: { en: string };
    general: { en: string };
  };
  excludePages: string[];
  telegramClipboardFallback: boolean;
}

export const contactChannelsConfig: ContactChannelsConfig =
  rawConfig as ContactChannelsConfig;

export function isChannelEnabled(channel: ContactChannel): boolean {
  if (!contactChannelsConfig.enabled) return false;
  return Boolean(contactChannelsConfig[channel]?.enabled);
}

export function getEnabledChannels(): ContactChannel[] {
  const channels: ContactChannel[] = [];
  if (isChannelEnabled("whatsapp")) channels.push("whatsapp");
  if (isChannelEnabled("telegram")) channels.push("telegram");
  return channels;
}

export function isPathExcluded(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return contactChannelsConfig.excludePages.some((prefix) =>
    pathname.startsWith(prefix)
  );
}

export interface CompactLineItem {
  id: string;
  qty: number;
}

export interface ContactUrlParams {
  ctx?: ContactContextType;
  productId?: string;
  variant?: string;
  qty?: number;
  items?: CompactLineItem[];
  category?: string;
  orderToken?: string;
  page?: string;
  title?: string;
}

/**
 * Builds a privacy-preserving server-redirect URL (`/contact/whatsapp?...` or `/contact/telegram?...`).
 * Never embeds any phone number or Telegram username.
 */
export function buildContactHref(
  channel: ContactChannel,
  params: ContactUrlParams = {}
): string {
  const qs = new URLSearchParams();

  if (params.ctx) {
    qs.set("ctx", params.ctx);
  }

  if (params.productId) {
    qs.set("p", params.productId);
  }

  if (params.variant) {
    qs.set("v", params.variant);
  }

  if (typeof params.qty === "number" && Number.isFinite(params.qty) && params.qty > 1) {
    qs.set("q", String(Math.floor(params.qty)));
  }

  if (params.items && params.items.length > 0) {
    const encodedItems = params.items
      .filter((item) => item.id && item.qty > 0)
      .slice(0, 10)
      .map((item) => `${item.id}:${Math.floor(item.qty)}`)
      .join(",");
    if (encodedItems) {
      qs.set("items", encodedItems);
    }
  }

  if (params.category && params.category !== "All") {
    qs.set("cat", params.category.slice(0, 80));
  }

  if (params.orderToken) {
    qs.set("ot", params.orderToken);
  }

  if (params.page) {
    qs.set("page", params.page.slice(0, 200));
  }

  if (params.title) {
    qs.set("title", params.title.slice(0, 120));
  }

  const query = qs.toString();
  return `/contact/${channel}${query ? `?${query}` : ""}`;
}

export function getAccessibleChannelLabel(
  channel: ContactChannel,
  productName?: string
): string {
  if (productName) {
    return channel === "whatsapp"
      ? `Chat on WhatsApp about ${productName}`
      : `Message us on Telegram about ${productName}`;
  }
  return channel === "whatsapp"
    ? "Chat on WhatsApp"
    : "Message us on Telegram";
}
