export interface WholesaleTier {
    id: string;
    label: string;
    minQty: number;
    maxQty: number | null;
    discountPercent: number;
    fixedUnitPriceCents?: number;
}

export interface WholesaleConfig {
    enabled: boolean;
    moq: number;
    tiers: WholesaleTier[];
    stackWithSale: boolean;
    stackWithCoupons: boolean;
    countAcrossVariants: boolean;
    excludedProductIds: string[];
    categoryRules: Record<string, WholesaleTier[]>;
    productOverrides: Record<string, WholesaleTier[]>;
    inquiryNotificationEmail: string;
    whatsappNumber: string;
}

export interface WholesaleProductInput {
    id: string;
    name?: string;
    price?: number;
    minPrice?: number | null;
    maxPrice?: number | null;
    originalPrice?: number;
    category?: string;
    isSale?: boolean;
    stockStatus?: string;
    stockQuantity?: number;
}

export interface UnitPriceOptions {
    variantPrice?: number;
    originalPrice?: number;
    aggregateQty?: number;
    currency?: string;
}

export interface UnitPriceResult {
    unitPriceCents: number;
    unitPrice: number;
    baseUnitPriceCents: number;
    compareAtUnitPriceCents: number;
    tier: WholesaleTier | null;
    discountPercent: number;
    savingsPerUnitCents: number;
    appliedRuleSource: 'product' | 'category' | 'global' | 'sale' | 'retail';
    exceedsStock: boolean;
    stockMessage: string | null;
}

export interface NextTierResult {
    nextTier: WholesaleTier;
    unitsNeeded: number;
    discountPercent: number;
    nextUnitPriceCents: number;
}

export interface LineTotalResult extends UnitPriceResult {
    quantity: number;
    effectiveQuantity: number;
    lineTotalCents: number;
    lineTotal: number;
    retailTotalCents: number;
    retailTotal: number;
    savingsCents: number;
    savings: number;
}

export interface CartLikeItem {
    id: string;
    name: string;
    price: number;
    quantity: number;
    image?: string;
    category?: string;
    originalPrice?: number;
    isSale?: boolean;
    stockStatus?: string;
    selectedOptions?: Record<string, string>;
    frequency?: 'one-time' | '30-days' | '60-days';
}

export interface PricedCartLine {
    item: CartLikeItem;
    pricing: LineTotalResult;
    nextTier: NextTierResult | null;
    eligible: boolean;
}

export interface PricedCartSummary {
    lines: PricedCartLine[];
    totalUnits: number;
    subtotalCents: number;
    subtotal: number;
    retailSubtotalCents: number;
    retailSubtotal: number;
    totalWholesaleSavingsCents: number;
    totalWholesaleSavings: number;
    closestNextTier: {
        productId: string;
        productName: string;
        unitsNeeded: number;
        discountPercent: number;
        tierLabel: string;
    } | null;
}

export const DEFAULT_WHOLESALE_TIERS: WholesaleTier[] = [
    { id: 'retail', label: 'Retail', minQty: 1, maxQty: 9, discountPercent: 0 },
    { id: 'bulk-1', label: 'Bulk 1', minQty: 10, maxQty: 49, discountPercent: 5 },
    { id: 'bulk-2', label: 'Bulk 2', minQty: 50, maxQty: 99, discountPercent: 10 },
    { id: 'bulk-3', label: 'Bulk 3', minQty: 100, maxQty: null, discountPercent: 15 },
];

export const DEFAULT_WHOLESALE_CONFIG: WholesaleConfig = {
    enabled: true,
    moq: 10,
    tiers: DEFAULT_WHOLESALE_TIERS,
    stackWithSale: false,
    stackWithCoupons: false,
    countAcrossVariants: true,
    excludedProductIds: [],
    categoryRules: {},
    productOverrides: {},
    inquiryNotificationEmail: 'support@biolongevitylabss.com',
    whatsappNumber: '',
};

/** Convert a decimal currency amount into integer minor units (cents). */
export function toCents(amount: number): number {
    if (!Number.isFinite(amount)) return 0;
    return Math.round(amount * 100);
}

/** Convert integer minor units (cents) back to decimal currency amount. */
export function fromCents(cents: number): number {
    if (!Number.isFinite(cents)) return 0;
    return Math.round(cents) / 100;
}

/** Format integer cents cleanly using Intl.NumberFormat with the store currency. */
export function formatMoney(cents: number, currency = 'USD'): string {
    const safeCents = Number.isFinite(cents) ? Math.round(cents) : 0;
    try {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency || 'USD',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(fromCents(safeCents));
    } catch {
        return `$${fromCents(safeCents).toFixed(2)}`;
    }
}

