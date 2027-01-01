#!/usr/bin/env node
/**
 * Deterministic Catalog Price Cut Engine — BioLongevity Labs
 *
 * Usage:
 *   node scripts/price-cut.mjs --dry-run
 *   node scripts/price-cut.mjs --apply
 *   node scripts/price-cut.mjs --rollback <backupFile>
 *
 * Sources covered:
 *   1. Supabase PostgreSQL (`products` + `product_variations`) via `.env.local`
 *   2. Local catalog mirror (`src/data/products.json`)
 *
 * Guarantees:
 *   - Deterministic SHA-256(seed + familyKey) mapped to [minPercent..maxPercent] in stepPercent increments
 *   - Integer minor-unit (USD cents) math
 *   - Smart store-default rounding (.97 / .00) verified strictly within [minPercent, maxPercent], else plain rounded cent
 *   - Same cut % for all variations and both DB + JSON records in the same product family
 *   - Idempotent via `seo/price-adjustments.json` (never double-cuts)
 *   - Full snapshot backup `seo/price-backup-{timestamp}.json` before any mutation
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const CONFIG_PATH = path.join(ROOT, 'seo', 'price-cut.config.json');
const ADJUSTMENTS_PATH = path.join(ROOT, 'seo', 'price-adjustments.json');
const LOCAL_PRODUCTS_PATH = path.join(ROOT, 'src', 'data', 'products.json');
const ENV_LOCAL_PATH = path.join(ROOT, '.env.local');

function loadEnv(filePath) {
  const env = { ...process.env };
  if (!fs.existsSync(filePath)) return env;
  const text = fs.readFileSync(filePath, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) {
      env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
  return env;
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function toCents(amount) {
  if (amount == null || !Number.isFinite(Number(amount))) return 0;
  return Math.round(Number(amount) * 100);
}

function fromCents(cents) {
  return Number((Math.round(cents) / 100).toFixed(2));
}

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/**
 * Derive a stable familyKey so variants, sizes, and SEO-localized titles of the same product
 * always receive the exact same percentage reduction.
 */
