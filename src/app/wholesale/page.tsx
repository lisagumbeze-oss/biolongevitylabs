import React from "react";
import Link from "next/link";
import {
    Building2,
    Layers,
    Truck,
    ShieldCheck,
    Lock,
    CheckCircle2,
    ArrowRight,
    ClipboardList,
    CreditCard,
    PackageCheck,
    ChevronRight,
} from "lucide-react";
import { getAllProducts } from "@/lib/catalog-product";
import { getServerStoreSettings, getServerWholesaleConfig } from "@/lib/wholesale-server";
import { CRYPTO_DISCOUNT_PERCENT } from "@/config/payments";
import { SITE_URL } from "@/lib/site";
import WholesaleBuilderShell from "@/components/wholesale/WholesaleBuilderShell";
import WholesaleInquiryForm from "@/components/wholesale/WholesaleInquiryForm";
import WholesalePageTracker from "@/components/wholesale/WholesalePageTracker";

export const dynamic = "force-dynamic";

export default async function WholesalePage() {
    const [products, settings, wholesaleConfig] = await Promise.all([
        getAllProducts().catch(() => []),
        getServerStoreSettings(),
        getServerWholesaleConfig(),
    ]);

    const storeName =
        (settings as { general?: { storeName?: string } })?.general?.storeName ||
        "BioLongevity Labs";
    const currency =
        (settings as { general?: { currency?: string } })?.general?.currency ||
        "USD";

    const maxDiscount = wholesaleConfig.tiers.length
        ? Math.max(...wholesaleConfig.tiers.map((t) => t.discountPercent))
        : 15;

    const faqs = [
        {
            question: "What is the minimum order quantity (MOQ) for wholesale pricing?",
            answer: `Automatic bulk tier discounts start at ${wholesaleConfig.moq} units per compound. You can mix and match products across the catalog in the bulk order builder or order directly from any product page.`,
        },
        {
            question: "Do quantities across variants count toward the same tier?",
            answer: wholesaleConfig.countAcrossVariants
                ? "Yes. When you add multiple strengths or package variants of the same compound, their quantities combine automatically to unlock the highest matching volume tier."
                : "Volume tiers are calculated per individual SKU and variant line item.",
        },
        {
            question: "How are wholesale orders shipped and what are the lead times?",
            answer: "In-stock bulk orders placed before 12:00 PM PT ship same business day from our USA fulfillment center with tracked priority logistics. Orders exceeding current shelf inventory ship within 3 to 5 business days.",
        },
        {
            question: "Which payment methods can we use for bulk orders?",
            answer: `Wholesale orders use our standard checkout and accept all active store payment methods, including direct bank transfers and cryptocurrency (which includes an additional ${CRYPTO_DISCOUNT_PERCENT}% product discount).`,
        },
        {
            question: "Can wholesale discounts stack with promo codes or sale prices?",
            answer: wholesaleConfig.stackWithSale
                ? "Tier discounts apply on top of active sale pricing. Promo code stacking is governed by current store policy."
                : "When a compound is already on sale, our pricing engine automatically gives you whichever price is lower—the sale price or the wholesale tier discount. Promo codes do not stack on top of bulk tiers unless enabled.",
        },
        {
            question: "What is the return and replacement policy on bulk orders?",
            answer: "All wholesale shipments are covered by our 60-day research replacement guarantee and include batch-specific Certificate of Analysis (COA) verification.",
        },
    ];

    const breadcrumbSchema = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
            { "@type": "ListItem", position: 2, name: "Wholesale", item: `${SITE_URL}/wholesale` },
        ],
    };

    const faqSchema = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: {
                "@type": "Answer",
                text: faq.answer,
            },
        })),
    };

    const steps = [
        {
            icon: ClipboardList,
            step: "Step 1",
            title: "Choose Products",
            desc: "Browse peptides, bioregulators, capsules, or creams and pick your concentrations.",
        },
        {
            icon: Layers,
            step: "Step 2",
            title: "Set Quantities",
            desc: `Enter ${wholesaleConfig.moq}+ units per SKU in the builder below or paste a CSV list.`,
        },
        {
            icon: CreditCard,
            step: "Step 3",
            title: "Checkout as Usual",
            desc: "Tier savings calculate automatically in your cart and are verified server-side at checkout.",
        },
        {
            icon: PackageCheck,
            step: "Step 4",
            title: "Fast USA Dispatch",
            desc: "Tracked laboratory delivery with batch-matched COA documentation.",
        },
    ];

    return (
        <main className="min-h-screen bg-white pt-10 pb-24">
            <WholesalePageTracker />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
            />

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-20">
                {/* Breadcrumb */}
                <nav
                    aria-label="Breadcrumb"
                    className="flex items-center gap-2 text-[11px] font-black uppercase tracking-widest text-slate-400"
                >
                    <Link href="/" className="hover:text-primary transition-colors">
                        Home
                    </Link>
                    <ChevronRight className="w-3.5 h-3.5" />
                    <span className="text-slate-900">Wholesale &amp; Bulk</span>
                </nav>

                {/* 1. Hero */}
                <section className="rounded-[40px] bg-slate-900 text-white px-6 py-14 sm:px-12 sm:py-20 relative overflow-hidden">
                    <div className="absolute inset-0 bg-gradient-to-br from-primary/20 via-transparent to-sky-500/10 pointer-events-none" />
                    <div className="relative z-10 max-w-3xl space-y-6">
                        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/20 border border-primary/30 text-[11px] font-black uppercase tracking-widest text-sky-300">
                            <Building2 className="w-3.5 h-3.5" />
                            Public Bulk Ordering · No Approval Gate
                        </div>
                        <h1 className="text-4xl sm:text-6xl font-black tracking-tight leading-[1.05]">
                            Wholesale &amp; Bulk Orders
                        </h1>
                        <p className="text-base sm:text-lg text-slate-300 font-medium leading-relaxed">
                            Order research-grade peptides and bioregulators from {storeName} in bulk ({currency}) with automatic volume savings up to {maxDiscount}% starting at {wholesaleConfig.moq} units—no account approval required.
                        </p>
                        <div className="flex flex-wrap gap-4 pt-2">
                            <a
                                href="#bulk-builder"
                                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary px-7 py-4 text-xs font-black uppercase tracking-widest text-white hover:bg-sky-500 transition-colors shadow-xl shadow-primary/25 min-h-[48px]"
                            >
                                Shop Wholesale Products
                                <ArrowRight className="w-4 h-4" />
                            </a>
                            <a
                                href="#custom-quote"
                                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-7 py-4 text-xs font-black uppercase tracking-widest text-white hover:bg-white/20 transition-colors min-h-[48px]"
                            >
                                Ask About Large Orders
                            </a>
                        </div>
                    </div>
                </section>

                {/* 2. Tier Pricing Table (sourced from pricing engine) */}
                <section aria-labelledby="tiers-heading" className="space-y-8">
                    <div className="max-w-2xl">
                        <p className="text-xs font-black uppercase tracking-widest text-primary mb-2">
                            Transparent Volume Schedule
                        </p>
                        <h2 id="tiers-heading" className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                            Automatic Quantity Tier Pricing
                        </h2>
                        <p className="text-slate-600 mt-2 text-sm sm:text-base">
                            Discounts apply automatically on product pages, in the bulk builder, and at checkout. All prices are validated server-side.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                        {wholesaleConfig.tiers.map((tier) => {
                            const rangeText = tier.maxQty
                                ? `${tier.minQty} – ${tier.maxQty} units`
                                : `${tier.minQty}+ units`;
                            const isHighlighted = tier.discountPercent >= maxDiscount && tier.discountPercent > 0;
                            return (
                                <div
                                    key={tier.id}
                                    className={`rounded-3xl p-7 border flex flex-col justify-between transition-all ${
                                        isHighlighted
                                            ? "bg-slate-900 text-white border-slate-900 shadow-xl"
                                            : "bg-slate-50 text-slate-900 border-slate-200"
                                    }`}
                                >
                                    <div>
                                        <p
                                            className={`text-[11px] font-black uppercase tracking-widest ${
                                                isHighlighted ? "text-sky-300" : "text-primary"
                                            }`}
                                        >
                                            {tier.label}
                                        </p>
                                        <p className="text-3xl sm:text-4xl font-black mt-3 tracking-tight">
                                            {tier.discountPercent > 0 ? `${tier.discountPercent}% OFF` : "Standard"}
                                        </p>
                                        <p
                                            className={`text-sm font-bold mt-2 ${
                                                isHighlighted ? "text-slate-300" : "text-slate-600"
                                            }`}
                                        >
                                            {rangeText}
                                        </p>
                                    </div>
                                    <p
                                        className={`text-xs mt-6 pt-4 border-t ${
                                            isHighlighted
                                                ? "border-white/10 text-slate-300"
                                                : "border-slate-200 text-slate-500"
                                        }`}
                                    >
                                        {tier.discountPercent > 0
                                            ? "Applied automatically in cart & checkout"
                                            : "Single-unit & small-batch orders"}
                                    </p>
                                </div>
                            );
                        })}
                    </div>
                </section>

                {/* 3. How It Works */}
                <section aria-labelledby="how-it-works-heading" className="space-y-8">
                    <div>
                        <p className="text-xs font-black uppercase tracking-widest text-primary mb-2">
                            Procurement Workflow
                        </p>
                        <h2 id="how-it-works-heading" className="text-3xl font-black text-slate-900 tracking-tight">
                            How Bulk Ordering Works
                        </h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        {steps.map((item) => (
                            <div
                                key={item.step}
                                className="rounded-3xl border border-slate-200 bg-white p-6 space-y-3"
                            >
                                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                                    <item.icon className="w-6 h-6" />
                                </div>
                                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                                    {item.step}
                                </p>
                                <h3 className="text-lg font-black text-slate-900">{item.title}</h3>
                                <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                            </div>
                        ))}
                    </div>
                </section>

                {/* 4. Bulk Order Builder */}
                <section id="bulk-builder" aria-labelledby="builder-heading" className="scroll-mt-24 space-y-6">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                        <div>
                            <p className="text-xs font-black uppercase tracking-widest text-primary mb-2">
                                Multi-SKU Rapid Order Pad
                            </p>
                            <h2 id="builder-heading" className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                                Interactive Bulk Order Builder
                            </h2>
                            <p className="text-slate-600 text-sm sm:text-base mt-1">
                                Filter by category, select variants, enter quantities with your keyboard or paste SKU lines, and add everything to your cart at once.
                            </p>
                        </div>
                        <Link
                            href="/shop?wholesale=1"
                            className="text-xs font-black uppercase tracking-widest text-primary hover:underline shrink-0"
                        >
                            Or browse wholesale view in Shop →
                        </Link>
                    </div>

                    <WholesaleBuilderShell
                        products={products}
                        wholesaleConfig={wholesaleConfig}
                        currency={currency}
                    />
                </section>

                {/* 5. Benefits & Trust */}
                <section aria-labelledby="trust-heading" className="rounded-[36px] border border-slate-200 bg-slate-50 p-8 sm:p-12 space-y-8">
                    <div className="max-w-2xl">
                        <h2 id="trust-heading" className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                            Built for Laboratory Procurement &amp; Institutional Consistency
                        </h2>
                        <p className="text-sm text-slate-600 mt-2">
                            Every bulk order uses {storeName}&apos;s verified checkout, encrypted order handling, and batch-level COA tracking.
                        </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="rounded-2xl bg-white p-6 border border-slate-200 space-y-2">
                            <Lock className="w-6 h-6 text-primary" />
                            <h3 className="text-base font-black text-slate-900">Verified Store Checkout</h3>
                            <p className="text-sm text-slate-600">
                                Complete orders with direct transfers or cryptocurrency (extra {CRYPTO_DISCOUNT_PERCENT}% off product total).{" "}
                                <Link href="/shipping-and-payments" className="text-primary font-bold hover:underline">
                                    Payment details
                                </Link>
                            </p>
                        </div>
                        <div className="rounded-2xl bg-white p-6 border border-slate-200 space-y-2">
                            <Truck className="w-6 h-6 text-primary" />
                            <h3 className="text-base font-black text-slate-900">USA Fulfillment &amp; Tracking</h3>
                            <p className="text-sm text-slate-600">
                                Orders placed before 12 PM PT dispatch same business day with tracked domestic and international options.{" "}
                                <Link href="/shipping-and-payments" className="text-primary font-bold hover:underline">
                                    Shipping schedule
                                </Link>
                            </p>
                        </div>
                        <div className="rounded-2xl bg-white p-6 border border-slate-200 space-y-2">
                            <ShieldCheck className="w-6 h-6 text-primary" />
                            <h3 className="text-base font-black text-slate-900">Batch COA &amp; 60-Day Guarantee</h3>
                            <p className="text-sm text-slate-600">
                                HPLC-verified purity reports and our 60-day research replacement promise on every shipment.{" "}
                                <Link href="/refunds" className="text-primary font-bold hover:underline">
                                    Return policy
                                </Link>
                            </p>
                        </div>
                    </div>
                </section>

                {/* 6. Editorial SEO Content (350-500 words) */}
                <section aria-labelledby="guide-heading" className="max-w-4xl space-y-5 text-slate-700 leading-relaxed">
                    <h2 id="guide-heading" className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                        Who {storeName} Bulk &amp; Wholesale Ordering Serves
                    </h2>
                    <p>
                        Academic research laboratories, longevity institutes, formulation teams, and multi-study procurement managers frequently need consistent compound lots without waiting weeks for manual account approvals or custom invoicing. {storeName} opens wholesale volume pricing publicly across our catalog of{" "}
                        <Link href="/shop?category=Peptide%20Vials" className="text-primary font-semibold hover:underline">
                            lyophilized peptide vials
                        </Link>
                        ,{" "}
                        <Link href="/shop/bioregulators" className="text-primary font-semibold hover:underline">
                            Khavinson-style bioregulators
                        </Link>
                        , capsules, and topical research matrices.
                    </p>
                    <h3 className="text-xl font-black text-slate-900 pt-2">
                        How Volume Tiers &amp; Cross-Variant Aggregation Work
                    </h3>
                    <p>
                        Pricing scales transparently across four tiers starting at {wholesaleConfig.moq} units. Rather than forcing you to negotiate each SKU individually, our pricing engine calculates discounts in exact minor currency units and applies the best eligible price automatically in your bag and at checkout. If a product is currently on a promotional sale, the system compares the sale price against the tier discount so you always receive the lowest rate without unexpected calculation discrepancies.
                    </p>
                    <p>
                        When your protocol spans multiple vial strengths or packaging counts of the same compound, quantities combine across variants so your lab hits higher discount tiers faster. For large institutional runs of 500+ units or dedicated lot reservations, use the quote request block below and our procurement team will coordinate batch allocation, lead times, and cold-chain or priority shipping.
                    </p>
                    <p className="text-xs font-black uppercase tracking-widest text-amber-800 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3">
                        All compounds supplied by {storeName} are strictly for laboratory research use only (RUO). Not for human or veterinary administration.
                    </p>
                </section>

                {/* 7. Large-Order Contact Block */}
                <section id="custom-quote" aria-labelledby="quote-heading" className="scroll-mt-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                    <div className="lg:col-span-5 space-y-5">
                        <p className="text-xs font-black uppercase tracking-widest text-primary">
                            Institutional &amp; 500+ Unit Desk
                        </p>
                        <h2 id="quote-heading" className="text-3xl font-black text-slate-900 tracking-tight">
                            Need Custom Batch Allocation or 500+ Units?
                        </h2>
                        <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
                            Tell us which compounds and quantities your laboratory requires. We respond within 24 hours with batch availability, lot reservation options, and custom volume pricing.
                        </p>
                        <ul className="space-y-3 text-sm font-semibold text-slate-700">
                            <li className="flex items-center gap-2.5">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                Dedicated batch reservation for multi-month studies
                            </li>
                            <li className="flex items-center gap-2.5">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                Full HPLC Certificate of Analysis documentation
                            </li>
                            <li className="flex items-center gap-2.5">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                Same-day USA dispatch on stocked inventory
                            </li>
                        </ul>
                        <div className="pt-2 flex flex-wrap gap-3 text-xs font-black uppercase tracking-widest">
                            <Link href="/research" className="text-primary hover:underline">
                                Read Research Library →
                            </Link>
                            <Link href="/support" className="text-slate-600 hover:text-primary hover:underline">
                                Customer Support →
                            </Link>
                        </div>
                    </div>

                    <div className="lg:col-span-7">
                        <WholesaleInquiryForm
                            whatsappNumber={wholesaleConfig.whatsappNumber}
                            storeName={storeName}
                        />
                    </div>
                </section>

                {/* 8. FAQ */}
                <section aria-labelledby="faq-heading" className="space-y-8">
                    <div className="max-w-2xl">
                        <p className="text-xs font-black uppercase tracking-widest text-primary mb-2">
                            Frequently Asked Questions
                        </p>
                        <h2 id="faq-heading" className="text-3xl font-black text-slate-900 tracking-tight">
                            Wholesale &amp; Bulk Ordering FAQ
                        </h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {faqs.map((faq) => (
                            <div
                                key={faq.question}
                                className="rounded-3xl border border-slate-200 bg-white p-6 space-y-2.5"
                            >
                                <h3 className="text-base font-black text-slate-900">{faq.question}</h3>
                                <p className="text-sm text-slate-600 leading-relaxed">{faq.answer}</p>
                            </div>
                        ))}
                    </div>
                </section>

                {/* 9. Final CTA Band */}
                <section className="rounded-[36px] bg-primary text-white p-8 sm:p-12 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="space-y-2 max-w-xl">
                        <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                            Ready to Place Your Bulk Research Order?
                        </h2>
                        <p className="text-sm sm:text-base text-white/90 font-medium">
                            Build your multi-product shipment above or filter our main catalog for wholesale-eligible compounds.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-3 shrink-0">
                        <a
                            href="#bulk-builder"
                            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-6 py-4 text-xs font-black uppercase tracking-widest text-slate-900 hover:bg-slate-100 transition-colors min-h-[48px]"
                        >
                            Open Bulk Builder
                        </a>
                        <Link
                            href="/shop?wholesale=1"
                            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-6 py-4 text-xs font-black uppercase tracking-widest text-white hover:bg-slate-800 transition-colors min-h-[48px]"
                        >
                            Shop Catalog
                        </Link>
                    </div>
                </section>
            </div>
        </main>
    );
}
