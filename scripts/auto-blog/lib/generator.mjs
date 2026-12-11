import fs from "fs";
import path from "path";
import {
  ROOT_DIR,
  ensureDir,
  getIsoWeekKey,
  loadBlogWorkspace,
  readJson,
  writeJson,
} from "./config.mjs";
import { researchTopic } from "../providers/search.mjs";
import { generateArticleDraft } from "../providers/llm.mjs";
import { generatePostImages } from "../providers/image.mjs";
import { evaluateQualityGates } from "./gates.mjs";

function injectInPostImage(bodyMarkdown, inPostImages) {
  if (!inPostImages || inPostImages.length === 0) return bodyMarkdown;
  const img = inPostImages[0];
  if (bodyMarkdown.includes(img.url)) return bodyMarkdown;

  const lines = bodyMarkdown.split(/\r?\n/);
  let h2Seen = 0;
  const out = [];
  let injected = false;
  for (const line of lines) {
    out.push(line);
    if (!injected && /^##\s+/.test(line.trim())) {
      h2Seen++;
      if (h2Seen === 2) {
        out.push("", `![${img.alt}](${img.url})`, "");
        injected = true;
      }
    }
  }
  if (!injected) {
    out.push("", `![${img.alt}](${img.url})`);
  }
  return out.join("\n");
}

function updateUsageState(rootDir, { tokens = 0, images = 0, apiCalls = 0, costUsd = 0 }) {
  const statePath = path.join(rootDir, "seo", "run-state.json");
  const state = readJson(statePath, {});
  const weekKey = getIsoWeekKey();
  const monthKey = new Date().toISOString().slice(0, 7);

  const weekly =
    state?.weeklyUsage?.weekKey === weekKey
      ? state.weeklyUsage
      : { weekKey, tokens: 0, images: 0, apiCalls: 0 };

  const prevMonthSpend = state?.monthlySpendMonth === monthKey ? Number(state.monthlySpendUsd || 0) : 0;

  writeJson(statePath, {
    ...state,
    monthlySpendMonth: monthKey,
    monthlySpendUsd: Number((prevMonthSpend + costUsd).toFixed(4)),
    weeklyUsage: {
      weekKey,
      tokens: weekly.tokens + tokens,
      images: weekly.images + images,
      apiCalls: weekly.apiCalls + apiCalls,
    },
  });
}

function markTopicStatus(rootDir, topicId, updates) {
  const queuePath = path.join(rootDir, "seo", "topic-queue.json");
  const queue = readJson(queuePath, { topics: [] });
  if (Array.isArray(queue?.topics)) {
    for (const t of queue.topics) {
      if (t.id === topicId) {
        Object.assign(t, updates);
      }
    }
    writeJson(queuePath, queue);
  }

  const calPath = path.join(rootDir, "seo", "content-calendar.json");
  const cal = readJson(calPath, { entries: [] });
  if (Array.isArray(cal?.entries)) {
    for (const e of cal.entries) {
      if (e.id === topicId) {
        Object.assign(e, updates);
      }
    }
    writeJson(calPath, cal);
  }
}

/**
 * Generates up to `count` scheduled/queued topics end-to-end (research -> draft -> images -> 10 gates).
 * Quarantines failing topics after max 2 retries and falls back to the next queued topic.
 */
