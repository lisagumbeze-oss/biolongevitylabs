import React from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  User,
  Tag,
  Clock,
  ShieldCheck,
  BookOpen,
  ExternalLink,
  ArrowRight,
  ChevronRight,
} from "lucide-react";
import { products } from "@/data/products";
import AnswerCapsule from "@/components/AnswerCapsule";
import ShareActions from "@/components/research/ShareActions";
import { assignSlugsToProducts, productPath } from "@/lib/product-slug";
import { getPublishedResearchPosts, slugifyCategory } from "@/lib/research-posts";
import { estimateReadingTime, extractTocHeadings, renderMarkdown } from "@/lib/markdown";
import { SITE_URL } from "@/lib/site";
import { ORG_ID, WEBSITE_ID } from "@/lib/seo";

export const dynamic = "force-dynamic";

function toAbsoluteUrl(url: string): string {
  if (!url) return `${SITE_URL}/og-image.png`;
  return url.startsWith("http") ? url : `${SITE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const allPosts = await getPublishedResearchPosts();
  const post = allPosts.find((p) => p.slug === slug);

  if (!post) {
    notFound();
  }

  const canonicalUrl = `${SITE_URL}/research/${post.slug}`;
  const categorySlug = slugifyCategory(post.category || "Peptide Research");
  const readingTime = post.readingTimeMinutes || estimateReadingTime(post.content);
  const wordCount = post.content.trim().split(/\s+/).filter(Boolean).length;
  const tocHeadings = extractTocHeadings(post.content);
  const showToc = tocHeadings.filter((h) => h.level === 2).length >= 3;
  const bodyHtml = renderMarkdown(post.content);

  const otherPosts = allPosts
    .filter((p) => p.slug !== post.slug)
    .sort((a, b) => {
      const sameCatA = a.category === post.category ? 1 : 0;
      const sameCatB = b.category === post.category ? 1 : 0;
      return sameCatB - sameCatA;
    })
    .slice(0, 3);

  const sluggedProducts = assignSlugsToProducts(products);
  const categoryToken = (post.category || "peptide").toLowerCase().split(" ")[0];
  const relatedProducts = sluggedProducts
    .filter((p) => p.category.toLowerCase().includes(categoryToken))
    .slice(0, 3);

  const breadcrumbJsonLd = {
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
        name: "Research",
        item: `${SITE_URL}/research`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: post.category,
        item: `${SITE_URL}/research/category/${categorySlug}`,
      },
      {
        "@type": "ListItem",
        position: 4,
        name: post.title,
        item: canonicalUrl,
      },
    ],
  };

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${canonicalUrl}#article`,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": canonicalUrl,
    },
    isPartOf: { "@id": WEBSITE_ID },
    headline: post.title,
    description: post.metaDescription || post.excerpt,
    image: [toAbsoluteUrl(post.imageUrl)],
    datePublished: post.date,
    dateModified: post.dateModified || post.date,
    wordCount,
    articleSection: post.category,
    author: {
      "@type": "Person",
      name: post.author,
      url: `${SITE_URL}/research/editorial-standards`,
    },
    publisher: {
      "@id": ORG_ID,
      "@type": "Organization",
      name: "BioLongevity Labs",
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/icon.png`,
      },
    },
  };

  const faqJsonLd =
    post.faq && post.faq.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: post.faq.map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: {
              "@type": "Answer",
              text: item.answer,
            },
          })),
        }
      : null;

  const targetHref = post.targetPage || "/shop";

  return (
    <div className="bg-background min-h-screen">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      {faqJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      )}

      {/* Post Header Hero */}
      <div className="relative h-[58vh] min-h-[480px] w-full mt-20">
        <Image
          src={post.imageUrl}
          alt={post.featuredImageAlt || post.title}
          fill
          unoptimized={post.imageUrl.endsWith(".svg")}
          className="object-cover"
          priority
          fetchPriority="high"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/70 to-slate-900/30" />

        <div className="absolute inset-0 flex items-end pb-12">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 w-full relative z-10">
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-300 mb-5">
              <Link href="/" className="hover:text-white transition-colors">
                Home
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
              <Link href="/research" className="hover:text-white transition-colors">
                Research
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
              <Link href={`/research/category/${categorySlug}`} className="hover:text-white transition-colors">
                {post.category}
              </Link>
            </nav>

            <div className="flex flex-wrap items-center gap-3 text-sm text-slate-200 font-medium mb-4">
              <Link
                href={`/research/category/${categorySlug}`}
                className="bg-primary text-white text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full hover:bg-primary/90 transition-colors"
              >
                {post.category}
              </Link>
              <span className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-primary" />
                <time dateTime={post.date}>
                  {new Date(post.date).toLocaleDateString("en-US", {
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                </time>
              </span>
              {post.dateModified && post.dateModified !== post.date && (
                <>
                  <span className="text-slate-500">•</span>
                  <span className="text-xs text-slate-300">
                    Updated{" "}
                    <time dateTime={post.dateModified}>
                      {new Date(post.dateModified).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </time>
                  </span>
                </>
              )}
              <span className="text-slate-500">•</span>
              <span className="flex items-center gap-1.5">
                <User className="w-4 h-4 text-primary" /> {post.author}
              </span>
              <span className="text-slate-500">•</span>
              <span className="flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-primary" /> {readingTime} min read
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-white leading-tight tracking-tight">
              {post.title}
            </h1>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="flex flex-col lg:flex-row gap-12">
          {/* Main Content */}
          <article className="lg:w-2/3">
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-10 md:p-12 shadow-xl shadow-slate-200/50 dark:shadow-none border border-slate-100 dark:border-slate-800">
              <div className="mb-8 flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
                <Link
                  href="/research"
                  className="inline-flex items-center text-sm font-bold text-primary hover:underline"
                >
                  <ArrowLeft className="w-4 h-4 mr-1.5" />
                  Back to Research Knowledge Base
                </Link>
                <Link
                  href="/research/editorial-standards"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-primary transition-colors"
                >
                  <ShieldCheck className="w-4 h-4 text-primary" />
                  Editorial &amp; RUO Standards
                </Link>
              </div>

              {post.answerCapsule && (
                <AnswerCapsule className="mb-8">{post.answerCapsule}</AnswerCapsule>
              )}

              {showToc && (
                <nav
                  aria-label="Table of Contents"
                  className="mb-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-6"
                >
                  <p className="text-xs font-black uppercase tracking-widest text-slate-500 mb-3 flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-primary" />
                    In This Guide
                  </p>
                  <ul className="space-y-2 text-sm">
                    {tocHeadings.map((heading) => (
                      <li
                        key={heading.id}
                        className={heading.level === 3 ? "pl-4 text-slate-500" : "font-semibold text-slate-700 dark:text-slate-200"}
                      >
                        <a href={`#${heading.id}`} className="hover:text-primary transition-colors">
                          {heading.text}
                        </a>
                      </li>
                    ))}
                  </ul>
                </nav>
              )}

              <div
                className="prose prose-lg dark:prose-invert max-w-none"
                dangerouslySetInnerHTML={{ __html: bodyHtml }}
              />

              {/* Dedicated FAQ Section (matches FAQPage JSON-LD) */}
              {post.faq && post.faq.length > 0 && (
                <section aria-labelledby="faq-heading" className="mt-14 pt-10 border-t border-slate-200 dark:border-slate-800">
                  <h2 id="faq-heading" className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white mb-6 tracking-tight">
                    Frequently Asked Questions
                  </h2>
                  <div className="space-y-4">
                    {post.faq.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-6"
                      >
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
                          {item.question}
                        </h3>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed text-base">
                          {item.answer}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Sources & References */}
              {post.sources && post.sources.length > 0 && (
                <section aria-labelledby="sources-heading" className="mt-12 pt-8 border-t border-slate-200 dark:border-slate-800">
                  <h2 id="sources-heading" className="text-lg font-black uppercase tracking-wider text-slate-900 dark:text-white mb-4">
                    Sources &amp; Scientific References
                  </h2>
                  <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-600 dark:text-slate-400">
                    {post.sources.map((source, idx) => (
                      <li key={idx}>
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-primary font-semibold hover:underline"
                        >
                          <span>{source.title}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        </a>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {/* Internal Call-to-Action */}
              <div className="mt-12 rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/5 to-blue-500/5 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div>
                  <p className="text-xs font-black uppercase tracking-widest text-primary mb-1">
                    Laboratory Procurement
                  </p>
                  <h3 className="text-xl font-black text-slate-900 dark:text-white">
                    Ready to source verified research compounds?
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                    USA-made peptides and bioregulators with batch-specific HPLC &amp; MS COAs. Public wholesale starts at 10+ units.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3 shrink-0">
                  <Link
                    href={targetHref}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-primary text-white text-sm font-bold hover:bg-primary/90 transition-colors"
                  >
                    Explore Compounds <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/wholesale"
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white text-sm font-bold hover:border-primary transition-colors"
                  >
                    Wholesale Tiers
                  </Link>
                </div>
              </div>

              {/* RUO & Editorial Disclosure */}
              <div className="mt-8 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                <strong className="text-slate-700 dark:text-slate-200">Research Use Only (RUO):</strong>{" "}
                All materials and documentation supplied by BioLongevity Labs are intended strictly for in vitro laboratory research and analytical reference. Not for human or veterinary administration.
                {post.aiAssisted && (
                  <span>
                    {" "}This article was drafted with AI assistance and validated against our{" "}
                    <Link href="/research/editorial-standards" className="text-primary underline">
                      editorial and factual grounding standards
                    </Link>
                    .
                  </span>
                )}
              </div>

              {/* Tags & Sharing */}
              <div className="mt-10 pt-8 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row justify-between items-center gap-6">
                <div className="flex flex-wrap items-center gap-2">
                  <Tag className="w-4 h-4 text-slate-400 mr-1" />
                  {(post.tags && post.tags.length > 0 ? post.tags : [post.category, "Laboratory Research"]).map(
                    (tag) => (
                      <span
                        key={tag}
                        className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold px-3 py-1.5 rounded-lg"
                      >
                        {tag}
                      </span>
                    )
                  )}
                </div>

                <ShareActions title={post.title} url={canonicalUrl} />
              </div>
            </div>
          </article>

          {/* Sidebar */}
          <aside className="lg:w-1/3 space-y-8">
            <div className="bg-slate-50 dark:bg-slate-900/50 rounded-3xl p-8 border border-slate-200 dark:border-slate-800 text-center">
              <div className="w-20 h-20 rounded-full bg-primary/15 mx-auto mb-5 flex items-center justify-center text-primary border border-primary/20">
                <User className="w-9 h-9" />
              </div>
              <h2 className="text-xl font-black text-slate-900 dark:text-white mb-2">{post.author}</h2>
              <p className="text-slate-600 dark:text-slate-400 font-medium text-sm mb-6">
                Scientific documentation and COA verification team at BioLongevity Labs.
              </p>
              <Link
                href="/research/editorial-standards"
                className="block w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 font-bold py-3 rounded-xl hover:border-primary hover:text-primary transition-colors text-center text-sm"
              >
                Editorial Policy &amp; Verification
              </Link>
            </div>

            {relatedProducts.length > 0 && (
              <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200 dark:border-slate-800 shadow-sm">
                <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-widest mb-6 flex items-center gap-2">
                  <Tag className="w-4 h-4 text-primary" />
                  Related Compounds
                </h3>
                <div className="space-y-5">
                  {relatedProducts.map((p) => (
                    <Link key={p.id} href={productPath(p)} className="flex items-center gap-4 group/prod">
                      <div className="w-16 h-16 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 overflow-hidden p-2 shrink-0">
                        <img
                          src={p.image}
                          alt={p.name}
                          loading="lazy"
                          className="w-full h-full object-contain group-hover/prod:scale-110 transition-transform"
                        />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-tight line-clamp-2 leading-tight group-hover/prod:text-primary transition-colors">
                          {p.name}
                        </h4>
                        <p className="text-xs font-bold text-primary mt-1">${p.price.toFixed(2)}</p>
                      </div>
                    </Link>
                  ))}
                </div>
                <Link
                  href="/shop"
                  className="block text-center mt-8 text-xs font-black uppercase tracking-widest text-slate-500 hover:text-primary transition-colors"
                >
                  Browse Full Catalog →
                </Link>
              </div>
            )}

            <div className="bg-gradient-to-br from-primary/10 to-blue-500/10 rounded-3xl p-8 border border-primary/20">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Bulk &amp; Institutional Orders</h2>
              <p className="text-slate-600 dark:text-slate-300 font-medium mb-6 text-sm">
                Volume tiers unlock automatically at 10+ units with no account approval gate.
              </p>
              <Link
                href="/wholesale"
                className="block w-full text-center bg-primary hover:bg-primary/90 text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-primary/20 text-sm"
              >
                Open Wholesale Calculator
              </Link>
            </div>
          </aside>
        </div>
      </div>

      {/* Read More Section */}
      {otherPosts.length > 0 && (
        <div className="bg-slate-50 dark:bg-slate-950/50 py-16 border-t border-slate-200 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-10 text-center">
              Continue Reading
            </h2>
            <div className="grid md:grid-cols-3 gap-8">
              {otherPosts.map((otherPost) => (
                <Link key={otherPost.id} href={`/research/${otherPost.slug}`} className="group block">
                  <div className="bg-white dark:bg-slate-900 rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 hover:border-primary/50 transition-all duration-300 hover:shadow-xl hover:-translate-y-1 h-full flex flex-col">
                    <div className="relative h-48 w-full overflow-hidden">
                      <Image
                        src={otherPost.imageUrl}
                        alt={otherPost.featuredImageAlt || otherPost.title}
                        fill
                        unoptimized={otherPost.imageUrl.endsWith(".svg")}
                        className="object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    </div>
                    <div className="p-6 flex flex-col flex-1">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-3 group-hover:text-primary transition-colors line-clamp-2">
                        {otherPost.title}
                      </h3>
                      <p className="text-slate-600 dark:text-slate-400 text-sm mb-4 line-clamp-2">
                        {otherPost.excerpt}
                      </p>
                      <span className="text-primary text-sm font-bold uppercase tracking-wider mt-auto">
                        Read Article
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
