import React from "react";
import Image from "next/image";
import Link from "next/link";
import { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Calendar } from "lucide-react";
import { getPublishedResearchPosts, slugifyCategory } from "@/lib/research-posts";
import { canonicalPath } from "@/lib/seo";
import { SITE_URL, OG_IMAGE } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const allPosts = await getPublishedResearchPosts();
  const matching = allPosts.filter((p) => slugifyCategory(p.category) === slug);

  if (matching.length === 0) {
    return {
      title: "Category Not Found | BioLongevity Labs",
      robots: { index: false, follow: false },
    };
  }

  const displayName = matching[0].category;
  // Indexable only when archive holds enough unique posts (Phase 1 rule)
  const indexable = matching.length >= 3;

  return {
    title: `${displayName} Articles | BioLongevity Labs`,
    description: `Laboratory research articles and technical guides covering ${displayName} for in vitro peptide investigation.`,
    alternates: canonicalPath(`/research/category/${slug}`),
    robots: indexable ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: {
      title: `${displayName} Articles | BioLongevity Labs`,
      description: `Laboratory research articles covering ${displayName}.`,
      url: `${SITE_URL}/research/category/${slug}`,
      siteName: "BioLongevity Labs",
      type: "website",
      images: [OG_IMAGE],
    },
  };
}

export default async function ResearchCategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const allPosts = await getPublishedResearchPosts();
  const matching = allPosts.filter((p) => slugifyCategory(p.category) === slug);

  if (matching.length === 0) {
    notFound();
  }

  const categoryName = matching[0].category;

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
                name: categoryName,
                item: `${SITE_URL}/research/category/${slug}`,
              },
            ],
          }),
        }}
      />

      <section className="bg-slate-900 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <Link
            href="/research"
            className="inline-flex items-center text-sm font-bold text-primary hover:text-white transition-colors mb-6"
          >
            <ArrowLeft className="w-4 h-4 mr-1.5" />
            All Research Articles
          </Link>
          <h1 className="text-3xl md:text-5xl font-black text-white tracking-tight">
            {categoryName}
          </h1>
          <p className="text-slate-300 mt-3 text-lg">
            {matching.length} published research {matching.length === 1 ? "article" : "articles"} in this topic archive.
          </p>
        </div>
      </section>

      <section className="py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {matching.map((post) => (
              <Link key={post.id || post.slug} href={`/research/${post.slug}`} className="group block h-full">
                <div className="bg-white rounded-3xl overflow-hidden border border-slate-200 hover:border-primary/50 transition-all duration-300 hover:shadow-xl hover:-translate-y-1 h-full flex flex-col">
                  <div className="relative h-52 w-full overflow-hidden">
                    <Image
                      src={post.imageUrl}
                      alt={post.featuredImageAlt || post.title}
                      fill
                      unoptimized={post.imageUrl.endsWith(".svg")}
                      className="object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="p-6 flex flex-col flex-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-medium mb-3">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>
                        {new Date(post.date).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 mb-3 group-hover:text-primary transition-colors line-clamp-2">
                      {post.title}
                    </h2>
                    <p className="text-slate-600 text-sm mb-6 flex-1 line-clamp-3">{post.excerpt}</p>
                    <span className="inline-flex items-center text-primary font-bold text-sm uppercase tracking-wider mt-auto">
                      Read Article <ArrowRight className="w-4 h-4 ml-1" />
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
