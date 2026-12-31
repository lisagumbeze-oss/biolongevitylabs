import crypto from "crypto";
import { SITE_URL } from "@/lib/site";
import {
  contactChannelsConfig,
  type ContactChannel,
  type ContactContextType,
} from "@/lib/contact-channels";
import { getProductBySlugOrId } from "@/lib/catalog-product";
import { productPath } from "@/lib/product-slug";
import {
  findMatchingVariation,
  variationPrice,
  variableProductPriceFallback,
} from "@/lib/variation-matching";
import {
  DEFAULT_WHOLESALE_CONFIG,
  formatMoney,
  getLineTotal,
  priceCartLines,
} from "@/lib/wholesale";
import type { Product } from "@/data/products";

const MAX_ENCODED_LENGTH = 980;
const ORDER_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

// In-memory sliding-window rate limiter per IP (safe for serverless / Node runtime)
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const rateBuckets = new Map<string, number[]>();

export function checkContactRateLimit(ip: string): boolean {
  const now = Date.now();
  const key = ip || "unknown";
  const timestamps = rateBuckets.get(key) ?? [];
  const recent = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);

  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    rateBuckets.set(key, recent);
    return false;
  }

  recent.push(now);
  rateBuckets.set(key, recent);

  // Opportunistic cleanup to prevent unbounded growth
  if (rateBuckets.size > 2000) {
    for (const [k, list] of rateBuckets.entries()) {
      const valid = list.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
      if (valid.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, valid);
    }
  }

  return true;
}

export function normalizeWhatsAppNumber(raw: string | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^0-9]/g, "");
  if (digits.length < 8 || digits.length > 15 || digits.startsWith("0")) {
    return null;
  }
  return digits;
}

export function normalizeTelegramUsername(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(t\.me|telegram\.me)\//i, "")
    .replace(/^@+/, "")
    .replace(/\/.*$/, "");
  if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export function getChannelDestinationBase(channel: ContactChannel): string | null {
  if (channel === "whatsapp") {
    const num = normalizeWhatsAppNumber(process.env.WHATSAPP_NUMBER);
    return num ? `https://wa.me/${num}` : null;
  }
  if (channel === "telegram") {
    const user = normalizeTelegramUsername(process.env.TELEGRAM_USERNAME);
    return user ? `https://t.me/${user}` : null;
  }
  return null;
}

function getOrderSigningSecret(): string {
  return (
    process.env.CONTACT_ORDER_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.WHATSAPP_NUMBER ||
    "biolongevity-contact-order-token-fallback"
  );
}

export function signOrderToken(orderNumber: string): string {
  const cleanOrder = orderNumber.trim().replace(/^#/, "").slice(0, 64);
  const exp = Date.now() + ORDER_TOKEN_TTL_MS;
  const payload = Buffer.from(JSON.stringify({ o: cleanOrder, e: exp })).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getOrderSigningSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyOrderToken(token: string | null): string | null {
  if (!token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getOrderSigningSecret())
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf-8")) as {
      o?: unknown;
      e?: unknown;
    };
    if (typeof parsed.o !== "string" || typeof parsed.e !== "number") return null;
    if (Date.now() > parsed.e) return null;
    const clean = parsed.o.trim().replace(/[^A-Za-z0-9_-]/g, "");
    return clean || null;
  } catch {
    return null;
  }
}

function sanitizeRelativePath(raw: string | null): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/";
  return trimmed.slice(0, 200);
}

function sanitizePlainText(raw: string | null, maxLen = 100): string {
  if (!raw) return "";
  return raw.replace(/[\r\n\t]+/g, " ").trim().slice(0, maxLen);
}

function truncateMessageForUrl(message: string): string {
  let result = message;
  while (encodeURIComponent(result).length > MAX_ENCODED_LENGTH && result.length > 40) {
    result = result.slice(0, Math.max(40, result.length - 40)).trimEnd() + "…";
  }
  return result;
}

