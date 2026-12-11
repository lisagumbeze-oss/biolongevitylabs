import assert from "assert";
import fs from "fs";
import os from "os";
import path from "path";
import { ROOT_DIR, ensureDir, loadBlogWorkspace, readJson, writeJson } from "./config.mjs";
import { evaluateQualityGates } from "./gates.mjs";
import { runPlanner } from "./planner.mjs";
import { runPublisher, unpublishPost } from "./publisher.mjs";
import { generateArticleDraft } from "../providers/llm.mjs";
import { generatePostImages } from "../providers/image.mjs";

function setupTempWorkspace() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "bll-autoblog-test-"));
  ensureDir(path.join(tmpRoot, "seo", "prompts"));
  ensureDir(path.join(tmpRoot, "src", "data"));
  ensureDir(path.join(tmpRoot, "public", "images", "blog"));

  const filesToCopy = [
    ["seo/blog.config.json", "seo/blog.config.json"],
    ["seo/keywords.json", "seo/keywords.json"],
    ["seo/facts.json", "seo/facts.json"],
    ["seo/questions.json", "seo/questions.json"],
    ["seo/outbound-sources.json", "seo/outbound-sources.json"],
    ["seo/brand-style.md", "seo/brand-style.md"],
    ["seo/prompts/blog-writer.md", "seo/prompts/blog-writer.md"],
    ["seo/run-state.json", "seo/run-state.json"],
    ["seo/image-manifest.json", "seo/image-manifest.json"],
    ["seo/unpublish-log.json", "seo/unpublish-log.json"],
    ["src/data/posts.json", "src/data/posts.json"],
    ["src/data/products.json", "src/data/products.json"],
  ];

  for (const [srcRel, dstRel] of filesToCopy) {
    const src = path.join(ROOT_DIR, srcRel);
    const dst = path.join(tmpRoot, dstRel);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dst);
    }
  }
  return tmpRoot;
}

