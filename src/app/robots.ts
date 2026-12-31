import { MetadataRoute } from "next";
import { SITE_URL, SOCIAL_CRAWLER_AGENTS } from "@/lib/site";

/**
 * Search & AI retrieval crawlers (power organic rankings, live citations, and answer links).
 */
const AI_SEARCH_AND_RETRIEVAL_BOTS = [
  "Googlebot",
  "Bingbot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "Claude-SearchBot",
  "Claude-User",
] as const;

/**
 * AI model-training crawlers (kept separate from retrieval bots so the site owner
 * can restrict training independently without affecting live AI search citations).
 */
const AI_TRAINING_BOTS = [
  "GPTBot",
  "ClaudeBot",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
] as const;

export default function robots(): MetadataRoute.Robots {
  const sharedDisallow = [
    "/admin/",
    "/api/",
    "/cart",
    "/checkout",
    "/contact/",
    "/contact/whatsapp",
    "/contact/telegram",
    "/order-confirmation",
    "/payment/",
    "/search",
    "/emails-preview",
    "/access-denied",
  ];

  const defaultRule = {
    allow: "/" as const,
    disallow: sharedDisallow,
  };

  return {
    rules: [
      { userAgent: "*", ...defaultRule },
      ...SOCIAL_CRAWLER_AGENTS.map((userAgent) => ({
        userAgent,
        ...defaultRule,
      })),
      ...AI_SEARCH_AND_RETRIEVAL_BOTS.map((userAgent) => ({
        userAgent,
        ...defaultRule,
      })),
      ...AI_TRAINING_BOTS.map((userAgent) => ({
        userAgent,
        ...defaultRule,
      })),
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
