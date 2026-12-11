import type { Metadata } from "next";
import { OG_IMAGE, SITE_URL } from "@/lib/site";

export { SITE_URL };

export const ORG_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

/** Build alternates.canonical for a public path (e.g. "/shop"). */
export function canonicalPath(path: string): Metadata["alternates"] {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return { canonical: `${SITE_URL}${normalized}` };
}

export interface PageMetadataOptions {
  title: string;
  description: string;
  path: string;
  type?: "website" | "article";
  image?: {
    url: string;
    width?: number;
    height?: number;
    alt?: string;
  };
  noIndex?: boolean;
}

/** Shared Next.js Metadata builder for canonical, Open Graph, and Twitter Card tags. */
export function buildPageMetadata({
  title,
  description,
  path,
  type = "website",
  image = OG_IMAGE,
  noIndex = false,
}: PageMetadataOptions): Metadata {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const fullUrl = normalized === "/" ? SITE_URL : `${SITE_URL}${normalized}`;
  const ogTitle = title.includes("BioLongevity Labs")
    ? title
    : `${title} | BioLongevity Labs`;

  return {
    title,
    description,
    alternates: canonicalPath(normalized),
    openGraph: {
      title: ogTitle,
      description,
      url: fullUrl,
      siteName: "BioLongevity Labs",
      locale: "en_US",
      type,
      images: [
        {
          url: image.url,
          width: image.width ?? 1200,
          height: image.height ?? 630,
          alt: image.alt ?? ogTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description,
      images: [image.url],
    },
    ...(noIndex ? { robots: { index: false, follow: false } } : {}),
  };
}

/** Unified site-wide JSON-LD entity graph linking Organization and WebSite via @id. */
export function buildOrganizationGraph() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": ORG_ID,
        name: "BioLongevity Labs",
        url: SITE_URL,
        email: "support@biolongevitylabss.com",
        description:
          "USA-based supplier of third-party HPLC-tested research peptides, bioregulators, and laboratory compounds for in vitro research only.",
        logo: {
          "@type": "ImageObject",
          url: `${SITE_URL}/icon.png`,
          width: 512,
          height: 512,
        },
        image: `${SITE_URL}${OG_IMAGE.url}`,
        contactPoint: [
          {
            "@type": "ContactPoint",
            contactType: "customer support",
            email: "support@biolongevitylabss.com",
            url: `${SITE_URL}/support`,
            availableLanguage: ["English"],
          },
        ],
        sameAs: [
          "https://twitter.com/biolongevity",
          "https://instagram.com/biolongevity",
          "https://facebook.com/biolongevity",
        ],
      },
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        name: "BioLongevity Labs",
        url: SITE_URL,
        publisher: { "@id": ORG_ID },
        inLanguage: "en-US",
        potentialAction: {
          "@type": "SearchAction",
          target: `${SITE_URL}/shop?search={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };
}