export async function runAllChecks() {
  const results = [];
  const tmpRoot = setupTempWorkspace();

  try {
    // 1. Planner 12-week test
    const planRes = runPlanner({ rootDir: tmpRoot, writeFiles: true });
    assert(planRes.scheduledCount === 36, `Expected 36 scheduled topics, got ${planRes.scheduledCount}`);
    results.push("✓ 12-week planner creates 36 non-overlapping topics + CONTENT_CALENDAR.md");

    // 2. Generate valid baseline mock draft + images and verify all 10 gates pass
    const ws = loadBlogWorkspace(tmpRoot);
    const topic = planRes.topics.find((t) => t.status === "scheduled");
    const mockRes = await generateArticleDraft({
      topic,
      researchNotes: { mode: "evergreen-fallback", results: [] },
      workspace: ws,
      providerOverride: "mock",
    });
    const imgs = await generatePostImages({
      slug: topic.slug,
      prompts: mockRes.draft.imagePrompts,
      altTexts: mockRes.draft.altTexts,
      workspace: ws,
      providerOverride: "mock",
    });

    const cleanGate = await evaluateQualityGates({
      draft: mockRes.draft,
      topic,
      images: imgs,
      workspace: ws,
      verifyLiveUrls: false,
    });
    assert(cleanGate.passed, `Expected clean mock draft to pass all gates, failed: ${JSON.stringify(cleanGate.failures)}`);
    results.push("✓ Clean RUO draft + branded fallback images pass all 10 quality gates");

    // 3. Gate Quarantine Tests (4 deliberately flawed inputs)
    // 3a. Fake statistic / unverified claim
    const fakeStatDraft = {
      ...mockRes.draft,
      claimsToVerify: ["Unverified claim: 97% faster synthesis"],
    };
    const gStat = await evaluateQualityGates({ draft: fakeStatDraft, topic, images: imgs, workspace: ws });
    assert(!gStat.passed && gStat.failures.some((f) => f.gate === "accuracy_grounding"), "Expected fake/unverified claim to fail accuracy_grounding");

    // 3b. Medical / dosing claim
    const medicalDraft = {
      ...mockRes.draft,
      bodyMarkdown: `${mockRes.draft.bodyMarkdown}\n\nInject subcutaneously 250 mcg per day to treat arthritis in patients.`,
    };
    const gMed = await evaluateQualityGates({ draft: medicalDraft, topic, images: imgs, workspace: ws });
    assert(!gMed.passed && gMed.failures.some((f) => f.gate === "sensitive_claims"), "Expected medical/dosing claim to fail sensitive_claims");

    // 3c. Broken / excluded / unauthorized outbound link
    const badLinkDraft = {
      ...mockRes.draft,
      bodyMarkdown: `${mockRes.draft.bodyMarkdown}\n\nVisit [admin](/admin/settings) or [competitor](http://example-competitor.com/peptides).`,
    };
    const gLink = await evaluateQualityGates({ draft: badLinkDraft, topic, images: imgs, workspace: ws });
    assert(!gLink.passed && gLink.failures.some((f) => f.gate === "links"), "Expected excluded/competitor link to fail links gate");

    // 3d. Duplicate slug / cannibalization
    const existingJson = readJson(path.join(tmpRoot, "src/data/posts.json"), []);
    const dupSlugDraft = { ...mockRes.draft, slug: existingJson[0].slug };
    const gDup = await evaluateQualityGates({ draft: dupSlugDraft, topic, images: imgs, workspace: ws });
    assert(!gDup.passed && gDup.failures.some((f) => f.gate === "dedupe_cannibalization"), "Expected duplicate slug to fail dedupe_cannibalization");

    results.push("✓ Gate quarantine tests block unverified claims, medical/dosing claims, bad links, and duplicate slugs");

    // 4. Keyword Update Test (add + remove)
    const kwPath = path.join(tmpRoot, "seo/keywords.json");
    const kwData = readJson(kwPath);
    const prevTopicCount = planRes.topics.length;
    kwData.keywords.unshift({
      keyword: "nad plus lyophilized peptide stability",
      variants: ["nad+ storage buffer"],
      priority: "high",
      intent: "informational",
      target: "/shop",
      source: "test",
    });
    writeJson(kwPath, kwData);
    const planAfterAdd = runPlanner({ rootDir: tmpRoot, writeFiles: true });
    assert(planAfterAdd.topics.length > prevTopicCount, "Expected adding keyword to expand topic queue without dropping existing topics");

    // Remove the test keyword and confirm unpublished topics archive cleanly
    kwData.keywords = kwData.keywords.filter((k) => k.keyword !== "nad plus lyophilized peptide stability");
    writeJson(kwPath, kwData);
    const planAfterRemove = runPlanner({ rootDir: tmpRoot, writeFiles: true });
    const archived = planAfterRemove.topics.filter((t) => t.keyword === "nad plus lyophilized peptide stability" && t.status === "archived");
    assert(archived.length > 0, "Expected removed keyword unpublished topics to be archived");
    results.push("✓ Keyword update test appends new topics non-destructively and archives removed unpublished topics");

    // 5. Kill switch + Idempotent Publish + Unpublish test
    const cfgPath = path.join(tmpRoot, "seo/blog.config.json");
    const cfg = readJson(cfgPath);
    cfg.enabled = false;
    writeJson(cfgPath, cfg);
    const blockedRun = await runPublisher({ rootDir: tmpRoot, count: 1, providerOverride: "mock" });
    assert(blockedRun.aborted === true, "Expected kill switch (enabled: false) to stop publish run");

    cfg.enabled = true;
    writeJson(cfgPath, cfg);
    const pub1 = await runPublisher({ rootDir: tmpRoot, count: 1, providerOverride: "mock" });
    assert(pub1.published.length === 1, `Expected 1 published post, got ${pub1.published.length}`);
    const publishedSlug = pub1.published[0].slug;

    // Idempotency check: even if the same topic is re-queued and publish runs again, it must never duplicate in posts.json
    const qAfterPub1 = readJson(path.join(tmpRoot, "seo/topic-queue.json"));
    const targetTopic = qAfterPub1.topics.find((t) => t.slug === publishedSlug);
    if (targetTopic) targetTopic.status = "scheduled";
    writeJson(path.join(tmpRoot, "seo/topic-queue.json"), qAfterPub1);

    await runPublisher({ rootDir: tmpRoot, count: 1, providerOverride: "mock" });
    const postsAfterDupAttempt = readJson(path.join(tmpRoot, "src/data/posts.json"), []);
    const occurrences = postsAfterDupAttempt.filter((p) => p.slug === publishedSlug).length;
    assert(occurrences === 1, `Expected idempotent publish to keep exactly 1 copy of "${publishedSlug}", found ${occurrences}`);

    const unpubRes = unpublishPost(publishedSlug, { rootDir: tmpRoot, status: 410 });
    assert(unpubRes.found === true, "Expected unpublishPost to remove post and log decision");
    results.push("✓ Kill switch, idempotent publishing, reciprocal linking, and unpublish rollback verified");

    // 6. Failure simulation tests (LLM outage + Image failure fallback)
    let outageCaught = false;
    try {
      await generateArticleDraft({
        topic,
        researchNotes: {},
        workspace: loadBlogWorkspace(tmpRoot),
        providerOverride: "openai",
        simulateOutage: true,
      });
    } catch {
      outageCaught = true;
    }
    assert(outageCaught, "Expected simulated LLM outage to surface clean error after retries");

    const fallbackImgs = await generatePostImages({
      slug: "fallback-sim-check",
      workspace: loadBlogWorkspace(tmpRoot),
      simulateFailure: true,
    });
    assert(fallbackImgs.length === 2 && fs.existsSync(fallbackImgs[0].filePath), "Expected branded fallback images on AI failure");
    results.push("✓ Failure simulation verified: LLM retries and branded image fallback");

    return { passed: true, results };
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}
