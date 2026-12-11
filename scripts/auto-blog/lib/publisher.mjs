import fs from "fs";
import path from "path";
import {
  ROOT_DIR,
  acquireLock,
  isAutomationEnabled,
  loadBlogWorkspace,
  readJson,
  writeJson,
} from "./config.mjs";
import { runGenerator } from "./generator.mjs";
import { runPlanner } from "./planner.mjs";

const LINK_MARKER_START = "<!-- auto-blog:related-links:start -->";
const LINK_MARKER_END = "<!-- auto-blog:related-links:end -->";

function addReciprocalLinks(posts, newPost, maxTargets = 3) {
  let updatedCount = 0;
  const newUrl = `/research/${newPost.slug}`;
  const keywords = new Set((newPost.tags || []).map((t) => String(t).toLowerCase()));

  // Score older posts by category or tag overlap
  const candidates = posts
    .filter((p) => p.slug !== newPost.slug && !String(p.content || "").includes(newUrl))
    .map((p) => {
      let score = p.category === newPost.category ? 2 : 0;
      const lower = `${p.title} ${p.excerpt}`.toLowerCase();
      for (const kw of keywords) {
        if (kw && lower.includes(kw)) score += 1;
      }
      return { post: p, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, maxTargets);

  for (const { post } of candidates) {
    const content = String(post.content || "");
    const linkBullet = `- [${newPost.title}](${newUrl})`;

    if (content.includes(LINK_MARKER_START) && content.includes(LINK_MARKER_END)) {
      post.content = content.replace(
        LINK_MARKER_END,
        `${linkBullet}\n${LINK_MARKER_END}`
      );
    } else {
      post.content = `${content.trimEnd()}\n\n${LINK_MARKER_START}\n### Further Research Reading\n${linkBullet}\n${LINK_MARKER_END}\n`;
    }
    post.dateModified = new Date().toISOString().slice(0, 10);
    updatedCount++;
  }

  return updatedCount;
}

async function pingIndexNow(urls) {
  const key = process.env.INDEXNOW_KEY;
  if (!key || !urls.length) return { skipped: true, reason: "INDEXNOW_KEY not set" };

  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        host: "www.biolongevitylabss.com",
        key,
        keyLocation: `https://www.biolongevitylabss.com/${key}.txt`,
        urlList: urls,
      }),
    });
    return { skipped: false, status: res.status };
  } catch (err) {
    return { skipped: false, error: err.message };
  }
}

