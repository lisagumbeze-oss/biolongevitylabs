"use client";

import React, { useState, useEffect, useCallback } from "react";
import Hero from "@/components/Hero";
import ProductCard from "@/components/ProductCard";
import AboutSection from "@/components/AboutSection";
import AnswerCapsule from "@/components/AnswerCapsule";
import Link from "next/link";
import { Truck, ShieldCheck, Award, Droplets, ChevronLeft, ChevronRight, Loader2, Layers, ArrowRight } from "lucide-react";
import { Product } from "@/data/products";
import { useSettings } from "@/store/useSettings";
import { getWholesaleConfig } from "@/lib/wholesale";
import { trackWholesaleNavClick } from "@/lib/analytics";
import { motion, AnimatePresence } from "framer-motion";

const fadeInUp = {
  hidden: { opacity: 0, y: 30 },
  visible: { opacity: 1, y: 0 },
};

const staggerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.1 },
  },
};

const PRODUCT_SECTIONS: {
  title: string;
  description: string;
  href: string;
  match: (product: Product) => boolean;
}[] = [
  {
    title: "Peptide capsules",
    description:
      "Where can I buy peptide capsules in USA? Capsule lots for formulation and cell-model studies, with a certificate of analysis on every batch.",
    href: "/shop?category=Peptide%20Capsules",
    match: (product) => product.category === "Peptide Capsules",
  },
  {
    title: "Bioregulator vials",
    description:
      "How to buy bioregulator vials in California, Texas, or Florida: lyophilized short peptides for organ- and tissue-specific in vitro research.",
    href: "/shop?category=Bioregulator%20Vials",
    match: (product) => product.category === "Bioregulator Vials",
  },
  {
    title: "Bioregulator capsules",
    description:
      "How much for bioregulator capsules in USA? Organ-specific capsule formats for laboratory work that needs an oral research matrix.",
    href: "/shop?category=Bioregulator%20Capsules",
    match: (product) => product.category === "Bioregulator Capsules",
  },
  {
    title: "Research creams",
    description:
      "Where can I buy research creams in New York or Illinois? Topical bioregulators prepared for dermal and barrier-model studies.",
    href: "/shop?category=Bioregulator%20Creams",
    match: (product) => product.category === "Bioregulator Creams",
  },
];

function productsForSection(products: Product[], match: (product: Product) => boolean, skipIds: Set<string>) {
  const matched = products.filter((product) => match(product) && !skipIds.has(product.id));
  const inStock = matched.filter((product) => product.stockStatus !== "Out of Stock");
  return (inStock.length >= 4 ? inStock : matched).slice(0, 4);
}

const TOP_PRODUCT_LINKS = [
  { href: "/product/regeno-blend-bpc-157-tb-500-cartalax-30mg", label: "How to buy Regeno Blend in USA" },
  { href: "/product/thymulin-peptide-10mg", label: "Where to buy thymulin in USA" },
  { href: "/product/follistatin-flgr242-10mg", label: "How much for Follistatin in USA" },
];

