import fs from "fs";
import path from "path";
import { ensureDir, readJson, writeJson } from "../lib/config.mjs";

function buildBrandedSvg({ width, height, variant = "featured", seed = 1 }) {
  // Deterministic branded geometric scientific illustration (#0f172a, #137fec, #ffffff), zero text
  const cx1 = 280 + (seed * 73) % 240;
  const cy1 = Math.round(height * 0.48);
  const cx2 = 640 + (seed * 41) % 180;
  const cy2 = Math.round(height * 0.36);
  const cx3 = 920 + (seed * 29) % 120;
  const cy3 = Math.round(height * 0.62);

  const bgGradient =
    variant === "featured"
      ? `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0b1322"/><stop offset="55%" stop-color="#0f172a"/><stop offset="100%" stop-color="#0e294b"/></linearGradient>`
      : `<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="100%" stop-color="#e2e8f0"/></linearGradient>`;

  const strokePrimary = variant === "featured" ? "#38bdf8" : "#137fec";
  const strokeMuted = variant === "featured" ? "rgba(148,163,184,0.22)" : "rgba(15,23,42,0.12)";
  const nodeFill = variant === "featured" ? "#137fec" : "#0f172a";

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img">`,
    `<defs>`,
    bgGradient,
    `<radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#137fec" stop-opacity="0.32"/><stop offset="100%" stop-color="#137fec" stop-opacity="0"/></radialGradient>`,
    `</defs>`,
    `<rect width="${width}" height="${height}" fill="url(#bg)"/>`,
    `<circle cx="${cx2}" cy="${cy2}" r="360" fill="url(#glow)"/>`,
    // Subtle laboratory grid
    `<g stroke="${strokeMuted}" stroke-width="1">`,
    `<line x1="0" y1="${Math.round(height * 0.25)}" x2="${width}" y2="${Math.round(height * 0.25)}"/>`,
    `<line x1="0" y1="${Math.round(height * 0.5)}" x2="${width}" y2="${Math.round(height * 0.5)}"/>`,
    `<line x1="0" y1="${Math.round(height * 0.75)}" x2="${width}" y2="${Math.round(height * 0.75)}"/>`,
    `<line x1="${Math.round(width * 0.25)}" y1="0" x2="${Math.round(width * 0.25)}" y2="${height}"/>`,
    `<line x1="${Math.round(width * 0.5)}" y1="0" x2="${Math.round(width * 0.5)}" y2="${height}"/>`,
    `<line x1="${Math.round(width * 0.75)}" y1="0" x2="${Math.round(width * 0.75)}" y2="${height}"/>`,
    `</g>`,
    // Molecular bond geometry + HPLC peak silhouette
    `<path d="M 80 ${Math.round(height * 0.78)} Q 260 ${Math.round(height * 0.76)} 380 ${Math.round(height * 0.42)} T 580 ${Math.round(height * 0.74)} T 820 ${Math.round(height * 0.28)} T 1120 ${Math.round(height * 0.76)}" fill="none" stroke="${strokePrimary}" stroke-width="4" stroke-opacity="0.75"/>`,
    `<g stroke="${strokePrimary}" stroke-width="2.5" stroke-opacity="0.55">`,
    `<line x1="${cx1}" y1="${cy1}" x2="${cx2}" y2="${cy2}"/>`,
    `<line x1="${cx2}" y1="${cy2}" x2="${cx3}" y2="${cy3}"/>`,
    `<line x1="${cx1}" y1="${cy1}" x2="${cx3}" y2="${cy3}"/>`,
    `</g>`,
    `<circle cx="${cx1}" cy="${cy1}" r="34" fill="${nodeFill}" fill-opacity="0.9" stroke="${strokePrimary}" stroke-width="3"/>`,
    `<circle cx="${cx2}" cy="${cy2}" r="48" fill="${nodeFill}" fill-opacity="0.95" stroke="${strokePrimary}" stroke-width="3"/>`,
    `<circle cx="${cx3}" cy="${cy3}" r="28" fill="${nodeFill}" fill-opacity="0.9" stroke="${strokePrimary}" stroke-width="3"/>`,
    `<circle cx="${cx2}" cy="${cy2}" r="88" fill="none" stroke="${strokePrimary}" stroke-width="1.5" stroke-dasharray="8 8" stroke-opacity="0.5"/>`,
    `</svg>`,
  ].join("");
}

