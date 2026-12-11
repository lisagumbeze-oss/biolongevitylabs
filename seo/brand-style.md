# BioLongevity Labs — Visual Brand Style Guide (Auto Blog Engine)

## Brand Palette & Mood
- **Primary Scientific Blue:** `#137fec`
- **Deep Laboratory Slate:** `#0f172a`
- **Clinical Clean White:** `#ffffff` / `#f6f7f8`
- **Mood:** Precision US-based analytical laboratory, clean pharmaceutical-grade glassware, calm minimalist scientific authority, crisp studio macro lighting.

## Preferred Subjects (AI Illustrations & Scenes)
- High-resolution abstract or macro laboratory scenes: borosilicate glass vials with matte metallic crimp caps, analytical HPLC instrument silhouettes, clean molecular lattice visualizations, cold-storage freezer racks, volumetric pipettes, and sterile laboratory benches bathed in cool blue-white ambient light.
- Clean geometric scientific diagrams without words or numbers.

## Strict Prohibitions (Mandatory)
1. **No people, faces, hands, celebrities, or minors.**
2. **No syringes, needles, injection scenes, clinical patient rooms, or human administration visuals.** (Products are strictly Research Use Only / in vitro.)
3. **No embedded text, labels, letters, numbers, or fake vial labels** inside AI-generated images (text in AI models garbles easily).
4. **No competitor logos, third-party trademarks, or misleading depictions of BioLongevity Labs vials.**
5. **Product-specific posts:** Do NOT invent AI product bottle photos; pair product posts with real catalog imagery or clean abstract analytical scenes.
6. **No health-outcome, medical, or anatomical before/after imagery.**

## Technical Output Specs
- **Featured image:** `1200x630` (or 16:9 crop compatible), compressed under 250 KB, zero EXIF metadata, descriptive filename `{slug}-featured.{ext}`.
- **In-post images (1–2 per post):** `1200x675`, compressed under 150 KB, lazy-loaded, descriptive filename `{slug}-diagram-{n}.{ext}`.
- **Fallback rule:** If AI image generation fails twice or is unconfigured, render a deterministic branded SVG visual matching `#0f172a` and `#137fec` with clean geometric molecular motifs and zero text artifacts.