async function syncPostToSupabase(postRecord) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return { skipped: true };

  try {
    const res = await fetch(`${url}/rest/v1/posts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Prefer: "resolution=merge-duplicates",
      },
      body: JSON.stringify({
        id: postRecord.id,
        title: postRecord.title,
        slug: postRecord.slug,
        excerpt: postRecord.excerpt,
        content: postRecord.content,
        author: postRecord.author,
        date: postRecord.date,
        category: postRecord.category,
        imageUrl: postRecord.imageUrl,
        answerCapsule: postRecord.answerCapsule,
        dateModified: postRecord.dateModified,
      }),
    });
    return { skipped: false, ok: res.ok, status: res.status };
  } catch (err) {
    return { skipped: false, ok: false, error: err.message };
  }
}

async function sendNotificationEmail({ config, subject, html }) {
  const apiKey = process.env.RESEND_API_KEY;
  const to = config?.notifications?.email || process.env.ORDER_NOTIFICATION_EMAIL;
  if (!apiKey || !to) return { skipped: true };

  try {
    const fromEmail = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";
    const fromName = process.env.RESEND_FROM_NAME || "BioLongevity Labs";
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: [to],
        subject,
        html,
      }),
    });
    return { skipped: false, ok: res.ok, status: res.status };
  } catch (err) {
    return { skipped: false, ok: false, error: err.message };
  }
}

export async function runPublisher({
  rootDir = ROOT_DIR,
  count,
  dryRun = false,
  providerOverride,
  ignoreConfigEnabled = false,
  verifyLiveUrls = false,
} = {}) {
  const workspace = loadBlogWorkspace(rootDir);
  const { config } = workspace;

  const status = isAutomationEnabled(config, { ignoreConfigEnabled });
  if (!status.enabled && !dryRun) {
    return {
      aborted: true,
      reason: `Kill switch active: ${status.reason}`,
      published: [],
      quarantined: [],
    };
  }

  const releaseLock = acquireLock(rootDir);
  try {
    runPlanner({ rootDir, writeFiles: !dryRun });

    const maxCount = count ?? config?.maxPostsPerRun ?? 1;
    const { generated, quarantined } = await runGenerator({
      rootDir,
      count: maxCount,
      dryRun,
      providerOverride,
      verifyLiveUrls,
    });

    if (dryRun) {
      return {
        aborted: false,
        dryRun: true,
        published: [],
        drafts: generated.map((g) => g.post),
        quarantined,
      };
    }

    if (config?.requireApproval) {
      return {
        aborted: false,
        awaitingApproval: true,
        published: [],
        drafts: generated.map((g) => g.post),
        quarantined,
      };
    }

    const postsJsonPath = path.join(rootDir, "src", "data", "posts.json");
    const existingPosts = readJson(postsJsonPath, []) || [];
    const existingSlugs = new Set(existingPosts.map((p) => p.slug));

    const published = [];
    const queuePath = path.join(rootDir, "seo", "topic-queue.json");
    const queue = readJson(queuePath, { topics: [] });
    const calPath = path.join(rootDir, "seo", "content-calendar.json");
    const cal = readJson(calPath, { entries: [] });
    const runStatePath = path.join(rootDir, "seo", "run-state.json");
    const runState = readJson(runStatePath, {});

    for (const item of generated) {
      const post = item.post;
      // Idempotency guard: never insert duplicate slug
      if (existingSlugs.has(post.slug)) {
        continue;
      }

      const { gateMetrics: _gm, ...cleanPost } = post;
      existingPosts.unshift(cleanPost);
      existingSlugs.add(cleanPost.slug);

      const reciprocalCount = addReciprocalLinks(existingPosts, cleanPost, 3);
      await syncPostToSupabase(cleanPost);

      const nowIso = new Date().toISOString();
      if (Array.isArray(queue?.topics)) {
        for (const t of queue.topics) {
          if (t.id === item.topic.id) {
            t.status = "published";
            t.publishedAt = nowIso;
          }
        }
      }
      if (Array.isArray(cal?.entries)) {
        for (const e of cal.entries) {
          if (e.id === item.topic.id) {
            e.status = "published";
            e.publishedAt = nowIso;
            e.wordCount = item.gateResult.metrics.wordCount;
            e.gateResults = { passed: true, metrics: item.gateResult.metrics };
            e.imageLinks = [cleanPost.imageUrl, ...(cleanPost.inPostImages || []).map((i) => i.url)];
          }
        }
      }

      published.push({
        slug: cleanPost.slug,
        title: cleanPost.title,
        url: `https://www.biolongevitylabss.com/research/${cleanPost.slug}`,
        reciprocalLinksAdded: reciprocalCount,
      });
    }

    if (published.length > 0) {
      writeJson(postsJsonPath, existingPosts);
      writeJson(queuePath, queue);
      writeJson(calPath, cal);
      writeJson(runStatePath, {
        ...runState,
        lastPublishRunAt: new Date().toISOString(),
        lastPublishedSlug: published[0].slug,
      });

      await pingIndexNow(published.map((p) => p.url));
      await sendNotificationEmail({
        config,
        subject: `[Auto Blog] Published ${published.length} article(s): ${published.map((p) => p.slug).join(", ")}`,
        html: `<p>Published ${published.length} post(s), quarantined ${quarantined.length}.</p><ul>${published
          .map((p) => `<li><a href="${p.url}">${p.title}</a></li>`)
          .join("")}</ul>`,
      });
    }

    return {
      aborted: false,
      published,
      quarantined,
    };
  } finally {
    releaseLock();
  }
}

export function unpublishPost(slug, { rootDir = ROOT_DIR, status = 410, redirect = null } = {}) {
  const postsJsonPath = path.join(rootDir, "src", "data", "posts.json");
  const posts = readJson(postsJsonPath, []) || [];
  const target = posts.find((p) => p.slug === slug);
  if (!target) {
    return { found: false, slug };
  }

  const remaining = posts.filter((p) => p.slug !== slug);
  writeJson(postsJsonPath, remaining);

  const logPath = path.join(rootDir, "seo", "unpublish-log.json");
  const logData = readJson(logPath, { unpublished: [] });
  logData.unpublished.push({
    slug,
    title: target.title,
    httpStatusDecision: status,
    redirectTo: redirect,
    unpublishedAt: new Date().toISOString(),
  });
  writeJson(logPath, logData);

  const queuePath = path.join(rootDir, "seo", "topic-queue.json");
  const queue = readJson(queuePath, { topics: [] });
  for (const t of queue.topics || []) {
    if (t.slug === slug) {
      t.status = "archived";
      t.unpublishedAt = new Date().toISOString();
    }
  }
  writeJson(queuePath, queue);

  return { found: true, slug, httpStatusDecision: status, redirect };
}

export function checkDeadManAlert(rootDir = ROOT_DIR) {
  const config = readJson(path.join(rootDir, "seo", "blog.config.json"), {});
  const cal = readJson(path.join(rootDir, "seo", "content-calendar.json"), { entries: [] });
  if (!config?.enabled) return { alert: false, reason: "Automation paused" };

  const now = Date.now();
  const missed = (cal.entries || []).filter((e) => {
    if (e.status !== "planned" || !e.publishAt) return false;
    const due = new Date(e.publishAt).getTime();
    return Number.isFinite(due) && now - due > 24 * 60 * 60 * 1000;
  });

  if (missed.length > 0) {
    return {
      alert: true,
      missedCount: missed.length,
      oldestMissed: missed[0],
    };
  }
  return { alert: false, missedCount: 0 };
}