export async function runGenerator({
  rootDir = ROOT_DIR,
  count = 1,
  dryRun = false,
  providerOverride,
  imageProviderOverride,
  verifyLiveUrls = false,
} = {}) {
  const workspace = loadBlogWorkspace(rootDir);
  const { config } = workspace;
  const queuePath = path.join(rootDir, "seo", "topic-queue.json");
  const queueData = readJson(queuePath, { topics: [] });
  const topics = Array.isArray(queueData?.topics) ? queueData.topics : [];

  const candidates = topics.filter((t) => t.status === "scheduled" || t.status === "queued");
  const maxAttempts = config?.maxRegenerationAttempts ?? 2;

  const generated = [];
  const quarantined = [];
  let cursor = 0;

  while (generated.length < count && cursor < candidates.length) {
    const topic = candidates[cursor++];
    const researchNotes = await researchTopic({ topic, workspace, saveToDisk: true });

    let feedback = [];
    let passedDraft = null;
    let passedImages = [];
    let lastGateResult = null;
    let totalTokens = 0;
    let totalCostUsd = 0;

    for (let attempt = 0; attempt <= maxAttempts; attempt++) {
      const llmRes = await generateArticleDraft({
        topic,
        researchNotes,
        workspace,
        providerOverride,
        feedback,
      });
      totalTokens += llmRes.tokens;
      totalCostUsd += llmRes.costUsd;

      const draft = llmRes.draft;
      draft.slug = topic.slug;

      const images = await generatePostImages({
        slug: draft.slug,
        prompts: draft.imagePrompts,
        altTexts: draft.altTexts,
        workspace,
        providerOverride: imageProviderOverride || (providerOverride === "mock" ? "mock" : undefined),
      });

      const inPost = images.filter((i) => i.role === "in-post");
      draft.bodyMarkdown = injectInPostImage(draft.bodyMarkdown, inPost);

      const gateResult = await evaluateQualityGates({
        draft,
        topic,
        images,
        workspace,
        verifyLiveUrls,
      });
      lastGateResult = gateResult;

      if (gateResult.passed) {
        passedDraft = draft;
        passedImages = images;
        break;
      }

      feedback = gateResult.failures.map((f) => `[${f.gate}] ${f.reason}`);
    }

    if (!dryRun) {
      updateUsageState(rootDir, {
        tokens: totalTokens,
        images: 2,
        apiCalls: 1 + (feedback.length > 0 ? 1 : 0),
        costUsd: totalCostUsd,
      });
    }

    if (passedDraft) {
      const featured = passedImages.find((i) => i.role === "featured");
      const inPost = passedImages.filter((i) => i.role === "in-post");

      const postRecord = {
        id: topic.id,
        title: passedDraft.title,
        metaTitle: passedDraft.metaTitle,
        metaDescription: passedDraft.metaDescription,
        slug: passedDraft.slug,
        excerpt: passedDraft.excerpt,
        content: passedDraft.bodyMarkdown,
        author: config?.author?.name || "BioLongevity Labs Editorial Team",
        date: topic.publishAt ? topic.publishAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
        dateModified: new Date().toISOString().slice(0, 10),
        category: passedDraft.category || "Peptide Research",
        imageUrl: featured?.url || "/og-image.png",
        featuredImageAlt: featured?.alt || passedDraft.title,
        inPostImages: inPost.map((i) => ({ url: i.url, alt: i.alt, width: i.width, height: i.height })),
        answerCapsule: passedDraft.quickAnswer,
        tags: passedDraft.tags || [],
        faq: passedDraft.faq || [],
        sources: passedDraft.outboundSources || [],
        targetPage: topic.targetPage,
        aiAssisted: Boolean(config?.aiAssistedDisclosure ?? true),
        gateMetrics: lastGateResult.metrics,
      };

      const draftsDir = path.join(rootDir, ".tmp", "auto-blog", "drafts");
      ensureDir(draftsDir);
      const draftPath = path.join(draftsDir, `${postRecord.slug}.json`);
      writeJson(draftPath, {
        topic,
        dryRun,
        gateResult: lastGateResult,
        post: postRecord,
      });

      if (!dryRun) {
        markTopicStatus(rootDir, topic.id, {
          status: "drafting",
          wordCount: lastGateResult.metrics.wordCount,
          gateResults: { passed: true, metrics: lastGateResult.metrics },
          imageLinks: passedImages.map((i) => i.url),
        });
      }

      generated.push({ topic, post: postRecord, draftPath, gateResult: lastGateResult });
    } else {
      const reason = (lastGateResult?.failures || []).map((f) => `${f.gate}: ${f.reason}`).join(" | ");
      if (!dryRun) {
        markTopicStatus(rootDir, topic.id, {
          status: "quarantined",
          quarantineReason: reason,
          quarantinedAt: new Date().toISOString(),
          gateResults: { passed: false, failures: lastGateResult?.failures || [] },
        });
      }
      quarantined.push({ topic, reason, failures: lastGateResult?.failures || [] });
    }
  }

  return { generated, quarantined };
}
