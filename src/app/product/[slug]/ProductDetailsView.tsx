"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Product } from "@/data/products";
import { researchPosts } from "@/data/researchPosts";
import { useCart } from "@/store/useCart";
import { useSettings } from "@/store/useSettings";
import { useRecentlyViewed } from "@/store/useRecentlyViewed";
import { trackBulkTierReached } from "@/lib/analytics";
import {
    formatMoney,
    fromCents,
    getLineTotal,
    getNextTier,
    getTiers,
    getWholesaleConfig,
    toCents,
} from "@/lib/wholesale";
import {
    ShoppingCart, Truck, ShieldCheck, RotateCcw, ChevronLeft, ChevronDown,
    Minus, Plus, Star, ChevronRight, Zap, Heart, Share2,
    CheckCircle2, Info, Package, Beaker, Layers, Lock, ArrowRight, Loader2
} from "lucide-react";
import Link from "next/link";
import ProductCard from "@/components/ProductCard";
import RecentlyViewedSection from "@/components/RecentlyViewedSection";
import HPLCGraph from "@/components/HPLCGraph";
import ReviewList from "@/components/ReviewList";
import ReviewForm from "@/components/ReviewForm";
import AnswerCapsule from "@/components/AnswerCapsule";
import { CRYPTO_DISCOUNT_NOTICE } from "@/config/payments";
import ProductFaq from "@/components/ProductFaq";
import { getProductSeo } from "@/lib/product-seo";
import { getExpandedProductBody } from "@/lib/product-body-copy";
import {
    findMatchingVariation,
    variationPrice,
    getSellableOptions,
    variableProductPriceFallback,
} from "@/lib/variation-matching";
import { isProductId, productPath } from "@/lib/product-slug";
import ContactChannelIcons from "@/components/contact/ContactChannelIcons";
import { useContactContext } from "@/store/useContactContext";
import toast, { Toaster } from 'react-hot-toast';
import { motion, AnimatePresence } from "framer-motion";

interface Props {
    slug: string;
    initialProduct?: Product | null;
}