async function callOpenAiImage({ prompt, size, apiKey, model }) {
  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: model || "gpt-image-1",
      prompt,
      size,
      n: 1,
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI Image error ${res.status}: ${errText.slice(0, 200)}`);
  }
  const data = await res.json();
  const b64 = data?.data?.[0]?.b64_json;
  if (!b64) throw new Error("OpenAI Image API did not return b64_json.");
  return Buffer.from(b64, "base64");
}

function recordManifest(rootDir, entries) {
  const manifestPath = path.join(rootDir, "seo", "image-manifest.json");
  const manifest = readJson(manifestPath, { images: [] });
  const existing = Array.isArray(manifest?.images) ? manifest.images : [];
  const byUrl = new Map(existing.map((e) => [e.url, e]));
  for (const item of entries) {
    byUrl.set(item.url, item);
  }
  writeJson(manifestPath, { images: Array.from(byUrl.values()) });
}

/**
 * Generates featured image (1200x630) + 1 in-post image (1200x675).
 * Retries AI image API twice; on failure or missing key, produces deterministic branded SVG fallback.
 */
export async function generatePostImages({
  slug,
  prompts = [],
  altTexts = [],
  workspace,
  providerOverride,
  simulateFailure = false,
}) {
  const { rootDir, config } = workspace;
  const provider = providerOverride || process.env.BLOG_IMAGE_PROVIDER || config.imageProvider || "openai";
  const model = process.env.BLOG_IMAGE_MODEL || config.imageModel || "gpt-image-1";

  const outDir = path.join(rootDir, "public", "images", "blog", slug);
  ensureDir(outDir);

  const specs = [
    {
      role: "featured",
      filenameBase: `${slug}-featured`,
      width: 1200,
      height: 630,
      apiSize: "1536x1024",
      prompt: prompts[0] || `Minimalist clinical laboratory glassware for ${slug}, cool blue lighting, no text, no people.`,
      alt: altTexts[0] || `Laboratory research compound illustration for ${slug}`,
    },
    {
      role: "in-post",
      filenameBase: `${slug}-analytical`,
      width: 1200,
      height: 675,
      apiSize: "1536x1024",
      prompt: prompts[1] || `Abstract scientific chromatography and molecular geometry diagram for ${slug}, no text, no people.`,
      alt: altTexts[1] || `Analytical chromatography and molecular structure diagram for ${slug}`,
    },
  ];

  const outputs = [];
  const manifestEntries = [];

  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i];
    let buffer = null;
    let ext = "svg";
    let aiGenerated = false;
    let generatorUsed = "branded-svg-fallback";

    const canCallAi = !simulateFailure && provider === "openai" && Boolean(process.env.OPENAI_API_KEY);
    if (canCallAi) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          buffer = await callOpenAiImage({
            prompt: `${spec.prompt} Strictly no text, no letters, no numbers, no people, no syringes.`,
            size: spec.apiSize,
            apiKey: process.env.OPENAI_API_KEY,
            model,
          });
          ext = "png";
          aiGenerated = true;
          generatorUsed = `openai:${model}`;
          break;
        } catch (err) {
          if (attempt === 2) {
            console.warn(`[image] AI generation failed twice for ${spec.filenameBase} (${err.message}); using branded fallback.`);
          }
        }
      }
    }

    if (!buffer) {
      const svg = buildBrandedSvg({
        width: spec.width,
        height: spec.height,
        variant: spec.role === "featured" ? "featured" : "diagram",
        seed: i + slug.length,
      });
      buffer = Buffer.from(svg, "utf-8");
      ext = "svg";
      aiGenerated = false;
      generatorUsed = "branded-svg-fallback";
    }

    const fileName = `${spec.filenameBase}.${ext}`;
    const fullPath = path.join(outDir, fileName);
    fs.writeFileSync(fullPath, buffer);

    const publicUrl = `/images/blog/${slug}/${fileName}`;
    const byteSize = buffer.byteLength;

    outputs.push({
      role: spec.role,
      url: publicUrl,
      filePath: fullPath,
      alt: spec.alt,
      width: spec.width,
      height: spec.height,
      byteSize,
      aiGenerated,
    });

    manifestEntries.push({
      url: publicUrl,
      slug,
      role: spec.role,
      generator: generatorUsed,
      aiGenerated,
      prompt: spec.prompt,
      width: spec.width,
      height: spec.height,
      byteSize,
      createdAt: new Date().toISOString(),
    });
  }

  recordManifest(rootDir, manifestEntries);
  return outputs;
}
