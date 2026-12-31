import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, FlaskConical, Search, ShoppingBag, Layers } from "lucide-react";
import ContactChannelIcons from "@/components/contact/ContactChannelIcons";

export const metadata: Metadata = {
  title: "Page Not Found (404)",
  description:
    "The requested page could not be found on BioLongevity Labs. Browse research peptides, wholesale bulk tiers, or our research library.",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <section className="min-h-[70vh] flex items-center justify-center px-4 py-20 bg-white">
      <div className="max-w-xl w-full text-center space-y-6">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
          <FlaskConical className="w-8 h-8" />
        </div>
        <p className="text-xs font-black uppercase tracking-widest text-primary">
          Error 404
        </p>
        <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-slate-900">
          Page Not Found
        </h1>
        <p className="text-slate-600 text-base leading-relaxed">
          The URL you requested may have moved or no longer exists. Use the links below to explore our catalog, bulk wholesale builder, or scientific articles.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
          <Link
            href="/shop"
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-4 text-xs font-black uppercase tracking-widest text-white hover:bg-sky-500 transition-colors min-h-[48px]"
          >
            <ShoppingBag className="w-4 h-4" />
            Browse Shop
          </Link>
          <Link
            href="/wholesale"
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-6 py-4 text-xs font-black uppercase tracking-widest text-white hover:bg-slate-800 transition-colors min-h-[48px]"
          >
            <Layers className="w-4 h-4" />
            Wholesale &amp; Bulk
          </Link>
          <Link
            href="/research"
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-6 py-4 text-xs font-black uppercase tracking-widest text-slate-800 hover:border-primary hover:text-primary transition-colors min-h-[48px]"
          >
            <Search className="w-4 h-4" />
            Research Articles
          </Link>
          <Link
            href="/support"
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-6 py-4 text-xs font-black uppercase tracking-widest text-slate-800 hover:border-primary hover:text-primary transition-colors min-h-[48px]"
          >
            Customer Support
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="pt-6 border-t border-slate-100 flex justify-center">
          <ContactChannelIcons
            location="not_found"
            variant="compact"
            caption="Need help finding a compound?"
            pageType="404"
            params={{
              ctx: "general",
              page: "/404",
              title: "Page Not Found",
            }}
          />
        </div>
      </div>
    </section>
  );
}