function resolveVariantSelection(
  product: Product,
  variantParam: string | null
): { label: string | null; price: number } {
  const fallbackPrice = variableProductPriceFallback(product);

  if (!variantParam) {
    return {
      label: null,
      price: product.isVariable && product.minPrice ? product.minPrice : fallbackPrice,
    };
  }

  // Try matching by variation numeric ID first
  const numericId = Number(variantParam);
  if (Number.isFinite(numericId) && product.variations?.length) {
    const byId = product.variations.find((v) => v.id === numericId);
    if (byId) {
      const label = Object.entries(byId.attributes || {})
        .map(([k, v]) => `${k}: ${v}`)
        .join(", ");
      return {
        label: label || null,
        price: variationPrice(byId, fallbackPrice),
      };
    }
  }

  // Try matching by serialized "Key: Value | Key2: Value2" or single option value
  const parsedOptions: Record<string, string> = {};
  const parts = variantParam.split("|").map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    const colonIdx = part.indexOf(":");
    if (colonIdx > 0) {
      const k = part.slice(0, colonIdx).trim();
      const v = part.slice(colonIdx + 1).trim();
      if (k && v) parsedOptions[k] = v;
    }
  }

  if (Object.keys(parsedOptions).length > 0) {
    const matched = findMatchingVariation(product, parsedOptions);
    if (matched) {
      const label = Object.entries(parsedOptions)
        .map(([k, v]) => `${k}: ${v}`)
        .join(", ");
      return {
        label,
        price: variationPrice(matched, fallbackPrice),
      };
    }
  }

  // Single-option match fallback
  if (product.variables?.length) {
    for (const variable of product.variables) {
      const matchOpt = variable.options.find(
        (opt) => opt.toLowerCase() === variantParam.trim().toLowerCase()
      );
      if (matchOpt) {
        const matched = findMatchingVariation(product, { [variable.name]: matchOpt });
        return {
          label: `${variable.name}: ${matchOpt}`,
          price: variationPrice(matched, fallbackPrice),
        };
      }
    }
  }

  return {
    label: null,
    price: product.isVariable && product.minPrice ? product.minPrice : fallbackPrice,
  };
}

function buildGeneralMessage(pagePath: string, title: string): string {
  const brand = contactChannelsConfig.brandName;
  const cleanPath = sanitizeRelativePath(pagePath);
  const fullUrl = `${SITE_URL}${cleanPath}`;
  const pageTitle = title || "your research products";
  return contactChannelsConfig.messageTemplates.general.en
    .replace("{Brand}", brand)
    .replace("{PageTitle}", pageTitle)
    .replace("{PageUrl}", fullUrl);
}

async function resolveItemsFromParam(itemsParam: string | null) {
  if (!itemsParam) return [];
  const pairs = itemsParam
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, 10);

  const resolved: Array<{ product: Product; qty: number }> = [];
  for (const pair of pairs) {
    const [idPart, qtyPart] = pair.split(":");
    const cleanId = (idPart || "").trim();
    const qty = Math.min(10000, Math.max(1, parseInt(qtyPart || "1", 10) || 1));
    if (!cleanId) continue;
    const product = await getProductBySlugOrId(cleanId);
    if (product) {
      resolved.push({ product, qty });
    }
  }
  return resolved;
}

export interface BuildRedirectResult {
  destinationUrl: string;
  context: ContactContextType;
}

