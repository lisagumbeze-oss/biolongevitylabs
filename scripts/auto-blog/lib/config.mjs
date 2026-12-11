import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, "..", "..", "..");

export function resolvePath(...segments) {
  return path.join(ROOT_DIR, ...segments);
}

export function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

export function readJson(filePath, fallback = null) {
  if (!fs.existsSync(filePath)) return fallback;
  const buf = fs.readFileSync(filePath);
  let raw;
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    raw = buf.slice(2).toString("utf16le");
  } else if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    raw = buf.slice(3).toString("utf8");
  } else {
    raw = buf.toString("utf8");
  }
  return JSON.parse(raw);
}

export function writeJson(filePath, data) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf-8");
}

export function sha256(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

export function slugify(input) {
  return String(input || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
}

/** Parse static TS posts (slug, title, date, category, excerpt) without requiring TS compilation. */
export function loadStaticTsPosts(rootDir = ROOT_DIR) {
  const dataDir = path.join(rootDir, "src", "data");
  if (!fs.existsSync(dataDir)) return [];

  const files = fs
    .readdirSync(dataDir)
    .filter((f) => /^researchPosts.*\.ts$/.test(f) && f !== "researchPostTypes.ts");

  const results = [];
  for (const file of files) {
    const text = fs.readFileSync(path.join(dataDir, file), "utf-8");
    const slugMatches = [...text.matchAll(/slug:\s*["']([^"']+)["']/g)];
    const titleMatches = [...text.matchAll(/title:\s*["']([^"']+)["']/g)];
    const dateMatches = [...text.matchAll(/date:\s*["'](\d{4}-\d{2}-\d{2})["']/g)];

    for (let i = 0; i < slugMatches.length; i++) {
      results.push({
        slug: slugMatches[i][1],
        title: titleMatches[i]?.[1] || slugMatches[i][1],
        date: dateMatches[i]?.[1] || "2026-01-01",
        sourceFile: file,
      });
    }
  }
  return results;
}

export function loadAllExistingPosts(rootDir = ROOT_DIR) {
  const postsJsonPath = path.join(rootDir, "src", "data", "posts.json");
  const jsonPosts = readJson(postsJsonPath, []) || [];
  const tsPosts = loadStaticTsPosts(rootDir);

  const bySlug = new Map();
  for (const p of tsPosts) {
    if (p?.slug) bySlug.set(p.slug, p);
  }
  for (const p of jsonPosts) {
    if (p?.slug && !bySlug.has(p.slug)) bySlug.set(p.slug, p);
  }
  return {
    jsonPosts,
    tsPosts,
    allPosts: Array.from(bySlug.values()),
  };
}

export function loadBlogWorkspace(rootDir = ROOT_DIR) {
  const seoDir = path.join(rootDir, "seo");
  const config = readJson(path.join(seoDir, "blog.config.json"), {});
  const keywordsRegistry = readJson(path.join(seoDir, "keywords.json"), { mode: "provided", keywords: [] });
  const facts = readJson(path.join(seoDir, "facts.json"), {});
  const questions = readJson(path.join(seoDir, "questions.json"), { questions: [] });
  const outboundSources = readJson(path.join(seoDir, "outbound-sources.json"), { approvedDomains: [], seedUrls: [] });
  const products = readJson(path.join(rootDir, "src", "data", "products.json"), []);
  const runState = readJson(path.join(seoDir, "run-state.json"), {});

  const brandStylePath = path.join(seoDir, "brand-style.md");
  const writerPromptPath = path.join(seoDir, "prompts", "blog-writer.md");

  return {
    rootDir,
    seoDir,
    config,
    keywordsRegistry,
    facts,
    questions,
    outboundSources,
    products,
    runState,
    brandStyle: fs.existsSync(brandStylePath) ? fs.readFileSync(brandStylePath, "utf-8") : "",
    writerPrompt: fs.existsSync(writerPromptPath) ? fs.readFileSync(writerPromptPath, "utf-8") : "",
  };
}

/** Kill switch: disabled if env BLOG_AUTOMATION_ENABLED==='false' or config.enabled===false. */
export function isAutomationEnabled(config, { ignoreConfigEnabled = false } = {}) {
  const envFlag = process.env.BLOG_AUTOMATION_ENABLED;
  if (envFlag && envFlag.toLowerCase() === "false") {
    return { enabled: false, reason: "BLOG_AUTOMATION_ENABLED environment variable is false" };
  }
  if (!ignoreConfigEnabled && !config?.enabled) {
    return { enabled: false, reason: "seo/blog.config.json enabled is false" };
  }
  return { enabled: true, reason: "active" };
}

export function getIsoWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function acquireLock(rootDir = ROOT_DIR, staleMs = 30 * 60 * 1000) {
  const lockPath = path.join(rootDir, "seo", ".run.lock");
  if (fs.existsSync(lockPath)) {
    const stat = fs.statSync(lockPath);
    if (Date.now() - stat.mtimeMs < staleMs) {
      throw new Error(`Auto-blog lock active at ${lockPath}. Another run may be in progress.`);
    }
    fs.unlinkSync(lockPath);
  }
  ensureDir(path.dirname(lockPath));
  fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }), "utf-8");
  return () => {
    if (fs.existsSync(lockPath)) fs.unlinkSync(lockPath);
  };
}
