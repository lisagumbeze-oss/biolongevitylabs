import fs from "fs";
import path from "path";
import { researchPosts } from "@/data/researchPosts";
import type { BlogPost } from "@/data/researchPostTypes";
import { supabase } from "@/lib/supabase";

const POSTS_JSON = path.join(process.cwd(), "src/data/posts.json");

function readPostsLocal(): BlogPost[] {
  if (!fs.existsSync(POSTS_JSON)) return [];
  try {
    const buf = fs.readFileSync(POSTS_JSON);
    let raw: string;
    if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
      raw = buf.slice(2).toString("utf16le");
    } else if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      raw = buf.slice(3).toString("utf8");
    } else {
      raw = buf.toString("utf-8");
    }
    return JSON.parse(raw) as BlogPost[];
  } catch {
    return [];
  }
}

function isMissingPostsTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    Boolean(error.message?.includes("Could not find the table"))
  );
}

/** Merge static research articles with dynamic posts; static wins on slug collision. */
export function mergeResearchPosts(dynamicPosts: BlogPost[]): BlogPost[] {
  const dynamic = Array.isArray(dynamicPosts) ? dynamicPosts : [];
  const staticSlugs = new Set(researchPosts.map((p) => p.slug));
  const seenDynamic = new Set<string>();
  const filtered = dynamic.filter((p) => {
    if (!p?.slug || staticSlugs.has(p.slug) || seenDynamic.has(p.slug)) return false;
    seenDynamic.add(p.slug);
    return true;
  });
  return [...filtered, ...researchPosts].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
}

/** Synchronous merge of static TS catalog + local JSON posts (for sitemap and static helpers). */
export function getStaticAndLocalResearchPosts(): BlogPost[] {
  return mergeResearchPosts(readPostsLocal());
}

export function slugifyCategory(category: string): string {
  return category
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getResearchPostBySlug(slug: string, dynamicPosts: BlogPost[] = []): BlogPost | undefined {
  return mergeResearchPosts(dynamicPosts).find((p) => p.slug === slug);
}

/** All published research articles (static catalog + local JSON + Supabase when available). */
export async function getPublishedResearchPosts(): Promise<BlogPost[]> {
  const localPosts = readPostsLocal();

  if (supabase) {
    const { data, error } = await supabase
      .from("posts")
      .select("*")
      .order("date", { ascending: false });

    if (!error && data) {
      const dbPosts = Array.isArray(data) ? (data as BlogPost[]) : [];
      // Combine DB + local JSON (local JSON fills any posts not yet synced to Supabase)
      const dbSlugs = new Set(dbPosts.map((p) => p.slug));
      const mergedDynamic = [...dbPosts, ...localPosts.filter((p) => !dbSlugs.has(p.slug))];
      return mergeResearchPosts(mergedDynamic);
    }

    if (!isMissingPostsTable(error)) {
      console.warn("[research-posts] Supabase posts query failed:", error?.message);
    }
  }

  return mergeResearchPosts(localPosts);
}
