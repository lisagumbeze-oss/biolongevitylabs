import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, '.tmp', 'wholesale-test');
const TSC_BIN = path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc');

execFileSync(
    process.execPath,
    [
        TSC_BIN,
        '--module',
        'commonjs',
        '--target',
        'es2022',
        '--esModuleInterop',
        '--skipLibCheck',
        '--outDir',
        OUT_DIR,
        path.join(ROOT, 'src', 'lib', 'wholesale.ts'),
    ],
    { stdio: 'pipe' }
);

const require = createRequire(import.meta.url);
const wholesale = require(path.join(OUT_DIR, 'wholesale.js'));

const sampleProduct = {
    id: 'prod-bpc',
    name: 'BPC-157',
    price: 100.0,
    category: 'Peptide Vials',
    stockStatus: 'In Stock',
};

test('tier boundaries match defaults (1-9: 0%, 10-49: 5%, 50-99: 10%, 100+: 15%)', () => {
    const cases = [
        [1, 0, 10000, 'Retail'],
        [9, 0, 10000, 'Retail'],
        [10, 5, 9500, 'Bulk 1'],
        [49, 5, 9500, 'Bulk 1'],
        [50, 10, 9000, 'Bulk 2'],
        [99, 10, 9000, 'Bulk 2'],
        [100, 15, 8500, 'Bulk 3'],
        [500, 15, 8500, 'Bulk 3'],
    ];

    for (const [qty, expectedDiscount, expectedCents, expectedLabel] of cases) {
        const res = wholesale.getUnitPrice(sampleProduct, qty);
        assert.equal(res.discountPercent, expectedDiscount, `qty=${qty} discount`);
        assert.equal(res.unitPriceCents, expectedCents, `qty=${qty} unitPriceCents`);
        assert.equal(res.tier?.label, expectedLabel, `qty=${qty} label`);
    }
});

test('integer minor-unit arithmetic avoids float drift', () => {
    const product = { id: 'p-cents', price: 19.99, category: 'Peptide Vials' };
    // 1999 cents * 85 / 100 = 1699.15 -> 1699 cents ($16.99)
    const line = wholesale.getLineTotal(product, 100);
    assert.equal(line.unitPriceCents, 1699);
    assert.equal(line.lineTotalCents, 169900);
    assert.equal(line.lineTotal, 1699);
    assert.equal(line.savingsCents, 30000);
});

test('sale price interaction respects stackWithSale default OFF vs ON', () => {
    // Original $100, currently on sale for $92 (8% off)
    const saleProduct = {
        id: 'p-sale',
        price: 92,
        originalPrice: 100,
        isSale: true,
        category: 'Peptide Vials',
    };

    // At qty 10 (5% off original = $95), sale price $92 is lower so $92 wins
    const at10 = wholesale.getUnitPrice(saleProduct, 10);
    assert.equal(at10.unitPriceCents, 9200);
    assert.equal(at10.appliedRuleSource, 'sale');

    // At qty 50 (10% off original = $90), tier discount $90 beats sale $92
    const at50 = wholesale.getUnitPrice(saleProduct, 50);
    assert.equal(at50.unitPriceCents, 9000);
    assert.equal(at50.discountPercent, 10);

    // When stackWithSale is ON, 10% applies on top of $92 -> round(9200 * 0.9) = 8280
    const stackedConfig = wholesale.getWholesaleConfig({
        wholesale: { stackWithSale: true },
    });
    const stacked = wholesale.getUnitPrice(saleProduct, 50, stackedConfig);
    assert.equal(stacked.unitPriceCents, 8280);
});

