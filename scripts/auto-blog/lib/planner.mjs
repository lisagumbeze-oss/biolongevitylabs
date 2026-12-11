import fs from "fs";
import path from "path";
import {
  ROOT_DIR,
  loadAllExistingPosts,
  loadBlogWorkspace,
  readJson,
  sha256,
  slugify,
  writeJson,
  ensureDir,
} from "./config.mjs";

const PRIORITY_WEIGHT = { high: 3, medium: 2, low: 1 };

const ANGLE_TEMPLATES = [
  {
    key: "buying-guide",
    contentType: "buying-guide",
    intentGroup: "commercial",
    titleFn: (kw) => `${toTitleCase(kw)}: Lab Sourcing & Procurement Guide`,
    angleFn: (kw) => `Procurement criteria, COA verification, and batch documentation for ${kw}.`,
  },
  {
    key: "how-to",
    contentType: "how-to",
    intentGroup: "informational",
    titleFn: (kw) => `How to Evaluate ${toTitleCase(kw)} in Laboratory Studies`,
    angleFn: (kw) => `Step-by-step analytical workflow, storage handling, and QA checklist for ${kw}.`,
  },
  {
    key: "comparison",
    contentType: "comparison",
    intentGroup: "comparison",
    titleFn: (kw) => `${toTitleCase(kw)} Comparison: Standards, Purity & Formats`,
    angleFn: (kw) => `Structured comparison of analytical formats, documentation, and testing standards for ${kw}.`,
  },
  {
    key: "faq-myths",
    contentType: "faq-myths",
    intentGroup: "informational",
    titleFn: (kw) => `${toTitleCase(kw)}: Key Research Questions & Verified Facts`,
    angleFn: (kw) => `Direct answers to common laboratory and compliance questions on ${kw}.`,
  },
  {
    key: "category-spotlight",
    contentType: "spotlight",
    intentGroup: "commercial",
    titleFn: (kw) => `${toTitleCase(kw)}: Catalog Specifications & Volume Tiers`,
    angleFn: (kw) => `Catalog overview, purity verification, and 10+ unit wholesale procurement for ${kw}.`,
  },
  {
    key: "explainer",
    contentType: "explainer",
    intentGroup: "informational",
    titleFn: (kw) => `Understanding ${toTitleCase(kw)}: Analytical Principles`,
    angleFn: (kw) => `Foundational biochemical and analytical reference guide for ${kw}.`,
  },
];

