"use client";

import React, { useMemo, useState, useEffect } from "react";
import Link from "next/link";
import {
    Search,
    ShoppingCart,
    Upload,
    Trash2,
    CheckCircle2,
    AlertCircle,
    Layers,
    Plus,
    Minus,
} from "lucide-react";
import { toast } from "react-hot-toast";
import type { Product } from "@/data/products";
import { useCart } from "@/store/useCart";
import { trackBulkAddToCart } from "@/lib/analytics";
import ContactChannelIcons from "@/components/contact/ContactChannelIcons";
import { useContactContext } from "@/store/useContactContext";
import { productPath } from "@/lib/product-slug";
import {
    findMatchingVariation,
    getSellableOptions,
    variableProductPriceFallback,
    variationPrice,
} from "@/lib/variation-matching";
import {
    formatMoney,
    isWholesaleEligible,
    priceCartLines,
    type CartLikeItem,
    type WholesaleConfig,
    type WholesaleProductInput,
} from "@/lib/wholesale";

interface BulkOrderBuilderProps {
    products: Product[];
    wholesaleConfig: WholesaleConfig;
    currency?: string;
}

export default function BulkOrderBuilder({
    products,
    wholesaleConfig,
    currency = "USD",
}: BulkOrderBuilderProps) {
    const addBulkItems = useCart((state) => state.addBulkItems);
    const setIsCartOpen = useCart((state) => state.setIsCartOpen);

    const [searchQuery, setSearchQuery] = useState("");
    const [selectedCategory, setSelectedCategory] = useState("All");
    const [inStockOnly, setInStockOnly] = useState(true);
    const [quantities, setQuantities] = useState<Record<string, number>>({});
    const [selectedVariants, setSelectedVariants] = useState<Record<string, Record<string, string>>>({});

    const [showCsvModal, setShowCsvModal] = useState(false);
    const [csvInput, setCsvInput] = useState("");
    const [csvWarnings, setCsvWarnings] = useState<string[]>([]);

    const eligibleProducts = useMemo(
        () => products.filter((p) => isWholesaleEligible(p, wholesaleConfig)),
        [products, wholesaleConfig]
    );

    const categories = useMemo(() => {
        const unique = Array.from(new Set(eligibleProducts.map((p) => p.category)));
        return ["All", ...unique];
    }, [eligibleProducts]);

    const filteredProducts = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return eligibleProducts.filter((product) => {
            if (selectedCategory !== "All" && product.category !== selectedCategory) return false;
            if (inStockOnly && (product.stockStatus === "Out of Stock" || product.stockStatus === "Coming Soon")) {
                return false;
            }
            if (!q) return true;
            return (
                product.name.toLowerCase().includes(q) ||
                product.id.toLowerCase().includes(q) ||
                (product.slug || "").toLowerCase().includes(q) ||
                product.category.toLowerCase().includes(q)
            );
        });
    }, [eligibleProducts, searchQuery, selectedCategory, inStockOnly]);

    const getOptionsForProduct = (product: Product): Record<string, string> | undefined => {
        if (!product.isVariable || !product.variables?.length) return undefined;
        const current = selectedVariants[product.id];
        if (current && Object.keys(current).length > 0) return current;
        const defaults: Record<string, string> = {};
        for (const variable of product.variables) {
            if (variable.name.toLowerCase().includes("dutify")) continue;
            const sellable = getSellableOptions(product, variable.name);
            if (sellable.length > 0) defaults[variable.name] = sellable[0];
        }
        return Object.keys(defaults).length > 0 ? defaults : undefined;
    };

    const getBaseUnitPrice = (product: Product, opts?: Record<string, string>): { price: number; originalPrice?: number } => {
        if (product.isVariable && product.variations?.length) {
            const matched = findMatchingVariation(product, opts || {});
            const fallback = variableProductPriceFallback(product);
            return {
                price: variationPrice(matched, fallback),
                originalPrice: matched?.originalPrice ?? product.originalPrice,
            };
        }
        return {
            price: product.price,
            originalPrice: product.originalPrice,
        };
    };

    const productsById = useMemo(() => {
        const map: Record<string, WholesaleProductInput> = {};
        for (const p of eligibleProducts) {
            map[p.id] = {
                id: p.id,
                name: p.name,
                price: p.price,
                minPrice: p.minPrice,
                maxPrice: p.maxPrice,
                originalPrice: p.originalPrice,
                category: p.category,
                isSale: p.isSale,
                stockStatus: p.stockStatus,
            };
        }
        return map;
    }, [eligibleProducts]);

    const activeCartLikeItems: CartLikeItem[] = useMemo(() => {
        const list: CartLikeItem[] = [];
        for (const product of eligibleProducts) {
            const qty = quantities[product.id] || 0;
            if (qty <= 0) continue;
            const opts = getOptionsForProduct(product);
            const { price, originalPrice } = getBaseUnitPrice(product, opts);
            list.push({
                id: product.id,
                name: product.name,
                price,
                quantity: qty,
                image: product.image,
                category: product.category,
                originalPrice,
                isSale: product.isSale,
                stockStatus: product.stockStatus,
                selectedOptions: opts,
                frequency: "one-time",
            });
        }
        return list;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [eligibleProducts, quantities, selectedVariants]);

    const pricedSummary = useMemo(
        () => priceCartLines(activeCartLikeItems, wholesaleConfig, productsById),
        [activeCartLikeItems, wholesaleConfig, productsById]
    );

    const compactWholesaleItems = useMemo(
        () =>
            pricedSummary.lines.map(({ item }) => ({
                id: item.id,
                qty: item.quantity,
            })),
        [pricedSummary.lines]
    );

    useEffect(() => {
        useContactContext.getState().setActiveWholesale({
            items: compactWholesaleItems,
            category: selectedCategory !== "All" ? selectedCategory : undefined,
        });
        return () => {
            useContactContext.getState().setActiveWholesale(null);
        };
    }, [compactWholesaleItems, selectedCategory]);

    const setProductQty = (productId: string, nextQty: number) => {
        const clamped = Math.max(0, Math.floor(Number.isFinite(nextQty) ? nextQty : 0));
        setQuantities((prev) => {
            if (clamped === 0) {
                const copy = { ...prev };
                delete copy[productId];
                return copy;
            }
            return { ...prev, [productId]: clamped };
        });
    };

    const handleApplyCsv = () => {
        const lines = csvInput
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean);

        const warnings: string[] = [];
        const nextQuantities = { ...quantities };
        let matchedCount = 0;

        for (const line of lines) {
            const [rawKey, rawQty] = line.split(/[,;\t]+/).map((s) => s.trim());
            if (!rawKey) continue;
            const parsedQty = parseInt(rawQty || "0", 10);
            if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
                warnings.push(`Invalid quantity on line: "${line}"`);
                continue;
            }
            const needle = rawKey.toLowerCase();
            const match = eligibleProducts.find(
                (p) =>
                    p.id.toLowerCase() === needle ||
                    (p.slug || "").toLowerCase() === needle ||
                    p.name.toLowerCase() === needle
            );
            if (!match) {
                warnings.push(`SKU or product not found: "${rawKey}"`);
                continue;
            }
            if (match.stockStatus === "Out of Stock" || match.stockStatus === "Coming Soon") {
                warnings.push(`${match.name} is ${match.stockStatus} and was skipped.`);
                continue;
            }
            nextQuantities[match.id] = (nextQuantities[match.id] || 0) + parsedQty;
            matchedCount += 1;
        }

        setQuantities(nextQuantities);
        setCsvWarnings(warnings);
        if (matchedCount > 0) {
            toast.success(`Added quantities for ${matchedCount} product${matchedCount === 1 ? "" : "s"}.`);
        }
        if (warnings.length === 0 && matchedCount > 0) {
            setCsvInput("");
            setShowCsvModal(false);
        }
    };

    const handleAddAllToCart = () => {
        if (pricedSummary.lines.length === 0) {
            toast.error("Enter quantities for at least one compound first.");
            return;
        }

        const blocked = pricedSummary.lines.find((l) => l.pricing.exceedsStock);
        if (blocked) {
            toast.error(`${blocked.item.name}: ${blocked.pricing.stockMessage}`);
            return;
        }

        addBulkItems(
            pricedSummary.lines.map(({ item }) => ({
                product: {
                    id: item.id,
                    name: item.name,
                    price: item.price,
                    image: item.image || "",
                    category: item.category,
                    originalPrice: item.originalPrice,
                    isSale: item.isSale,
                    stockStatus: item.stockStatus,
                    selectedOptions: item.selectedOptions,
                    frequency: "one-time",
                },
                quantity: item.quantity,
            }))
        );

        trackBulkAddToCart(
            pricedSummary.lines.length,
            pricedSummary.totalUnits,
            pricedSummary.subtotal
        );
        toast.success(`Added ${pricedSummary.totalUnits} units to your cart!`);
        setIsCartOpen(true);
    };

    const pricedLineById = useMemo(() => {
        const map: Record<string, (typeof pricedSummary.lines)[number]> = {};
        for (const line of pricedSummary.lines) {
            map[line.item.id] = line;
        }
        return map;
    }, [pricedSummary.lines]);

    return (
        <div className="space-y-6">
            {/* Toolbar */}
            <div className="flex flex-col lg:flex-row gap-4 lg:items-center justify-between bg-slate-50 p-4 sm:p-6 rounded-3xl border border-slate-200">
                <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                    <label htmlFor="bulk-builder-search" className="sr-only">
                        Search compounds by name, SKU, or category
                    </label>
                    <input
                        id="bulk-builder-search"
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by compound name, SKU, or category..."
                        className="w-full rounded-2xl border border-slate-200 bg-white py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-2xl px-4 py-3 cursor-pointer min-h-[44px]">
                        <input
                            type="checkbox"
                            checked={inStockOnly}
                            onChange={(e) => setInStockOnly(e.target.checked)}
                            className="rounded border-slate-300 text-primary focus:ring-primary"
                        />
                        In stock only
                    </label>

                    <button
                        type="button"
                        onClick={() => setShowCsvModal((prev) => !prev)}
                        className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-black uppercase tracking-wider text-slate-800 hover:border-primary hover:text-primary transition-colors min-h-[44px]"
                    >
                        <Upload className="w-4 h-4" />
                        Quick-Add SKU / CSV
                    </button>

                    {pricedSummary.lines.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setQuantities({})}
                            className="inline-flex items-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-black uppercase tracking-wider text-rose-700 hover:bg-rose-100 transition-colors min-h-[44px]"
                        >
                            <Trash2 className="w-4 h-4" />
                            Clear
                        </button>
                    )}
                </div>
            </div>

            {/* Category Pills */}
            <div className="flex flex-wrap gap-2">
                {categories.map((cat) => (
                    <button
                        type="button"
                        key={cat}
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all min-h-[44px] ${
                            selectedCategory === cat
                                ? "bg-slate-900 text-white shadow-sm"
                                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                    >
                        {cat}
                    </button>
                ))}
            </div>

            {/* CSV / SKU Quick-Add Drawer */}
            {showCsvModal && (
                <div className="rounded-3xl border border-primary/20 bg-primary/5 p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                            <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">
                                Paste SKU or Slug Quantities (CSV)
                            </h3>
                            <p className="text-xs text-slate-600">
                                Enter one item per line as <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200">sku-or-slug,quantity</code> (for example: <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200">bpc-157,10</code>).
                            </p>
                        </div>
                    </div>
                    <label htmlFor="bulk-csv-input" className="sr-only">
                        CSV SKU and quantity lines
                    </label>
                    <textarea
                        id="bulk-csv-input"
                        rows={4}
                        value={csvInput}
                        onChange={(e) => setCsvInput(e.target.value)}
                        placeholder={"bpc-157-peptide-5mg,10\nthymulin-peptide-10mg,50"}
                        className="w-full rounded-2xl border border-slate-200 bg-white p-4 font-mono text-xs text-slate-900 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                    />
                    {csvWarnings.length > 0 && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1">
                            {csvWarnings.map((w, i) => (
                                <p key={i} className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                    {w}
                                </p>
                            ))}
                        </div>
                    )}
                    <div className="flex flex-wrap gap-3">
                        <button
                            type="button"
                            onClick={handleApplyCsv}
                            className="rounded-xl bg-primary px-5 py-3 text-xs font-black uppercase tracking-widest text-white hover:bg-primary/90 transition-colors min-h-[44px]"
                        >
                            Apply Quantities
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowCsvModal(false)}
                            className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-xs font-black uppercase tracking-widest text-slate-700 hover:bg-slate-50 transition-colors min-h-[44px]"
                        >
                            Close
                        </button>
                    </div>
                </div>
            )}

            {/* Main Grid: Table + Running Summary */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
                <div className="xl:col-span-8">
                    {filteredProducts.length === 0 ? (
                        <div className="rounded-3xl border border-dashed border-slate-200 bg-slate-50 py-16 px-6 text-center">
                            <p className="text-lg font-black text-slate-900">No matching compounds found</p>
                            <p className="text-sm text-slate-500 mt-1">
                                Adjust your search term or category filter to view eligible bulk products.
                            </p>
                        </div>
                    ) : (
                        <>
                            {/* Desktop Table */}
                            <div className="hidden md:block overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-widest text-slate-500">
                                            <th scope="col" className="px-5 py-4">Compound</th>
                                            <th scope="col" className="px-4 py-4">Unit Price</th>
                                            <th scope="col" className="px-4 py-4">Quantity</th>
                                            <th scope="col" className="px-5 py-4 text-right">Line Total</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {filteredProducts.map((product) => {
                                            const qty = quantities[product.id] || 0;
                                            const opts = getOptionsForProduct(product);
                                            const { price } = getBaseUnitPrice(product, opts);
                                            const activeLine = pricedLineById[product.id];
                                            const displayUnitPrice = activeLine
                                                ? formatMoney(activeLine.pricing.unitPriceCents, currency)
                                                : formatMoney(Math.round(price * 100), currency);
                                            const outOfStock =
                                                product.stockStatus === "Out of Stock" ||
                                                product.stockStatus === "Coming Soon";

                                            return (
                                                <tr key={product.id} className={qty > 0 ? "bg-primary/[0.03]" : "hover:bg-slate-50/70"}>
                                                    <td className="px-5 py-4 align-top">
                                                        <div className="flex items-start gap-3">
                                                            <img
                                                                src={product.image}
                                                                alt={product.name}
                                                                className="w-12 h-12 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
                                                                loading="lazy"
                                                            />
                                                            <div className="min-w-0">
                                                                <Link
                                                                    href={productPath(product)}
                                                                    className="text-sm font-black text-slate-900 hover:text-primary transition-colors line-clamp-1"
                                                                >
                                                                    {product.name}
                                                                </Link>
                                                                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">
                                                                    {product.category} · SKU {product.id}
                                                                </p>
                                                                {product.isVariable && product.variables?.length ? (
                                                                    <div className="mt-2 flex flex-wrap gap-2">
                                                                        {product.variables
                                                                            .filter((v) => !v.name.toLowerCase().includes("dutify"))
                                                                            .map((variable) => {
                                                                                const sellable = getSellableOptions(product, variable.name);
                                                                                if (sellable.length <= 1) return null;
                                                                                return (
                                                                                    <select
                                                                                        key={variable.name}
                                                                                        aria-label={`${product.name} ${variable.name}`}
                                                                                        value={opts?.[variable.name] ?? sellable[0]}
                                                                                        onChange={(e) =>
                                                                                            setSelectedVariants((prev) => ({
                                                                                                ...prev,
                                                                                                [product.id]: {
                                                                                                    ...(prev[product.id] || {}),
                                                                                                    [variable.name]: e.target.value,
                                                                                                },
                                                                                            }))
                                                                                        }
                                                                                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700"
                                                                                    >
                                                                                        {sellable.map((o) => (
                                                                                            <option key={o} value={o}>
                                                                                                {o}
                                                                                            </option>
                                                                                        ))}
                                                                                    </select>
                                                                                );
                                                                            })}
                                                                    </div>
                                                                ) : null}
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-4 align-top">
                                                        <p className="text-sm font-black text-slate-900">{displayUnitPrice}</p>
                                                        {activeLine?.pricing.tier && activeLine.pricing.discountPercent > 0 ? (
                                                            <span className="inline-block mt-1 rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-black uppercase text-emerald-700">
                                                                {activeLine.pricing.tier.label} (-{activeLine.pricing.discountPercent}%)
                                                            </span>
                                                        ) : (
                                                            <span className="text-[11px] font-medium text-slate-400">Base rate</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-4 align-top">
                                                        <div className="flex items-center gap-1.5">
                                                            <label htmlFor={`qty-desktop-${product.id}`} className="sr-only">
                                                                Quantity for {product.name}
                                                            </label>
                                                            <input
                                                                id={`qty-desktop-${product.id}`}
                                                                type="number"
                                                                min={0}
                                                                step={1}
                                                                disabled={outOfStock}
                                                                value={qty === 0 ? "" : qty}
                                                                placeholder="0"
                                                                onChange={(e) => setProductQty(product.id, parseInt(e.target.value || "0", 10))}
                                                                className="w-20 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-black text-slate-900 text-center outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:bg-slate-100"
                                                            />
                                                            <button
                                                                type="button"
                                                                disabled={outOfStock}
                                                                onClick={() => setProductQty(product.id, qty + 10)}
                                                                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] font-black text-slate-700 hover:bg-primary hover:text-white hover:border-primary transition-colors disabled:opacity-40"
                                                            >
                                                                +10
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={outOfStock}
                                                                onClick={() => setProductQty(product.id, qty + 50)}
                                                                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] font-black text-slate-700 hover:bg-primary hover:text-white hover:border-primary transition-colors disabled:opacity-40"
                                                            >
                                                                +50
                                                            </button>
                                                        </div>
                                                    </td>
                                                    <td className="px-5 py-4 text-right align-top">
                                                        {activeLine ? (
                                                            <div>
                                                                <p className="text-sm font-black text-slate-900">
                                                                    {formatMoney(activeLine.pricing.lineTotalCents, currency)}
                                                                </p>
                                                                {activeLine.pricing.savingsCents > 0 && (
                                                                    <p className="text-[11px] font-bold text-emerald-600">
                                                                        Save {formatMoney(activeLine.pricing.savingsCents, currency)}
                                                                    </p>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <span className="text-xs font-bold text-slate-300">—</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {/* Mobile Stacked Cards */}
                            <div className="space-y-3 md:hidden">
                                {filteredProducts.map((product) => {
                                    const qty = quantities[product.id] || 0;
                                    const opts = getOptionsForProduct(product);
                                    const { price } = getBaseUnitPrice(product, opts);
                                    const activeLine = pricedLineById[product.id];
                                    const displayUnitPrice = activeLine
                                        ? formatMoney(activeLine.pricing.unitPriceCents, currency)
                                        : formatMoney(Math.round(price * 100), currency);
                                    const outOfStock =
                                        product.stockStatus === "Out of Stock" ||
                                        product.stockStatus === "Coming Soon";

                                    return (
                                        <div
                                            key={product.id}
                                            className={`rounded-3xl border p-4 space-y-3 ${
                                                qty > 0 ? "border-primary bg-primary/[0.03]" : "border-slate-200 bg-white"
                                            }`}
                                        >
                                            <div className="flex items-start gap-3">
                                                <img
                                                    src={product.image}
                                                    alt={product.name}
                                                    className="w-14 h-14 rounded-2xl object-contain bg-white border border-slate-200 p-1 shrink-0"
                                                    loading="lazy"
                                                />
                                                <div className="min-w-0 flex-1">
                                                    <Link href={productPath(product)} className="text-sm font-black text-slate-900 line-clamp-2">
                                                        {product.name}
                                                    </Link>
                                                    <p className="text-[11px] font-bold text-slate-500 mt-0.5">
                                                        {displayUnitPrice} / unit
                                                        {activeLine?.pricing.tier && activeLine.pricing.discountPercent > 0
                                                            ? ` · ${activeLine.pricing.tier.label} (-${activeLine.pricing.discountPercent}%)`
                                                            : ""}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        aria-label={`Decrease quantity for ${product.name}`}
                                                        disabled={outOfStock || qty === 0}
                                                        onClick={() => setProductQty(product.id, Math.max(0, qty - 1))}
                                                        className="w-11 h-11 rounded-xl border border-slate-200 bg-white flex items-center justify-center text-slate-700 disabled:opacity-40"
                                                    >
                                                        <Minus className="w-4 h-4" />
                                                    </button>
                                                    <label htmlFor={`qty-mobile-${product.id}`} className="sr-only">
                                                        Quantity for {product.name}
                                                    </label>
                                                    <input
                                                        id={`qty-mobile-${product.id}`}
                                                        type="number"
                                                        min={0}
                                                        step={1}
                                                        disabled={outOfStock}
                                                        value={qty === 0 ? "" : qty}
                                                        placeholder="0"
                                                        onChange={(e) => setProductQty(product.id, parseInt(e.target.value || "0", 10))}
                                                        className="w-16 h-11 rounded-xl border border-slate-200 bg-white text-center text-sm font-black text-slate-900"
                                                    />
                                                    <button
                                                        type="button"
                                                        aria-label={`Increase quantity for ${product.name}`}
                                                        disabled={outOfStock}
                                                        onClick={() => setProductQty(product.id, qty + 1)}
                                                        className="w-11 h-11 rounded-xl border border-slate-200 bg-white flex items-center justify-center text-slate-700 disabled:opacity-40"
                                                    >
                                                        <Plus className="w-4 h-4" />
                                                    </button>
                                                </div>
                                                <button
                                                    type="button"
                                                    disabled={outOfStock}
                                                    onClick={() => setProductQty(product.id, qty + 10)}
                                                    className="min-h-[44px] px-3 rounded-xl bg-slate-100 text-xs font-black text-slate-800 hover:bg-primary hover:text-white transition-colors"
                                                >
                                                    +10
                                                </button>
                                                <div className="text-right">
                                                    <p className="text-sm font-black text-slate-900">
                                                        {activeLine ? formatMoney(activeLine.pricing.lineTotalCents, currency) : "$0.00"}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </>
                    )}
                </div>

                {/* Running Bulk Order Summary */}
                <aside className="xl:col-span-4 xl:sticky xl:top-28">
                    <div
                        aria-live="polite"
                        className="rounded-[32px] bg-slate-900 text-white p-7 shadow-2xl border border-slate-800 space-y-6"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-xl font-black tracking-tight">Bulk Order Summary</h3>
                            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-primary">
                                <Layers className="w-3 h-3" />
                                {pricedSummary.totalUnits} units
                            </span>
                        </div>

                        {pricedSummary.lines.length === 0 ? (
                            <p className="text-sm text-slate-400 leading-relaxed">
                                Enter quantities in the table to preview automatic tier discounts and add your full batch to the cart in one click.
                            </p>
                        ) : (
                            <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                                {pricedSummary.lines.map(({ item, pricing }) => (
                                    <div key={item.id} className="flex items-center justify-between gap-3 text-sm border-b border-white/10 pb-2.5">
                                        <div className="min-w-0">
                                            <p className="font-bold text-white truncate">{item.name}</p>
                                            <p className="text-xs text-slate-400">
                                                {item.quantity} × {formatMoney(pricing.unitPriceCents, currency)}
                                                {pricing.tier && pricing.discountPercent > 0 ? ` (${pricing.tier.label})` : ""}
                                            </p>
                                        </div>
                                        <p className="font-black text-white shrink-0">
                                            {formatMoney(pricing.lineTotalCents, currency)}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="space-y-3 pt-2 border-t border-white/10 text-sm">
                            <div className="flex justify-between text-slate-400">
                                <span>Retail Subtotal</span>
                                <span>{formatMoney(pricedSummary.retailSubtotalCents, currency)}</span>
                            </div>
                            <div className="flex justify-between text-emerald-400 font-bold">
                                <span>Tier Savings</span>
                                <span>-{formatMoney(pricedSummary.totalWholesaleSavingsCents, currency)}</span>
                            </div>
                            <div className="flex justify-between items-end pt-2 border-t border-white/10">
                                <span className="text-xs font-black uppercase tracking-widest text-slate-400">
                                    Wholesale Subtotal
                                </span>
                                <span className="text-3xl font-black text-primary">
                                    {formatMoney(pricedSummary.subtotalCents, currency)}
                                </span>
                            </div>
                        </div>

                        {pricedSummary.closestNextTier && (
                            <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 text-xs text-slate-200 flex items-start gap-2">
                                <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                                <span>
                                    Add <strong>{pricedSummary.closestNextTier.unitsNeeded}</strong> more{" "}
                                    <strong>{pricedSummary.closestNextTier.productName}</strong> to unlock{" "}
                                    <strong>{pricedSummary.closestNextTier.discountPercent}% off</strong>.
                                </span>
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={handleAddAllToCart}
                            disabled={pricedSummary.lines.length === 0}
                            className="w-full min-h-[52px] rounded-2xl bg-primary hover:bg-sky-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all shadow-lg shadow-primary/25"
                        >
                            <ShoppingCart className="w-4 h-4" />
                            Add All to Cart ({pricedSummary.totalUnits})
                        </button>

                        <div className="pt-4 border-t border-white/10 flex justify-center">
                            <ContactChannelIcons
                                location="wholesale"
                                variant="compact"
                                darkSurface
                                caption="Ask about bulk pricing"
                                category={selectedCategory !== "All" ? selectedCategory : undefined}
                                pageType="wholesale"
                                params={{
                                    ctx: "wholesale",
                                    items: compactWholesaleItems,
                                    category: selectedCategory !== "All" ? selectedCategory : undefined,
                                    page: "/wholesale",
                                    title: "Wholesale Bulk Builder",
                                }}
                            />
                        </div>
                    </div>
                </aside>
            </div>
        </div>
    );
}