function normalizeTiers(tiers?: WholesaleTier[] | null): WholesaleTier[] {
    if (!Array.isArray(tiers) || tiers.length === 0) {
        return DEFAULT_WHOLESALE_TIERS.map((t) => ({ ...t }));
    }
    return [...tiers]
        .filter((t) => t && Number.isFinite(Number(t.minQty)) && Number(t.minQty) >= 1)
        .map((t, index) => ({
            id: t.id || `tier-${index + 1}`,
            label: String(t.label || `Tier ${index + 1}`),
            minQty: Math.max(1, Math.floor(Number(t.minQty))),
            maxQty: t.maxQty === null || t.maxQty === undefined || t.maxQty === ('' as unknown)
                ? null
                : Math.max(1, Math.floor(Number(t.maxQty))),
            discountPercent: Math.min(95, Math.max(0, Number(t.discountPercent) || 0)),
            ...(t.fixedUnitPriceCents !== undefined && Number.isFinite(Number(t.fixedUnitPriceCents))
                ? { fixedUnitPriceCents: Math.max(0, Math.round(Number(t.fixedUnitPriceCents))) }
                : {}),
        }))
        .sort((a, b) => a.minQty - b.minQty);
}

/** Merge raw settings JSON with defaults so missing fields always fall back cleanly. */
export function getWholesaleConfig(
    settings?: { wholesale?: Partial<WholesaleConfig> | null } | WholesaleConfig | null
): WholesaleConfig {
    const raw: Partial<WholesaleConfig> | null | undefined =
        settings && 'wholesale' in settings
            ? settings.wholesale
            : (settings as Partial<WholesaleConfig> | null | undefined);

    if (!raw) {
        return {
            ...DEFAULT_WHOLESALE_CONFIG,
            tiers: normalizeTiers(DEFAULT_WHOLESALE_TIERS),
            excludedProductIds: [],
            categoryRules: {},
            productOverrides: {},
        };
    }

    const categoryRules: Record<string, WholesaleTier[]> = {};
    if (raw.categoryRules && typeof raw.categoryRules === 'object') {
        for (const [cat, tiers] of Object.entries(raw.categoryRules)) {
            if (Array.isArray(tiers) && tiers.length > 0) {
                categoryRules[cat] = normalizeTiers(tiers);
            }
        }
    }

    const productOverrides: Record<string, WholesaleTier[]> = {};
    if (raw.productOverrides && typeof raw.productOverrides === 'object') {
        for (const [prodId, tiers] of Object.entries(raw.productOverrides)) {
            if (Array.isArray(tiers) && tiers.length > 0) {
                productOverrides[prodId] = normalizeTiers(tiers);
            }
        }
    }

    return {
        enabled: raw.enabled ?? DEFAULT_WHOLESALE_CONFIG.enabled,
        moq: Math.max(1, Math.floor(Number(raw.moq ?? DEFAULT_WHOLESALE_CONFIG.moq))),
        tiers: normalizeTiers(raw.tiers),
        stackWithSale: Boolean(raw.stackWithSale ?? DEFAULT_WHOLESALE_CONFIG.stackWithSale),
        stackWithCoupons: Boolean(raw.stackWithCoupons ?? DEFAULT_WHOLESALE_CONFIG.stackWithCoupons),
        countAcrossVariants: Boolean(raw.countAcrossVariants ?? DEFAULT_WHOLESALE_CONFIG.countAcrossVariants),
        excludedProductIds: Array.isArray(raw.excludedProductIds)
            ? raw.excludedProductIds.map((id) => String(id))
            : [],
        categoryRules,
        productOverrides,
        inquiryNotificationEmail:
            typeof raw.inquiryNotificationEmail === 'string' && raw.inquiryNotificationEmail.trim()
                ? raw.inquiryNotificationEmail.trim()
                : DEFAULT_WHOLESALE_CONFIG.inquiryNotificationEmail,
        whatsappNumber: typeof raw.whatsappNumber === 'string' ? raw.whatsappNumber.trim() : '',
    };
}

/** Determine whether a product participates in wholesale pricing. */
export function isWholesaleEligible(
    product: Pick<WholesaleProductInput, 'id' | 'stockStatus'>,
    config?: WholesaleConfig
): boolean {
    const cfg = config ?? DEFAULT_WHOLESALE_CONFIG;
    if (!cfg.enabled) return false;
    if (!product?.id) return false;
    if (cfg.excludedProductIds.includes(String(product.id))) return false;
    return true;
}