function toTitleCase(str) {
  const minor = new Set(["of", "and", "or", "in", "for", "to", "vs", "the", "a", "an", "on"]);
  return String(str || "")
    .split(/\s+/)
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (lower === "coa" || lower === "hplc" || lower === "ruo" || lower === "usa" || lower === "bpc" || lower === "tb" || lower === "ms") {
        return lower.toUpperCase();
      }
      if (idx > 0 && minor.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function tokenSet(str) {
  return new Set(
    String(str || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length > 2)
  );
}

function jaccardSimilarity(a, b) {
  const setA = tokenSet(a);
  const setB = tokenSet(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const t of setA) if (setB.has(t)) inter++;
  return inter / (setA.size + setB.size - inter);
}

function normalizeDayIndex(dayName) {
  const map = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
  return map[String(dayName || "").toLowerCase()] ?? 1;
}

/** Compute next N publish slots on configured days starting from startDate. */
export function computePublishSlots(count, publishDays = ["Monday", "Wednesday", "Friday"], publishTime = "09:00", startDate = new Date()) {
  const targetDays = new Set(publishDays.map(normalizeDayIndex));
  const slots = [];
  const cursor = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate()));

  while (slots.length < count) {
    if (targetDays.has(cursor.getUTCDay())) {
      const dateStr = cursor.toISOString().slice(0, 10);
      slots.push({
        date: dateStr,
        publishAt: `${dateStr}T${publishTime}:00`,
      });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return slots;
}

function inferIntentGroup(keywordEntry, template) {
  if (keywordEntry.intent === "commercial" || keywordEntry.intent === "transactional") {
    return template.intentGroup === "comparison" ? "comparison" : "commercial";
  }
  return template.intentGroup;
}

function buildTopicsForKeyword(keywordEntry, questionsList, existingSlugs, existingTitles) {
  const topics = [];
  const kw = keywordEntry.keyword;
  const matchingQuestions = (questionsList || [])
    .filter((q) => (q.keywords || []).includes(kw))
    .map((q) => q.question);

  for (const tpl of ANGLE_TEMPLATES) {
    const workingTitle = tpl.titleFn(kw);
    const baseSlug = slugify(`${kw}-${tpl.key}`);
    if (existingSlugs.has(baseSlug)) continue;

    // Avoid cannibalizing an already existing post with near-identical title
    const tooSimilar = existingTitles.some((t) => jaccardSimilarity(t, workingTitle) >= 0.72);
    if (tooSimilar) continue;

    existingSlugs.add(baseSlug);
    existingTitles.push(workingTitle);

    topics.push({
      id: `topic_${sha256(`${kw}:${tpl.key}`).slice(0, 10)}`,
      keyword: kw,
      secondaryKeywords: keywordEntry.variants || [],
      intent: keywordEntry.intent || "informational",
      intentGroup: inferIntentGroup(keywordEntry, tpl),
      contentType: tpl.contentType,
      workingTitle,
      slug: baseSlug,
      angle: tpl.angleFn(kw),
      questionsToAnswer: matchingQuestions.length > 0 ? matchingQuestions : [
        `What analytical standards apply to ${kw}?`,
        `How does BioLongevity Labs verify quality for ${kw}?`,
      ],
      targetPage: keywordEntry.target || "/shop",
      priority: keywordEntry.priority || "medium",
      status: "queued",
      publishAt: null,
      url: `/research/${baseSlug}`,
      createdAt: new Date().toISOString(),
    });
  }

  return topics;
}

function appendKeywordLog(seoDir, lines) {
  if (!lines.length) return;
  const logPath = path.join(seoDir, "keyword-changes.log");
  ensureDir(seoDir);
  fs.appendFileSync(logPath, lines.join("\n") + "\n", "utf-8");
}

function renderMarkdownCalendar(calendarEntries, config) {
  const lines = [
    "# BioLongevity Labs — 12-Week Auto Blog Content Calendar",
    "",
    `- **Automation Status:** ${config.enabled ? "ENABLED" : "PAUSED (kill switch off)"}`,
    `- **Approval Mode:** ${config.requireApproval ? "Human Approval Required" : "Automatic (10 Quality Gates Enforced)"}`,
    `- **Cadence:** ${config.postsPerWeek || 3} posts/week (${(config.publishDays || []).join(", ")} at ${config.publishTime || "09:00"} ${config.timezone || "America/New_York"})`,
    `- **Updated:** ${new Date().toISOString()}`,
    "",
    "| Week | Publish Date | Status | Type | Topic / Title | Primary Keyword | Target Page |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ];

  for (const item of calendarEntries) {
    lines.push(
      `| Week ${item.week} | ${item.date} | \`${item.status}\` | ${item.contentType} | ${item.topic} | \`${item.primaryKeyword}\` | \`${item.targetPage}\` |`
    );
  }

  lines.push("", "## Weekly Promotion Checklist (Per Post)", "- [ ] Share on official X / LinkedIn / laboratory newsletter", "- [ ] Include in weekly research digest email", "- [ ] Share summary link in community / WhatsApp broadcast");

  return lines.join("\n") + "\n";
}

/**
 * Sync keywords -> topic queue -> 12-week rolling content calendar.
 * Preserves published posts, appends new keywords without dropping existing queue,
 * prioritizes high-priority additions, and archives unpublished topics of removed keywords.
 */
export function runPlanner({ rootDir = ROOT_DIR, startDate = new Date(), writeFiles = true } = {}) {
  const ws = loadBlogWorkspace(rootDir);
  const { seoDir, config, keywordsRegistry, questions, runState } = ws;
  const { allPosts } = loadAllExistingPosts(rootDir);

  const queuePath = path.join(seoDir, "topic-queue.json");
  const calendarJsonPath = path.join(seoDir, "content-calendar.json");
  const calendarMdPath = path.join(rootDir, "CONTENT_CALENDAR.md");
  const runStatePath = path.join(seoDir, "run-state.json");

  const existingQueueData = readJson(queuePath, { topics: [] });
  let topics = Array.isArray(existingQueueData?.topics) ? [...existingQueueData.topics] : [];

  const keywordEntries = Array.isArray(keywordsRegistry?.keywords) ? keywordsRegistry.keywords : [];
  const activeKeywordSet = new Set(keywordEntries.map((k) => k.keyword));
  const currentHash = sha256(JSON.stringify(keywordEntries));
  const previousHash = runState?.keywordsHash || "";

  const logLines = [];
  const nowIso = new Date().toISOString();

  // Archive unpublished topics whose keyword was removed (never delete published posts)
  for (const t of topics) {
    if (!activeKeywordSet.has(t.keyword) && t.status !== "published" && t.status !== "archived") {
      t.status = "archived";
      t.archivedAt = nowIso;
      logLines.push(`${nowIso} [ARCHIVE] Removed keyword "${t.keyword}" -> archived unpublished topic ${t.id} (${t.slug})`);
    }
  }

  // Track existing slugs & titles to prevent cannibalization
  const existingSlugs = new Set([
    ...allPosts.map((p) => p.slug),
    ...topics.filter((t) => t.status !== "archived").map((t) => t.slug),
  ]);
  const existingTitles = [
    ...allPosts.map((p) => p.title),
    ...topics.filter((t) => t.status !== "archived").map((t) => t.title || t.workingTitle),
  ];

  // Expand any keyword that does not yet have active queued/scheduled/published topics
  const existingKeywordsInQueue = new Set(topics.filter((t) => t.status !== "archived").map((t) => t.keyword));
  const newTopics = [];
  for (const entry of keywordEntries) {
    if (!existingKeywordsInQueue.has(entry.keyword)) {
      const created = buildTopicsForKeyword(entry, questions?.questions, existingSlugs, existingTitles);
      newTopics.push(...created);
      if (created.length > 0) {
        logLines.push(`${nowIso} [ADD] Keyword "${entry.keyword}" (${entry.priority}) -> added ${created.length} topics`);
      }
    } else {
      // Sync priority/target updates to queued topics
      for (const t of topics) {
        if (t.keyword === entry.keyword && (t.status === "queued" || t.status === "scheduled")) {
          t.priority = entry.priority || t.priority;
          t.targetPage = entry.target || t.targetPage;
          t.secondaryKeywords = entry.variants || t.secondaryKeywords;
        }
      }
    }
  }

  if (previousHash && previousHash !== currentHash && logLines.length === 0) {
    logLines.push(`${nowIso} [HASH_CHANGE] keywords.json hash updated (${previousHash.slice(0, 8)} -> ${currentHash.slice(0, 8)})`);
  }

  topics = [...topics, ...newTopics];

  // Refresh loop: flag published posts older than refreshAfterMonths as needs-refresh
  const refreshMonths = config.refreshAfterMonths || 9;
  const refreshCutoff = new Date(startDate);
  refreshCutoff.setUTCMonth(refreshCutoff.getUTCMonth() - refreshMonths);
  const needsRefresh = [];
  for (const post of allPosts) {
    const postDate = new Date(post.dateModified || post.date || "2026-01-01");
    if (postDate < refreshCutoff) {
      needsRefresh.push({
        slug: post.slug,
        title: post.title,
        lastUpdated: post.dateModified || post.date,
        status: "needs-refresh",
      });
    }
  }

  // Sort eligible queued/scheduled topics: high priority first, then medium, then low
  // Keep already published or quarantined untouched; reset previous 'scheduled' slots before re-assigning 12 weeks
  for (const t of topics) {
    if (t.status === "scheduled") {
      t.status = "queued";
      t.publishAt = null;
    }
  }

  const eligible = topics
    .filter((t) => t.status === "queued")
    .sort((a, b) => (PRIORITY_WEIGHT[b.priority] || 1) - (PRIORITY_WEIGHT[a.priority] || 1));

  const weeks = 12;
  const postsPerWeek = config.postsPerWeek || 3;
  const totalSlots = weeks * postsPerWeek; // 36
  const slots = computePublishSlots(
    totalSlots,
    config.publishDays || ["Monday", "Wednesday", "Friday"],
    config.publishTime || "09:00",
    startDate
  );

  // Pick 12 weeks enforcing weekly mix (commercial, informational, comparison) while preventing duplicate primary keywords in same week
  const desiredMix = config.weeklyMix || ["commercial", "informational", "comparison"];
  const chosenIds = new Set();
  const scheduledTopics = [];

  for (let w = 0; w < weeks; w++) {
    const usedKeywordsThisWeek = new Set();
    for (let slotInWeek = 0; slotInWeek < postsPerWeek; slotInWeek++) {
      const slotIndex = w * postsPerWeek + slotInWeek;
      const desiredGroup = desiredMix[slotInWeek % desiredMix.length];

      let pick = eligible.find(
        (t) => !chosenIds.has(t.id) && t.intentGroup === desiredGroup && !usedKeywordsThisWeek.has(t.keyword)
      );
      if (!pick) {
        pick = eligible.find((t) => !chosenIds.has(t.id) && !usedKeywordsThisWeek.has(t.keyword));
      }
      if (!pick) {
        pick = eligible.find((t) => !chosenIds.has(t.id));
      }
      if (!pick) break;

      chosenIds.add(pick.id);
      usedKeywordsThisWeek.add(pick.keyword);
      pick.status = "scheduled";
      pick.publishAt = slots[slotIndex].publishAt;
      scheduledTopics.push({ topic: pick, slot: slots[slotIndex], week: w + 1 });
    }
  }

  // Build calendar entries: published/quarantined history + 12-week planned schedule
  const calendarEntries = scheduledTopics.map(({ topic, slot, week }) => ({
    id: topic.id,
    week,
    date: slot.date,
    publishAt: slot.publishAt,
    topic: topic.workingTitle,
    slug: topic.slug,
    primaryKeyword: topic.keyword,
    contentType: topic.contentType,
    intent: topic.intent,
    targetPage: topic.targetPage,
    status: "planned",
    url: topic.url,
    wordCount: null,
    gateResults: null,
    imageLinks: [],
    promotionChecklist: [
      { channel: "Social (X / LinkedIn)", done: false },
      { channel: "Weekly Research Email", done: false },
      { channel: "Community / WhatsApp", done: false },
    ],
  }));

  const existingCal = readJson(calendarJsonPath, { entries: [] });
  const historyEntries = (existingCal?.entries || []).filter(
    (e) => e.status === "published" || e.status === "quarantined"
  );

  const calendarData = {
    updatedAt: nowIso,
    timezone: config.timezone || "America/New_York",
    cadence: `${postsPerWeek} posts/week`,
    totalPlannedWeeks: weeks,
    plannedCount: calendarEntries.length,
    needsRefresh,
    entries: [...historyEntries, ...calendarEntries],
  };

  if (writeFiles) {
    writeJson(queuePath, {
      updatedAt: nowIso,
      totalTopics: topics.length,
      topics,
    });
    writeJson(calendarJsonPath, calendarData);
    fs.writeFileSync(calendarMdPath, renderMarkdownCalendar(calendarEntries, config), "utf-8");
    writeJson(runStatePath, {
      ...runState,
      keywordsHash: currentHash,
      lastPlannerRunAt: nowIso,
    });
    appendKeywordLog(seoDir, logLines);
  }

  return {
    topics,
    scheduledCount: scheduledTopics.length,
    calendarData,
    needsRefresh,
    logLines,
    keywordsHash: currentHash,
  };
}
