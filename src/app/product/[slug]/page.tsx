import { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { canonicalPath } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";
import { getProductBySlugOrId } from "@/lib/catalog-product";
import { productPath } from "@/lib/product-slug";
import {
    getProductSeo,
    buildFaqPageSchema,
    productPageUrl,
} from "@/lib/product-seo";
import { getServerWholesaleConfig } from "@/lib/wholesale-server";
import { fromCents, getTiers, getUnitPrice } from "@/lib/wholesale";
import ProductDetailsView from "./ProductDetailsView";

export const dynamic = "force-dynamic";

interface Props {
    params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { slug } = await params;
    const product = await getProductBySlugOrId(slug);

    if (!product) {
        return {
            title: "Product Not Found",
            robots: { index: false, follow: false },
        };
    }

    const seo = getProductSeo(product.id);
    const title =
        seo?.metaTitle ??
        (product.name.includes("for Research") ? product.name : `${product.name} for Research`);
    const plainDescription = (product.description || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const fallbackDescription = `${product.name} research compound for laboratory investigation. Research use only, not for human or veterinary use.`.slice(0, 160);
    const description = (seo?.metaDescription ?? plainDescription.substring(0, 160)) || fallbackDescription;
    const path = productPath(product);
    const imageUrl = product.image.startsWith("http") ? product.image : `${SITE_URL}${product.image}`;

    return {
        title,
        description,
        alternates: canonicalPath(path),
        openGraph: {
            title: `${title} | BioLongevity Labs`,
            description,
            url: `${SITE_URL}${path}`,
            siteName: "BioLongevity Labs",
            type: "website",
            images: [
                {
                    url: imageUrl,
                    width: 1200,
                    height: 630,
                    alt: product.name,
                },
            ],
        },
        twitter: {
            card: "summary_large_image",
            title,
            description,
            images: [imageUrl],
        },
    };
}

export default async function ProductDetailsPage({ params }: Props) {
    const { slug } = await params;
    const product = await getProductBySlugOrId(slug);

    if (!product) notFound();

    const canonicalSlug = product.slug!;
    if (slug !== canonicalSlug) {
        redirect(`/product/${canonicalSlug}`);
    }

    const seo = getProductSeo(product.id);
    const pageUrl = productPageUrl(product);
    const path = productPath(product);
    const wholesaleConfig = await getServerWholesaleConfig();
    const baseDisplayPrice = product.isVariable && product.minPrice ? product.minPrice : product.price;
    const tiers = getTiers(product, wholesaleConfig);
    const tierOffers = tiers.map((tier) => {
        const priced = getUnitPrice(product, tier.minQty, wholesaleConfig, {
            variantPrice: baseDisplayPrice,
        });
        return {
            "@type": "Offer",
            name: `${tier.label} (${tier.minQty}${tier.maxQty ? `–${tier.maxQty}` : "+"} units)`,
            url: `${SITE_URL}${path}`,
            priceCurrency: "USD",
            price: priced.unitPrice.toFixed(2),
            priceValidUntil: "2026-12-31",
            availability:
                product.stockStatus === "Out of Stock"
                    ? "https://schema.org/OutOfStock"
                    : "https://schema.org/InStock",
            itemCondition: "https://schema.org/NewCondition",
            eligibleQuantity: {
                "@type": "QuantitativeValue",
                minValue: tier.minQty,
                ...(tier.maxQty ? { maxValue: tier.maxQty } : {}),
            },
            seller: {
                "@type": "Organization",
                name: "BioLongevity Labs",
            },
        };
    });

    const lowestTierPrice =
        tierOffers.length > 0
            ? Math.min(...tierOffers.map((o) => Number(o.price)))
            : baseDisplayPrice;
    const highestTierPrice =
        tierOffers.length > 0
            ? Math.max(...tierOffers.map((o) => Number(o.price)))
            : baseDisplayPrice;

    const productOffersSchema =
        tierOffers.length > 1
            ? {
                  "@type": "AggregateOffer",
                  url: `${SITE_URL}${path}`,
                  priceCurrency: "USD",
                  lowPrice: lowestTierPrice.toFixed(2),
                  highPrice: highestTierPrice.toFixed(2),
                  offerCount: tierOffers.length,
                  offers: tierOffers,
              }
            : {
                  "@type": "Offer",
                  url: `${SITE_URL}${path}`,
                  priceCurrency: "USD",
                  price: fromCents(Math.round(baseDisplayPrice * 100)).toFixed(2),
                  priceValidUntil: "2026-12-31",
                  availability:
                      product.stockStatus === "Out of Stock"
                          ? "https://schema.org/OutOfStock"
                          : "https://schema.org/InStock",
                  itemCondition: "https://schema.org/NewCondition",
                  seller: {
                      "@type": "Organization",
                      name: "BioLongevity Labs",
                  },
              };

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                    __html: JSON.stringify({
                        "@context": "https://schema.org",
                        "@type": "BreadcrumbList",
                        itemListElement: [
                            {
                                "@type": "ListItem",
                                position: 1,
                                name: "Home",
                                item: `${SITE_URL}/`,
                            },
                            {
                                "@type": "ListItem",
                                position: 2,
                                name: "Shop",
                                item: `${SITE_URL}/shop`,
                            },
                            {
                                "@type": "ListItem",
                                position: 3,
                                name: product.name,
                                item: `${SITE_URL}${path}`,
                            },
                        ],
                    }),
                }}
            />

            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                    __html: JSON.stringify({
                        "@context": "https://schema.org",
                        "@type": "Product",
                        name: product.name,
                        image: product.image.startsWith("http") ? product.image : `${SITE_URL}${product.image}`,
                        description: product.description,
                        sku: product.id,
                        mpn: product.id,
                        brand: {
                            "@type": "Brand",
                            name: "BioLongevity Labs",
                        },
                        category: product.category,
                        offers: productOffersSchema,
                    }),
                }}
            />
            {seo?.faqs.length ? (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{
                        __html: JSON.stringify(buildFaqPageSchema(seo.faqs, pageUrl)),
                    }}
                />
            ) : null}
            <ProductDetailsView slug={canonicalSlug} initialProduct={product} key={canonicalSlug} />
        </>
    );
}
