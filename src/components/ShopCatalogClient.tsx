"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import ProductCard from "@/components/ProductCard";
import FilterSidebar from "@/components/FilterSidebar";
import ContactChannelIcons from "@/components/contact/ContactChannelIcons";
import { useContactContext } from "@/store/useContactContext";
import { Product } from "@/data/products";
import { Search, ArrowUpDown, Package, SlidersHorizontal, X, ChevronLeft, ChevronRight, Layers, ArrowRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

import { ShopSkeleton } from "@/components/Skeleton";
import AnswerCapsule from "@/components/AnswerCapsule";
import Link from "next/link";
import { useSettings } from "@/store/useSettings";
import { getWholesaleConfig, isWholesaleEligible } from "@/lib/wholesale";

const PAGE_SIZE = 30;

export default function ShopCatalogClient({ initialProducts = [] }: { initialProducts?: Product[] }) {
    const [products, setProducts] = useState<Product[]>(initialProducts);
    const [isLoading, setIsLoading] = useState(initialProducts.length === 0);
    const [searchQuery, setSearchQuery] = useState("");
    const [activeCategory, setActiveCategory] = useState("All");
    const [activeForm, setActiveForm] = useState("All");
    const [minPrice, setMinPrice] = useState(0);
    const [maxPrice, setMaxPrice] = useState(5000);
    const [sortBy, setSortBy] = useState("featured");
    const [wholesaleOnly, setWholesaleOnly] = useState(false);
    const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);

    useEffect(() => {
        if (!isMobileFiltersOpen) return;
        const { pushOverlay, popOverlay } = useContactContext.getState();
        pushOverlay();
        return () => popOverlay();
    }, [isMobileFiltersOpen]);
    const [page, setPage] = useState(1);
    const gridRef = useRef<HTMLDivElement>(null);
    const settings = useSettings((state) => state.settings);
    const wholesaleConfig = getWholesaleConfig(settings);
    const maxBulkDiscount = wholesaleConfig.tiers.length
        ? Math.max(...wholesaleConfig.tiers.map((t) => t.discountPercent))
        : 15;

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const category = params.get("category");
        const form = params.get("form");
        const search = params.get("search");
        const wholesaleParam = params.get("wholesale");
        if (category) setActiveCategory(category);
        if (form) setActiveForm(form);
        if (search) setSearchQuery(search);
        if (wholesaleParam === "1" || wholesaleParam === "true") setWholesaleOnly(true);
    }, []);

    useEffect(() => {
        if (initialProducts.length > 0) return;
        const fetchProducts = async () => {
            try {
                const response = await fetch("/api/products");
                if (response.ok) {
                    const data = await response.json();
                    setProducts(data);
                } else {
                    console.error("Failed to fetch products");
                }
            } catch (error) {
                console.error("Error fetching products:", error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchProducts();
    }, [initialProducts.length]);

    const clearFilters = () => {
        setActiveCategory("All");
        setActiveForm("All");
        setMinPrice(0);
        setMaxPrice(5000);
        setSearchQuery("");
        setSortBy("featured");
        setWholesaleOnly(false);
    };

    const filteredProducts = useMemo(() => {
        return products
            .filter((p) => {
                const matchesSearch =
                    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                    p.description.toLowerCase().includes(searchQuery.toLowerCase());
                const matchesCategory =
                    activeCategory === "All" || p.category === activeCategory;
                const matchesForm =
                    activeForm === "All" || p.form === activeForm;

                const price = p.isVariable && p.minPrice ? p.minPrice : p.price;
                const matchesPrice = price >= minPrice && price <= maxPrice;
                const matchesWholesale =
                    !wholesaleOnly || isWholesaleEligible(p, wholesaleConfig);

                return matchesSearch && matchesCategory && matchesForm && matchesPrice && matchesWholesale;
            })
            .sort((a, b) => {
                if (sortBy === "price-low") {
                    const priceA = a.isVariable && a.minPrice ? a.minPrice : a.price;
                    const priceB = b.isVariable && b.minPrice ? b.minPrice : b.price;
                    return priceA - priceB;
                }
                if (sortBy === "price-high") {
                    const priceA = a.isVariable && a.minPrice ? a.minPrice : a.price;
                    const priceB = b.isVariable && b.minPrice ? b.minPrice : b.price;
                    return priceB - priceA;
                }
                if (sortBy === "newest") {
                    if (a.isNew && !b.isNew) return -1;
                    if (!a.isNew && b.isNew) return 1;
                    return b.id.localeCompare(a.id);
                }
                if (sortBy === "rating") {
                    return (b.rating || 0) - (a.rating || 0);
                }
                if (a.isBestseller && !b.isBestseller) return -1;
                if (!a.isBestseller && b.isBestseller) return 1;
                return 0;
            });
    }, [products, searchQuery, activeCategory, activeForm, minPrice, maxPrice, sortBy, wholesaleOnly, wholesaleConfig]);

    const pageCount = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
    const currentPage = Math.min(page, pageCount);
    const pageStart = (currentPage - 1) * PAGE_SIZE;
    const visibleProducts = filteredProducts.slice(pageStart, pageStart + PAGE_SIZE);

    useEffect(() => {
        setPage(1);
    }, [searchQuery, activeCategory, activeForm, minPrice, maxPrice, sortBy, wholesaleOnly]);

    useEffect(() => {
        if (page === 1) return;
        gridRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, [page]);

    if (isLoading) {
        return (
            <div className="bg-white min-h-screen pt-8 pb-20">
                <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
                    <header className="mb-12 space-y-6">
                        <h1 className="text-4xl font-bold text-slate-900 tracking-tight">
                            Buy Research Peptides &amp; Bioregulators Online
                        </h1>
                        <AnswerCapsule>
                            Where can I buy Biolongevity peptides in USA? Order from this catalog with batch-specific COA
                            documentation, USA-based fulfillment to California, Texas, Florida, and nationwide, and
                            HPLC-verified purity targets of 99%+. How much for research vials, capsules, and bioregulators?
                            Prices are listed on each SKU. In vitro work only.
                        </AnswerCapsule>
                    </header>
                    <div className="flex flex-col lg:flex-row gap-8">
                        <div className="hidden lg:block w-64 shrink-0 space-y-8">
                            <div className="h-8 w-full bg-slate-100 rounded-full animate-pulse" />
                            <div className="space-y-4">
                                <div className="h-4 w-2/3 bg-slate-100 rounded-full animate-pulse" />
                                <div className="h-4 w-full bg-slate-100 rounded-full animate-pulse" />
                                <div className="h-4 w-3/4 bg-slate-100 rounded-full animate-pulse" />
                            </div>
                        </div>
                        <div className="flex-1">
                            <ShopSkeleton />
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="bg-white min-h-screen transition-colors">
            <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-20">

                {/* Page Header */}
                <header className="mb-10 space-y-6">
                    <div>
                        <h1 className="text-4xl font-bold text-slate-900 tracking-tight mb-2">
                            Buy Research Peptides &amp; Bioregulators Online
                        </h1>
                        <p className="text-slate-500 text-base flex items-center gap-2">
                            <Package className="w-4 h-4 text-primary" />
                            Showing {filteredProducts.length === 0 ? 0 : pageStart + 1}–{pageStart + visibleProducts.length} of {filteredProducts.length} research-grade products
                        </p>
                    </div>

                    <AnswerCapsule>
                        Where can I buy Biolongevity peptides in USA? Order from this catalog with batch-specific COA
                        documentation, USA-based fulfillment to California, Texas, Florida, and nationwide, and
                        HPLC-verified purity targets of 99%+. How much for research vials, capsules, and bioregulators?
                        Prices are listed on each SKU. In vitro work only.
                    </AnswerCapsule>

                    <article className="prose prose-slate max-w-none text-slate-600 text-sm leading-relaxed">
                        <h2 className="text-lg font-bold text-slate-900 not-prose">
                            How to buy research peptides in USA
                        </h2>
                        <p>
                            Looking for where can I buy research peptides in California, Texas, or New York? Open a
                            product page, choose your option, and complete research-use-only checkout—the same flow
                            serves labs in Illinois, Arizona, Ohio, and other U.S. states. Read the{" "}
                            <Link href="/research/biolongevity-labs-peptides" className="text-primary font-semibold hover:underline">
                                Biolongevity peptides overview
                            </Link>{" "}
                            or open the{" "}
                            <Link href="/research/a-15-ovary-peptide-bioregulator" className="text-primary font-semibold hover:underline">
                                A-15 ovary peptide bioregulator
                            </Link>{" "}
                            note, the{" "}
                            <Link href="/research/where-to-buy-bpc-157" className="text-primary font-semibold hover:underline">
                                BPC-157 listing note
                            </Link>
                            , or the{" "}
                            <Link href="/research/bioregulator-peptides-catalog" className="text-primary font-semibold hover:underline">
                                bioregulator name index
                            </Link>
                            .
                        </p>
                        <h2 className="text-lg font-bold text-slate-900 not-prose">
                            How much for research peptides in USA?
                        </h2>
                        <p>
                            Pricing updates with batch availability and is shown on each product page. Our shop lists
                            peptides and bioregulators synthesized under GMP-aligned USA processes and independently
                            tested before release. Filter by product form—lyophilized{" "}
                            <Link href="/shop" className="text-primary font-semibold hover:underline">
                                research vials
                            </Link>
                            , capsules, or topical research creams—or browse bioregulator families used in longevity and
                            organ-specific cell models.
                        </p>
                        <h2 className="text-lg font-bold text-slate-900 not-prose">
                            How do laboratories verify quality before ordering?
                        </h2>
                        <p>
                            Each SKU is tied to a certificate of analysis showing identity and purity. For handling
                            lyophilized material, see our{" "}
                            <Link href="/research/peptide-reconstitution-guide" className="text-primary font-semibold hover:underline">
                                reconstitution guide
                            </Link>{" "}
                            and{" "}
                            <Link href="/resources/peptide-calculator" className="text-primary font-semibold hover:underline">
                                reconstitution calculator
                            </Link>
                            . Popular research lines include{" "}
                            <Link href="/product/regeno-blend-bpc-157-tb-500-cartalax-30mg" className="text-primary font-semibold hover:underline">
                                BPC-157 &amp; TB-500 blends
                            </Link>
                            ,{" "}
                            <Link href="/product/thymulin-peptide-10mg" className="text-primary font-semibold hover:underline">
                                thymulin
                            </Link>
                            , and vascular bioregulators such as{" "}
                            <Link href="/product/vesugen-peptide-20mg" className="text-primary font-semibold hover:underline">
                                Vesugen
                            </Link>
                            .
                        </p>
                        <p className="text-xs font-bold uppercase tracking-widest text-amber-700 not-prose">
                            Research use only (RUO). Not for human or veterinary consumption.
                        </p>
                    </article>
                </header>

                {/* Wholesale Banner Strip */}
                {wholesaleConfig.enabled && (
                    <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl border border-primary/20 bg-primary/5 px-6 py-4">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-2xl bg-primary text-white flex items-center justify-center shrink-0">
                                <Layers className="w-5 h-5" />
                            </div>
                            <div>
                                <p className="text-sm font-black text-slate-900">
                                    Buying in bulk? Save up to {maxBulkDiscount}% starting at {wholesaleConfig.moq} units.
                                </p>
                                <p className="text-xs font-medium text-slate-600">
                                    Volume pricing applies automatically across variants, or build a multi-SKU order in seconds.
                                </p>
                            </div>
                        </div>
                        <Link
                            href="/wholesale"
                            className="shrink-0 inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-xs font-black uppercase tracking-widest text-white hover:bg-primary transition-colors min-h-[44px]"
                        >
                            See Wholesale Pricing
                            <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>
                )}

                {/* Toolbar */}
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-4 mb-8">
                    <div className="relative flex-1 group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-primary transition-colors" />
                        <input
                            type="text"
                            aria-label="Search research products"
                            placeholder="Search products..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full rounded-2xl border border-slate-200 bg-white py-3.5 pl-11 pr-4 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-500 focus:border-primary focus:ring-2 focus:ring-primary/20"
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        {wholesaleConfig.enabled && (
                            <button
                                type="button"
                                aria-pressed={wholesaleOnly}
                                onClick={() => setWholesaleOnly((prev) => !prev)}
                                className={`flex items-center gap-2 px-5 py-3.5 rounded-2xl border text-xs font-black uppercase tracking-widest transition-all min-h-[44px] ${
                                    wholesaleOnly
                                        ? "bg-slate-900 text-white border-slate-900 shadow-lg"
                                        : "bg-white text-slate-700 border-slate-200 hover:border-primary hover:text-primary"
                                }`}
                            >
                                <Layers className="w-4 h-4" />
                                Wholesale / Bulk
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setIsMobileFiltersOpen(true)}
                            className="lg:hidden flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-white border border-slate-200 text-sm font-bold text-slate-700 hover:border-primary transition-all min-h-[44px]"
                        >
                            <SlidersHorizontal className="w-4 h-4" />
                            Filters
                        </button>

                        <div className="flex items-center gap-2 px-4 py-3.5 rounded-2xl bg-white border border-slate-200 flex-1 lg:flex-none min-h-[44px]">
                            <ArrowUpDown className="w-4 h-4 text-slate-400" />
                            <select
                                aria-label="Sort products"
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                className="bg-transparent text-sm font-bold text-slate-700 border-none focus:ring-0 cursor-pointer outline-none w-full"
                            >
                                <option value="featured">Featured</option>
                                <option value="newest">Newest Arrivals</option>
                                <option value="rating">Top Rated</option>
                                <option value="price-low">Price: Low to High</option>
                                <option value="price-high">Price: High to Low</option>
                            </select>
                        </div>
                    </div>
                </div>

                <div className="flex flex-col lg:flex-row gap-8">
                    {/* Desktop Sidebar */}
                    <div className="hidden lg:block w-64 shrink-0">
                        <div className="sticky top-28">
                            <FilterSidebar
                                selectedCategory={activeCategory === "All" ? "" : activeCategory}
                                setSelectedCategory={(cat) => setActiveCategory(cat || "All")}
                                selectedForm={activeForm === "All" ? "" : activeForm}
                                setSelectedForm={(f) => setActiveForm(f || "All")}
                                minPrice={minPrice}
                                setMinPrice={setMinPrice}
                                maxPrice={maxPrice}
                                setMaxPrice={setMaxPrice}
                                clearFilters={clearFilters}
                            />
                        </div>
                    </div>

                    {/* Product Grid */}
                    <div className="flex-1 scroll-mt-28" ref={gridRef}>
                        {/* Active Filter Indicator */}
                        {(activeCategory !== "All" || activeForm !== "All" || minPrice > 0 || maxPrice < 5000 || searchQuery || wholesaleOnly) && (
                            <div className="flex flex-wrap items-center gap-2 mb-8">
                                <span className="text-slate-500 mr-2 font-bold uppercase tracking-widest text-[10px]">Active filters:</span>
                                {wholesaleOnly && (
                                    <span className="inline-flex items-center gap-1.5 bg-slate-900 text-white text-[11px] font-black uppercase tracking-widest px-3 py-1.5 rounded-xl">
                                        Wholesale / Bulk
                                        <button type="button" onClick={() => setWholesaleOnly(false)} className="hover:opacity-75">
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </span>
                                )}
                                {activeCategory !== "All" && (
                                    <span className="inline-flex items-center gap-1.5 bg-primary/10 text-primary text-[11px] font-black uppercase tracking-widest px-3 py-1.5 rounded-xl border border-primary/20">
                                        {activeCategory}
                                        <button type="button" onClick={() => setActiveCategory("All")} className="hover:text-primary/70">
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </span>
                                )}
                                {activeForm !== "All" && (
                                    <span className="inline-flex items-center gap-1.5 bg-indigo-500/10 text-indigo-500 text-[11px] font-black uppercase tracking-widest px-3 py-1.5 rounded-xl border border-indigo-500/20">
                                        {activeForm}
                                        <button type="button" onClick={() => setActiveForm("All")} className="hover:text-indigo-600">
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </span>
                                )}
                                {(minPrice > 0 || maxPrice < 5000) && (
                                    <span className="inline-flex items-center gap-1.5 bg-emerald-500/10 text-emerald-500 text-[11px] font-black uppercase tracking-widest px-3 py-1.5 rounded-xl border border-emerald-500/20">
                                        ${minPrice} - ${maxPrice}
                                        <button type="button" onClick={() => { setMinPrice(0); setMaxPrice(5000); }} className="hover:text-emerald-600">
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </span>
                                )}
                                {searchQuery && (
                                    <span className="inline-flex items-center gap-1.5 bg-slate-900/10 text-slate-900 text-[11px] font-black uppercase tracking-widest px-3 py-1.5 rounded-xl border border-slate-900/20">
                                        &quot;{searchQuery}&quot;
                                        <button type="button" onClick={() => setSearchQuery("")} className="hover:text-slate-900/70">
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </span>
                                )}
                                <button
                                    type="button"
                                    onClick={clearFilters}
                                    className="text-[11px] text-slate-400 hover:text-primary font-black uppercase tracking-widest transition-colors ml-2"
                                >
                                    Clear all
                                </button>
                            </div>
                        )}

                        {filteredProducts.length > 0 ? (
                            <>
                                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                                    {visibleProducts.map((product) => (
                                        <ProductCard key={product.id} {...product} wholesaleMode={wholesaleOnly} />
                                    ))}
                                </div>
                                {pageCount > 1 && (
                                    <nav aria-label="Product pages" className="mt-10 flex items-center justify-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setPage((current) => Math.max(1, current - 1))}
                                            disabled={currentPage === 1}
                                            className="inline-flex h-11 items-center gap-1 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 disabled:opacity-40"
                                        >
                                            <ChevronLeft className="h-4 w-4" />
                                            Previous
                                        </button>
                                        {Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => (
                                            <button
                                                key={pageNumber}
                                                type="button"
                                                onClick={() => setPage(pageNumber)}
                                                aria-current={pageNumber === currentPage ? "page" : undefined}
                                                className={`h-11 min-w-11 rounded-xl px-3 text-sm font-semibold ${
                                                    pageNumber === currentPage
                                                        ? "bg-primary text-white"
                                                        : "border border-slate-200 text-slate-700"
                                                }`}
                                            >
                                                {pageNumber}
                                            </button>
                                        ))}
                                        <button
                                            type="button"
                                            onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
                                            disabled={currentPage === pageCount}
                                            className="inline-flex h-11 items-center gap-1 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 disabled:opacity-40"
                                        >
                                            Next
                                            <ChevronRight className="h-4 w-4" />
                                        </button>
                                    </nav>
                                )}
                            </>
                        ) : (
                            <div className="flex flex-col items-center justify-center py-24 text-center bg-slate-50 rounded-[40px] border-2 border-dashed border-slate-200">
                                <div className="w-20 h-20 bg-white rounded-full shadow-xl shadow-slate-200 flex items-center justify-center mb-6">
                                    <Search className="w-8 h-8 text-slate-300" />
                                </div>
                                <h2 className="text-2xl font-black text-slate-900 mb-2">No products found</h2>
                                <p className="text-slate-500 max-w-xs mx-auto mb-8 font-medium">
                                    Try adjusting your filters or search terms to find what you&apos;re looking for.
                                </p>
                                <button
                                    type="button"
                                    onClick={clearFilters}
                                    className="bg-slate-900 text-white px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-primary transition-all"
                                >
                                    Reset All Filters
                                </button>
                                <div className="mt-8 pt-6 border-t border-slate-200 flex flex-col items-center gap-3">
                                    <p className="text-xs font-bold text-slate-500">
                                        Looking for a specific compound? Ask our team directly:
                                    </p>
                                    <ContactChannelIcons
                                        location="empty_search"
                                        variant="compact"
                                        pageType="empty_search"
                                        params={{
                                            ctx: "general",
                                            page: "/shop",
                                            title: "Product Search",
                                        }}
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Mobile Filters Drawer */}
            <AnimatePresence>
                {isMobileFiltersOpen && (
                    <>
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setIsMobileFiltersOpen(false)}
                            className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60]"
                        />
                        <motion.div
                            initial={{ x: "100%" }}
                            animate={{ x: 0 }}
                            exit={{ x: "100%" }}
                            transition={{ type: "spring", damping: 25, stiffness: 200 }}
                            className="fixed top-0 right-0 bottom-0 w-[85%] max-w-md bg-white z-[70] p-6 shadow-2xl overflow-y-auto"
                        >
                            <div className="flex items-center justify-between mb-8">
                                <h2 className="text-2xl font-black text-slate-900 tracking-tight">Filters</h2>
                                <button
                                    type="button"
                                    aria-label="Close filters"
                                    onClick={() => setIsMobileFiltersOpen(false)}
                                    className="p-2 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-900 transition-colors"
                                >
                                    <X className="w-6 h-6" />
                                </button>
                            </div>
                            <FilterSidebar
                                selectedCategory={activeCategory === "All" ? "" : activeCategory}
                                setSelectedCategory={(cat) => setActiveCategory(cat || "All")}
                                selectedForm={activeForm === "All" ? "" : activeForm}
                                setSelectedForm={(f) => setActiveForm(f || "All")}
                                minPrice={minPrice}
                                setMinPrice={setMinPrice}
                                maxPrice={maxPrice}
                                setMaxPrice={setMaxPrice}
                                clearFilters={clearFilters}
                            />
                            <div className="mt-8 pt-6 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setIsMobileFiltersOpen(false)}
                                    className="w-full bg-primary text-white py-4 rounded-2xl font-black uppercase tracking-widest shadow-lg shadow-primary/20"
                                >
                                    Apply Filters ({filteredProducts.length})
                                </button>
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </div>
    );
}
