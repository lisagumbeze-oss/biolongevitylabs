"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ShoppingCart, ArrowRight, Layers, Star, Heart, Minus, Plus } from "lucide-react";
import { useCart } from "@/store/useCart";
import { useWishlist } from "@/store/useWishlist";
import { useSettings } from "@/store/useSettings";
import {
    formatMoney,
    getMaxDiscountPercent,
    getTiers,
    getUnitPrice,
    getWholesaleConfig,
    toCents,
} from "@/lib/wholesale";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import { productPath } from "@/lib/product-slug";
import ContactChannelIcons from "@/components/contact/ContactChannelIcons";

interface ProductCardProps {
    id: string;
    slug?: string;
    name: string;
    price: number;
    minPrice?: number | null;
    maxPrice?: number | null;
    image: string;
    color?: string;
    category?: string;
    originalPrice?: number;
    isSale?: boolean;
    isVariable?: boolean;
    isBestseller?: boolean;
    isNew?: boolean;
    stockStatus?: 'In Stock' | 'Low Stock' | 'Out of Stock' | 'Coming Soon';
    rating?: number;
    reviewCount?: number;
    wholesaleMode?: boolean;
}

const ProductCard: React.FC<ProductCardProps> = ({
    id,
    slug,
    name,
    price,
    minPrice,
    maxPrice,
    image,
    category,
    originalPrice,
    isSale,
    isVariable,
    isBestseller,
    isNew,
    stockStatus,
    rating = 0,
    reviewCount = 0,
    wholesaleMode = false,
}) => {
    const addItem = useCart((state) => state.addItem);
    const { toggleItem, isInWishlist } = useWishlist();
    const settings = useSettings((state) => state.settings);
    const currency = settings?.general?.currency || "USD";
    const wholesaleConfig = getWholesaleConfig(settings);

    const [qty, setQty] = useState(1);

    const activeInWishlist = isInWishlist(id);
    const href = productPath({ id, slug });

    const tiers = getTiers({ id, category, stockStatus }, wholesaleConfig);
    const maxDiscount = getMaxDiscountPercent({ id, category, stockStatus }, wholesaleConfig);
    const hasWholesale = tiers.length > 0 && maxDiscount > 0;
    const isInStock = stockStatus !== "Out of Stock" && stockStatus !== "Coming Soon";
    const basePrice = isVariable && minPrice ? minPrice : price;

    const livePricing = getUnitPrice(
        { id, name, price: basePrice, originalPrice, category, isSale, stockStatus },
        qty,
        wholesaleConfig
    );

    const highestTier = tiers.length > 0 ? tiers[tiers.length - 1] : null;
    const lowestBulkPricing = highestTier
        ? getUnitPrice(
              { id, name, price: basePrice, originalPrice, category, isSale, stockStatus },
              highestTier.minQty,
              wholesaleConfig
          )
        : null;

    const handleAddToCart = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();

        if (isVariable || !isInStock) {
            return;
        }

        addItem(
            {
                id,
                name,
                price,
                image,
                category,
                originalPrice,
                isSale,
                stockStatus,
            },
            qty
        );
        toast.success(`${qty}× ${name} added to cart!`, {
            icon: "🛒",
            style: {
                borderRadius: '12px',
                background: '#0f172a',
                color: '#fff',
                fontWeight: '900',
                fontSize: '12px',
                textTransform: 'uppercase',
                letterSpacing: '0.05em'
            },
        });
    };

    const handleWishlist = (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        toggleItem({ id, name, price, image });
        if (!activeInWishlist) {
            toast.success("Added to Wishlist", {
                icon: "❤️",
                style: {
                    borderRadius: '12px',
                    background: '#0f172a',
                    color: '#fff',
                    fontWeight: '900',
                    fontSize: '12px',
                    textTransform: 'uppercase',
                }
            });
        }
    };

    return (
        <motion.div
            whileHover={{ y: -4 }}
            className="group bg-white dark:bg-slate-900 rounded-4xl overflow-hidden border border-slate-100 dark:border-slate-800 flex flex-col h-full hover:shadow-[0_20px_50px_rgba(0,0,0,0.05)] dark:hover:shadow-[0_20px_50px_rgba(0,0,0,0.3)] transition-all duration-500"
        >
            <Link href={href} className="flex flex-col flex-1">
                <div className="relative m-4 aspect-square overflow-hidden rounded-3xl border border-slate-100 bg-white">
                    {image ? (
                        <Image
                            src={image}
                            alt={name}
                            fill
                            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                            className="object-contain p-4 group-hover:scale-110 transition-transform duration-700 ease-out"
                            loading="lazy"
                        />
                    ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-200 dark:text-slate-800">
                            <ShoppingCart className="w-16 h-16 opacity-10" />
                        </div>
                    )}

                    {/* Wishlist Toggle */}
                    <button
                        type="button"
                        aria-label={activeInWishlist ? `Remove ${name} from wishlist` : `Add ${name} to wishlist`}
                        onClick={handleWishlist}
                        className={`absolute top-4 right-4 p-2.5 rounded-xl backdrop-blur-md transition-all duration-300 z-20 ${activeInWishlist
                                ? "bg-rose-500 text-white shadow-lg shadow-rose-500/20"
                                : "bg-white/80 dark:bg-slate-800/80 text-slate-400 dark:text-slate-500 hover:text-rose-500"
                            }`}
                    >
                        <Heart className={`w-4 h-4 ${activeInWishlist ? "fill-current" : ""}`} />
                    </button>

                    {/* Badges */}
                    <div className="absolute top-4 left-4 flex flex-col gap-2 z-10">
                        {hasWholesale && (
                            <span className="bg-slate-900 text-white text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg shadow-lg">
                                Bulk {wholesaleConfig.moq}+ · Save {maxDiscount}%
                            </span>
                        )}
                        {isNew && (
                            <span className="bg-emerald-500 text-white text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg shadow-lg shadow-emerald-500/20 w-fit">
                                New
                            </span>
                        )}
                        {isBestseller && (
                            <span className="bg-amber-500 text-white text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg shadow-lg shadow-amber-500/20 w-fit">
                                Bestseller
                            </span>
                        )}
                        {isSale && (
                            <span className="bg-rose-500 text-white text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg shadow-lg shadow-rose-500/20 w-fit">
                                Sale
                            </span>
                        )}
                        {stockStatus === 'Low Stock' && (
                            <span className="bg-orange-500 text-white text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg shadow-lg shadow-orange-500/20 w-fit">
                                Low Stock
                            </span>
                        )}
                        {isVariable && (
                            <span className="bg-primary/90 backdrop-blur-md text-white text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-lg shadow-lg shadow-primary/20 flex items-center gap-1.5 w-fit">
                                <Layers className="w-2.5 h-2.5" />
                                Options
                            </span>
                        )}
                    </div>
                </div>

                <div className="px-6 pb-4 pt-2 grow flex flex-col">
                    <div className="flex items-center gap-1.5 mb-2">
                        <div className="flex items-center">
                            {[...Array(5)].map((_, i) => (
                                <Star
                                    key={i}
                                    className={`w-2.5 h-2.5 ${i < Math.round(rating || 0)
                                            ? "text-amber-400 fill-current"
                                            : "text-slate-200 dark:text-slate-700"
                                        }`}
                                />
                            ))}
                        </div>
                        {reviewCount > 0 && (
                            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-tighter">
                                ({reviewCount})
                            </span>
                        )}
                    </div>

                    <h3 className="text-lg font-black text-slate-900 dark:text-white line-clamp-2 mb-1 group-hover:text-primary transition-colors leading-tight tracking-tight">
                        {name}
                    </h3>
                </div>
            </Link>

            <div className="px-6 pb-6 mt-auto flex flex-col gap-3">
                    <div className="flex flex-col">
                    {wholesaleMode && lowestBulkPricing ? (
                        <div>
                            <p className="text-xl font-black text-emerald-700 tracking-tighter">
                                From {formatMoney(lowestBulkPricing.unitPriceCents, currency)}{" "}
                                <span className="text-xs font-bold text-slate-500">/ unit</span>
                            </p>
                            <p className="text-[11px] font-bold text-slate-400">
                                Retail {formatMoney(toCents(basePrice), currency)} · At {highestTier?.minQty}+ units
                            </p>
                        </div>
                    ) : isVariable && minPrice ? (
                        <p className="text-xl font-black text-slate-900 dark:text-white tracking-tighter">
                            {maxPrice && maxPrice > minPrice
                                ? `$${minPrice.toFixed(0)} – $${maxPrice.toFixed(0)}`
                                : `From $${minPrice.toFixed(0)}`}
                        </p>
                    ) : (
                        <div className="flex items-baseline gap-2">
                            <p className="text-2xl font-black text-primary tracking-tighter">
                                {formatMoney(livePricing.unitPriceCents, currency)}
                            </p>
                            {livePricing.discountPercent > 0 && (
                                <span className="text-xs font-black text-emerald-600">
                                    (-{livePricing.discountPercent}%)
                                </span>
                            )}
                            {qty === 1 && originalPrice && (
                                <p className="text-xs text-slate-300 line-through font-bold">
                                    ${originalPrice.toFixed(2)}
                                </p>
                            )}
                        </div>
                    )}
                </div>

                {!isVariable && isInStock && hasWholesale && (
                    <div
                        className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-2 py-1"
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                        }}
                    >
                        <button
                            type="button"
                            aria-label={`Decrease quantity for ${name}`}
                            onClick={() => setQty((prev) => Math.max(1, prev - 1))}
                            className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-primary transition-colors"
                        >
                            <Minus className="w-3.5 h-3.5" />
                        </button>
                        <div className="text-center">
                            <span className="text-xs font-black text-slate-900 block">
                                Qty: {qty}
                            </span>
                            <span className="text-[10px] font-bold text-slate-500">
                                {livePricing.tier?.label || "Retail"}
                            </span>
                        </div>
                        <button
                            type="button"
                            aria-label={`Increase quantity for ${name}`}
                            onClick={() => setQty((prev) => prev + 1)}
                            className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-primary transition-colors"
                        >
                            <Plus className="w-3.5 h-3.5" />
                        </button>
                    </div>
                )}

                <ContactChannelIcons
                    location="shop_card"
                    variant="card"
                    productId={id}
                    productName={name}
                    category={category}
                    pageType="shop_card"
                    params={{
                        ctx: "product",
                        productId: slug || id,
                        qty: qty > 1 ? qty : undefined,
                    }}
                />

                {isVariable ? (
                    <Link
                        href={href}
                        aria-label={`Select options for ${name}`}
                        className="w-full bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white hover:bg-primary hover:text-white py-4 rounded-2xl font-black transition-all duration-300 flex justify-center items-center gap-2 active:scale-[0.98] text-[10px] uppercase tracking-widest border border-slate-100 dark:border-slate-700 hover:border-transparent"
                    >
                        Select Options
                        <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                ) : (
                    <button
                        type="button"
                        disabled={!isInStock}
                        onClick={handleAddToCart}
                        aria-label={`Add ${name} to cart`}
                        className="w-full bg-slate-900 dark:bg-slate-700 text-white hover:bg-primary disabled:opacity-50 disabled:cursor-not-allowed py-4 rounded-2xl font-black transition-all duration-300 flex justify-center items-center gap-2 active:scale-[0.98] text-[10px] uppercase tracking-widest shadow-lg shadow-slate-900/5 hover:shadow-primary/20"
                    >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        {isInStock ? `Add ${qty > 1 ? `${qty} ` : ""}to Cart` : stockStatus || "Unavailable"}
                    </button>
                )}
            </div>
        </motion.div>
    );
};

export default ProductCard;