function resolveTierSource(
    product: Pick<WholesaleProductInput, 'id' | 'category' | 'stockStatus'>,
    config: WholesaleConfig
): { source: 'product' | 'category' | 'global' | 'none'; tiers: WholesaleTier[] } {
    if (!isWholesaleEligible(product, config)) {
        return { source: 'none', tiers: [] };
    }
    const productOverride = config.productOverrides[String(product.id)];
    if (Array.isArray(productOverride) && productOverride.length > 0) {
        return { source: 'product', tiers: normalizeTiers(productOverride) };
    }
    if (product.category) {
        const categoryRule = config.categoryRules[product.category];
        if (Array.isArray(categoryRule) && categoryRule.length > 0) {
            return { source: 'category', tiers: normalizeTiers(categoryRule) };
        }
    }
    return { source: 'global', tiers: normalizeTiers(config.tiers) };
}

/**
 * Resolve applicable wholesale tiers for a product.
 * Precedence: per-product override -> per-category rule -> global tiers.
 */
export function getTiers(
    product: Pick<WholesaleProductInput, 'id' | 'category' | 'stockStatus'>,
    config?: WholesaleConfig
): WholesaleTier[] {
    const cfg = config ?? DEFAULT_WHOLESALE_CONFIG;
    return resolveTierSource(product, cfg).tiers;
}

/** Return the highest percentage discount available for a product, or 0 if ineligible. */
export function getMaxDiscountPercent(
    product: Pick<WholesaleProductInput, 'id' | 'category' | 'stockStatus'>,
    config?: WholesaleConfig
): number {
    const tiers = getTiers(product, config);
    if (tiers.length === 0) return 0;
    return Math.max(...tiers.map((t) => t.discountPercent));
}

function matchTierForQty(tiers: WholesaleTier[], qty: number): WholesaleTier | null {
    if (!tiers.length || qty < 1) return null;
    for (let i = tiers.length - 1; i >= 0; i--) {
        const tier = tiers[i];
        const meetsMin = qty >= tier.minQty;
        const meetsMax = tier.maxQty === null || qty <= tier.maxQty;
        if (meetsMin && meetsMax) return tier;
    }
    // Fallback if gaps exist: pick highest tier whose minQty <= qty
    const eligible = tiers.filter((t) => qty >= t.minQty);
    return eligible.length > 0 ? eligible[eligible.length - 1] : tiers[0];
}

function computeTierUnitPriceCents(baseCents: number, tier: WholesaleTier): number {
    if (tier.fixedUnitPriceCents !== undefined && Number.isFinite(tier.fixedUnitPriceCents)) {
        return Math.min(baseCents, Math.max(0, Math.round(tier.fixedUnitPriceCents)));
    }
    if (tier.discountPercent <= 0) return baseCents;
    return Math.round((baseCents * (100 - tier.discountPercent)) / 100);
}

function checkStockLimit(
    product: Pick<WholesaleProductInput, 'stockStatus' | 'stockQuantity'>,
    qty: number
): { exceedsStock: boolean; stockMessage: string | null } {
    if (product.stockStatus === 'Out of Stock') {
        return { exceedsStock: true, stockMessage: 'Currently out of stock.' };
    }
    if (product.stockStatus === 'Coming Soon') {
        return { exceedsStock: true, stockMessage: 'Coming soon — not yet available for order.' };
    }
    if (
        typeof product.stockQuantity === 'number' &&
        Number.isFinite(product.stockQuantity) &&
        product.stockQuantity >= 0 &&
        qty > product.stockQuantity
    ) {
        return {
            exceedsStock: true,
            stockMessage: `Only ${product.stockQuantity} units currently in stock.`,
        };
    }
    return { exceedsStock: false, stockMessage: null };
}

/**
 * Compute authoritative unit price in cents for a product at a given quantity.
 * Handles sale prices (stackWithSale default OFF: picks lower of sale price vs tier-discounted original price),
 * fixed tier overrides, cross-variant aggregateQty, and stock limits.
 */
