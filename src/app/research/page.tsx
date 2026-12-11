import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowLeft, Calendar, User, Search, Tag, Rss, ShieldCheck } from "lucide-react";
import { getPublishedResearchPosts, slugifyCategory } from "@/lib/research-posts";
import ResearchSearchBar from "@/components/research/ResearchSearchBar";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

const POSTS_PER_PAGE = 12;

export default async function ResearchPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const resolvedParams = await searchParams;
  const query = (resolvedParams.q || "").trim();
  const requestedPage = Math.max(1, Number.parseInt(resolvedParams.page || "1", 10) || 1);

  const allPosts = await getPublishedResearchPosts();

  const categoryCounts = new Map<string, number>();
  for (const post of allPosts) {
    const cat = post.category || "Peptide Research";
    categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
  }
  const categories = Array.from(categoryCounts.entries()).sort((a, b) => b[1] - a[1]);

  const filteredPosts = query
    ? allPosts.filter((p) => {
        const q = query.toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.excerpt.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
        );
      })
    : allPosts;

  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / POSTS_PER_PAGE));
  const currentPage = Math.min(requestedPage, totalPages);
  const startIndex = (currentPage - 1) * POSTS_PER_PAGE;
  const pagePosts = filteredPosts.slice(startIndex, startIndex + POSTS_PER_PAGE);

  const showFeatured = currentPage === 1 && !query && pagePosts.length > 0;
  const featuredPost = showFeatured ? pagePosts[0] : null;
  const regularPosts = showFeatured ? pagePosts.slice(1) : pagePosts;

  const buildPageHref = (pageNum: number) => {
    const sp = new URLSearchParams();
    if (query) sp.set("q", query);
    if (pageNum > 1) sp.set("page", String(pageNum));
    const qs = sp.toString();
    return qs ? `/research?${qs}` : "/research";
  };

  return (
    <div className="bg-background min-h-screen">
      {/* Breadcrumb Schema */}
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
                name: "Research",
                item: `${SITE_URL}/research`,
              },
            ],
          }),
        }}
      />

      {/* Header Section */}
      <section className="bg-slate-900 dark:bg-slate-950 py-24 relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-primary/20 to-transparent opacity-50" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
          <div className="text-center max-w-3xl mx-auto">
            <span className="inline-block px-4 py-1.5 rounded-full bg-primary/20 text-primary font-bold tracking-widest uppercase text-xs mb-6 border border-primary/20 backdrop-blur-md">
              Knowledge Base
            </span>
            <h1 className="text-4xl md:text-6xl font-black text-white mb-6 tracking-tight">
              Peptide{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-blue-400">
                Research
              </span>
            </h1>
            <p className="text-xl text-slate-300 font-medium">
              Research-backed articles on peptide mechanisms and laboratory applications. Expert insights for scientists conducting in vitro studies.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs font-semibold text-slate-300">
              <Link
                href="/research/editorial-standards"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                Editorial &amp; RUO Standards
              </Link>
              <a
                href="/research/feed.xml"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
              >
                <Rss className="w-3.5 h-3.5 text-primary" />
                RSS Feed
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 md:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          {filteredPosts.length === 0 ? (
            <div className="text-center py-20 bg-slate-50 rounded-3xl border border-slate-200 p-10">
              <p className="text-slate-600 font-semibold mb-4">
                {query
                  ? `No research articles matched "${query}".`
                  : "No research articles are available yet. Check back soon."}
              </p>
              {query && (
                <Link
                  href="/research"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-bold"
                >
                  Clear Search
                </Link>
              )}
            </div>
          ) : (
            <>
              {/* Featured Post */}
              {featuredPost && (
                <div className="mb-20">
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-8 border-b border-slate-200 dark:border-slate-800 pb-4">
                    Latest Research
                  </h2>
                  <Link
                    href={`/research/${featuredPost.slug}`}
                    aria-label={`Read full research article: ${featuredPost.title}`}
                    className="group block"
                  >
                    <div className="grid md:grid-cols-2 gap-8 md:gap-12 items-center bg-white rounded-3xl overflow-hidden border border-slate-200 shadow-xl shadow-slate-200/50 hover:shadow-2xl hover:border-primary/50 transition-all duration-300">
                      <div className="relative h-64 md:h-full min-h-[400px] overflow-hidden">
                        <Image
                          src={featuredPost.imageUrl}
                          alt={featuredPost.featuredImageAlt || featuredPost.title}
                          fill
                          priority
                          unoptimized={featuredPost.imageUrl.endsWith(".svg")}
                          className="object-cover group-hover:scale-105 transition-transform duration-700"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-transparent to-transparent opacity-60" />
                        <div className="absolute top-6 left-6 bg-primary text-white text-xs font-bold uppercase tracking-widest px-4 py-1.5 rounded-full shadow-lg">
                          {featuredPost.category}
                        </div>
                      </div>
                      <div className="p-8 md:p-12 flex flex-col justify-center">
                        <div className="flex items-center gap-4 text-sm text-slate-500 font-medium mb-4">
                          <span className="flex items-center gap-1.5">
                            <Calendar className="w-4 h-4" />{" "}
                            {new Date(featuredPost.date).toLocaleDateString("en-US", {
                              month: "long",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </span>
                          <span className="text-slate-300">•</span>
                          <span className="flex items-center gap-1.5">
                            <User className="w-4 h-4" /> {featuredPost.author}
                          </span>
                        </div>
                        <h3 className="text-3xl md:text-4xl font-black text-slate-900 mb-6 group-hover:text-primary transition-colors leading-tight">
                          {featuredPost.title}
                        </h3>
                        <p className="text-lg text-slate-600 font-medium mb-8 line-clamp-3">
                          {featuredPost.excerpt}
                        </p>
                        <div className="inline-flex items-center text-primary font-bold text-lg group-hover:translate-x-2 transition-transform duration-300">
                          Read Full Article <ArrowRight className="w-5 h-5 ml-2" />
                        </div>
                      </div>
                    </div>
                  </Link>
                </div>
              )}

              <div className="grid lg:grid-cols-12 gap-12">
                {/* Articles Grid */}
                <div className="lg:col-span-8">
                  <div className="flex items-center justify-between mb-8 border-b border-slate-200 dark:border-slate-800 pb-4">
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                      {query ? `Results for "${query}"` : `All Articles (${filteredPosts.length})`}
                    </h2>
                    {totalPages > 1 && (
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                        Page {currentPage} of {totalPages}
                      </span>
                    )}
                  </div>

                  <div className="grid md:grid-cols-2 gap-8">
                    {regularPosts.map((post) => (
                      <Link
                        key={post.id || post.slug}
                        href={`/research/${post.slug}`}
                        aria-label={`Read more about ${post.title}`}
                        className="group block h-full"
                      >
                        <div className="bg-white rounded-3xl overflow-hidden border border-slate-200 hover:border-primary/50 transition-all duration-300 hover:shadow-xl hover:-translate-y-1 h-full flex flex-col">
                          <div className="relative h-56 w-full overflow-hidden">
                            <Image
                              src={post.imageUrl}
                              alt={post.featuredImageAlt || post.title}
                              fill
                              unoptimized={post.imageUrl.endsWith(".svg")}
                              className="object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                            <div className="absolute top-4 left-4 bg-white/90 backdrop-blur-md text-slate-900 text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full shadow-sm">
                              {post.category}
                            </div>
                          </div>
                          <div className="p-6 flex flex-col flex-1">
                            <div className="flex items-center gap-4 text-xs text-slate-500 font-medium mb-3">
                              <span className="flex items-center gap-1.5">
                                <Calendar className="w-3 h-3" />{" "}
                                {new Date(post.date).toLocaleDateString("en-US", {
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                })}
                              </span>
                            </div>
                            <h3 className="text-xl font-bold text-slate-900 mb-3 group-hover:text-primary transition-colors line-clamp-2">
                              {post.title}
                            </h3>
                            <p className="text-slate-600 font-medium text-sm mb-6 flex-1 line-clamp-3">
                              {post.excerpt}
                            </p>
                            <div className="flex items-center text-primary font-bold text-sm uppercase tracking-wider group-hover:translate-x-2 transition-transform duration-300 mt-auto">
                              Read More <ArrowRight className="w-4 h-4 ml-1" />
                            </div>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>

                  {/* Real Crawlable Pagination */}
                  {totalPages > 1 && (
                    <nav aria-label="Pagination" className="mt-16 flex flex-wrap justify-center items-center gap-2">
                      {currentPage > 1 && (
                        <Link
                          href={buildPageHref(currentPage - 1)}
                          rel="prev"
                          aria-label="Previous page"
                          className="w-10 h-10 flex items-center justify-center rounded-xl bg-white text-slate-600 font-medium hover:bg-slate-100 transition-colors border border-slate-200"
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </Link>
                      )}
                      {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                        <Link
                          key={pageNum}
                          href={buildPageHref(pageNum)}
                          aria-current={pageNum === currentPage ? "page" : undefined}
                          className={`w-10 h-10 flex items-center justify-center rounded-xl font-bold transition-colors ${
                            pageNum === currentPage
                              ? "bg-primary text-white shadow-lg shadow-primary/30"
                              : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
                          }`}
                        >
                          {pageNum}
                        </Link>
                      ))}
                      {currentPage < totalPages && (
                        <Link
                          href={buildPageHref(currentPage + 1)}
                          rel="next"
                          aria-label="Next page"
                          className="w-10 h-10 flex items-center justify-center rounded-xl bg-white text-slate-600 font-medium hover:bg-slate-100 transition-colors border border-slate-200"
                        >
                          <ArrowRight className="w-4 h-4" />
                        </Link>
                      )}
                    </nav>
                  )}
                </div>

                {/* Sidebar */}
                <aside className="lg:col-span-4 space-y-8">
                  <div className="bg-slate-50 rounded-3xl p-8 border border-slate-200">
                    <h3 className="text-lg font-bold text-slate-900 mb-6 flex items-center gap-2">
                      <Search className="w-5 h-5 text-primary" /> Search Research
                    </h3>
                    <ResearchSearchBar initialQuery={query} />
                  </div>

                  <div className="bg-slate-50 rounded-3xl p-8 border border-slate-200">
                    <h3 className="text-lg font-bold text-slate-900 mb-6 flex items-center gap-2">
                      <Tag className="w-5 h-5 text-primary" /> Topics
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {categories.map(([cat, count]) => (
                        <Link
                          key={cat}
                          href={`/research/category/${slugifyCategory(cat)}`}
                          className="bg-white text-slate-700 text-sm font-medium px-3.5 py-2 rounded-lg border border-slate-200 hover:border-primary hover:text-primary transition-colors"
                        >
                          {cat} <span className="text-xs text-slate-400">({count})</span>
                        </Link>
                      ))}
                    </div>
                  </div>

                  <div className="bg-gradient-to-br from-primary/10 to-blue-500/10 rounded-3xl p-8 border border-primary/20 text-center">
                    <h3 className="text-xl font-bold text-slate-900 mb-3">Laboratory Procurement</h3>
                    <p className="text-slate-600 font-medium mb-6 text-sm">
                      Browse USA-synthesized research peptides and bioregulators with third-party HPLC &amp; MS COAs.
                    </p>
                    <Link
                      href="/shop"
                      className="block w-full bg-primary hover:bg-primary/90 text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-primary/30 text-sm"
                    >
                      Browse Catalog
                    </Link>
                  </div>
                </aside>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
