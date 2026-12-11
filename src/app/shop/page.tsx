import React from "react";
import ShopCatalogClient from "@/components/ShopCatalogClient";
import { getAllProducts } from "@/lib/catalog-product";
import { assignSlugsToProducts, productPath } from "@/lib/product-slug";
import { SITE_URL, WEBSITE_ID } from "@/lib/seo";

export const dynamic = "force-dynamic";

export default async function ShopPage() {
  const products = await getAllProducts().catch(() => []);
  const sluggedProducts = assignSlugsToProducts(products);

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Shop", item: `${SITE_URL}/shop` },
    ],
  };

  const collectionSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${SITE_URL}/shop#collection`,
    url: `${SITE_URL}/shop`,
    name: "Buy Research Peptides & Bioregulators Online",
    description:
      "Full catalog of USA-based research peptides, capsules, and bioregulators with third-party COA verification.",
    isPartOf: { "@id": WEBSITE_ID },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: sluggedProducts.length,
      itemListElement: sluggedProducts.slice(0, 24).map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: `${SITE_URL}${productPath(product)}`,
        name: product.name,
      })),
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionSchema) }}
      />
      <ShopCatalogClient initialProducts={sluggedProducts} />
    </>
  );
}