export function getUnitPrice(
    product: WholesaleProductInput,
    qty: number,
    config?: WholesaleConfig,
    options?: UnitPriceOptions
): UnitPriceResult {
    const cfg = config ?? DEFAULT_WHOLESALE_CONFIG;
    const safeQty = Math.max(1, Math.floor(Number(qty) || 1));
    const effectiveQty = Math.max(
        safeQty,
        Math.floor(Number(options?.aggregateQty ?? safeQty) || safeQty)
    );

    const rawBaseDollars = options?.variantPrice ?? product.price ?? product.minPrice ?? 0;
    const baseUnitPriceCents = toCents(Number(rawBaseDollars) || 0);
    const rawOriginalDollars = options?.originalPrice ?? product.originalPrice;
    const originalCents =
        rawOriginalDollars !== undefined && Number(rawOriginalDollars) > 0
            ? toCents(Number(rawOriginalDollars))
            : baseUnitPriceCents;

    const hasSalePrice = originalCents > baseUnitPriceCents;
    const compareAtUnitPriceCents = hasSalePrice ? originalCents : baseUnitPriceCents;
    const stockCheck = checkStockLimit(product, safeQty);

    const { source, tiers } = resolveTierSource(product, cfg);
    if (source === 'none' || tiers.length === 0) {
        return {
            unitPriceCents: baseUnitPriceCents,
            unitPrice: fromCents(baseUnitPriceCents),
            baseUnitPriceCents,
            compareAtUnitPriceCents,
            tier: null,
            discountPercent: 0,
            savingsPerUnitCents: Math.max(0, compareAtUnitPriceCents - baseUnitPriceCents),
            appliedRuleSource: hasSalePrice ? 'sale' : 'retail',
            ...stockCheck,
        };
    }

    const matchedTier = matchTierForQty(tiers, effectiveQty);
    if (!matchedTier || (matchedTier.discountPercent <= 0 && matchedTier.fixedUnitPriceCents === undefined)) {
        return {
            unitPriceCents: baseUnitPriceCents,
            unitPrice: fromCents(baseUnitPriceCents),
            baseUnitPriceCents,
            compareAtUnitPriceCents,
            tier: matchedTier,
            discountPercent: 0,
            savingsPerUnitCents: Math.max(0, compareAtUnitPriceCents - baseUnitPriceCents),
            appliedRuleSource: hasSalePrice ? 'sale' : 'retail',
            ...stockCheck,
        };
    }

    let unitPriceCents: number;
    let appliedRuleSource: UnitPriceResult['appliedRuleSource'] = source;

    if (hasSalePrice && !cfg.stackWithSale) {
        const tierOnOriginalCents = computeTierUnitPriceCents(originalCents, matchedTier);
        if (baseUnitPriceCents <= tierOnOriginalCents) {
            unitPriceCents = baseUnitPriceCents;
            appliedRuleSource = 'sale';
        } else {
            unitPriceCents = tierOnOriginalCents;
        }
    } else {
        unitPriceCents = computeTierUnitPriceCents(baseUnitPriceCents, matchedTier);
    }

    const discountPercent =
        compareAtUnitPriceCents > 0 && unitPriceCents < compareAtUnitPriceCents
            ? Math.round(((compareAtUnitPriceCents - unitPriceCents) / compareAtUnitPriceCents) * 100)
            : matchedTier.discountPercent;

    return {
        unitPriceCents,
        unitPrice: fromCents(unitPriceCents),
        baseUnitPriceCents,
        compareAtUnitPriceCents,
        tier: appliedRuleSource === 'sale' ? null : matchedTier,
        discountPercent: appliedRuleSource === 'sale' ? 0 : matchedTier.discountPercent || discountPercent,
        savingsPerUnitCents: Math.max(0, baseUnitPriceCents - unitPriceCents),
        appliedRuleSource,
        ...stockCheck,
    };
}

/**
 * Determine the next wholesale tier above the current quantity for "Add X more to save Y%" nudges.
 */
export function getNextTier(
    product: WholesaleProductInput,
    qty: number,
    config?: WholesaleConfig,
    options?: UnitPriceOptions
): NextTierResult | null {
    const cfg = config ?? DEFAULT_WHOLESALE_CONFIG;
    const safeQty = Math.max(0, Math.floor(Number(qty) || 0));
    const tiers = getTiers(product, cfg);
    if (!tiers.length) return null;

    const currentUnit = getUnitPrice(product, Math.max(1, safeQty), cfg, options);
    const currentDiscount = currentUnit.tier?.discountPercent ?? 0;

    const nextTier = tiers.find(
        (t) => t.minQty > safeQty && (t.discountPercent > currentDiscount || t.fixedUnitPriceCents !== undefined)
    );
    if (!nextTier) return null;

    const rawBaseDollars = options?.variantPrice ?? product.price ?? product.minPrice ?? 0;
    const baseCents = toCents(Number(rawBaseDollars) || 0);
    const nextUnitPriceCents = computeTierUnitPriceCents(baseCents, nextTier);

    return {
        nextTier,
        unitsNeeded: nextTier.minQty - safeQty,
        discountPercent: nextTier.discountPercent,
        nextUnitPriceCents,
    };
}

