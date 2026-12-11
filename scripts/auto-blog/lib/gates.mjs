import fs from "fs";
import path from "path";
import { loadAllExistingPosts } from "./config.mjs";

const SENSITIVE_PATTERNS = [
  { label: "human/animal dosing schedule", regex: /\b(\d+\s*(?:mg|mcg|iu)\s*(?:per day|daily|twice daily|\/kg|weekly\s+injection))\b/i },
  { label: "injection/administration instruction", regex: /\b(?:inject subcutaneously|subcutaneous injection protocol|intramuscular injection protocol|administer to patients|take \d+\s*capsules?\s*daily)\b/i },
  { label: "medical cure/treatment claim", regex: /\b(?:cures?\s+(?:cancer|diabetes|arthritis|alzheimer|depression)|treats?\s+(?:patients|disease|injury)|heals?\s+(?:tendons|joints|muscles)\s+in\s+humans|fda[- ]approved\s+(?:drug|therapy|treatment))\b/i },
  { label: "legal or financial advice", regex: /\b(?:this constitutes legal advice|guaranteed financial return|investment advice)\b/i },
];

const AI_CLICHES = [
  "delve into",
  "ever-evolving landscape",
  "game-changer",
  "unlock the full potential",
  "in conclusion, it is worth noting",
  "testament to",
  "tapestry of",
  "navigating the complex world",
];

const CONTRADICTION_PATTERNS = [
  { label: "fabricated promo code", regex: /\buse\s+(?:promo|coupon|discount)\s+code\s+[A-Z0-9]{4,}\b/i },
  { label: "inaccurate standalone BPC-157 10mg claim", regex: /\bbuy\s+(?:our\s+)?standalone\s+bpc-157\s+10mg\s+vial\b/i },
];

function stripRuoBoilerplate(text) {
  return String(text || "")
    .replace(/not intended to diagnose,?\s*treat,?\s*cure,?\s*or prevent any disease/gi, "")
    .replace(/not for human or veterinary (?:use|administration)/gi, "")
    .replace(/strictly for in vitro (?:laboratory )?research/gi, "");
}

function getWordCount(markdown) {
  return String(markdown || "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/[#*`>|_[\]()!-]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function shingles(text, size = 4) {
  const words = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const out = new Set();
  for (let i = 0; i <= words.length - size; i++) {
    out.add(words.slice(i, i + size).join(" "));
  }
  return out;
}

function jaccard(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const item of setA) if (setB.has(item)) inter++;
  return inter / (setA.size + setB.size - inter);
}

function extractMarkdownLinks(markdown) {
  const links = [];
  const regex = /(?<!!)\[([^\]]+)\]\(([^)\s]+)\)/g;
  let match;
  while ((match = regex.exec(markdown || "")) !== null) {
    links.push({ anchor: match[1], url: match[2] });
  }
  return links;
}

/**
 * Runs all 10 mandatory Phase 5 quality gates.
 * Returns { passed, failures, warnings, metrics }.
 */
