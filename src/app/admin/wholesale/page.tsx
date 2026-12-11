"use client";

import React, { useEffect, useState } from "react";
import {
    Building2,
    Save,
    Loader2,
    Plus,
    Trash2,
    Mail,
    Phone,
    MessageSquare,
    Layers,
    ShieldAlert,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { categories, type Product } from "@/data/products";
import {
    DEFAULT_WHOLESALE_CONFIG,
    getWholesaleConfig,
    type WholesaleConfig,
    type WholesaleTier,
} from "@/lib/wholesale";
import type { WholesaleInquiryRecord } from "@/app/api/wholesale/route";

export default function AdminWholesalePage() {
    const [activeTab, setActiveTab] = useState<"settings" | "inquiries">("settings");
    const [rawSettings, setRawSettings] = useState<Record<string, unknown>>({});
    const [config, setConfig] = useState<WholesaleConfig>(DEFAULT_WHOLESALE_CONFIG);
    const [products, setProducts] = useState<Product[]>([]);
    const [inquiries, setInquiries] = useState<WholesaleInquiryRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Helpers for adding category/product rules
    const [selectedCategoryRule, setSelectedCategoryRule] = useState<string>(categories[0]);
    const [selectedProductId, setSelectedProductId] = useState<string>("");

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            try {
                const [settingsRes, inquiriesRes, productsRes] = await Promise.all([
                    fetch("/api/admin/settings"),
                    fetch("/api/wholesale"),
                    fetch("/api/products"),
                ]);
                if (settingsRes.ok) {
                    const data = await settingsRes.json();
                    setRawSettings(data || {});
                    setConfig(getWholesaleConfig(data));
                }
                if (inquiriesRes.ok) {
                    const list = await inquiriesRes.json();
                    if (Array.isArray(list)) setInquiries(list);
                }
                if (productsRes.ok) {
                    const prodList = await productsRes.json();
                    if (Array.isArray(prodList)) {
                        setProducts(prodList);
                        if (prodList[0]?.id) setSelectedProductId(prodList[0].id);
                    }
                }
            } catch {
                toast.error("Failed to load wholesale configuration");
            } finally {
                setLoading(false);
            }
        };
        load();
    }, []);

    const handleSave = async () => {
        setSaving(true);
        try {
            const payload = {
                ...rawSettings,
                wholesale: config,
            };
            const res = await fetch("/api/admin/settings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            if (!res.ok) throw new Error("Save failed");
            setRawSettings(payload);
            toast.success("Wholesale settings deployed");
        } catch {
            toast.error("Failed to save wholesale settings");
        } finally {
            setSaving(false);
        }
    };

    const updateTier = (idx: number, field: keyof WholesaleTier, value: string | number | null) => {
        setConfig((prev) => ({
            ...prev,
            tiers: prev.tiers.map((tier, i) => (i === idx ? { ...tier, [field]: value } : tier)),
        }));
    };

    const addTier = () => {
        const last = config.tiers[config.tiers.length - 1];
        const nextMin = last ? (last.maxQty ? last.maxQty + 1 : last.minQty + 50) : 10;
        setConfig((prev) => ({
            ...prev,
            tiers: [
                ...prev.tiers,
                {
                    id: `tier-${Date.now()}`,
                    label: `Bulk ${prev.tiers.length}`,
                    minQty: nextMin,
                    maxQty: null,
                    discountPercent: Math.min(50, (last?.discountPercent ?? 0) + 5),
                },
            ],
        }));
    };

    const removeTier = (idx: number) => {
        if (config.tiers.length <= 1) return;
        setConfig((prev) => ({
            ...prev,
            tiers: prev.tiers.filter((_, i) => i !== idx),
        }));
    };

    const toggleProductExclusion = (productId: string) => {
        setConfig((prev) => {
            const exists = prev.excludedProductIds.includes(productId);
            return {
                ...prev,
                excludedProductIds: exists
                    ? prev.excludedProductIds.filter((id) => id !== productId)
                    : [...prev.excludedProductIds, productId],
            };
        });
    };

    const addCategoryOverride = () => {
        if (!selectedCategoryRule || config.categoryRules[selectedCategoryRule]) return;
        setConfig((prev) => ({
            ...prev,
            categoryRules: {
                ...prev.categoryRules,
                [selectedCategoryRule]: prev.tiers.map((t) => ({ ...t })),
            },
        }));
    };

    const addProductOverride = () => {
        if (!selectedProductId || config.productOverrides[selectedProductId]) return;
        setConfig((prev) => ({
            ...prev,
            productOverrides: {
                ...prev.productOverrides,
                [selectedProductId]: prev.tiers.map((t) => ({ ...t })),
            },
        }));
    };

    const updateInquiryStatus = async (id: string, status: WholesaleInquiryRecord["status"]) => {
        try {
            const res = await fetch("/api/wholesale", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id, status }),
            });
            if (!res.ok) throw new Error("Update failed");
            setInquiries((prev) => prev.map((inq) => (inq.id === id ? { ...inq, status } : inq)));
            toast.success("Inquiry status updated");
        } catch {
            toast.error("Could not update status");
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px]">
                <Loader2 className="w-8 h-8 text-primary animate-spin mb-4" />
                <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">Loading wholesale module...</p>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
                        <Building2 className="w-8 h-8 text-primary" />
                        Wholesale &amp; Bulk Engine
                    </h1>
                    <p className="text-slate-500 dark:text-slate-400 mt-1">
                        Configure quantity tiers, MOQ, stacking rules, overrides, and review wholesale inquiries.
                    </p>
                </div>

                {activeTab === "settings" && (
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={saving}
                        className="flex items-center gap-2 px-7 py-3 bg-primary text-white font-black rounded-xl hover:bg-sky-500 transition-all shadow-lg shadow-primary/20 disabled:opacity-50"
                    >
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        Save Wholesale Settings
                    </button>
                )}
            </div>

            {/* Tabs */}
            <div className="flex gap-2 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-fit">
                <button
                    type="button"
                    onClick={() => setActiveTab("settings")}
                    className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                        activeTab === "settings"
                            ? "bg-primary text-white shadow-sm"
                            : "text-slate-500 hover:text-slate-900"
                    }`}
                >
                    Settings &amp; Tiers
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab("inquiries")}
                    className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 ${
                        activeTab === "inquiries"
                            ? "bg-primary text-white shadow-sm"
                            : "text-slate-500 hover:text-slate-900"
                    }`}
                >
                    Inquiries
                    <span className="rounded-full bg-slate-900/10 px-2 py-0.5 text-[10px]">
                        {inquiries.length}
                    </span>
                </button>
            </div>

            {activeTab === "settings" ? (
                <div className="space-y-6">
                    {/* Core Toggles & Contact */}
                    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-6">
                        <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                            <Layers className="w-5 h-5 text-primary" />
                            Core Wholesale Rules
                        </h2>

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                            <label className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                                <div>
                                    <p className="text-sm font-bold text-slate-900 dark:text-white">Wholesale Enabled</p>
                                    <p className="text-xs text-slate-500">Public bulk pricing &amp; /wholesale</p>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={config.enabled}
                                    onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                                    className="w-5 h-5 text-primary rounded"
                                />
                            </label>

                            <label className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                                <div>
                                    <p className="text-sm font-bold text-slate-900 dark:text-white">Count Across Variants</p>
                                    <p className="text-xs text-slate-500">Combine strengths of same SKU</p>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={config.countAcrossVariants}
                                    onChange={(e) => setConfig({ ...config, countAcrossVariants: e.target.checked })}
                                    className="w-5 h-5 text-primary rounded"
                                />
                            </label>

                            <label className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                                <div>
                                    <p className="text-sm font-bold text-slate-900 dark:text-white">Stack With Sale Price</p>
                                    <p className="text-xs text-slate-500">Default OFF (uses lower price)</p>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={config.stackWithSale}
                                    onChange={(e) => setConfig({ ...config, stackWithSale: e.target.checked })}
                                    className="w-5 h-5 text-primary rounded"
                                />
                            </label>

                            <label className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                                <div>
                                    <p className="text-sm font-bold text-slate-900 dark:text-white">Stack With Coupons</p>
                                    <p className="text-xs text-slate-500">Default OFF at checkout</p>
                                </div>
                                <input
                                    type="checkbox"
                                    checked={config.stackWithCoupons}
                                    onChange={(e) => setConfig({ ...config, stackWithCoupons: e.target.checked })}
                                    className="w-5 h-5 text-primary rounded"
                                />
                            </label>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                            <div>
                                <label className="block text-xs font-black uppercase tracking-widest text-slate-500 mb-1.5">
                                    Global MOQ (Units)
                                </label>
                                <input
                                    type="number"
                                    min={1}
                                    value={config.moq}
                                    onChange={(e) =>
                                        setConfig({ ...config, moq: Math.max(1, parseInt(e.target.value || "1", 10)) })
                                    }
                                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-bold"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-black uppercase tracking-widest text-slate-500 mb-1.5">
                                    Inquiry Notification Email
                                </label>
                                <input
                                    type="email"
                                    value={config.inquiryNotificationEmail}
                                    onChange={(e) => setConfig({ ...config, inquiryNotificationEmail: e.target.value })}
                                    placeholder="support@biolongevitylabss.com"
                                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-bold"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-black uppercase tracking-widest text-slate-500 mb-1.5">
                                    WhatsApp Number (Optional)
                                </label>
                                <input
                                    type="text"
                                    value={config.whatsappNumber}
                                    onChange={(e) => setConfig({ ...config, whatsappNumber: e.target.value })}
                                    placeholder="+15551234567 (leave blank to hide)"
                                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-bold"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Global Tiers Editor */}
                    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <h2 className="text-lg font-black text-slate-900 dark:text-white">Global Quantity Tiers</h2>
                                <p className="text-xs text-slate-500">Leave Max Qty empty for an open-ended top tier (e.g. 100+).</p>
                            </div>
                            <button
                                type="button"
                                onClick={addTier}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white px-4 py-2 text-xs font-black uppercase tracking-wider hover:bg-primary transition-colors"
                            >
                                <Plus className="w-4 h-4" />
                                Add Tier
                            </button>
                        </div>

                        <div className="space-y-3">
                            {config.tiers.map((tier, idx) => (
                                <div
                                    key={tier.id}
                                    className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50"
                                >
                                    <div>
                                        <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
                                            Label
                                        </label>
                                        <input
                                            type="text"
                                            value={tier.label}
                                            onChange={(e) => updateTier(idx, "label", e.target.value)}
                                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
                                            Min Qty
                                        </label>
                                        <input
                                            type="number"
                                            min={1}
                                            value={tier.minQty}
                                            onChange={(e) =>
                                                updateTier(idx, "minQty", Math.max(1, parseInt(e.target.value || "1", 10)))
                                            }
                                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
                                            Max Qty
                                        </label>
                                        <input
                                            type="number"
                                            min={1}
                                            placeholder="∞"
                                            value={tier.maxQty ?? ""}
                                            onChange={(e) =>
                                                updateTier(
                                                    idx,
                                                    "maxQty",
                                                    e.target.value === "" ? null : Math.max(1, parseInt(e.target.value, 10))
                                                )
                                            }
                                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">
                                            Discount %
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            max={95}
                                            value={tier.discountPercent}
                                            onChange={(e) =>
                                                updateTier(
                                                    idx,
                                                    "discountPercent",
                                                    Math.min(95, Math.max(0, Number(e.target.value || 0)))
                                                )
                                            }
                                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                                        />
                                    </div>
                                    <div className="flex justify-end">
                                        <button
                                            type="button"
                                            disabled={config.tiers.length <= 1}
                                            onClick={() => removeTier(idx)}
                                            className="p-2.5 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Category & Product Overrides + Opt-Outs */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Category Rules */}
                        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                            <h2 className="text-lg font-black text-slate-900 dark:text-white">Per-Category Rules</h2>
                            <div className="flex gap-2">
                                <select
                                    value={selectedCategoryRule}
                                    onChange={(e) => setSelectedCategoryRule(e.target.value)}
                                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-900"
                                >
                                    {categories.map((cat) => (
                                        <option key={cat} value={cat}>
                                            {cat}
                                        </option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    onClick={addCategoryOverride}
                                    className="rounded-xl bg-slate-900 text-white px-4 py-2 text-xs font-black uppercase tracking-wider"
                                >
                                    Add Rule
                                </button>
                            </div>
                            {Object.entries(config.categoryRules).map(([cat, tiers]) => (
                                <div key={cat} className="rounded-2xl border border-slate-200 p-4 space-y-2">
                                    <div className="flex items-center justify-between">
                                        <span className="text-sm font-black text-slate-900">{cat}</span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const copy = { ...config.categoryRules };
                                                delete copy[cat];
                                                setConfig({ ...config, categoryRules: copy });
                                            }}
                                            className="text-xs font-bold text-rose-600 hover:underline"
                                        >
                                            Remove
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                        {tiers.map((t, i) => (
                                            <div key={t.id} className="text-xs">
                                                <span className="font-bold text-slate-500 block">{t.label} ({t.minQty}+)</span>
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={95}
                                                    value={t.discountPercent}
                                                    onChange={(e) => {
                                                        const next = tiers.map((row, idx) =>
                                                            idx === i ? { ...row, discountPercent: Number(e.target.value || 0) } : row
                                                        );
                                                        setConfig({
                                                            ...config,
                                                            categoryRules: { ...config.categoryRules, [cat]: next },
                                                        });
                                                    }}
                                                    className="w-full mt-1 rounded-lg border border-slate-200 px-2 py-1 font-bold text-slate-900"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Product Overrides & Opt-Outs */}
                        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                            <h2 className="text-lg font-black text-slate-900 dark:text-white">Per-Product Overrides &amp; Opt-Out</h2>
                            <div className="flex flex-wrap gap-2">
                                <select
                                    value={selectedProductId}
                                    onChange={(e) => setSelectedProductId(e.target.value)}
                                    className="flex-1 min-w-[200px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-bold text-slate-900"
                                >
                                    {products.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.name} ({p.id})
                                        </option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    onClick={addProductOverride}
                                    className="rounded-xl bg-slate-900 text-white px-3 py-2 text-xs font-black uppercase tracking-wider"
                                >
                                    Custom Tiers
                                </button>
                                <button
                                    type="button"
                                    onClick={() => selectedProductId && toggleProductExclusion(selectedProductId)}
                                    className="rounded-xl border border-amber-300 bg-amber-50 text-amber-900 px-3 py-2 text-xs font-black uppercase tracking-wider"
                                >
                                    Toggle Opt-Out
                                </button>
                            </div>

                            {config.excludedProductIds.length > 0 && (
                                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 space-y-2">
                                    <p className="text-xs font-black uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                                        <ShieldAlert className="w-4 h-4" />
                                        Opted Out of Wholesale
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                        {config.excludedProductIds.map((pid) => {
                                            const prod = products.find((p) => p.id === pid);
                                            return (
                                                <button
                                                    type="button"
                                                    key={pid}
                                                    onClick={() => toggleProductExclusion(pid)}
                                                    className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-amber-300 px-2.5 py-1 text-xs font-bold text-amber-950"
                                                >
                                                    {prod?.name || pid} ×
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {Object.entries(config.productOverrides).map(([pid, tiers]) => {
                                const prod = products.find((p) => p.id === pid);
                                return (
                                    <div key={pid} className="rounded-2xl border border-slate-200 p-4 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="text-sm font-black text-slate-900">{prod?.name || pid}</span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const copy = { ...config.productOverrides };
                                                    delete copy[pid];
                                                    setConfig({ ...config, productOverrides: copy });
                                                }}
                                                className="text-xs font-bold text-rose-600 hover:underline"
                                            >
                                                Remove
                                            </button>
                                        </div>
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                            {tiers.map((t, i) => (
                                                <div key={t.id} className="text-xs">
                                                    <span className="font-bold text-slate-500 block">{t.label} ({t.minQty}+)</span>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        max={95}
                                                        value={t.discountPercent}
                                                        onChange={(e) => {
                                                            const next = tiers.map((row, idx) =>
                                                                idx === i ? { ...row, discountPercent: Number(e.target.value || 0) } : row
                                                            );
                                                            setConfig({
                                                                ...config,
                                                                productOverrides: { ...config.productOverrides, [pid]: next },
                                                            });
                                                        }}
                                                        className="w-full mt-1 rounded-lg border border-slate-200 px-2 py-1 font-bold text-slate-900"
                                                    />
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            ) : (
                /* Inquiries View */
                <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                    <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                        <MessageSquare className="w-5 h-5 text-primary" />
                        Wholesale Quote Inquiries
                    </h2>

                    {inquiries.length === 0 ? (
                        <div className="py-12 text-center text-slate-500 text-sm font-medium">
                            No wholesale inquiries submitted yet.
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {inquiries.map((inq) => (
                                <div
                                    key={inq.id}
                                    className="rounded-2xl border border-slate-200 dark:border-slate-700 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                                >
                                    <div className="space-y-1.5">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-base font-black text-slate-900 dark:text-white">
                                                {inq.company}
                                            </span>
                                            <span className="text-xs font-bold text-slate-500">
                                                ({inq.name})
                                            </span>
                                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-600">
                                                {inq.estimated_quantity || "Unspecified volume"}
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600">
                                            <a href={`mailto:${inq.email}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                                                <Mail className="w-3.5 h-3.5" />
                                                {inq.email}
                                            </a>
                                            {inq.phone && (
                                                <span className="inline-flex items-center gap-1">
                                                    <Phone className="w-3.5 h-3.5" />
                                                    {inq.phone}
                                                </span>
                                            )}
                                            <span>{new Date(inq.created_at).toLocaleString()}</span>
                                        </div>
                                        {inq.product_interest && (
                                            <p className="text-xs font-bold text-slate-700">
                                                Interest: {inq.product_interest}
                                            </p>
                                        )}
                                        {inq.message && (
                                            <p className="text-sm text-slate-600 bg-slate-50 rounded-xl p-3 mt-1">
                                                {inq.message}
                                            </p>
                                        )}
                                    </div>

                                    <div className="shrink-0">
                                        <label htmlFor={`status-${inq.id}`} className="sr-only">
                                            Status for {inq.company}
                                        </label>
                                        <select
                                            id={`status-${inq.id}`}
                                            value={inq.status}
                                            onChange={(e) =>
                                                updateInquiryStatus(
                                                    inq.id,
                                                    e.target.value as WholesaleInquiryRecord["status"]
                                                )
                                            }
                                            className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-slate-800"
                                        >
                                            <option value="new">New</option>
                                            <option value="reviewed">Reviewed</option>
                                            <option value="quoted">Quoted</option>
                                            <option value="closed">Closed</option>
                                        </select>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