export default function ProductDetailsView({ slug, initialProduct = null }: Props) {
    const router = useRouter();
    const [product, setProduct] = useState<Product | null>(initialProduct);
    const [isLoading, setIsLoading] = useState(!initialProduct);
    const [allProducts, setAllProducts] = useState<Product[]>([]);

    const addItem = useCart((state) => state.addItem);
    const setIsCartOpen = useCart((state) => state.setIsCartOpen);
    const settings = useSettings((state) => state.settings);
    const currency = settings?.general?.currency || "USD";
    const wholesaleConfig = getWholesaleConfig(settings);
    const addRecentlyViewed = useRecentlyViewed((state) => state.addItem);
    const [quantity, setQuantity] = useState(1);
    const [frequency, setFrequency] = useState<'one-time' | '30-days' | '60-days'>('one-time');
    const [reviews, setReviews] = useState<any[]>([]);
    const [loadingReviews, setLoadingReviews] = useState(true);
    const lastTrackedTierRef = React.useRef<string | null>(null);

    const fetchReviews = async () => {
        if (!product) return;
        setLoadingReviews(true);
        try {
            const res = await fetch(`/api/reviews?productId=${product.id}`);
            if (res.ok) {
                const data = await res.json();
                setReviews(data);
            }
        } catch (error) {
            console.error("Failed to fetch reviews:", error);
        } finally {
            setLoadingReviews(false);
        }
    };

    useEffect(() => {
        if (product) {
            fetchReviews();
        }
    }, [product]);
    const [selectedImage, setSelectedImage] = useState("");

    const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});

    useEffect(() => {
        const applyProduct = (found: Product) => {
            setProduct(found);
            setSelectedImage(found.image || "");
            addRecentlyViewed(found);

            if (found.slug && isProductId(slug)) {
                router.replace(productPath(found));
            }

            const defaultOptions: Record<string, string> = {};
            found.variables?.forEach((v) => {
                const sellable = getSellableOptions(found, v.name);
                if (sellable.length > 0) {
                    defaultOptions[v.name] = sellable[0];
                }
            });
            setSelectedOptions(defaultOptions);
        };

        const fetchProduct = async () => {
            try {
                const singleRes = await fetch(`/api/products/${encodeURIComponent(slug)}`);
                if (singleRes.ok) {
                    const found = await singleRes.json();
                    if (found?.id) {
                        applyProduct(found);
                        const listRes = await fetch("/api/products");
                        if (listRes.ok) {
                            const data = await listRes.json();
                            if (Array.isArray(data)) setAllProducts(data);
                        }
                        return;
                    }
                }

                const response = await fetch("/api/products");
                if (response.ok) {
                    const data = await response.json();
                    if (Array.isArray(data)) {
                        setAllProducts(data);
                        const found = data.find(
                            (p: Product) => p.id === slug || p.slug === slug
                        );
                        if (found) applyProduct(found);
                    }
                }
            } catch (error) {
                console.error("Error fetching product:", error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchProduct();
    }, [slug, addRecentlyViewed, router]);

    const selectedVariation = React.useMemo(() => {
        if (!product) return null;
        return findMatchingVariation(product, selectedOptions);
    }, [product, selectedOptions]);

    const serializedVariant = React.useMemo(() => {
        if (selectedVariation?.id) return String(selectedVariation.id);
        const entries = Object.entries(selectedOptions).filter(([, v]) => Boolean(v));
        if (entries.length === 0) return undefined;
        return entries.map(([k, v]) => `${k}: ${v}`).join(" | ");
    }, [selectedVariation, selectedOptions]);

    // Publish live product/variant/qty context so the left FloatingContactDock stays in sync
    useEffect(() => {
        if (!product) return;
        const setActiveProduct = useContactContext.getState().setActiveProduct;
        setActiveProduct({
            productId: product.slug || product.id,
            productName: product.name,
            category: product.category,
            variant: serializedVariant,
            qty: quantity,
        });
        return () => {
            useContactContext.getState().setActiveProduct(null);
        };
    }, [product, serializedVariant, quantity]);

    const handleAddToCart = () => {
        if (!product || isStockBlocked) return;

        addItem({
            id: product.id,
            name: product.name,
            price: effectiveUnitBasePrice,
            image: selectedImage || product.image,
            category: product.category,
            originalPrice,
            isSale: product.isSale,
            stockStatus: product.stockStatus,
            selectedOptions: Object.keys(selectedOptions).length > 0 ? selectedOptions : undefined,
            frequency: frequency
        }, quantity);

        toast.success(`${product.name} added to cart`);
        setIsCartOpen(true);
    };

    const handleBuyNow = () => {
        if (!product || isStockBlocked) return;

        addItem({
            id: product.id,
            name: product.name,
            price: effectiveUnitBasePrice,
            image: selectedImage || product.image,
            category: product.category,
            originalPrice,
            isSale: product.isSale,
            stockStatus: product.stockStatus,
            selectedOptions: Object.keys(selectedOptions).length > 0 ? selectedOptions : undefined,
            frequency: frequency
        }, quantity);

        router.push('/checkout');
    };

    const displayImages = React.useMemo(() => {
        if (!product) return [];
        return [product.image, ...(product.gallery || [])].filter((val, i, arr) => val && arr.indexOf(val) === i);
    }, [product]);

    const priceFallback = React.useMemo(
        () => (product ? variableProductPriceFallback(product) : 0),
        [product]
    );

    const displayPrice = React.useMemo(() => {
        if (!product) return 0;
        return variationPrice(selectedVariation, priceFallback);
    }, [selectedVariation, product, priceFallback]);

    const originalPrice = React.useMemo(() => {
        if (!product) return undefined;
        return selectedVariation?.originalPrice ?? product.originalPrice;
    }, [selectedVariation, product]);

    const effectiveUnitBasePrice = React.useMemo(() => {
        return frequency === 'one-time'
            ? displayPrice
            : fromCents(Math.round((toCents(displayPrice) * 85) / 100));
    }, [displayPrice, frequency]);

    const wholesaleTiers = React.useMemo(() => {
        if (!product) return [];
        return getTiers(product, wholesaleConfig);
    }, [product, wholesaleConfig]);

    const linePricing = React.useMemo(() => {
        if (!product) return null;
        return getLineTotal(product, quantity, wholesaleConfig, {
            variantPrice: effectiveUnitBasePrice,
            originalPrice,
        });
    }, [product, quantity, wholesaleConfig, effectiveUnitBasePrice, originalPrice]);

    const nextTier = React.useMemo(() => {
        if (!product) return null;
        return getNextTier(product, quantity, wholesaleConfig, {
            variantPrice: effectiveUnitBasePrice,
            originalPrice,
        });
    }, [product, quantity, wholesaleConfig, effectiveUnitBasePrice, originalPrice]);

    const isStockBlocked = Boolean(
        linePricing?.exceedsStock ||
        selectedVariation?.stockStatus === 'Out of Stock' ||
        product?.stockStatus === 'Out of Stock' ||
        product?.stockStatus === 'Coming Soon'
    );

    useEffect(() => {
        if (!product || !linePricing?.tier || linePricing.discountPercent <= 0) return;
        const key = `${product.id}:${linePricing.tier.id}`;
        if (lastTrackedTierRef.current !== key) {
            lastTrackedTierRef.current = key;
            trackBulkTierReached(
                product.id,
                product.name,
                linePricing.tier.label,
                linePricing.discountPercent,
                quantity
            );
        }
    }, [product, linePricing, quantity]);

    const relatedProducts = React.useMemo(() => {
        if (!product) return [];
        return allProducts
            .filter(p => (p.category === product.category && p.id !== product.id) || p.category.includes("Peptide"))
            .slice(0, 4);
    }, [allProducts, product]);

    const relatedResearch = React.useMemo(() => {
        if (!product) return [];
        return researchPosts
            .filter(p =>
                p.category.toLowerCase().includes(product.category.toLowerCase()) ||
                p.title.toLowerCase().includes(product.name.toLowerCase().split(' ')[0]) ||
                product.description.toLowerCase().includes(p.title.toLowerCase().split(' ')[0])
            )
            .slice(0, 2);
    }, [product]);

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
                <Loader2 className="w-10 h-10 text-primary animate-spin mb-4" />
                <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">Loading Product Details...</p>
            </div>
        );
    }

    const productSeo = product ? getProductSeo(product.id) : undefined;
    const expandedBodyHtml = product ? getExpandedProductBody(product) : "";

    if (!product) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
                <h2 className="text-2xl font-bold text-slate-900 mb-4">Product Not Found</h2>
                <p className="text-slate-600 mb-8">The product you are looking for does not exist or has been removed.</p>
                <Link href="/shop" className="bg-primary text-white px-8 py-3 rounded-lg font-medium hover:bg-primary/90 transition-colors">
                    Back to Shop
                </Link>
            </div>
        );
    }

    return (
        <div className="bg-white min-h-screen pb-20 transition-colors">
            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">

                {/* Breadcrumbs */}
                <nav className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400 mb-8 overflow-x-auto whitespace-nowrap scrollbar-hide">
                    <Link href="/" className="hover:text-primary transition-colors">Home</Link>
                    <ChevronRight className="w-3 h-3 shrink-0" />
                    <Link href="/shop" className="hover:text-primary transition-colors">Shop</Link>
                    <ChevronRight className="w-3 h-3 shrink-0" />
                    <span className="text-slate-900 truncate max-w-[150px]">{product.name}</span>
                </nav>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20">
                    {/* Sticky Image Section */}
                    <div className="h-fit min-w-0 space-y-6 lg:sticky lg:top-24 lg:z-10 lg:self-start">
                        <div className="group relative aspect-square overflow-hidden rounded-4xl border border-slate-200 bg-white">
                            <motion.img
                                key={selectedImage}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ duration: 0.3 }}
                                src={selectedImage || "/placeholder-product.png"}
                                alt={product.name}
                                className="w-full h-full object-contain p-8 md:p-12"
                            />
                            <div className="absolute top-6 right-6 flex flex-col gap-3 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button className="rounded-2xl bg-white p-3 text-slate-700 shadow-md ring-1 ring-slate-200 transition-transform hover:scale-110">
                                    <Heart className="w-5 h-5" />
                                </button>
                                <button className="rounded-2xl bg-white p-3 text-slate-700 shadow-md ring-1 ring-slate-200 transition-transform hover:scale-110">
                                    <Share2 className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        {displayImages.length > 1 && (
                            <div className="grid grid-cols-4 sm:grid-cols-5 gap-4">
                                {displayImages.map((imgUrl, i) => (
                                    <motion.div
                                        key={i}
                                        whileHover={{ scale: 1.05 }}
                                        whileTap={{ scale: 0.95 }}
                                        className={`aspect-square rounded-2xl overflow-hidden bg-white dark:bg-slate-900 border-2 cursor-pointer transition-all ${selectedImage === imgUrl ? 'border-primary shadow-lg shadow-primary/20 ring-2 ring-primary/10' : 'border-slate-100 dark:border-slate-800 opacity-60 hover:opacity-100'}`}
                                        onClick={() => setSelectedImage(imgUrl)}
                                    >
                                        <img src={imgUrl} alt={`${product.name} view ${i + 1}`} className="w-full h-full object-contain p-2" />
                                    </motion.div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Details Section */}
                    <div className="flex min-w-0 flex-col">
                        <div className="mb-10 min-w-0">
                            <div className="flex items-center gap-3 mb-4">
                                <span className="inline-block px-4 py-1.5 rounded-full bg-primary/10 text-primary text-[10px] font-black uppercase tracking-widest">
                                    {product.category}
                                </span>
                                <div className="flex items-center gap-1.5 px-3 py-1.5 border border-primary/10 bg-primary/5 text-primary dark:text-blue-400 rounded-full">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span className="text-[10px] font-black uppercase tracking-widest">Verified Quality</span>
                                </div>
                                {product.coa?.purityPercentage && (
                                    <div className="flex items-center gap-1.5 px-3 py-1.5 border border-emerald-500/10 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 rounded-full">
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                        <span className="text-[10px] font-black uppercase tracking-widest">{product.coa.purityPercentage}% Purity Tested</span>
                                    </div>
                                )}
                            </div>

                            <h1 className="mb-6 w-full max-w-full break-words text-3xl font-black leading-tight tracking-tight text-slate-950 sm:text-4xl">
                                {product.name}
                            </h1>

                            <AnswerCapsule className="mb-8">
                                {productSeo?.answerCapsule ??
                                    `${product.name} is supplied as a research-grade compound for laboratory investigation, with batch documentation where available. It is for research use only and is not for human or veterinary administration.`}
                            </AnswerCapsule>

                            <div className="flex flex-wrap items-center gap-6 mb-8 py-6 border-y border-slate-100 dark:border-slate-800">
                                <div className="flex items-center gap-3">
                                    <div className="flex items-center text-amber-500">
                                        {[1, 2, 3, 4, 5].map((i) => (
                                            <Star 
                                                key={i} 
                                                className={`w-4 h-4 ${i <= (product.rating || 5) ? 'fill-current' : 'text-slate-200'}`} 
                                            />
                                        ))}
                                    </div>
                                    <span className="text-xs text-slate-900 font-black uppercase tracking-widest">
                                        {product.rating || "5.00"} ({product.reviewCount || 0} Reviews)
                                    </span>
                                </div>
                                <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block"></div>
                                <div className="flex items-center gap-2">
                                    <span className={`w-2 h-2 rounded-full animate-pulse ${
                                        product.stockStatus === 'In Stock' ? 'bg-emerald-500' : 
                                        product.stockStatus === 'Low Stock' ? 'bg-amber-500' : 'bg-rose-500'
                                    }`}></span>
                                    <span className={`text-xs font-bold uppercase tracking-widest ${
                                        product.stockStatus === 'In Stock' ? 'text-emerald-600' : 
                                        product.stockStatus === 'Low Stock' ? 'text-amber-600' : 'text-rose-600'
                                    }`}>
                                        {product.stockStatus || 'In Stock'}
                                    </span>
                                </div>
                                <div className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block"></div>
                                <div className="flex items-center gap-2">
                                    <Truck className="w-4 h-4 text-slate-400" />
                                    <span className="text-xs text-slate-500 font-bold uppercase tracking-widest">Ships worldwide</span>
                                </div>
                            </div>

                            <div className="flex flex-col gap-2 mb-10 text-left">
                                <div className="flex flex-wrap items-baseline gap-4">
                                    <span className="text-4xl sm:text-4xl font-black text-primary tracking-tighter">
                                        {linePricing ? formatMoney(linePricing.unitPriceCents, currency) : `$${displayPrice.toFixed(2)}`}
                                    </span>
                                    {(linePricing && linePricing.savingsPerUnitCents > 0) && (
                                        <span className="text-xl text-slate-400 line-through font-bold">
                                            {formatMoney(linePricing.baseUnitPriceCents, currency)}
                                        </span>
                                    )}
                                    {!linePricing?.savingsPerUnitCents && (selectedVariation?.originalPrice ?? product.originalPrice) && (
                                        <span className="text-2xl sm:text-2xl text-slate-300 line-through font-bold">${(selectedVariation?.originalPrice ?? product.originalPrice)?.toFixed(2)}</span>
                                    )}
                                    {linePricing?.tier && linePricing.discountPercent > 0 && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-black uppercase tracking-wider text-emerald-700">
                                            {linePricing.tier.label} · Save {linePricing.discountPercent}%
                                        </span>
                                    )}
                                </div>
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">Sales Tax included at checkout</p>
                            </div>

                            {/* Sub-description hint */}
                            <p className="text-slate-500 dark:text-slate-400 font-medium leading-relaxed mb-8 flex items-center gap-2">
                                <Info className="w-4 h-4 text-primary shrink-0" />
                                <span className="text-xs uppercase tracking-widest font-black">Laboratory Research Chemical • Scroll down for full specifications</span>
                            </p>

                            {product.coa && (
                                <div className="mb-8 flex items-center gap-4 p-5 bg-emerald-500/5 dark:bg-emerald-500/10 border border-emerald-500/10 dark:border-emerald-500/20 rounded-3xl animate-in fade-in slide-in-from-left-4 duration-500">
                                    <div className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-500/10 flex items-center justify-center text-emerald-600">
                                        <Beaker className="w-6 h-6" />
                                    </div>
                                    <div className="flex-1">
                                        <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-900 mb-1">HPLC Laboratory Report Available</h4>
                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter">
                                            Verified by {product.coa.labName} 
                                            {product.coa.batchNumber ? ` • Batch #${product.coa.batchNumber}` : ''}
                                            {product.coa.testDate ? ` • Tested ${new Date(product.coa.testDate).toLocaleDateString()}` : ''}
                                        </p>
                                    </div>
                                    <a 
                                        href={product.coa.reportUrl} 
                                        target="_blank" 
                                        rel="noopener noreferrer"
                                        className="h-10 px-5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10px] font-black uppercase tracking-widest rounded-xl flex items-center justify-center hover:scale-105 transition-transform shadow-lg"
                                    >
                                        View PDF
                                    </a>
                                </div>
                            )}
                        </div>

                        {/* Selection Controls */}
                        <div className="mb-12 space-y-8 rounded-[2.5rem] border border-slate-200 bg-white p-8">
                            {product.variables && product.variables.length > 0 && (
                                <div className="flex flex-col gap-6">
                                    {product.variables
                                        .filter((variable) => !variable.name.toLowerCase().includes('dutify'))
                                        .map((variable) => {
                                            const sellableOptions = getSellableOptions(product, variable.name);
                                            if (sellableOptions.length <= 1) return null;
                                            return (
                                        <div key={variable.name} className="flex flex-col gap-3">
                                            <label
                                                htmlFor={`variation-${variable.name}`}
                                                className="text-[10px] font-black text-slate-900 uppercase tracking-widest flex items-center gap-2 px-1"
                                            >
                                                <Layers className="w-3.5 h-3.5 text-primary" />
                                                {variable.name}
                                            </label>
                                            <div className="relative w-full">
                                                <select
                                                    id={`variation-${variable.name}`}
                                                    value={selectedOptions[variable.name] ?? sellableOptions[0] ?? ""}
                                                    onChange={(e) =>
                                                        setSelectedOptions((prev) => ({
                                                            ...prev,
                                                            [variable.name]: e.target.value,
                                                        }))
                                                    }
                                                    className="w-full h-14 appearance-none rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-4 pr-12 text-xs font-black uppercase tracking-widest text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary cursor-pointer transition-all"
                                                >
                                                    {sellableOptions.map((opt) => {
                                                        const optVariation = findMatchingVariation(product, {
                                                            [variable.name]: opt,
                                                        });
                                                        const optPrice = variationPrice(
                                                            optVariation,
                                                            priceFallback
                                                        );
                                                        return (
                                                            <option key={opt} value={opt}>
                                                                {opt} — ${optPrice.toFixed(2)}
                                                            </option>
                                                        );
                                                    })}
                                                </select>
                                                <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
                                            </div>
                                        </div>
                                    );
                                        })}
                                </div>
                            )}

                                <div className="flex flex-col gap-4">
                                    <label htmlFor="pdp-quantity-input" className="text-[10px] font-black text-slate-900 uppercase tracking-widest px-1">Quantity</label>
                                    <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
                                        <div className="flex items-center border border-slate-200 rounded-3xl h-14 bg-white w-full sm:w-fit">
                                            <button
                                                type="button"
                                                aria-label="Decrease quantity"
                                                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                                                className="w-14 h-full flex items-center justify-center text-slate-500 hover:text-primary transition-colors border-r border-slate-200"
                                            >
                                                <Minus className="w-4 h-4" />
                                            </button>
                                            <input
                                                id="pdp-quantity-input"
                                                type="number"
                                                min={1}
                                                step={1}
                                                value={quantity}
                                                onChange={(e) => {
                                                    const parsed = parseInt(e.target.value, 10);
                                                    setQuantity(Number.isFinite(parsed) && parsed >= 1 ? parsed : 1);
                                                }}
                                                className="w-20 text-center font-black text-lg text-slate-900 bg-transparent outline-none"
                                            />
                                            <button
                                                type="button"
                                                aria-label="Increase quantity"
                                                onClick={() => setQuantity(quantity + 1)}
                                                className="w-14 h-full flex items-center justify-center text-slate-500 hover:text-primary transition-colors border-l border-slate-200"
                                            >
                                                <Plus className="w-4 h-4" />
                                            </button>
                                        </div>

                                        {/* Live Wholesale Summary & Next-Tier Nudge */}
                                        <div aria-live="polite" className="flex flex-col gap-1.5">
                                            {linePricing && (
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="text-sm font-black text-slate-900">
                                                        Line Total: {formatMoney(linePricing.lineTotalCents, currency)}
                                                    </span>
                                                    {linePricing.savingsCents > 0 && (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-200 text-xs font-black">
                                                            <Zap className="w-3.5 h-3.5 fill-emerald-600" />
                                                            Save {formatMoney(linePricing.savingsCents, currency)} ({linePricing.discountPercent}% off)
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                            {nextTier && (
                                                <p className="text-xs font-bold text-primary">
                                                    Add {nextTier.unitsNeeded} more to unlock {nextTier.discountPercent}% off ({formatMoney(nextTier.nextUnitPriceCents, currency)}/unit)
                                                </p>
                                            )}
                                            {isStockBlocked && (
                                                <p className="text-xs font-bold text-rose-600">
                                                    {linePricing?.stockMessage || "Currently unavailable for ordering."}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Wholesale Volume Tier Table */}
                                {wholesaleTiers.length > 0 && (
                                    <div className="bg-slate-50/70 rounded-3xl border border-slate-200 p-5 space-y-4">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <Layers className="w-4 h-4 text-primary" />
                                                <h4 className="text-[11px] font-black uppercase tracking-widest text-slate-900">
                                                    Volume Tier Pricing
                                                </h4>
                                            </div>
                                            <Link
                                                href="/wholesale#custom-quote"
                                                className="text-xs font-bold text-primary hover:underline"
                                            >
                                                Request custom quote for 500+ units
                                            </Link>
                                        </div>

                                        {/* Desktop Table */}
                                        <div className="hidden sm:block overflow-hidden rounded-2xl border border-slate-200 bg-white">
                                            <table className="w-full text-left border-collapse">
                                                <thead>
                                                    <tr className="border-b border-slate-100 bg-slate-50 text-[10px] font-black uppercase tracking-widest text-slate-500">
                                                        <th scope="col" className="px-4 py-3">Tier</th>
                                                        <th scope="col" className="px-4 py-3">Quantity</th>
                                                        <th scope="col" className="px-4 py-3">Unit Price</th>
                                                        <th scope="col" className="px-4 py-3 text-right">Savings</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 text-sm">
                                                    {wholesaleTiers.map((tier) => {
                                                        const isActive = linePricing?.tier?.id === tier.id;
                                                        const tierPricing = getLineTotal(product, tier.minQty, wholesaleConfig, {
                                                            variantPrice: effectiveUnitBasePrice,
                                                            originalPrice,
                                                        });
                                                        const rangeLabel = tier.maxQty
                                                            ? `${tier.minQty}–${tier.maxQty} units`
                                                            : `${tier.minQty}+ units`;
                                                        return (
                                                            <tr
                                                                key={tier.id}
                                                                onClick={() => setQuantity(tier.minQty)}
                                                                className={`cursor-pointer transition-colors ${
                                                                    isActive
                                                                        ? "bg-primary/5 font-bold"
                                                                        : "hover:bg-slate-50"
                                                                }`}
                                                            >
                                                                <td className="px-4 py-3 text-slate-900 font-bold">
                                                                    {tier.label}
                                                                    {isActive && (
                                                                        <span className="ml-2 inline-block rounded bg-primary px-1.5 py-0.5 text-[9px] font-black uppercase text-white">
                                                                            Active
                                                                        </span>
                                                                    )}
                                                                </td>
                                                                <td className="px-4 py-3 text-slate-600">{rangeLabel}</td>
                                                                <td className="px-4 py-3 font-black text-slate-900">
                                                                    {formatMoney(tierPricing.unitPriceCents, currency)}
                                                                </td>
                                                                <td className="px-4 py-3 text-right font-black text-emerald-700">
                                                                    {tier.discountPercent > 0 ? `${tier.discountPercent}% OFF` : "Standard"}
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* Mobile Stacked Tier Cards */}
                                        <div className="grid grid-cols-2 gap-2.5 sm:hidden">
                                            {wholesaleTiers.map((tier) => {
                                                const isActive = linePricing?.tier?.id === tier.id;
                                                const tierPricing = getLineTotal(product, tier.minQty, wholesaleConfig, {
                                                    variantPrice: effectiveUnitBasePrice,
                                                    originalPrice,
                                                });
                                                const rangeLabel = tier.maxQty
                                                    ? `${tier.minQty}–${tier.maxQty} units`
                                                    : `${tier.minQty}+ units`;
                                                return (
                                                    <button
                                                        type="button"
                                                        key={tier.id}
                                                        onClick={() => setQuantity(tier.minQty)}
                                                        className={`p-3.5 rounded-2xl border text-left transition-all min-h-[44px] ${
                                                            isActive
                                                                ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                                                                : "border-slate-200 bg-white"
                                                        }`}
                                                    >
                                                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                                                            {tier.label}
                                                        </p>
                                                        <p className="text-xs font-bold text-slate-700 mt-0.5">{rangeLabel}</p>
                                                        <p className="text-sm font-black text-slate-900 mt-1">
                                                            {formatMoney(tierPricing.unitPriceCents, currency)}
                                                        </p>
                                                        <p className="text-[10px] font-black text-emerald-700 uppercase mt-0.5">
                                                            {tier.discountPercent > 0 ? `${tier.discountPercent}% off` : "Standard"}
                                                        </p>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                    {/* Subscribe & Save Option */}
                    <div className="space-y-3 mb-8">
                        <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2">Purchase Options</h3>
                        
                        <button 
                            onClick={() => setFrequency('one-time')}
                            className={`w-full p-4 rounded-2xl border-2 transition-all flex items-center justify-between group ${frequency === 'one-time' ? 'border-primary bg-primary/5' : 'border-slate-100 hover:border-slate-200'}`}
                        >
                            <div className="flex items-center gap-3">
                                <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${frequency === 'one-time' ? 'border-primary' : 'border-slate-300'}`}>
                                    {frequency === 'one-time' && <div className="w-2.5 h-2.5 bg-primary rounded-full" />}
                                </div>
                                <div className="text-left">
                                    <p className="text-sm font-black text-slate-900 uppercase">One-time purchase</p>
                                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-tight">Standard laboratory delivery</p>
                                </div>
                            </div>
                            <span className="text-sm font-black text-slate-900">${(displayPrice).toFixed(2)}</span>
                        </button>

                        <button 
                            onClick={() => setFrequency('30-days')}
                            className={`w-full p-4 rounded-2xl border-2 transition-all flex items-center justify-between group ${frequency !== 'one-time' ? 'border-primary bg-primary/5' : 'border-slate-100 hover:border-slate-200'}`}
                        >
                            <div className="flex items-center gap-3">
                                <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${frequency !== 'one-time' ? 'border-primary' : 'border-slate-300'}`}>
                                    {frequency !== 'one-time' && <div className="w-2.5 h-2.5 bg-primary rounded-full" />}
                                </div>
                                <div className="text-left">
                                    <div className="flex items-center gap-2">
                                        <p className="text-sm font-black text-slate-900 uppercase">Subscribe & Save</p>
                                        <span className="bg-emerald-500 text-[8px] font-black text-white px-2 py-0.5 rounded-full uppercase tracking-widest shadow-lg shadow-emerald-500/20">Save 15%</span>
                                    </div>
                                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-tight">Recurring research supply • Cancel anytime</p>
                                </div>
                            </div>
                            <span className="text-sm font-black text-slate-900">${(displayPrice * 0.85).toFixed(2)}</span>
                        </button>

                        {frequency !== 'one-time' && (
                            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between animate-in fade-in slide-in-from-top-1 duration-300">
                                <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Frequency</span>
                                <select 
                                    value={frequency} 
                                    onChange={(e) => setFrequency(e.target.value as any)}
                                    className="bg-transparent text-xs font-black uppercase text-primary outline-none cursor-pointer"
                                >
                                    <option value="30-days">Every 30 Days</option>
                                    <option value="60-days">Every 60 Days</option>
                                </select>
                            </div>
                        )}
                    </div>

                    <p className="mb-6 text-sm font-semibold text-emerald-800">{CRYPTO_DISCOUNT_NOTICE}</p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <button
                                    type="button"
                                    disabled={isStockBlocked}
                                    onClick={handleAddToCart}
                                    className="h-16 rounded-3xl bg-white dark:bg-slate-800 text-slate-900 dark:text-white border-2 border-slate-900 dark:border-slate-700 font-black flex items-center justify-center gap-3 hover:bg-slate-900 dark:hover:bg-white hover:text-white dark:hover:text-slate-900 transition-all active:scale-[0.98] uppercase tracking-widest text-[10px] disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <ShoppingCart className="w-4 h-4" />
                                    {isStockBlocked ? (product.stockStatus || "Unavailable") : "Add to Cart"}
                                </button>
                                <button
                                    type="button"
                                    disabled={isStockBlocked}
                                    onClick={handleBuyNow}
                                    className="h-16 rounded-3xl bg-primary text-white font-black flex items-center justify-center gap-3 hover:bg-sky-500 transition-all active:scale-[0.98] shadow-xl shadow-primary/20 uppercase tracking-widest text-[10px] disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    <Zap className="w-4 h-4" />
                                    Buy Now
                                </button>
                            </div>

                            <ContactChannelIcons
                                location="product_page"
                                variant="pdp"
                                caption="Ask about this product"
                                productId={product.id}
                                productName={product.name}
                                category={product.category}
                                pageType="product"
                                params={{
                                    ctx: "product",
                                    productId: product.slug || product.id,
                                    variant: serializedVariant,
                                    qty: quantity,
                                }}
                            />
                        </div>

                        {/* Trust Bar Premium */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-10 border-t border-slate-100 dark:border-slate-800">
                            {[
                                { icon: Truck, text: "Priority Shipping", sub: "Fast & Discreet" },
                                { icon: ShieldCheck, text: "99% Purity", sub: "HPLC Verified" },
                                { icon: RotateCcw, text: "Full Refund", sub: "60-Day Promise" },
                                { icon: Beaker, text: "Lab Synthesis", sub: "GMP Certified" }
                            ].map((badge, idx) => (
                                <div key={idx} className="flex flex-col items-center text-center gap-2">
                                    <div className="w-12 h-12 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 flex items-center justify-center text-primary mb-1">
                                        <badge.icon className="w-5 h-5" />
                                    </div>
                                    <p className="text-[10px] font-black text-slate-900 dark:text-white uppercase leading-tight">{badge.text}</p>
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter">{badge.sub}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Internal Linking: Related Research */}
                {relatedResearch.length > 0 && (
                    <div className="mt-20 lg:mt-32 pt-20 border-t border-slate-100 dark:border-slate-800">
                        <div className="max-w-4xl text-left">
                            <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tighter mb-6 uppercase">Scientific Validation & Research</h2>
                            <p className="text-sm font-bold text-slate-400 uppercase tracking-widest leading-loose mb-10">
                                Explore the data. Our research compounds are backed by peer-reviewed literature and comprehensive scientific analysis.
                            </p>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            {relatedResearch.map((post) => (
                                <Link
                                    key={post.id}
                                    href={`/research/${post.slug}`}
                                    aria-label={`Read research article about ${post.title}`}
                                    className="group flex flex-col gap-6 rounded-4xl border border-slate-200 bg-white p-6 transition-all hover:border-primary/40 hover:shadow-md sm:flex-row"
                                >
                                    <div className="relative h-32 w-full shrink-0 overflow-hidden rounded-2xl border border-slate-100 bg-white sm:w-32">
                                        <img src={post.imageUrl} alt={post.title} className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
                                    </div>
                                    <div className="flex flex-col justify-center text-left">
                                        <span className="text-[10px] font-black uppercase tracking-widest text-primary mb-2 italic">{post.category}</span>
                                        <h3 className="mb-2 line-clamp-2 text-lg font-semibold leading-tight text-slate-950 transition-colors group-hover:text-primary">{post.title}</h3>
                                        <span className="text-xs font-bold text-slate-400 uppercase tracking-tighter flex items-center gap-2">
                                            Read Full Study
                                            <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                                        </span>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </div>
                )}

                {/* Scientific Visualization: HPLC Data */}
                {product.coa?.purityPercentage && (
                    <div className="mt-20 lg:mt-32 pt-20 border-t border-slate-100 dark:border-slate-800">
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
                            <div className="lg:col-span-5 text-left">
                                <h2 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight mb-6 uppercase">Batch Spectral Analysis</h2>
                                <p className="text-sm font-bold text-slate-400 uppercase tracking-widest leading-loose mb-8">
                                    Our commitment to 99%+ purity is verified through High-Performance Liquid Chromatography (HPLC). Each batch is analyzed to ensure zero contaminants and precise concentration.
                                </p>
                                <div className="space-y-4">
                                    {[
                                        { label: "Detected Purity", value: `${product.coa.purityPercentage}%` },
                                        { label: "Batch Variance", value: "< 0.02%" },
                                        { label: "Lab Verification", value: "Verified by HPLC/MS" }
                                    ].map((stat, i) => (
                                        <div key={i} className="flex justify-between items-center py-4 border-b border-slate-100 dark:border-slate-800">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">{stat.label}</span>
                                            <span className="text-xs font-black text-slate-900 dark:text-white uppercase">{stat.value}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <div className="lg:col-span-7">
                                <HPLCGraph purity={product.coa.purityPercentage} substanceName={product.name} />
                            </div>
                        </div>
                    </div>
                )}

                {/* Product Description */}
                <section className="mt-16 border-t border-slate-200 pt-12 text-left lg:mt-24 lg:pt-16">
                    <div className="mb-8 max-w-3xl">
                        <p className="mb-2 text-sm font-semibold text-primary">Product information</p>
                        <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                            About {product.name}
                        </h2>
                    </div>

                    <dl className="mb-10 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        {[
                            { label: "Category", value: product.category },
                            { label: "Form", value: product.form },
                            { label: "Use", value: "Laboratory research only" },
                        ].map((spec) => (
                            <div key={spec.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                                <dt className="text-xs font-medium text-slate-500">{spec.label}</dt>
                                <dd className="mt-1 text-sm font-semibold text-slate-900">{spec.value}</dd>
                            </div>
                        ))}
                    </dl>

                    <div
                        className="product-copy max-w-3xl"
                        dangerouslySetInnerHTML={{ __html: expandedBodyHtml }}
                    />

                    <div className="mt-10 max-w-3xl rounded-xl border border-amber-200 bg-amber-50 px-5 py-4">
                        <h3 className="text-sm font-semibold text-amber-950">Research use only</h3>
                        <p className="mt-1 text-sm leading-relaxed text-amber-900">
                            This material is for laboratory research by qualified professionals. It is not for human consumption, diagnosis, or therapeutic use.
                        </p>
                    </div>

                    {productSeo?.faqs && (
                        <div className="mt-10 max-w-3xl">
                            <ProductFaq faqs={productSeo.faqs} />
                        </div>
                    )}
                </section>

                {/* Related Products */}
                {relatedProducts.length > 0 && (
                    <div className="mt-40 pt-20 border-t border-slate-100 dark:border-slate-800 text-left">
                        <div className="flex flex-col md:flex-row justify-between items-end gap-6 mb-12">
                            <div className="text-left">
                                <h2 className="text-3xl font-black text-slate-900 tracking-tighter mb-4">Complete Your Research</h2>
                                <p className="text-slate-500 font-bold uppercase tracking-widest text-xs flex items-center gap-2">
                                    <Layers className="w-4 h-4 text-primary" />
                                    Synergistic compounds from the <span className="text-primary font-black">{product.category}</span> lineup
                                </p>
                            </div>
                            <Link href="/shop" className="group flex items-center gap-3 text-xs font-black uppercase tracking-widest text-primary hover:text-slate-900 dark:hover:text-white transition-all">
                                View Full Collection
                                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                            </Link>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
                            {relatedProducts.map((p) => (
                                <ProductCard key={p.id} {...p} />
                            ))}
                        </div>
                    </div>
                )}

                {/* Recently Viewed Products */}
                <RecentlyViewedSection currentProductId={product.id} />

                {/* Reviews Section */}
                <div className="mt-32 max-w-4xl">
                    <div className="flex flex-col gap-6 mb-12">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                                <Star className="w-6 h-6 fill-primary" />
                            </div>
                            <h2 className="text-3xl font-black text-slate-900 tracking-tight">Verified Research Feedback</h2>
                        </div>
                        <p className="text-slate-500 font-medium max-w-2xl">
                            Clinical observations and feedback from certified researchers across our global network.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 gap-16">
                        <div className="order-2 lg:order-1">
                            <ReviewList reviews={reviews} isLoading={loadingReviews} />
                        </div>
                        
                        <div className="order-1 lg:order-2">
                            <ReviewForm productId={product.id} onSuccess={fetchReviews} />
                        </div>
                    </div>
                </div>
            </main>
            {/* Sticky Mobile Add-to-Cart Bar (above BottomNav) */}
            <div className="md:hidden fixed bottom-[76px] inset-x-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md px-4 py-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)]">
                <div className="flex items-center justify-between gap-3 max-w-lg mx-auto">
                    <div className="min-w-0">
                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 truncate">
                            {quantity}× {linePricing?.tier?.label || "Retail"}
                            {linePricing && linePricing.discountPercent > 0 ? ` (-${linePricing.discountPercent}%)` : ""}
                        </p>
                        <p className="text-lg font-black text-slate-900 leading-tight">
                            {linePricing ? formatMoney(linePricing.lineTotalCents, currency) : `$${(displayPrice * quantity).toFixed(2)}`}
                        </p>
                    </div>
                    <button
                        type="button"
                        disabled={isStockBlocked}
                        onClick={handleAddToCart}
                        className="shrink-0 min-h-[44px] px-5 rounded-2xl bg-primary text-white text-xs font-black uppercase tracking-widest flex items-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <ShoppingCart className="w-4 h-4" />
                        {isStockBlocked ? "Unavailable" : "Add to Cart"}
                    </button>
                </div>
            </div>
            <Toaster position="bottom-right" />
        </div>
    );
}
