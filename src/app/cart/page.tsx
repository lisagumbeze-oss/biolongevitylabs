"use client";

import React from "react";
import { Trash2, Minus, Plus, ShoppingBag, ArrowRight, ArrowLeft, ShieldCheck, Truck, RotateCcw, Layers, Sparkles } from "lucide-react";
import { useCart } from "@/store/useCart";
import { useSettings } from "@/store/useSettings";
import { formatMoney, getWholesaleConfig, priceCartLines } from "@/lib/wholesale";
import Link from "next/link";
import { productPath } from "@/lib/product-slug";
import { cryptoDiscountAmount, CRYPTO_DISCOUNT_PERCENT } from "@/config/payments";
import ContactChannelIcons from "@/components/contact/ContactChannelIcons";
import { motion, AnimatePresence } from "framer-motion";

export default function CartPage() {
    const { items, removeItem, updateQuantity } = useCart();
    const settings = useSettings((state) => state.settings);
    const currency = settings?.general?.currency || "USD";
    const wholesaleConfig = getWholesaleConfig(settings);
    const priced = priceCartLines(items, wholesaleConfig);

    const subtotal = priced.subtotal;
    const wholesaleSavings = priced.totalWholesaleSavings;
    const cryptoSavings = cryptoDiscountAmount(subtotal);

    return (
        <div className="bg-white min-h-screen pb-20">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 pt-12">

                {/* Header */}
                <div className="mb-12">
                    <Link
                        href="/shop"
                        className="inline-flex items-center gap-2 text-slate-500 hover:text-primary font-bold text-xs uppercase tracking-widest mb-4 transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        Continue Shopping
                    </Link>
                    <h1 className="text-4xl md:text-5xl font-black text-slate-900 tracking-tight flex items-center gap-4">
                        Your Shopping Bag
                        <span className="text-xl font-bold text-slate-300 bg-slate-50 px-4 py-1 rounded-2xl">
                            {items.length}
                        </span>
                    </h1>
                </div>

                {items.length > 0 ? (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">

                        {/* Cart Items List */}
                        <div className="lg:col-span-8 space-y-6">
                            {priced.closestNextTier && (
                                <div
                                    aria-live="polite"
                                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl bg-primary/5 border border-primary/20"
                                >
                                    <div className="flex items-start gap-3">
                                        <div className="w-10 h-10 rounded-2xl bg-primary text-white flex items-center justify-center shrink-0">
                                            <Layers className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <p className="text-sm font-black text-slate-900">
                                                Add {priced.closestNextTier.unitsNeeded} more{" "}
                                                <span className="text-primary">{priced.closestNextTier.productName}</span>{" "}
                                                to reach {priced.closestNextTier.tierLabel} ({priced.closestNextTier.discountPercent}% off)
                                            </p>
                                            <p className="text-xs text-slate-500 font-medium mt-0.5">
                                                Volume tier discounts apply automatically across variants of the same compound.
                                            </p>
                                        </div>
                                    </div>
                                    <Link
                                        href="/wholesale#bulk-builder"
                                        className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-primary/20 text-primary text-xs font-black uppercase tracking-widest hover:bg-primary hover:text-white transition-colors"
                                    >
                                        Bulk Builder
                                        <ArrowRight className="w-3.5 h-3.5" />
                                    </Link>
                                </div>
                            )}

                            <AnimatePresence mode="popLayout">
                                {priced.lines.map(({ item, pricing, nextTier }) => {
                                    const lineKey = `${item.id}-${JSON.stringify(item.selectedOptions ?? {})}-${item.frequency || "one-time"}`;
                                    return (
                                        <motion.div
                                            key={lineKey}
                                            layout
                                            initial={{ opacity: 0, y: 20 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, x: -100 }}
                                            className="flex flex-col sm:flex-row gap-6 p-6 rounded-3xl bg-slate-50 border border-slate-100 group"
                                        >
                                            <div className="relative w-full sm:w-32 h-32 bg-white rounded-2xl overflow-hidden border border-slate-100 shrink-0">
                                                <img src={item.image} alt={item.name} className="w-full h-full object-contain p-2" />
                                            </div>

                                            <div className="flex-1 flex flex-col justify-between py-1">
                                                <div className="flex justify-between items-start gap-4">
                                                    <div>
                                                        <Link href={productPath({ id: item.id, name: item.name })} className="text-lg font-black text-slate-900 hover:text-primary transition-colors line-clamp-1">
                                                            {item.name}
                                                        </Link>
                                                        <div className="mt-2 flex flex-wrap items-center gap-2">
                                                            {item.selectedOptions && Object.entries(item.selectedOptions).map(([key, value]) => (
                                                                <span key={key} className="text-[10px] font-black uppercase tracking-widest px-2 py-1 bg-white border border-slate-200 rounded-lg text-slate-500">
                                                                    {key}: {value}
                                                                </span>
                                                            ))}
                                                            {pricing.tier && pricing.discountPercent > 0 && (
                                                                <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest px-2.5 py-1 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-700">
                                                                    <Sparkles className="w-3 h-3" />
                                                                    {pricing.tier.label} · {pricing.discountPercent}% off
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-bold text-slate-500">
                                                            <span>
                                                                Unit: <strong className="text-slate-900">{formatMoney(pricing.unitPriceCents, currency)}</strong>
                                                            </span>
                                                            {pricing.savingsPerUnitCents > 0 && (
                                                                <span className="line-through text-slate-400">
                                                                    {formatMoney(pricing.baseUnitPriceCents, currency)}
                                                                </span>
                                                            )}
                                                            {nextTier && (
                                                                <span className="text-primary">
                                                                    +{nextTier.unitsNeeded} more for {nextTier.discountPercent}% off
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        aria-label={`Remove ${item.name} from bag`}
                                                        onClick={() => removeItem(item.id, item.selectedOptions, item.frequency)}
                                                        className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all"
                                                    >
                                                        <Trash2 className="w-5 h-5" />
                                                    </button>
                                                </div>

                                                <div className="flex flex-wrap justify-between items-end gap-4 mt-6">
                                                    <div className="flex items-center gap-2 border border-slate-200 rounded-2xl bg-white p-1.5 shadow-sm">
                                                        <button
                                                            type="button"
                                                            aria-label={`Decrease quantity for ${item.name}`}
                                                            onClick={() => updateQuantity(item.id, Math.max(1, item.quantity - 1), item.selectedOptions, item.frequency)}
                                                            className="w-11 h-11 flex items-center justify-center rounded-xl hover:bg-slate-50 text-slate-600 transition-colors"
                                                        >
                                                            <Minus className="w-4 h-4" />
                                                        </button>
                                                        <span className="w-10 text-center font-black text-slate-900">
                                                            {item.quantity}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            aria-label={`Increase quantity for ${item.name}`}
                                                            onClick={() => updateQuantity(item.id, item.quantity + 1, item.selectedOptions, item.frequency)}
                                                            className="w-11 h-11 flex items-center justify-center rounded-xl hover:bg-slate-50 text-slate-600 transition-colors"
                                                        >
                                                            <Plus className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mb-1">Line Total</p>
                                                        <p className="text-2xl font-black text-slate-900">
                                                            {formatMoney(pricing.lineTotalCents, currency)}
                                                        </p>
                                                        {pricing.savingsCents > 0 && (
                                                            <p className="text-xs font-bold text-emerald-600">
                                                                You save {formatMoney(pricing.savingsCents, currency)}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </motion.div>
                                    );
                                })}
                            </AnimatePresence>
                        </div>

                        {/* Order Summary Sidebar */}
                        <div className="lg:col-span-4">
                            <div className="sticky top-28 space-y-6">
                                <div className="p-8 rounded-[40px] bg-slate-900 text-white shadow-2xl shadow-slate-900/20">
                                    <h2 className="text-2xl font-black mb-8 tracking-tight">Order Summary</h2>

                                    <div className="space-y-4 mb-8">
                                        {wholesaleSavings > 0 && (
                                            <div className="flex justify-between items-center text-emerald-400">
                                                <p className="text-sm font-bold uppercase tracking-widest">Bulk Savings</p>
                                                <p className="text-lg font-black">-{formatMoney(priced.totalWholesaleSavingsCents, currency)}</p>
                                            </div>
                                        )}
                                        <div className="flex justify-between items-center text-slate-400">
                                            <p className="text-sm font-bold uppercase tracking-widest">Subtotal</p>
                                            <p className="text-lg font-bold text-white">{formatMoney(priced.subtotalCents, currency)}</p>
                                        </div>
                                        <div className="flex justify-between items-center text-slate-400">
                                            <p className="text-sm font-bold uppercase tracking-widest">Shipping</p>
                                            <p className="text-sm font-bold text-emerald-400 uppercase tracking-widest">Calculated at next step</p>
                                        </div>
                                        <div className="pt-6 border-t border-slate-800 flex justify-between items-end">
                                            <p className="text-sm font-bold uppercase tracking-widest text-slate-400">Total Due</p>
                                            <p className="text-4xl font-black text-primary tracking-tighter">{formatMoney(priced.subtotalCents, currency)}</p>
                                        </div>
                                        {cryptoSavings > 0 && (
                                            <p className="text-sm font-semibold text-emerald-400">
                                                Pay with cryptocurrency and this total becomes ${(subtotal - cryptoSavings).toFixed(2)} ({CRYPTO_DISCOUNT_PERCENT}% off products).
                                            </p>
                                        )}
                                    </div>

                                    <Link
                                        href="/checkout"
                                        className="w-full bg-primary hover:bg-sky-500 text-white font-black py-6 rounded-3xl flex items-center justify-center gap-3 transition-all shadow-xl shadow-primary/20 group"
                                    >
                                        Proceed to Checkout
                                        <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                    </Link>

                                    <p className="text-center text-[10px] text-slate-500 uppercase tracking-widest font-black mt-6">
                                        Tiered Bulk Pricing Automatically Applied
                                    </p>

                                    <div className="mt-6 pt-6 border-t border-slate-800 flex flex-col items-center gap-3">
                                        <ContactChannelIcons
                                            location="cart"
                                            variant="compact"
                                            darkSurface
                                            caption="Need help with your order?"
                                            pageType="cart"
                                            params={{
                                                ctx: "cart",
                                                items: items.map((i) => ({ id: i.id, qty: i.quantity })),
                                                page: "/cart",
                                                title: "Shopping Cart",
                                            }}
                                        />
                                    </div>
                                </div>

                                {/* Trust Badges */}
                                <div className="grid grid-cols-1 gap-4">
                                    {[
                                        { icon: ShieldCheck, title: "Secure Checkout", desc: "256-bit SSL encrypted connection" },
                                        { icon: Truck, title: "Fast Dispatch", desc: "Orders ship within 24 hours" },
                                        { icon: RotateCcw, title: "Research Guarantee", desc: "60-day replacement policy" }
                                    ].map((badge, i) => (
                                        <div key={i} className="flex items-center gap-4 p-5 rounded-3xl bg-slate-50 border border-slate-100">
                                            <div className="w-12 h-12 rounded-2xl bg-white border border-slate-100 flex items-center justify-center text-primary shrink-0">
                                                <badge.icon className="w-6 h-6" />
                                            </div>
                                            <div>
                                                <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-900">{badge.title}</h4>
                                                <p className="text-[11px] text-slate-500 font-medium">{badge.desc}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center py-32 px-4 text-center bg-slate-50 rounded-[40px] border-2 border-dashed border-slate-200">
                        <div className="w-24 h-24 bg-white rounded-full shadow-xl shadow-slate-200 flex items-center justify-center mb-8">
                            <ShoppingBag className="w-10 h-10 text-slate-200" />
                        </div>
                        <h2 className="text-3xl font-black text-slate-900 mb-4">Your bag is empty</h2>
                        <p className="text-slate-500 max-w-md mx-auto mb-10 font-medium leading-relaxed">
                            Looks like you haven&apos;t added any research compounds to your order yet. Start your protocol by browsing our collection or ordering in bulk.
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-4">
                            <Link
                                href="/shop"
                                className="bg-slate-900 text-white px-10 py-5 rounded-3xl font-black text-sm uppercase tracking-widest hover:bg-primary transition-all shadow-xl shadow-slate-900/10 hover:shadow-primary/20 flex items-center gap-3 group"
                            >
                                <ShoppingBag className="w-5 h-5 group-hover:-translate-y-0.5 transition-transform" />
                                Start Shopping
                            </Link>
                            <Link
                                href="/wholesale"
                                className="bg-white border border-slate-200 text-slate-900 px-8 py-5 rounded-3xl font-black text-sm uppercase tracking-widest hover:border-primary hover:text-primary transition-all flex items-center gap-2"
                            >
                                <Layers className="w-4 h-4" />
                                Wholesale Builder
                            </Link>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