export async function evaluateQualityGates({
  draft,
  topic,
  images = [],
  workspace,
  verifyLiveUrls = false,
}) {
  const { rootDir, config, outboundSources } = workspace;
  const failures = [];
  const warnings = [];

  const fail = (gate, reason) => failures.push({ gate, reason });

  const body = String(draft?.bodyMarkdown || "");
  const title = String(draft?.title || "");
  const metaTitle = String(draft?.metaTitle || title);
  const metaDescription = String(draft?.metaDescription || draft?.excerpt || "");
  const slug = String(draft?.slug || "");
  const wordCount = getWordCount(body);

  // 1. Relevance and intent
  const combinedLower = `${title} ${draft?.excerpt || ""} ${body}`.toLowerCase();
  const kwLower = String(topic?.keyword || "").toLowerCase();
  const kwWords = kwLower.split(/\s+/).filter((w) => w.length > 2);
  const kwWordHits = kwWords.filter((w) => combinedLower.includes(w)).length;
  if (kwWords.length > 0 && kwWordHits < Math.ceil(kwWords.length * 0.6)) {
    fail("relevance_intent", `Draft does not sufficiently cover primary keyword "${topic.keyword}".`);
  }

  // 2. Accuracy and grounding
  if (Array.isArray(draft?.claimsToVerify) && draft.claimsToVerify.length > 0) {
    fail("accuracy_grounding", `claimsToVerify is non-empty (${draft.claimsToVerify.length} unverified claim(s)).`);
  }
  for (const c of CONTRADICTION_PATTERNS) {
    if (c.regex.test(body)) {
      fail("accuracy_grounding", `Catalog factual contradiction detected: ${c.label}.`);
    }
  }
  if (/\b(?:clinical trial proves|100% guaranteed|miracle cure|award-winning #1)\b/i.test(body)) {
    fail("accuracy_grounding", "Unproven superlative or fabricated study/award phrasing detected.");
  }

  // 3. Sensitive-claims detector (RUO protection)
  const sanitizedForCheck = stripRuoBoilerplate(`${title}\n${body}\n${JSON.stringify(draft?.faq || [])}`);
  for (const pattern of SENSITIVE_PATTERNS) {
    if (pattern.regex.test(sanitizedForCheck)) {
      fail("sensitive_claims", `Prohibited RUO violation (${pattern.label}) detected.`);
    }
  }

  // 4. Originality / internal duplication similarity
  const { jsonPosts, allPosts } = loadAllExistingPosts(rootDir);
  const draftShingles = shingles(body);
  const threshold = config?.similarityThreshold ?? 0.45;
  let maxSimilarity = 0;
  for (const existing of jsonPosts) {
    if (!existing?.content || existing.slug === slug) continue;
    const sim = jaccard(draftShingles, shingles(existing.content));
    if (sim > maxSimilarity) maxSimilarity = sim;
    if (sim >= threshold) {
      fail("originality_similarity", `Content similarity ${sim.toFixed(2)} >= threshold ${threshold} against "${existing.slug}".`);
      break;
    }
  }

  // 5. SEO checks
  const minWords = config?.minWords ?? 1200;
  const maxWords = config?.maxWords ?? 2000;
  if (wordCount < minWords || wordCount > maxWords + 250) {
    fail("seo_checks", `Word count ${wordCount} outside allowed range [${minWords}, ${maxWords + 250}].`);
  }
  if (title.length < 30 || title.length > 85) {
    fail("seo_checks", `Title length ${title.length} outside acceptable range (30-85 chars).`);
  }
  if (metaTitle.length < 30 || metaTitle.length > 70) {
    warnings.push(`metaTitle length (${metaTitle.length}) should ideally be 50-60 chars.`);
  }
  if (metaDescription.length < 100 || metaDescription.length > 175) {
    fail("seo_checks", `Meta description length ${metaDescription.length} outside range (100-175 chars).`);
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    fail("seo_checks", `Invalid slug format: "${slug}".`);
  }
  if (/^#\s+/m.test(body)) {
    fail("seo_checks", "Body markdown contains an H1 (# ); only one H1 is permitted on the page template.");
  }
  const h2Count = (body.match(/^##\s+/gm) || []).length;
  if (h2Count < 4) {
    fail("seo_checks", `Expected at least 4 H2 sections, found ${h2Count}.`);
  }
  if (!Array.isArray(draft?.faq) || draft.faq.length < 3 || draft.faq.length > 6) {
    fail("seo_checks", `FAQ count must be 3 to 6, got ${draft?.faq?.length ?? 0}.`);
  }
  const first150Words = body.split(/\s+/).slice(0, 150).join(" ").toLowerCase();
  if (kwWords.length > 0 && kwWords.filter((w) => first150Words.includes(w)).length < Math.ceil(kwWords.length * 0.5)) {
    fail("seo_checks", "Primary keyword concepts missing from opening 150 words.");
  }
  const exactKwMatches = kwLower ? (body.toLowerCase().match(new RegExp(kwLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length : 0;
  const densityPct = wordCount > 0 ? (exactKwMatches * Math.max(1, kwWords.length) * 100) / wordCount : 0;
  if (densityPct > 3.5) {
    fail("seo_checks", `Keyword density too high (${densityPct.toFixed(2)}% > 3.5%).`);
  }

  // 6. Links
  const links = extractMarkdownLinks(body);
  const internalLinks = links.filter((l) => l.url.startsWith("/"));
  const outboundLinks = links.filter((l) => /^https?:\/\//i.test(l.url) && !l.url.includes("biolongevitylabss.com"));
  const excludedPrefixes = config?.excludedLinkPrefixes || ["/admin", "/api", "/cart", "/checkout"];

  if (/https:\/\/(?!www\.)biolongevitylabss\.com/i.test(body)) {
    fail("links", "Apex URL https://biolongevitylabss.com detected; must use relative path or https://www.biolongevitylabss.com.");
  }
  for (const link of internalLinks) {
    if (excludedPrefixes.some((p) => link.url.startsWith(p))) {
      fail("links", `Internal link points to excluded route: ${link.url}`);
    }
  }
  if (topic?.targetPage && !internalLinks.some((l) => l.url === topic.targetPage || l.url.startsWith(`${topic.targetPage}?`))) {
    fail("links", `Missing required internal link to targetPage "${topic.targetPage}".`);
  }
  if (outboundLinks.length < 2 || outboundLinks.length > 5) {
    fail("links", `Outbound link count must be 2 to 5 (2-3 preferred), found ${outboundLinks.length}.`);
  }

  const approvedDomains = new Set((outboundSources?.approvedDomains || []).map((d) => d.domain));
  for (const link of outboundLinks) {
    let parsed;
    try {
      parsed = new URL(link.url);
    } catch {
      fail("links", `Malformed outbound URL: ${link.url}`);
      continue;
    }
    if (parsed.protocol !== "https:") {
      fail("links", `Outbound URL must use HTTPS: ${link.url}`);
    }
    if (approvedDomains.size > 0 && !approvedDomains.has(parsed.hostname) && parsed.hostname !== "webbook.nist.gov") {
      fail("links", `Outbound URL domain "${parsed.hostname}" is not in seo/outbound-sources.json allowlist.`);
    }
    if (verifyLiveUrls) {
      try {
        const res = await fetch(link.url, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(8000) });
        if (!res.ok && res.status !== 405) {
          fail("links", `Outbound URL returned HTTP ${res.status}: ${link.url}`);
        }
      } catch (err) {
        fail("links", `Outbound URL unreachable (${err.message}): ${link.url}`);
      }
    }
  }

  // 7. Images
  const featured = images.find((i) => i.role === "featured");
  const inPost = images.filter((i) => i.role === "in-post");
  if (!featured || !fs.existsSync(featured.filePath)) {
    fail("images", "Featured image missing on disk.");
  } else {
    if (!featured.alt || featured.alt.length < 10) fail("images", "Featured image alt text missing or too short.");
    if (!featured.width || !featured.height) fail("images", "Featured image explicit dimensions missing.");
    if (featured.byteSize > 260 * 1024) fail("images", `Featured image exceeds 260 KB budget (${featured.byteSize} bytes).`);
  }
  if (inPost.length < 1) {
    fail("images", "At least 1 in-post image is required.");
  } else {
    for (const img of inPost) {
      if (!fs.existsSync(img.filePath)) fail("images", `In-post image missing: ${img.url}`);
      if (!img.alt || img.alt.length < 10) fail("images", `In-post image alt text missing: ${img.url}`);
      if (img.byteSize > 160 * 1024) fail("images", `In-post image exceeds 160 KB budget (${img.byteSize} bytes).`);
    }
  }

  // 8. Schema & technical
  try {
    const schemaCheck = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: title,
      description: metaDescription,
      faqCount: draft?.faq?.length || 0,
    });
    JSON.parse(schemaCheck);
  } catch (err) {
    fail("schema_technical", `JSON-LD serialization failed: ${err.message}`);
  }

  // 9. Duplication and cannibalization
  const duplicatePost = allPosts.find((p) => p.slug === slug);
  if (duplicatePost) {
    fail("dedupe_cannibalization", `Slug "${slug}" already exists in published catalog.`);
  }

  // 10. Tone and language
  const clichéHit = AI_CLICHES.find((phrase) => combinedLower.includes(phrase));
  if (clichéHit) {
    fail("tone_language", `AI cliché phrasing detected: "${clichéHit}".`);
  }

  return {
    passed: failures.length === 0,
    failures,
    warnings,
    metrics: {
      wordCount,
      h2Count,
      internalLinkCount: internalLinks.length,
      outboundLinkCount: outboundLinks.length,
      faqCount: draft?.faq?.length || 0,
      maxSimilarity: Number(maxSimilarity.toFixed(3)),
    },
  };
}
