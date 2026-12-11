import React from "react";
import Link from "next/link";
import { Metadata } from "next";
import { ArrowLeft, ShieldCheck, FlaskConical, FileCheck2, Scale } from "lucide-react";
import { buildPageMetadata } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = buildPageMetadata({
  title: "Editorial & Research Standards",
  description:
    "How BioLongevity Labs verifies scientific facts, Certificates of Analysis (COAs), Research Use Only (RUO) compliance, and editorial accuracy across all research articles.",
  path: "/research/editorial-standards",
});

export default function EditorialStandardsPage() {
  return (
    <div className="bg-background min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
              { "@type": "ListItem", position: 2, name: "Research", item: `${SITE_URL}/research` },
              {
                "@type": "ListItem",
                position: 3,
                name: "Editorial Standards",
                item: `${SITE_URL}/research/editorial-standards`,
              },
            ],
          }),
        }}
      />

      <section className="bg-slate-900 py-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <Link
            href="/research"
            className="inline-flex items-center text-sm font-bold text-primary hover:text-white transition-colors mb-6"
          >
            <ArrowLeft className="w-4 h-4 mr-1.5" />
            Back to Research Knowledge Base
          </Link>
          <h1 className="text-3xl md:text-5xl font-black text-white tracking-tight">
            Editorial &amp; Research Documentation Standards
          </h1>
          <p className="text-slate-300 mt-4 text-lg">
            Every article published in the BioLongevity Labs Knowledge Base adheres to strict Research Use Only (RUO) compliance, factual grounding, and automated verification gates.
          </p>
        </div>
      </section>

      <section className="py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-4">
            <div className="flex items-center gap-3 text-primary font-black uppercase tracking-wider text-xs">
              <ShieldCheck className="w-5 h-5" />
              1. Strict Research Use Only (RUO) Scope
            </div>
            <h2 className="text-2xl font-black text-slate-900">Zero Clinical or Dosing Claims</h2>
            <p className="text-slate-600 leading-relaxed">
              BioLongevity Labs supplies peptides, bioregulators, and laboratory compounds strictly for in vitro laboratory research and analytical evaluation. Our editorial pipeline enforces an automated quarantine gate that blocks any human or veterinary dosing guidance, clinical efficacy claims, or disease-treatment statements.
            </p>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-4">
            <div className="flex items-center gap-3 text-primary font-black uppercase tracking-wider text-xs">
              <FileCheck2 className="w-5 h-5" />
              2. Factual Grounding &amp; Catalog Verification
            </div>
            <h2 className="text-2xl font-black text-slate-900">Verified SKUs, Policies, and Primary Sources</h2>
            <p className="text-slate-600 leading-relaxed">
              All statements regarding BioLongevity Labs products, purity testing (HPLC and Mass Spectrometry), batch-specific Certificates of Analysis (COAs), USA synthesis, shipping thresholds, and public 10+ unit wholesale tiers are verified directly against our canonical catalog and policy records. External scientific concepts reference primary literature or institutional repositories such as PubMed, PubChem, and NIST.
            </p>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm space-y-4">
            <div className="flex items-center gap-3 text-primary font-black uppercase tracking-wider text-xs">
              <FlaskConical className="w-5 h-5" />
              3. AI-Assisted Drafting &amp; Automated Quality Gates
            </div>
            <h2 className="text-2xl font-black text-slate-900">Transparency &amp; Continuous Refresh</h2>
            <p className="text-slate-600 leading-relaxed">
              Selected reference guides are drafted with AI assistance and must pass a 10-point automated verification suite covering grounding, sensitive-claims detection, link integrity, schema validity, and originality before publication. Articles are periodically flagged for review and updated with a new modification date when analytical standards or catalog records change.
            </p>
          </div>

          <div className="bg-slate-50 rounded-3xl border border-slate-200 p-8 space-y-4">
            <div className="flex items-center gap-3 text-slate-700 font-black uppercase tracking-wider text-xs">
              <Scale className="w-5 h-5 text-primary" />
              Contact &amp; Corrections
            </div>
            <p className="text-slate-600 text-sm leading-relaxed">
              Researchers who identify an error, broken citation, or specification discrepancy may notify our documentation team via{" "}
              <Link href="/support" className="text-primary font-semibold hover:underline">
                Support
              </Link>{" "}
              or review our full{" "}
              <Link href="/terms" className="text-primary font-semibold hover:underline">
                Terms &amp; RUO Compliance Policy
              </Link>
              .
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