test('override precedence: product override > category rule > global default, and opt-out', () => {
    const cfg = wholesale.getWholesaleConfig({
        wholesale: {
            categoryRules: {
                'Peptide Vials': [
                    { id: 'cat-1', label: 'Cat Bulk', minQty: 10, maxQty: null, discountPercent: 12 },
                ],
            },
            productOverrides: {
                'prod-custom': [
                    { id: 'p-1', label: 'VIP Bulk', minQty: 5, maxQty: null, discountPercent: 20 },
                ],
            },
            excludedProductIds: ['prod-excluded'],
        },
    });

    const catRes = wholesale.getUnitPrice(sampleProduct, 10, cfg);
    assert.equal(catRes.discountPercent, 12);
    assert.equal(catRes.appliedRuleSource, 'category');

    const prodRes = wholesale.getUnitPrice(
        { id: 'prod-custom', price: 100, category: 'Peptide Vials' },
        5,
        cfg
    );
    assert.equal(prodRes.discountPercent, 20);
    assert.equal(prodRes.appliedRuleSource, 'product');

    const excludedTiers = wholesale.getTiers(
        { id: 'prod-excluded', category: 'Peptide Vials' },
        cfg
    );
    assert.equal(excludedTiers.length, 0);
    const excludedRes = wholesale.getUnitPrice(
        { id: 'prod-excluded', price: 100, category: 'Peptide Vials' },
        50,
        cfg
    );
    assert.equal(excludedRes.discountPercent, 0);
    assert.equal(excludedRes.unitPriceCents, 10000);
});

test('cross-variant quantity aggregation applies when countAcrossVariants is true', () => {
    const items = [
        { id: 'var-prod', name: 'Epithalon', price: 80, quantity: 6, selectedOptions: { Strength: '10mg' } },
        { id: 'var-prod', name: 'Epithalon', price: 120, quantity: 5, selectedOptions: { Strength: '20mg' } },
    ];

    const combined = wholesale.priceCartLines(
        items,
        wholesale.getWholesaleConfig({ wholesale: { countAcrossVariants: true } })
    );
    // Total units for var-prod = 11 -> Bulk 1 (5% off) on both lines
    assert.equal(combined.lines[0].pricing.discountPercent, 5);
    assert.equal(combined.lines[1].pricing.discountPercent, 5);
    assert.equal(combined.lines[0].pricing.unitPriceCents, 7600);
    assert.equal(combined.lines[1].pricing.unitPriceCents, 11400);

    const separate = wholesale.priceCartLines(
        items,
        wholesale.getWholesaleConfig({ wholesale: { countAcrossVariants: false } })
    );
    assert.equal(separate.lines[0].pricing.discountPercent, 0);
    assert.equal(separate.lines[1].pricing.discountPercent, 0);
});

test('stock limits and getNextTier nudges work accurately', () => {
    const oos = wholesale.getUnitPrice({ id: 'oos', price: 50, stockStatus: 'Out of Stock' }, 10);
    assert.equal(oos.exceedsStock, true);
    assert.ok(oos.stockMessage);

    const limited = wholesale.getUnitPrice({ id: 'lim', price: 50, stockQuantity: 12 }, 15);
    assert.equal(limited.exceedsStock, true);
    assert.match(limited.stockMessage, /12/);

    const next = wholesale.getNextTier(sampleProduct, 7);
    assert.equal(next?.unitsNeeded, 3);
    assert.equal(next?.discountPercent, 5);
    assert.equal(next?.nextUnitPriceCents, 9500);
});

test('formatMoney uses currency cleanly', () => {
    assert.equal(wholesale.formatMoney(12345, 'USD'), '$123.45');
    assert.match(wholesale.formatMoney(12345, 'EUR'), /123\.45/);
});

test('smoke check: wholesale page, SEO metadata, sitemap, and API routes are present', () => {
    const pageSrc = fs.readFileSync(path.join(ROOT, 'src/app/wholesale/page.tsx'), 'utf-8');
    assert.match(pageSrc, /FAQPage/);
    assert.match(pageSrc, /BreadcrumbList/);
    assert.match(pageSrc, /WholesaleBuilderShell/);
    assert.match(pageSrc, /WholesaleInquiryForm/);

    const layoutSrc = fs.readFileSync(path.join(ROOT, 'src/app/wholesale/layout.tsx'), 'utf-8');
    assert.match(layoutSrc, /canonicalPath\("\/wholesale"\)/);
    assert.match(layoutSrc, /OG_IMAGE/);

    const sitemapSrc = fs.readFileSync(path.join(ROOT, 'src/app/sitemap.ts'), 'utf-8');
    assert.match(sitemapSrc, /\/wholesale/);

    const ordersApiSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/orders/route.ts'), 'utf-8');
    assert.match(ordersApiSrc, /recalculateAuthoritativeOrder/);
    assert.match(ordersApiSrc, /tier_snapshot/);
});
