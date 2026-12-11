import { Metadata } from "next";
import { canonicalPath } from "@/lib/seo";
import { OG_IMAGE, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Wholesale & Bulk Research Peptides",
  description:
    "Order wholesale research peptides and bioregulators in bulk at BioLongevity Labs. Automatic volume tier discounts starting at 10 units with USA fulfillment.",
  alternates: canonicalPath("/wholesale"),
  openGraph: {
    title: "Wholesale & Bulk Research Peptides | BioLongevity Labs",
    description:
      "Public bulk pricing and multi-SKU order builder for USA-made research peptides and bioregulators. Research use only.",
    url: `${SITE_URL}/wholesale`,
    siteName: "BioLongevity Labs",
    type: "website",
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "Wholesale & Bulk Research Peptides | BioLongevity Labs",
    description:
      "Automatic quantity-tier discounts starting at 10 units on research-grade peptides and bioregulators.",
    images: [OG_IMAGE.url],
  },
};

export default function WholesaleLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