export default function HomePage({ initialProducts = [] }: { initialProducts?: Product[] }) {
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [isLoading, setIsLoading] = useState(initialProducts.length === 0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const settings = useSettings((state) => state.settings);
  const wholesaleConfig = getWholesaleConfig(settings);

  const carouselProducts = products.slice(0, 10);
  const featuredIds = new Set(carouselProducts.map((product) => product.id));
  const productSections = PRODUCT_SECTIONS.map((section) => ({
    ...section,
    items: productsForSection(products, section.match, featuredIds),
  })).filter((section) => section.items.length > 0);
  const totalProducts = carouselProducts.length;
  const visibleCount = 4;

  useEffect(() => {
    if (initialProducts.length > 0) return;
    const fetchProducts = async () => {
      try {
        const response = await fetch("/api/products");
        if (response.ok) {
          setProducts(await response.json());
        }
      } catch (error) {
        console.error("Error fetching products:", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchProducts();
  }, [initialProducts.length]);

  const nextSlide = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % totalProducts);
  }, [totalProducts]);

  const prevSlide = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + totalProducts) % totalProducts);
  }, [totalProducts]);

  useEffect(() => {
    if (isPaused || totalProducts === 0) return;
    const interval = setInterval(nextSlide, 3000);
    return () => clearInterval(interval);
  }, [isPaused, nextSlide, totalProducts]);

  const getVisibleProducts = () => {
    if (totalProducts === 0) return [];
    const visible = [];
    for (let i = 0; i < visibleCount; i++) {
      visible.push(carouselProducts[(currentIndex + i) % totalProducts]);
    }
    return visible;
  };

  return (
    <div className="flex flex-col">
      <Hero />

      <section className="bg-white dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <AnswerCapsule>
            <strong>Where can I buy research peptides in USA?</strong> BioLongevity Labs (also searched as
            Bio Longevity Labs, Biolongevity, and biolongevitylabs) fulfills COA-verified peptides and
            bioregulators nationwide—including California, Texas, Florida, New York, Illinois, and Arizona.
            How to buy: open the catalog, select a SKU, and complete research-use-only checkout. How much
            for BPC-157 blends, TB-500 lines, thymulin, and bioregulators? Live pricing is on each product
            page. For in vitro study only—never for human consumption.
          </AnswerCapsule>
          <nav aria-label="Key research catalog links" className="flex flex-wrap gap-3 text-sm font-bold">
            <Link href="/shop" className="text-primary hover:underline">
              Research peptide catalog
            </Link>
            <span className="text-slate-300">·</span>
            <Link href="/research" className="text-primary hover:underline">
              Peptide research guides
            </Link>
            <span className="text-slate-300">·</span>
            <Link href="/about" className="text-primary hover:underline">
              USA synthesis &amp; testing
            </Link>
            <span className="text-slate-300">·</span>
            <Link href="/research/is-biolongevity-labs-legit" className="text-slate-600 dark:text-slate-400 hover:text-primary">
              Is BioLongevity Labs legit?
            </Link>
            <span className="text-slate-300">·</span>
            <Link href="/research/biolongevity-labs-peptides" className="text-slate-600 dark:text-slate-400 hover:text-primary">
              Biolongevity peptides
            </Link>
            {TOP_PRODUCT_LINKS.map((link) => (
              <React.Fragment key={link.href}>
                <span className="text-slate-300">·</span>
                <Link href={link.href} className="text-slate-600 dark:text-slate-400 hover:text-primary">
                  {link.label}
                </Link>
              </React.Fragment>
            ))}
          </nav>
        </div>
      </section>

      <section className="py-24 bg-slate-50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-800 transition-colors">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-100px" }}
          variants={staggerContainer}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full"
        >
          <div className="flex items-center justify-between mb-10">
            <motion.h2
              variants={fadeInUp}
              className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white border-l-4 border-primary pl-4"
            >
              Featured Research Products
            </motion.h2>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  prevSlide();
                  setIsPaused(true);
                  setTimeout(() => setIsPaused(false), 5000);
                }}
                className="w-10 h-10 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-primary hover:text-white hover:border-primary transition-all shadow-sm"
                aria-label="Previous products"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={() => {
                  nextSlide();
                  setIsPaused(true);
                  setTimeout(() => setIsPaused(false), 5000);
                }}
                className="w-10 h-10 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-primary hover:text-white hover:border-primary transition-all shadow-sm"
                aria-label="Next products"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div
            className="relative overflow-hidden min-h-[400px]"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
          >
            {isLoading ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                <Loader2 className="w-8 h-8 text-primary animate-spin" />
                <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">
                  Loading Featured Products...
                </p>
              </div>
            ) : (
              <AnimatePresence mode="popLayout">
                <motion.div
                  key={currentIndex}
                  initial={{ x: 80, opacity: 0.5 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: -80, opacity: 0 }}
                  transition={{ duration: 0.5, ease: "easeInOut" }}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8"
                >
                  {getVisibleProducts().map((product) => (
                    <div key={product.id}>
                      <ProductCard {...product} />
                    </div>
                  ))}
                </motion.div>
              </AnimatePresence>
            )}
          </div>

          <div className="flex justify-center gap-1.5 mt-8">
            {Array.from({ length: totalProducts }).map((_, i) => (
              <button
                key={i}
                onClick={() => {
                  setCurrentIndex(i);
                  setIsPaused(true);
                  setTimeout(() => setIsPaused(false), 5000);
                }}
                className={`h-2 rounded-full transition-all duration-300 ${
                  i === currentIndex
                    ? "w-8 bg-primary shadow-lg shadow-primary/40"
                    : "w-2 bg-slate-300 dark:bg-slate-600 hover:bg-primary/50"
                }`}
                aria-label={`Go to slide ${i + 1}`}
              />
            ))}
          </div>
        </motion.div>
      </section>

      {!isLoading &&
        productSections.map((section) => (
          <section key={section.title} className="border-t border-slate-200 bg-white py-16 lg:py-20">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="mb-8 flex items-end justify-between gap-6">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
                    {section.title}
                  </h2>
                  <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
                    {section.description}
                  </p>
                </div>
                <Link
                  href={section.href}
                  className="shrink-0 text-sm font-semibold text-primary hover:underline"
                >
                  View all
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {section.items.map((product) => (
                  <ProductCard key={product.id} {...product} />
                ))}
              </div>
            </div>
          </section>
        ))}

      <section className="relative py-24 overflow-hidden">
        <div className="absolute inset-0 bg-slate-900">
          <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_50%_50%,rgba(99,102,241,0.4),transparent_70%)]" />
        </div>
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          variants={staggerContainer}
          className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
        >
          <div className="bg-white/5 backdrop-blur-2xl rounded-[3rem] border border-white/10 p-8 sm:p-16 flex flex-col lg:flex-row items-center gap-12 sm:gap-20">
            <div className="flex-1 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-primary/10 text-primary rounded-full mb-6 ring-1 ring-primary/20">
                <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                <span className="text-[10px] font-black uppercase tracking-widest">Interactive Lab Assistant</span>
              </div>
              <h2 className="text-4xl sm:text-6xl font-black text-white tracking-tighter mb-8 leading-tight">
                Not sure where to <br />
                <span className="text-primary italic">start your research?</span>
              </h2>
              <p className="text-lg text-slate-400 font-medium leading-relaxed mb-10 max-w-xl">
                Our protocol finder matches 99%+ purity compounds to your study objectives. Explore{" "}
                <Link href="/research/peptide-reconstitution-guide" className="text-primary hover:underline">
                  reconstitution guides
                </Link>{" "}
                and the full{" "}
                <Link href="/shop" className="text-primary hover:underline">
                  peptide catalog
                </Link>
                .
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
                <Link
                  href="/protocol-finder"
                  className="px-10 py-5 bg-primary text-white text-xs font-black uppercase tracking-[0.2em] rounded-2xl hover:scale-105 transition-all shadow-xl shadow-primary/25 text-center"
                >
                  Start Assessment
                </Link>
                <Link
                  href="/research"
                  className="px-10 py-5 bg-white/5 text-white text-xs font-black uppercase tracking-[0.2em] rounded-2xl hover:bg-white/10 transition-all border border-white/10 text-center"
                >
                  View Science
                </Link>
              </div>
            </div>

            <div className="flex-1 w-full max-w-md lg:max-w-lg">
              <div className="relative aspect-[3/4] sm:aspect-[4/5] lg:min-h-[480px] lg:aspect-auto rounded-[2.5rem] overflow-hidden border border-white/10 bg-slate-900/30 group">
                <div className="absolute inset-0 bg-gradient-to-br from-primary/15 to-violet-600/15 pointer-events-none" />
                <img
                  src="https://pcphezslywxavphlcdon.supabase.co/storage/v1/object/public/media/products/prod_201099/c213ee66909e7951-Thymulin.jpg"
                  alt="Thymulin peptide research vial — BioLongevity Labs"
                  className="relative z-10 w-full h-full min-h-[280px] lg:min-h-[480px] object-contain object-center p-6 sm:p-8 group-hover:scale-[1.02] transition-transform duration-700"
                />
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      <section className="bg-white dark:bg-slate-900/50 border-t border-b border-slate-100 dark:border-slate-800 py-24 transition-colors overflow-hidden">
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-50px" }}
          variants={staggerContainer}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-12 text-center">
            <motion.div variants={fadeInUp} className="flex flex-col items-center group">
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mb-6 text-primary border-2 border-primary/20 group-hover:bg-primary group-hover:text-white group-hover:border-primary transition-all duration-300 transform group-hover:scale-110 shadow-sm">
                <ShieldCheck className="w-10 h-10" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white uppercase tracking-tight">
                99%+ Purity Guarantee
              </h3>
              <p className="mt-3 text-slate-500 dark:text-slate-400 text-sm leading-relaxed">
                Research-grade peptides with verified potency. Each product includes certificates of analysis.
              </p>
            </motion.div>

            <motion.div variants={fadeInUp} className="flex flex-col items-center group">
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mb-6 text-primary border-2 border-primary/20 group-hover:bg-primary group-hover:text-white group-hover:border-primary transition-all duration-300 transform group-hover:scale-110 shadow-sm">
                <Award className="w-10 h-10" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white uppercase tracking-tight">
                GMP Manufacturing Standards
              </h3>
              <p className="mt-3 text-slate-500 dark:text-slate-400 text-sm leading-relaxed">
                Synthesized in USA-registered facilities following Good Manufacturing Practices. Full chain of
                custody documentation.
              </p>
            </motion.div>

            <motion.div variants={fadeInUp} className="flex flex-col items-center group">
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mb-6 text-primary border-2 border-primary/20 group-hover:bg-primary group-hover:text-white group-hover:border-primary transition-all duration-300 transform group-hover:scale-110 shadow-sm">
                <Truck className="w-10 h-10" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white uppercase tracking-tight">
                Best In Class Fulfillment
              </h3>
              <p className="mt-3 text-slate-500 dark:text-slate-400 text-sm leading-relaxed">
                Same-day shipping on orders before 12 PM PT. Free standard domestic shipping on orders over $400.
              </p>
            </motion.div>

            <motion.div variants={fadeInUp} className="flex flex-col items-center group">
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mb-6 text-primary border-2 border-primary/20 group-hover:bg-primary group-hover:text-white group-hover:border-primary transition-all duration-300 transform group-hover:scale-110 shadow-sm">
                <Droplets className="w-10 h-10" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white uppercase tracking-tight">
                Zero Fillers or Additives
              </h3>
              <p className="mt-3 text-slate-500 dark:text-slate-400 text-sm leading-relaxed">
                Pure active compounds only. Independently verified composition for reliable in vitro studies.
              </p>
            </motion.div>
          </div>
        </motion.div>
      </section>

      {wholesaleConfig.enabled && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="rounded-[36px] bg-slate-900 text-white p-8 sm:p-12 relative overflow-hidden border border-slate-800">
            <div className="absolute inset-0 bg-gradient-to-r from-primary/20 via-transparent to-sky-500/10 pointer-events-none" />
            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-4">
                <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-primary/20 border border-primary/30 text-[11px] font-black uppercase tracking-widest text-sky-300">
                  <Layers className="w-3.5 h-3.5" />
                  Public Wholesale &amp; Bulk Ordering
                </span>
                <h2 className="text-3xl sm:text-4xl font-black tracking-tight">
                  Order in Bulk &amp; Save Automatically
                </h2>
                <p className="text-slate-300 text-sm sm:text-base max-w-xl leading-relaxed">
                  Stock your laboratory with automatic volume discounts starting at {wholesaleConfig.moq} units—no account approval gate required.
                </p>
                <div className="flex flex-wrap gap-3 pt-2">
                  <Link
                    href="/wholesale"
                    onClick={() => trackWholesaleNavClick("homepage_section")}
                    className="inline-flex items-center gap-2 rounded-2xl bg-primary px-6 py-3.5 text-xs font-black uppercase tracking-widest text-white hover:bg-sky-500 transition-colors"
                  >
                    Open Bulk Order Builder
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/shop?wholesale=1"
                    onClick={() => trackWholesaleNavClick("homepage_shop_filter")}
                    className="inline-flex items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-6 py-3.5 text-xs font-black uppercase tracking-widest text-white hover:bg-white/20 transition-colors"
                  >
                    Filter Wholesale SKUs
                  </Link>
                </div>
              </div>
              <div className="lg:col-span-5 grid grid-cols-2 gap-3">
                {wholesaleConfig.tiers.map((tier) => (
                  <div
                    key={tier.id}
                    className="rounded-2xl bg-white/5 border border-white/10 p-4"
                  >
                    <p className="text-[10px] font-black uppercase tracking-widest text-sky-300">
                      {tier.label}
                    </p>
                    <p className="text-xl font-black text-white mt-1">
                      {tier.discountPercent > 0 ? `${tier.discountPercent}% OFF` : "Retail"}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {tier.maxQty ? `${tier.minQty}–${tier.maxQty} units` : `${tier.minQty}+ units`}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      <AboutSection />
    </div>
  );
}
