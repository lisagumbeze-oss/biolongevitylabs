import { NextResponse } from "next/server";
import { getPublishedResearchPosts } from "@/lib/research-posts";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  const posts = await getPublishedResearchPosts();
  const latestDate = posts[0]?.dateModified || posts[0]?.date || new Date().toISOString();

  const itemsXml = posts
    .slice(0, 50)
    .map((post) => {
      const link = `${SITE_URL}/research/${post.slug}`;
      const pubDate = new Date(post.date).toUTCString();
      return [
        "    <item>",
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${pubDate}</pubDate>`,
        `      <category>${escapeXml(post.category)}</category>`,
        `      <author>${escapeXml(post.author)}</author>`,
        `      <description>${escapeXml(post.excerpt)}</description>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  const rss = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    "    <title>BioLongevity Labs — Peptide Research Knowledge Base</title>",
    `    <link>${SITE_URL}/research</link>`,
    `    <atom:link href="${SITE_URL}/research/feed.xml" rel="self" type="application/rss+xml" />`,
    "    <description>Research-backed articles on peptide mechanisms, bioregulators, COA verification, and laboratory handling.</description>",
    "    <language>en-us</language>",
    `    <lastBuildDate>${new Date(latestDate).toUTCString()}</lastBuildDate>`,
    itemsXml,
    "  </channel>",
    "</rss>",
  ].join("\n");

  return new NextResponse(rss, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