function deriveFamilyKey(product) {
  const rawName = String(product.name || product.id || '')
    .split(/\s+[—–-]\s+(?:How|Where|Buy|Order|Best)/i)[0]
    .toLowerCase();
  const base = rawName
    .replace(/\(\s*\d+(?:\.\d+)?\s*(?:mg|mcg|iu|ml|g|capsules?|caps?|tablets?|tabs?|vials?|pairs?)\s*\)/gi, '')
    .replace(/\b\d+(?:\.\d+)?\s*(?:mg|mcg|iu|ml|g|pack|pairs?|vials?|capsules?|caps?|tablets?|tabs?)\b/gi, '')
    .replace(/\b(?:round\s*\d+|subscription|private)\b/gi, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const cat = String(product.category || product.category_name || 'general')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  return `${cat}::${base || String(product.id).toLowerCase()}`;
}

/**
 * Deterministic SHA-256(seed + groupKey) -> [minPercent, maxPercent] in stepPercent steps.
 */
function pickDeterministicPercent(seed, groupKey, minPercent, maxPercent, stepPercent) {
  const digest = crypto.createHash('sha256').update(`${seed}::${groupKey}`).digest();
  const u = digest.readUInt32BE(0) / 0x100000000;
  const steps = Math.round((maxPercent - minPercent) / stepPercent);
  const stepIndex = Math.round(u * steps);
  const raw = minPercent + stepIndex * stepPercent;
  return Number(Math.min(maxPercent, Math.max(minPercent, raw)).toFixed(2));
}

/**
 * Integer minor-unit price calculation with smart store-default endings (.97 / .00).
 * Always verifies effective % stays strictly inside [minPercent, maxPercent];
 * if no configured ending fits, falls back to the plain rounded cent value.
 */
function computeNewCents(originalCents, targetPercent, config) {
  const minPct = Number(config.minPercent ?? 10);
  const maxPct = Number(config.maxPercent ?? 15);
  const minPriceCents = Number(config.minimumPrice ?? 100);

  const rawTarget = Math.round(originalCents * (1 - targetPercent / 100));
  const minAllowed = Math.ceil(originalCents * (1 - maxPct / 100));
  const maxAllowed = Math.floor(originalCents * (1 - minPct / 100));

  const endingsCents = (config.rounding?.endings || ['.97', '.00'])
    .map((e) => Math.round(Number(e) * 100))
    .filter((n) => Number.isFinite(n) && n >= 0 && n < 100);

  // Prefer the product's own ending if it is one of the store defaults
  const origEnding = originalCents % 100;
  const orderedEndings = endingsCents.includes(origEnding)
    ? [origEnding, ...endingsCents.filter((e) => e !== origEnding)]
    : endingsCents;

  let chosen = rawTarget;

  if (config.rounding?.strategy === 'storeDefault' && orderedEndings.length > 0) {
    const baseDollar = Math.floor(rawTarget / 100) * 100;
    const candidates = [];
    for (const ending of orderedEndings) {
      for (const offset of [-100, 0, 100]) {
        const cand = baseDollar + offset + ending;
        if (cand >= minAllowed && cand <= maxAllowed && cand >= minPriceCents) {
          const eff = ((originalCents - cand) / originalCents) * 100;
          if (eff >= minPct - 1e-9 && eff <= maxPct + 1e-9) {
            candidates.push({
              cand,
              dist: Math.abs(cand - rawTarget),
              sameEnding: ending === origEnding ? 0 : 1,
            });
          }
        }
      }
    }
    if (candidates.length > 0) {
      candidates.sort((a, b) => a.dist - b.dist || a.sameEnding - b.sameEnding);
      chosen = candidates[0].cand;
    }
  }

  // Enforce floor and bounds
  if (chosen < minPriceCents) {
    chosen = Math.min(originalCents, minPriceCents);
  }
  const effectivePercent =
    originalCents > 0 ? Number((((originalCents - chosen) / originalCents) * 100).toFixed(2)) : 0;

  return { newCents: chosen, effectivePercent };
}

function getSupabaseClient(env) {
  const url = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

async function fetchSupabaseCatalog(sb) {
  if (!sb) return { reachable: false, error: 'Missing Supabase credentials', products: [], variations: [] };
  try {
    const { data: products, error: e1 } = await sb
      .from('products')
      .select('id, name, price, min_price, max_price, category_name, form, is_variable, is_sale, stock_status')
      .order('id', { ascending: true });
    if (e1) return { reachable: false, error: e1.message, products: [], variations: [] };

    const { data: variations, error: e2 } = await sb
      .from('product_variations')
      .select('id, product_id, attributes, price, stock_status')
      .order('id', { ascending: true });
    if (e2) return { reachable: false, error: e2.message, products: [], variations: [] };

    return { reachable: true, error: null, products: products || [], variations: variations || [] };
  } catch (err) {
    return { reachable: false, error: err.message, products: [], variations: [] };
  }
}

function checkExclusion(item, config) {
  const excludeCats = new Set((config.excludeCategories || []).map((c) => String(c).toLowerCase()));
  const excludeProds = new Set((config.excludeProducts || []).map((p) => String(p).toLowerCase()));
  const cat = String(item.category || item.category_name || '').toLowerCase();
  const id = String(item.id || '').toLowerCase();
  const name = String(item.name || '');

  if (excludeProds.has(id)) return 'excluded_product';
  if (excludeCats.has(cat)) return 'excluded_category';
  if (/subscription/i.test(name)) return 'subscription_committed_pricing';
  if (/gift\s*card/i.test(name)) return 'gift_card';
  if (/custom[\s-]*quote/i.test(name)) return 'custom_quote';
  return null;
}

function buildPlan({ config, dbCatalog, localProducts, existingAdjustments }) {
  const prevMap = new Map();
  if (existingAdjustments && Array.isArray(existingAdjustments.adjustments)) {
    for (const a of existingAdjustments.adjustments) {
      prevMap.set(`${a.source}:${a.recordType}:${a.recordId}`, a);
    }
  }

  const rows = [];
  const stats = {
    dbProductsChanged: 0,
    dbProductsSkipped: 0,
    dbVariationsChanged: 0,
    dbVariationsSkipped: 0,
    localProductsChanged: 0,
    localProductsSkipped: 0,
    localVariationsChanged: 0,
    localVariationsSkipped: 0,
    skipReasons: {},
    effectivePercents: [],
    histogram: {},
    dbValueBeforeCents: 0,
    dbValueAfterCents: 0,
    localValueBeforeCents: 0,
    localValueAfterCents: 0,
    marginFloorHits: 0,
  };

  function recordSkip(reason) {
    stats.skipReasons[reason] = (stats.skipReasons[reason] || 0) + 1;
  }

  // Group DB variations by product_id
  const dbVarsByProd = new Map();
  for (const v of dbCatalog.variations) {
    if (!dbVarsByProd.has(v.product_id)) dbVarsByProd.set(v.product_id, []);
    dbVarsByProd.get(v.product_id).push(v);
  }

  // 1. Plan Supabase DB products + variations
  for (const p of dbCatalog.products) {
    const familyKey = deriveFamilyKey(p);
    const targetPercent = pickDeterministicPercent(
      config.seed,
      familyKey,
      config.minPercent,
      config.maxPercent,
      config.stepPercent,
    );
    const exclReason = checkExclusion(p, config);
    const prevKey = `supabase:product:${p.id}`;
    const prev = prevMap.get(prevKey);
    const origCents = prev ? prev.originalPriceCents : toCents(p.price);

    const flags = [];
    if (p.is_sale) flags.push('on_sale');
    flags.push('no_cost_data');

    const prodVars = dbVarsByProd.get(p.id) || [];

    if (exclReason || origCents <= 0) {
      const reason = exclReason || 'invalid_or_zero_price';
      flags.push(`skipped:${reason}`);
      stats.dbProductsSkipped++;
      recordSkip(`db_product:${reason}`);
      rows.push({
        source: 'supabase',
        recordType: 'product',
        productId: p.id,
        variantId: '',
        name: p.name,
        variant: '',
        category: p.category_name || '',
        familyKey,
        oldPriceCents: origCents,
        targetPercent: 0,
        newPriceCents: origCents,
        effectivePercent: 0,
        marginBefore: 'N/A (no COGS)',
        marginAfter: 'N/A (no COGS)',
        flags: flags.join('; '),
        skipped: true,
        alreadyApplied: false,
      });
      continue;
    }

    const { newCents, effectivePercent } = computeNewCents(origCents, targetPercent, config);
    const alreadyApplied = Boolean(prev && prev.seedId === config.seed && toCents(p.price) === newCents);
    if (alreadyApplied) flags.push('already_applied');

    stats.dbProductsChanged++;
    stats.dbValueBeforeCents += origCents;
    stats.dbValueAfterCents += newCents;
    stats.effectivePercents.push(effectivePercent);
    const bucket = targetPercent.toFixed(1);
    stats.histogram[bucket] = (stats.histogram[bucket] || 0) + 1;

    rows.push({
      source: 'supabase',
      recordType: 'product',
      productId: p.id,
      variantId: '',
      name: p.name,
      variant: prodVars.length > 0 ? `(base price; ${prodVars.length} variations)` : 'Default',
      category: p.category_name || '',
      familyKey,
      oldPriceCents: origCents,
      targetPercent,
      newPriceCents: newCents,
      effectivePercent,
      marginBefore: 'N/A (no COGS)',
      marginAfter: 'N/A (no COGS)',
      flags: flags.join('; '),
      skipped: false,
      alreadyApplied,
    });

    for (const v of prodVars) {
      const vPrev = prevMap.get(`supabase:variation:${v.id}`);
      const vOrigCents = vPrev ? vPrev.originalPriceCents : toCents(v.price);
      const vLabel = Object.entries(v.attributes || {})
        .map(([k, val]) => `${k}: ${val}`)
        .join(' | ');
      const vFlags = [];
      if (p.is_sale) vFlags.push('on_sale');
      vFlags.push('no_cost_data');

      if (vOrigCents <= 0) {
        vFlags.push('skipped:invalid_or_zero_price');
        stats.dbVariationsSkipped++;
        recordSkip('db_variation:invalid_or_zero_price');
        rows.push({
          source: 'supabase',
          recordType: 'variation',
          productId: p.id,
          variantId: String(v.id),
          name: p.name,
          variant: vLabel,
          category: p.category_name || '',
          familyKey,
          oldPriceCents: vOrigCents,
          targetPercent: 0,
          newPriceCents: vOrigCents,
          effectivePercent: 0,
          marginBefore: 'N/A (no COGS)',
          marginAfter: 'N/A (no COGS)',
          flags: vFlags.join('; '),
          skipped: true,
          alreadyApplied: false,
        });
        continue;
      }

      const vCalc = computeNewCents(vOrigCents, targetPercent, config);
      const vAlready = Boolean(vPrev && vPrev.seedId === config.seed && toCents(v.price) === vCalc.newCents);
      if (vAlready) vFlags.push('already_applied');

      stats.dbVariationsChanged++;
      stats.effectivePercents.push(vCalc.effectivePercent);

      rows.push({
        source: 'supabase',
        recordType: 'variation',
        productId: p.id,
        variantId: String(v.id),
        name: p.name,
        variant: vLabel,
        category: p.category_name || '',
        familyKey,
        oldPriceCents: vOrigCents,
        targetPercent,
        newPriceCents: vCalc.newCents,
        effectivePercent: vCalc.effectivePercent,
        marginBefore: 'N/A (no COGS)',
        marginAfter: 'N/A (no COGS)',
        flags: vFlags.join('; '),
        skipped: false,
        alreadyApplied: vAlready,
      });
    }
  }

  // 2. Plan local src/data/products.json mirror
  for (const p of localProducts) {
    const familyKey = deriveFamilyKey(p);
    const targetPercent = pickDeterministicPercent(
      config.seed,
      familyKey,
      config.minPercent,
      config.maxPercent,
      config.stepPercent,
    );
    const exclReason = checkExclusion(p, config);
    const prev = prevMap.get(`local_json:product:${p.id}`);
    const origCents = prev ? prev.originalPriceCents : toCents(p.price);

    const flags = [];
    if (p.isSale) flags.push('on_sale');
    flags.push('no_cost_data');

    if (exclReason || origCents <= 0) {
      const reason = exclReason || 'invalid_or_zero_price';
      flags.push(`skipped:${reason}`);
      stats.localProductsSkipped++;
      recordSkip(`local_product:${reason}`);
      rows.push({
        source: 'local_json',
        recordType: 'product',
        productId: p.id,
        variantId: '',
        name: p.name,
        variant: '',
        category: p.category || '',
        familyKey,
        oldPriceCents: origCents,
        targetPercent: 0,
        newPriceCents: origCents,
        effectivePercent: 0,
        marginBefore: 'N/A (no COGS)',
        marginAfter: 'N/A (no COGS)',
        flags: flags.join('; '),
        skipped: true,
        alreadyApplied: false,
      });
      continue;
    }

    const { newCents, effectivePercent } = computeNewCents(origCents, targetPercent, config);
    const alreadyApplied = Boolean(prev && prev.seedId === config.seed && toCents(p.price) === newCents);
    if (alreadyApplied) flags.push('already_applied');

    stats.localProductsChanged++;
    stats.localValueBeforeCents += origCents;
    stats.localValueAfterCents += newCents;

    rows.push({
      source: 'local_json',
      recordType: 'product',
      productId: p.id,
      variantId: '',
      name: p.name,
      variant: Array.isArray(p.variations) && p.variations.length > 0 ? `(base price; ${p.variations.length} variations)` : 'Default',
      category: p.category || '',
      familyKey,
      oldPriceCents: origCents,
      targetPercent,
      newPriceCents: newCents,
      effectivePercent,
      marginBefore: 'N/A (no COGS)',
      marginAfter: 'N/A (no COGS)',
      flags: flags.join('; '),
      skipped: false,
      alreadyApplied,
    });

    for (const v of p.variations || []) {
      const vPrev = prevMap.get(`local_json:variation:${p.id}:${v.id}`);
      const vOrigCents = vPrev ? vPrev.originalPriceCents : toCents(v.price);
      const vLabel = Object.entries(v.attributes || {})
        .map(([k, val]) => `${k}: ${val}`)
        .join(' | ');
      const vFlags = [];
      if (p.isSale) vFlags.push('on_sale');
      vFlags.push('no_cost_data');

      if (vOrigCents <= 0) {
        vFlags.push('skipped:invalid_or_zero_price');
        stats.localVariationsSkipped++;
        recordSkip('local_variation:invalid_or_zero_price');
        continue;
      }

      const vCalc = computeNewCents(vOrigCents, targetPercent, config);
      const vAlready = Boolean(vPrev && vPrev.seedId === config.seed && toCents(v.price) === vCalc.newCents);
      if (vAlready) vFlags.push('already_applied');

      stats.localVariationsChanged++;

      rows.push({
        source: 'local_json',
        recordType: 'variation',
        productId: p.id,
        variantId: String(v.id),
        name: p.name,
        variant: vLabel,
        category: p.category || '',
        familyKey,
        oldPriceCents: vOrigCents,
        targetPercent,
        newPriceCents: vCalc.newCents,
        effectivePercent: vCalc.effectivePercent,
        marginBefore: 'N/A (no COGS)',
        marginAfter: 'N/A (no COGS)',
        flags: vFlags.join('; '),
        skipped: false,
        alreadyApplied: vAlready,
      });
    }
  }

  const sorted = [...stats.effectivePercents].sort((a, b) => a - b);
  const minEff = sorted.length ? sorted[0] : 0;
  const maxEff = sorted.length ? sorted[sorted.length - 1] : 0;
  const avgEff = sorted.length ? Number((sorted.reduce((s, n) => s + n, 0) / sorted.length).toFixed(2)) : 0;
  const medianEff =
    sorted.length === 0
      ? 0
      : sorted.length % 2 === 1
        ? sorted[(sorted.length - 1) / 2]
        : Number(((sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2).toFixed(2));

  return {
    rows,
    summary: {
      seed: config.seed,
      mode: config.mode,
      currency: 'USD',
      dbReachable: dbCatalog.reachable,
      dbError: dbCatalog.error,
      dbProductsChanged: stats.dbProductsChanged,
      dbProductsSkipped: stats.dbProductsSkipped,
      dbVariationsChanged: stats.dbVariationsChanged,
      dbVariationsSkipped: stats.dbVariationsSkipped,
      localProductsChanged: stats.localProductsChanged,
      localProductsSkipped: stats.localProductsSkipped,
      localVariationsChanged: stats.localVariationsChanged,
      localVariationsSkipped: stats.localVariationsSkipped,
      skipReasons: stats.skipReasons,
      minEffectivePercent: minEff,
      avgEffectivePercent: avgEff,
      medianEffectivePercent: medianEff,
      maxEffectivePercent: maxEff,
      marginFloorHits: stats.marginFloorHits,
      dbValueBeforeUsd: fromCents(stats.dbValueBeforeCents),
      dbValueAfterUsd: fromCents(stats.dbValueAfterCents),
      localValueBeforeUsd: fromCents(stats.localValueBeforeCents),
      localValueAfterUsd: fromCents(stats.localValueAfterCents),
      histogram: stats.histogram,
    },
  };
}

function writePreviewCsv(rows, dateStr) {
  const csvPath = path.join(ROOT, 'seo', `price-cut-preview-${dateStr}.csv`);
  const header = [
    'Source',
    'RecordType',
    'ProductID',
    'VariantID',
    'Product',
    'Variant',
    'Category',
    'FamilyKey',
    'Old Price (USD)',
    'Target Cut (%)',
    'New Price (USD)',
    'Effective Cut (%)',
    'Margin Before',
    'Margin After',
    'Flags',
  ];
  const lines = [
    header.map(csvEscape).join(','),
    ...rows.map((r) =>
      [
        r.source,
        r.recordType,
        r.productId,
        r.variantId,
        r.name,
        r.variant,
        r.category,
        r.familyKey,
        fromCents(r.oldPriceCents).toFixed(2),
        r.targetPercent.toFixed(1),
        fromCents(r.newPriceCents).toFixed(2),
        r.effectivePercent.toFixed(2),
        r.marginBefore,
        r.marginAfter,
        r.flags,
      ]
        .map(csvEscape)
        .join(','),
    ),
  ];
  fs.mkdirSync(path.dirname(csvPath), { recursive: true });
  fs.writeFileSync(csvPath, `${lines.join('\n')}\n`, 'utf8');
  return csvPath;
}

async function runDryRun() {
  const env = loadEnv(ENV_LOCAL_PATH);
  const config = readJson(CONFIG_PATH);
  const localProducts = readJson(LOCAL_PRODUCTS_PATH);
  const existingAdjustments = fs.existsSync(ADJUSTMENTS_PATH) ? readJson(ADJUSTMENTS_PATH) : null;
  const sb = getSupabaseClient(env);
  const dbCatalog = await fetchSupabaseCatalog(sb);

  const { rows, summary } = buildPlan({ config, dbCatalog, localProducts, existingAdjustments });
  const dateStr = '2027-01-01';
  const csvPath = writePreviewCsv(rows, dateStr);

  console.log('=== DRY-RUN PREVIEW COMPLETE (NO PRICES MODIFIED) ===');
  console.log('Preview CSV:', csvPath);
  console.log(JSON.stringify(summary, null, 2));
  console.log('\nSample DB product rows:');
  const samples = rows.filter((r) => r.source === 'supabase' && r.recordType === 'product' && !r.skipped).slice(0, 5);
  for (const s of samples) {
    console.log(
      `- ${s.name} (${s.productId}): $${fromCents(s.oldPriceCents).toFixed(2)} -> $${fromCents(s.newPriceCents).toFixed(2)} (target ${s.targetPercent}%, effective ${s.effectivePercent}%)`,
    );
  }
}

async function runApply() {
  if (fs.existsSync(ADJUSTMENTS_PATH)) {
    const existing = readJson(ADJUSTMENTS_PATH);
    console.error(
      `ABORTED (idempotency guard): Already applied on ${existing.appliedAt} (adjustmentId: ${existing.adjustmentId}, seed: ${existing.seed}). Run --rollback first before re-applying.`,
    );
    process.exit(1);
  }

  const env = loadEnv(ENV_LOCAL_PATH);
  const config = readJson(CONFIG_PATH);
  const localProducts = readJson(LOCAL_PRODUCTS_PATH);
  const sb = getSupabaseClient(env);
  const dbCatalog = await fetchSupabaseCatalog(sb);

  if (!dbCatalog.reachable) {
    console.error(`ABORTED: Supabase DB is unreachable (${dbCatalog.error}). Refusing partial apply.`);
    process.exit(1);
  }

  const { rows, summary } = buildPlan({ config, dbCatalog, localProducts, existingAdjustments: null });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const adjustmentId = `adj-${timestamp}`;
  const backupPath = path.join(ROOT, 'seo', `price-backup-${timestamp}.json`);

  // 1. Full snapshot backup BEFORE any mutation
  const backup = {
    adjustmentId,
    createdAt: new Date().toISOString(),
    seed: config.seed,
    mode: config.mode,
    supabase: {
      products: dbCatalog.products.map((p) => ({
        id: p.id,
        price: Number(p.price),
        min_price: p.min_price != null ? Number(p.min_price) : null,
        max_price: p.max_price != null ? Number(p.max_price) : null,
      })),
      variations: dbCatalog.variations.map((v) => ({
        id: v.id,
        product_id: v.product_id,
        price: v.price != null ? Number(v.price) : null,
      })),
    },
    localJson: localProducts.map((p) => ({
      id: p.id,
      price: p.price,
      minPrice: p.minPrice ?? null,
      maxPrice: p.maxPrice ?? null,
      variations: (p.variations || []).map((v) => ({ id: v.id, price: v.price })),
    })),
  };
  writeJson(backupPath, backup);

  // 2. Apply Supabase variations first, then products (recomputing min_price/max_price)
  const dbVarRows = rows.filter((r) => r.source === 'supabase' && r.recordType === 'variation' && !r.skipped);
  const newVarPricesByProd = new Map();
  for (const r of dbVarRows) {
    const newPrice = fromCents(r.newPriceCents);
    const { error } = await sb
      .from('product_variations')
      .update({ price: newPrice })
      .eq('id', Number(r.variantId));
    if (error) throw new Error(`Supabase variation update failed (${r.variantId}): ${error.message}`);
    if (!newVarPricesByProd.has(r.productId)) newVarPricesByProd.set(r.productId, []);
    newVarPricesByProd.get(r.productId).push(newPrice);
  }

  const dbProdRows = rows.filter((r) => r.source === 'supabase' && r.recordType === 'product' && !r.skipped);
  for (const r of dbProdRows) {
    const newPrice = fromCents(r.newPriceCents);
    const vPrices = newVarPricesByProd.get(r.productId);
    const updatePayload = { price: newPrice };
    if (vPrices && vPrices.length > 0) {
      updatePayload.min_price = Math.min(...vPrices);
      updatePayload.max_price = Math.max(...vPrices);
    } else {
      updatePayload.min_price = newPrice;
      updatePayload.max_price = newPrice;
    }
    const { error } = await sb.from('products').update(updatePayload).eq('id', r.productId);
    if (error) throw new Error(`Supabase product update failed (${r.productId}): ${error.message}`);
  }

  // 3. Apply local src/data/products.json
  const localProdMap = new Map(
    rows
      .filter((r) => r.source === 'local_json' && r.recordType === 'product' && !r.skipped)
      .map((r) => [r.productId, r]),
  );
  const localVarMap = new Map(
    rows
      .filter((r) => r.source === 'local_json' && r.recordType === 'variation' && !r.skipped)
      .map((r) => [`${r.productId}:${r.variantId}`, r]),
  );

  for (const p of localProducts) {
    const pr = localProdMap.get(p.id);
    if (!pr) continue;
    p.price = fromCents(pr.newPriceCents);
    const vPrices = [];
    for (const v of p.variations || []) {
      const vr = localVarMap.get(`${p.id}:${v.id}`);
      if (vr) {
        v.price = fromCents(vr.newPriceCents);
        vPrices.push(v.price);
      }
    }
    if (vPrices.length > 0) {
      p.minPrice = Math.min(...vPrices);
      p.maxPrice = Math.max(...vPrices);
    } else {
      if (p.minPrice != null) p.minPrice = p.price;
      if (p.maxPrice != null) p.maxPrice = p.price;
    }
  }
  writeJson(LOCAL_PRODUCTS_PATH, localProducts);

  // 4. Write adjustments ledger
  const appliedAt = new Date().toISOString();
  writeJson(ADJUSTMENTS_PATH, {
    adjustmentId,
    appliedAt,
    backupFile: path.relative(ROOT, backupPath),
    seed: config.seed,
    mode: config.mode,
    summary,
    adjustments: rows
      .filter((r) => !r.skipped)
      .map((r) => ({
        adjustmentId,
        source: r.source,
        recordType: r.recordType,
        recordId: r.recordType === 'variation' ? (r.source === 'local_json' ? `${r.productId}:${r.variantId}` : r.variantId) : r.productId,
        productId: r.productId,
        variantId: r.variantId || null,
        currency: 'USD',
        originalPriceCents: r.oldPriceCents,
        originalPrice: fromCents(r.oldPriceCents),
        percent: r.targetPercent,
        newPriceCents: r.newPriceCents,
        newPrice: fromCents(r.newPriceCents),
        effectivePercent: r.effectivePercent,
        appliedAt,
        mode: config.mode,
        seedId: config.seed,
      })),
  });

  console.log('APPLIED SUCCESSFULLY');
  console.log('Backup:', backupPath);
  console.log('Ledger:', ADJUSTMENTS_PATH);
}

async function runRollback(backupArg) {
  if (!backupArg) {
    console.error('Usage: node scripts/price-cut.mjs --rollback <backupFile>');
    process.exit(1);
  }
  const backupPath = path.isAbsolute(backupArg) ? backupArg : path.join(ROOT, backupArg);
  if (!fs.existsSync(backupPath)) {
    console.error(`Backup file not found: ${backupPath}`);
    process.exit(1);
  }

  const backup = readJson(backupPath);
  const env = loadEnv(ENV_LOCAL_PATH);
  const sb = getSupabaseClient(env);

  if (sb && backup.supabase) {
    for (const v of backup.supabase.variations || []) {
      const { error } = await sb.from('product_variations').update({ price: v.price }).eq('id', v.id);
      if (error) throw new Error(`Rollback variation failed (${v.id}): ${error.message}`);
    }
    for (const p of backup.supabase.products || []) {
      const { error } = await sb
        .from('products')
        .update({ price: p.price, min_price: p.min_price, max_price: p.max_price })
        .eq('id', p.id);
      if (error) throw new Error(`Rollback product failed (${p.id}): ${error.message}`);
    }
  }

  if (backup.localJson && fs.existsSync(LOCAL_PRODUCTS_PATH)) {
    const localProducts = readJson(LOCAL_PRODUCTS_PATH);
    const bMap = new Map(backup.localJson.map((p) => [p.id, p]));
    for (const p of localProducts) {
      const bp = bMap.get(p.id);
      if (!bp) continue;
      p.price = bp.price;
      p.minPrice = bp.minPrice;
      p.maxPrice = bp.maxPrice;
      const bvMap = new Map((bp.variations || []).map((v) => [v.id, v.price]));
      for (const v of p.variations || []) {
        if (bvMap.has(v.id)) v.price = bvMap.get(v.id);
      }
    }
    writeJson(LOCAL_PRODUCTS_PATH, localProducts);
  }

  if (fs.existsSync(ADJUSTMENTS_PATH)) {
    fs.unlinkSync(ADJUSTMENTS_PATH);
  }
  console.log('ROLLBACK COMPLETE from', backupPath);
}

const args = process.argv.slice(2);
if (args.includes('--dry-run')) {
  await runDryRun();
} else if (args.includes('--apply')) {
  await runApply();
} else if (args.includes('--rollback')) {
  const idx = args.indexOf('--rollback');
  await runRollback(args[idx + 1]);
} else {
  console.log('Usage: node scripts/price-cut.mjs --dry-run | --apply | --rollback <backupFile>');
  process.exit(1);
}
