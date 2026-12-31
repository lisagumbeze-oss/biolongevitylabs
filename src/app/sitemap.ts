import { MetadataRoute } from 'next';
import { products } from '@/data/products';
import { getStaticAndLocalResearchPosts, slugifyCategory } from '@/lib/research-posts';
import { SITE_URL } from '@/lib/seo';
import { assignSlugsToProducts } from '@/lib/product-slug';

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: SITE_URL, lastModified: new Date(), changeFrequency: 'weekly', priority: 1.0 },
    { url: `${SITE_URL}/shop`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/about`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE_URL}/research`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
    { url: `${SITE_URL}/research/editorial-standards`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE_URL}/peptide-guide`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.75 },
    { url: `${SITE_URL}/protocol-finder`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.65 },
    { url: `${SITE_URL}/resources/peptide-calculator`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/support`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/support/faq`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.75 },
    { url: `${SITE_URL}/shop/bioregulators`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.85 },
    { url: `${SITE_URL}/wholesale`, lastModified: new Date(), changeFrequency: 'weekly', priority: 0.85 },
    { url: `${SITE_URL}/terms`, lastModified: new Date(), changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/shipping-and-payments`, lastModified: new Date(), changeFrequency: 'yearly', priority: 0.3 },
    { url: `${SITE_URL}/how-to-pay-with-crypto`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE_URL}/refunds`, lastModified: new Date(), changeFrequency: 'yearly', priority: 0.3 },
  ];

  const productRoutes: MetadataRoute.Sitemap = assignSlugsToProducts(products).map((product) => ({
    url: `${SITE_URL}/product/${product.slug}`,
    lastModified: new Date(),
    changeFrequency: 'daily',
    priority: 0.8,
  }));

  const allPosts = getStaticAndLocalResearchPosts();
  const researchRoutes: MetadataRoute.Sitemap = allPosts.map((post) => ({
    url: `${SITE_URL}/research/${post.slug}`,
    lastModified: new Date(post.dateModified || post.date),
    changeFrequency: 'monthly',
    priority: 0.7,
  }));

  // Only include category pages with >= 3 posts (matches indexability threshold)
  const categoryCounts = new Map<string, number>();
  for (const post of allPosts) {
    const slug = slugifyCategory(post.category || 'Peptide Research');
    categoryCounts.set(slug, (categoryCounts.get(slug) ?? 0) + 1);
  }
  const categoryRoutes: MetadataRoute.Sitemap = Array.from(categoryCounts.entries())
    .filter(([, count]) => count >= 3)
    .map(([slug]) => ({
      url: `${SITE_URL}/research/category/${slug}`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.65,
    }));

  return [...staticRoutes, ...productRoutes, ...researchRoutes, ...categoryRoutes];
}