/**
 * Compute full line-item pricing (unit price, line total, and wholesale savings) in integer cents.
 */
export function getLineTotal(
    product: WholesaleProductInput,
    qty: number,
    config?: WholesaleConfig,
    options?: UnitPriceOptions
): LineTotalResult {
    const safeQty = Math.max(1, Math.floor(Number(qty) || 1));
    const effectiveQuantity = Math.max(
        safeQty,
        Math.floor(Number(options?.aggregateQty ?? safeQty) || safeQty)
    );
    const unit = getUnitPrice(product, safeQty, config, options);
    const lineTotalCents = unit.unitPriceCents * safeQty;
    const retailTotalCents = unit.baseUnitPriceCents * safeQty;
    const savingsCents = Math.max(0, retailTotalCents - lineTotalCents);

    return {
        ...unit,
        quantity: safeQty,
        effectiveQuantity,
        lineTotalCents,
        lineTotal: fromCents(lineTotalCents),
        retailTotalCents,
        retailTotal: fromCents(retailTotalCents),
        savingsCents,
        savings: fromCents(savingsCents),
    };
}

/**
 * Price an entire cart cleanly, aggregating quantities across variants of the same product
 * when `config.countAcrossVariants` is true.
 */
export function priceCartLines(
    items: CartLikeItem[],
    config?: WholesaleConfig,
    productsById?: Record<string, WholesaleProductInput>
): PricedCartSummary {
    const cfg = config ?? DEFAULT_WHOLESALE_CONFIG;
    const qtyByProductId = new Map<string, number>();

    if (cfg.countAcrossVariants) {
        for (const item of items) {
            const current = qtyByProductId.get(item.id) ?? 0;
            qtyByProductId.set(item.id, current + Math.max(1, Math.floor(item.quantity || 1)));
        }
    }

    const lines: PricedCartLine[] = [];
    let totalUnits = 0;
    let subtotalCents = 0;
    let retailSubtotalCents = 0;
    let totalWholesaleSavingsCents = 0;
    let closestNextTier: PricedCartSummary['closestNextTier'] = null;

    for (const item of items) {
        const qty = Math.max(1, Math.floor(item.quantity || 1));
        const catalogProduct = productsById?.[item.id];
        const productInput: WholesaleProductInput = {
            id: item.id,
            name: item.name,
            price: item.price,
            category: item.category ?? catalogProduct?.category,
            originalPrice: item.originalPrice ?? catalogProduct?.originalPrice,
            isSale: item.isSale ?? catalogProduct?.isSale,
            stockStatus: item.stockStatus ?? catalogProduct?.stockStatus,
            stockQuantity: catalogProduct?.stockQuantity,
        };

        const aggregateQty = cfg.countAcrossVariants
            ? qtyByProductId.get(item.id) ?? qty
            : qty;

        const eligible = isWholesaleEligible(productInput, cfg);
        const pricing = getLineTotal(productInput, qty, cfg, {
            variantPrice: item.price,
            originalPrice: productInput.originalPrice,
            aggregateQty,
        });
        const nextTier = eligible
            ? getNextTier(productInput, aggregateQty, cfg, {
                  variantPrice: item.price,
                  originalPrice: productInput.originalPrice,
              })
            : null;

        if (nextTier) {
            if (!closestNextTier || nextTier.unitsNeeded < closestNextTier.unitsNeeded) {
                closestNextTier = {
                    productId: item.id,
                    productName: item.name,
                    unitsNeeded: nextTier.unitsNeeded,
                    discountPercent: nextTier.discountPercent,
                    tierLabel: nextTier.nextTier.label,
                };
            }
        }

        totalUnits += qty;
        subtotalCents += pricing.lineTotalCents;
        retailSubtotalCents += pricing.retailTotalCents;
        totalWholesaleSavingsCents += pricing.savingsCents;

        lines.push({
            item,
            pricing,
            nextTier,
            eligible,
        });
    }

    return {
        lines,
        totalUnits,
        subtotalCents,
        subtotal: fromCents(subtotalCents),
        retailSubtotalCents,
        retailSubtotal: fromCents(retailSubtotalCents),
        totalWholesaleSavingsCents,
        totalWholesaleSavings: fromCents(totalWholesaleSavingsCents),
        closestNextTier,
    };
}
