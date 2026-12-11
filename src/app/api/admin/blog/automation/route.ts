import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getPublishedResearchPosts } from "@/lib/research-posts";

export const dynamic = "force-dynamic";

const SEO_DIR = path.join(process.cwd(), "seo");

function readJsonSafe<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

function writeJsonSafe(filePath: string, data: unknown) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf-8");
}

interface KeywordEntry {
  keyword: string;
  variants: string[];
  priority: "high" | "medium" | "low";
  intent: string;
  target: string;
  source: string;
}

interface TopicItem {
  id: string;
  keyword: string;
  status: string;
  workingTitle?: string;
  slug?: string;
  publishAt?: string | null;
  quarantineReason?: string;
}

interface CalendarEntry {
  id: string;
  week: number;
  date: string;
  publishAt?: string;
  topic: string;
  slug: string;
  primaryKeyword: string;
  contentType: string;
  intent?: string;
  targetPage: string;
  status: string;
  url: string;
  wordCount?: number | null;
  quarantineReason?: string;
  imageLinks?: string[];
  promotionChecklist?: Array<{ channel: string; done: boolean }>;
}

export async function GET() {
  try {
    const config = readJsonSafe<Record<string, unknown>>(path.join(SEO_DIR, "blog.config.json"), {});
    const calendar = readJsonSafe<{ entries: CalendarEntry[]; needsRefresh?: unknown[]; updatedAt?: string }>(
      path.join(SEO_DIR, "content-calendar.json"),
      { entries: [], needsRefresh: [] }
    );
    const queue = readJsonSafe<{ topics: TopicItem[] }>(path.join(SEO_DIR, "topic-queue.json"), { topics: [] });
    const keywords = readJsonSafe<{ mode: string; keywords: KeywordEntry[] }>(
      path.join(SEO_DIR, "keywords.json"),
      { mode: "provided", keywords: [] }
    );
    const runState = readJsonSafe<Record<string, unknown>>(path.join(SEO_DIR, "run-state.json"), {});

    const logPath = path.join(SEO_DIR, "keyword-changes.log");
    const keywordLog = fs.existsSync(logPath)
      ? fs.readFileSync(logPath, "utf-8").trim().split(/\r?\n/).slice(-50).reverse()
      : [];

    const publishedPosts = await getPublishedResearchPosts();
    const topics = Array.isArray(queue.topics) ? queue.topics : [];
    const entries = Array.isArray(calendar.entries) ? calendar.entries : [];

    const publishedByKeyword = new Set(
      topics.filter((t) => t.status === "published").map((t) => t.keyword)
    );
    const scheduledByKeyword = new Set(
      topics.filter((t) => t.status === "scheduled").map((t) => t.keyword)
    );

    const keywordCoverage = (keywords.keywords || []).map((k) => ({
      ...k,
      coverageStatus: publishedByKeyword.has(k.keyword)
        ? "published"
        : scheduledByKeyword.has(k.keyword)
        ? "scheduled"
        : "queued",
    }));

    const killSwitchEnv = process.env.BLOG_AUTOMATION_ENABLED;

    return NextResponse.json({
      config,
      killSwitchEnv: killSwitchEnv ?? null,
      effectiveEnabled: killSwitchEnv !== "false" && Boolean(config.enabled),
      calendar,
      queueStats: {
        total: topics.length,
        queued: topics.filter((t) => t.status === "queued").length,
        scheduled: topics.filter((t) => t.status === "scheduled").length,
        published: topics.filter((t) => t.status === "published").length,
        quarantined: topics.filter((t) => t.status === "quarantined").length,
        needsRefresh: (calendar.needsRefresh || []).length,
      },
      quarantinedPosts: entries.filter((e) => e.status === "quarantined"),
      keywordMode: keywords.mode || "provided",
      keywordCoverage,
      runState,
      keywordLog,
      totalPublishedSitePosts: publishedPosts.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load automation state";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: string;
      enabled?: boolean;
      requireApproval?: boolean;
      keyword?: string;
      variants?: string;
      priority?: "high" | "medium" | "low";
      intent?: string;
      target?: string;
    };

    const configPath = path.join(SEO_DIR, "blog.config.json");
    const keywordsPath = path.join(SEO_DIR, "keywords.json");

    if (body.action === "toggle_enabled") {
      const config = readJsonSafe<Record<string, unknown>>(configPath, {});
      const nextEnabled = typeof body.enabled === "boolean" ? body.enabled : !Boolean(config.enabled);
      config.enabled = nextEnabled;
      try {
        writeJsonSafe(configPath, config);
        return NextResponse.json({ ok: true, enabled: nextEnabled });
      } catch (err) {
        return NextResponse.json(
          {
            error: `Could not persist to disk (${err instanceof Error ? err.message : "read-only filesystem"}). Set BLOG_AUTOMATION_ENABLED=${nextEnabled} in Vercel/GitHub Variables.`,
          },
          { status: 400 }
        );
      }
    }

    if (body.action === "toggle_approval") {
      const config = readJsonSafe<Record<string, unknown>>(configPath, {});
      const nextVal =
        typeof body.requireApproval === "boolean" ? body.requireApproval : !Boolean(config.requireApproval);
      config.requireApproval = nextVal;
      try {
        writeJsonSafe(configPath, config);
        return NextResponse.json({ ok: true, requireApproval: nextVal });
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Could not save blog.config.json" },
          { status: 400 }
        );
      }
    }

    if (body.action === "add_keyword") {
      const kw = (body.keyword || "").trim().toLowerCase();
      if (!kw) {
        return NextResponse.json({ error: "Keyword is required" }, { status: 400 });
      }
      const registry = readJsonSafe<{ mode: string; updatedAt?: string; keywords: KeywordEntry[] }>(
        keywordsPath,
        { mode: "provided", keywords: [] }
      );
      if (registry.keywords.some((k) => k.keyword.toLowerCase() === kw)) {
        return NextResponse.json({ error: "Keyword already exists in seo/keywords.json" }, { status: 409 });
      }

      const variants = (body.variants || "")
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);

      registry.keywords.unshift({
        keyword: kw,
        variants,
        priority: body.priority || "high",
        intent: body.intent || "informational",
        target: body.target || "/shop",
        source: "admin-dashboard",
      });
      registry.updatedAt = new Date().toISOString();

      try {
        writeJsonSafe(keywordsPath, registry);
        const logPath = path.join(SEO_DIR, "keyword-changes.log");
        fs.appendFileSync(
          logPath,
          `${new Date().toISOString()} [ADMIN_ADD] Added keyword "${kw}" (${body.priority || "high"})\n`,
          "utf-8"
        );
        return NextResponse.json({ ok: true, keyword: kw });
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "Could not save seo/keywords.json" },
          { status: 400 }
        );
      }
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid request";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