export async function buildContactRedirect(
  channel: ContactChannel,
  searchParams: URLSearchParams
): Promise<BuildRedirectResult | null> {
  const destinationBase = getChannelDestinationBase(channel);
  if (!destinationBase) return null;

  const brand = contactChannelsConfig.brandName;
  const rawCtx = searchParams.get("ctx") as ContactContextType | null;
  const productId = searchParams.get("p");
  const variantParam = searchParams.get("v");
  const qtyParam = searchParams.get("q");
  const itemsParam = searchParams.get("items");
  const catParam = sanitizePlainText(searchParams.get("cat"), 80);
  const orderToken = searchParams.get("ot");
  const pagePath = sanitizeRelativePath(searchParams.get("page"));
  const pageTitle = sanitizePlainText(searchParams.get("title"), 100);

  let resolvedCtx: ContactContextType = rawCtx || (productId ? "product" : "general");
  let message = "";

  // 1. Order context (requires valid HMAC-signed, unexpired token)
  if (resolvedCtx === "order") {
    const orderNumber = verifyOrderToken(orderToken);
    if (orderNumber) {
      message = contactChannelsConfig.messageTemplates.order.en
        .replace("{Brand}", brand)
        .replace("{OrderNumber}", orderNumber);
    } else {
      resolvedCtx = "general";
      message = buildGeneralMessage("/order-confirmation", "my order");
    }
  }

  // 2. Product context (server-side lookup from DB/catalog)
  else if (resolvedCtx === "product" || productId) {
    const product = productId ? await getProductBySlugOrId(productId) : null;
    if (product) {
      const qty = Math.min(10000, Math.max(1, parseInt(qtyParam || "1", 10) || 1));
      const { label: variantLabel, price: unitBasePrice } = resolveVariantSelection(
        product,
        variantParam
      );
      const pricing = getLineTotal(product, qty, DEFAULT_WHOLESALE_CONFIG, {
        variantPrice: unitBasePrice,
      });

      const canonicalPath = productPath(product);
      const productUrl = `${SITE_URL}${canonicalPath}?utm_source=${channel}&utm_medium=chat&utm_campaign=product_enquiry`;

      const variantLine = variantLabel ? `\nVariant: ${variantLabel}` : "";
      const qtyLine = qty > 1 ? `\nQuantity: ${qty}` : "";
      const priceLine = contactChannelsConfig.showPriceInMessage
        ? product.isVariable && !variantLabel && product.minPrice
          ? `\nPrice: From ${formatMoney(Math.round(product.minPrice * 100), "USD")}`
          : `\nPrice: ${formatMoney(pricing.unitPriceCents, "USD")}`
        : "";
      const skuLine = product.coa?.batchNumber
        ? `\nBatch/Ref: ${product.coa.batchNumber}`
        : "";

      message = contactChannelsConfig.messageTemplates.product.en
        .replace("{Brand}", brand)
        .replace("{ProductName}", product.name)
        .replace("{VariantLine}", variantLine)
        .replace("{QtyLine}", qtyLine)
        .replace("{PriceLine}", priceLine)
        .replace("{SkuLine}", skuLine)
        .replace("{ProductUrl}", productUrl);
      resolvedCtx = "product";
    } else {
      resolvedCtx = "general";
      message = buildGeneralMessage(pagePath, pageTitle);
    }
  }

  // 3. Cart context (server-side product resolution & pricing, max 10 items)
  else if (resolvedCtx === "cart") {
    const resolvedItems = await resolveItemsFromParam(itemsParam);
    if (resolvedItems.length > 0) {
      const cartInput = resolvedItems.map(({ product, qty }) => ({
        id: product.id,
        name: product.name,
        price: product.isVariable && product.minPrice ? product.minPrice : product.price,
        image: product.image,
        category: product.category,
        originalPrice: product.originalPrice,
        isSale: product.isSale,
        stockStatus: product.stockStatus,
        quantity: qty,
      }));
      const priced = priceCartLines(cartInput, DEFAULT_WHOLESALE_CONFIG);
      const itemLines = priced.lines
        .map(({ item }) => `- ${item.name} x ${item.quantity}`)
        .join("\n");
      const totalFormatted = formatMoney(priced.subtotalCents, "USD");
      message = contactChannelsConfig.messageTemplates.cart.en
        .replace("{Brand}", brand)
        .replace("{Items}", itemLines)
        .replace("{Total}", totalFormatted)
        .replace("{PageUrl}", `${SITE_URL}/cart`);
    } else {
      message = buildGeneralMessage("/cart", "my shopping cart");
    }
  }

  // 4. Wholesale context (server-side bulk selection pricing or category inquiry)
  else if (resolvedCtx === "wholesale") {
    const resolvedItems = await resolveItemsFromParam(itemsParam);
    if (resolvedItems.length > 0) {
      const cartInput = resolvedItems.map(({ product, qty }) => ({
        id: product.id,
        name: product.name,
        price: product.isVariable && product.minPrice ? product.minPrice : product.price,
        image: product.image,
        category: product.category,
        originalPrice: product.originalPrice,
        isSale: product.isSale,
        stockStatus: product.stockStatus,
        quantity: qty,
      }));
      const priced = priceCartLines(cartInput, DEFAULT_WHOLESALE_CONFIG);
      const itemLines = priced.lines
        .map(({ item }) => `- ${item.name} x ${item.quantity}`)
        .join("\n");
      const totalFormatted = formatMoney(priced.subtotalCents, "USD");
      message = contactChannelsConfig.messageTemplates.wholesale.en
        .replace("{Brand}", brand)
        .replace("{Items}", itemLines)
        .replace("{Total}", totalFormatted)
        .replace("{PageUrl}", `${SITE_URL}/wholesale`);
    } else {
      const categorySuffix = catParam ? ` for ${catParam}` : "";
      message = contactChannelsConfig.messageTemplates.wholesale.empty
        .replace("{Brand}", brand)
        .replace("{CategorySuffix}", categorySuffix)
        .replace("{PageUrl}", `${SITE_URL}/wholesale`);
    }
  }

  // 5. General fallback
  else {
    resolvedCtx = "general";
    message = buildGeneralMessage(pagePath, pageTitle);
  }

  const safeMessage = truncateMessageForUrl(message);
  const destinationUrl = `${destinationBase}?text=${encodeURIComponent(safeMessage)}`;

  return { destinationUrl, context: resolvedCtx };
}
