import { Metadata } from "next";
import { getPublishedResearchPosts } from "@/lib/research-posts";
import { canonicalPath } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

function toAbsoluteUrl(url: string): string {
  if (!url) return `${SITE_URL}/og-image.png`;
  return url.startsWith("http") ? url : `${SITE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const posts = await getPublishedResearchPosts();
  const post = posts.find((p) => p.slug === slug);

  if (!post) {
    return {
      title: "Post Not Found | BioLongevity Labs",
      robots: { index: false, follow: false },
    };
  }

  const title = post.metaTitle || post.title;
  const description = post.metaDescription || post.excerpt;
  const ogImageUrl = toAbsoluteUrl(post.imageUrl);
  const imageAlt = post.featuredImageAlt || post.title;

  return {
    title,
    description,
    alternates: canonicalPath(`/research/${slug}`),
    openGraph: {
      title,
      description,
      url: `${SITE_URL}/research/${post.slug}`,
      siteName: "BioLongevity Labs",
      type: "article",
      publishedTime: post.date,
      modifiedTime: post.dateModified || post.date,
      authors: [post.author],
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: imageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
