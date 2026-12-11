import { getIsoWeekKey } from "../lib/config.mjs";

const MODEL_COST_PER_1K_TOKENS_USD = {
  "gpt-4.1-mini": 0.0008,
  "gpt-4.1": 0.005,
  "gpt-4o-mini": 0.0004,
  "claude-3-5-sonnet-latest": 0.006,
  "gemini-2.5-flash": 0.0005,
  mock: 0,
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function checkBudgetCaps(config, runState) {
  const caps = config?.caps || {};
  const weekKey = getIsoWeekKey();
  const monthKey = new Date().toISOString().slice(0, 7);

  const weekly = runState?.weeklyUsage?.weekKey === weekKey ? runState.weeklyUsage : { tokens: 0, images: 0, apiCalls: 0 };
  const monthlySpend = runState?.monthlySpendMonth === monthKey ? Number(runState.monthlySpendUsd || 0) : 0;

  if (caps.weeklyTokens && weekly.tokens >= caps.weeklyTokens) {
    throw new Error(`Weekly token cap reached (${weekly.tokens}/${caps.weeklyTokens}).`);
  }
  if (caps.weeklyApiCalls && weekly.apiCalls >= caps.weeklyApiCalls) {
    throw new Error(`Weekly API call cap reached (${weekly.apiCalls}/${caps.weeklyApiCalls}).`);
  }
  if (caps.monthlyUsdBudget && monthlySpend >= caps.monthlyUsdBudget) {
    throw new Error(`Monthly USD budget cap reached ($${monthlySpend.toFixed(2)}/$${caps.monthlyUsdBudget}).`);
  }
}

function buildMockArticleJson(topic, { feedback = [] } = {}) {
  const kw = topic.keyword;
  const variantA = topic.secondaryKeywords?.[0] || `${kw} standards`;
  const variantB = topic.secondaryKeywords?.[1] || `${kw} documentation`;
  const variantC = topic.secondaryKeywords?.[2] || `${kw} verification`;
  const kwTitle = topic.workingTitle;
  const targetPage = topic.targetPage || "/shop";
  const slug = topic.slug;

  const title = kwTitle.length > 62 ? `${kwTitle.slice(0, 58).trim()}...` : kwTitle;
  const metaTitle = `${title.slice(0, 40).trim()} | BioLongevity Labs`.slice(0, 60);
  const metaDescription = `Analytical laboratory guide covering ${kw}, third-party HPLC and Mass Spectrometry COAs, RUO storage standards, and verified sourcing.`;

  const quickAnswer = `In laboratory environments, ${kw} requires batch-specific High-Performance Liquid Chromatography (HPLC) and Mass Spectrometry (MS) verification exceeding 99% purity, temperature-controlled storage, and strict Research Use Only (RUO) documentation prior to preparing in vitro analytical dilutions.`;

  const paragraphs = [
    `## Analytical Overview of ${kw}`,
    `Research teams evaluating **${kw}** in controlled in vitro settings depend on reproducible chemical identity, verified purity, and transparent batch documentation. At BioLongevity Labs, every compound in our 78-SKU USA-synthesized catalog is formulated strictly for laboratory research and analytical validation rather than clinical or veterinary administration.`,
    `Modern peptide and bioregulator characterization begins long before a vial reaches the analytical bench. Synthesis route, counter-ion balance, lyophilization moisture content, and cold-chain transit stability all influence whether an assay yields consistent baseline measurements across experimental replicates.`,
    `### Why Batch-Specific Verification Matters`,
    `Generic template certificates cannot confirm the purity of an individual synthesis lot. Laboratories should verify that each batch report pairs chromatographic separation with orthogonal molecular weight confirmation so trace synthesis byproducts do not skew cell-free or receptor-binding observations. Reviewing ${variantA} alongside raw chromatographic traces ensures reproducible baseline data across multi-lot projects.`,
    `## Core Quality Criteria and Specification Benchmarks`,
    `When establishing standard operating parameters for ${variantB}, procurement teams and principal investigators typically evaluate suppliers across five measurable dimensions:`,
    `* **Chromatographic Purity (HPLC):** Target purity exceeding 99% measured by reversed-phase HPLC with clearly labeled retention times and peak integration.`,
    `* **Mass Identity Confirmation (MS):** Experimental monoisotopic or average mass matching the theoretical amino acid sequence without unexplained secondary adducts.`,
    `* **Domestic USA Synthesis & Fulfillment:** Controlled manufacturing aligned with Good Manufacturing Practices (GMP) reduces transit degradation and documentation gaps.`,
    `* **Research Use Only (RUO) Compliance:** Clear labeling, absence of clinical claims, and transparent terms aligned with [FDA Research Use Only standards](https://www.fda.gov/).`,
    `* **Volume Procurement Flexibility:** Public bulk pricing tiers starting at 10+ units via the [BioLongevity Labs wholesale portal](/wholesale) without account approval delays.`,
    `## Specification Comparison Matrix`,
    `| Evaluation Parameter | Standard Reference Benchmark | Verification Method | Documentation Source |`,
    `| --- | --- | --- | --- |`,
    `| Purity Threshold | >99% relative peak area | Reversed-Phase HPLC | Batch-specific COA |`,
    `| Molecular Identity | Matches theoretical sequence | Electrospray Mass Spectrometry | Analytical MS Spectrum |`,
    `| Lyophilized Stability | Dry, uniform cake at -20°C | Visual & moisture inspection | Storage & Handling Guide |`,
    `| Regulatory Classification | In vitro Research Use Only | RUO compliance audit | Product & Terms Labeling |`,
    `| Institutional Volume Tiers | Unlocked at 10+ units | Transparent tier table | Public Wholesale Builder |`,
    `## Laboratory Handling, Storage, and Reconstitution Principles`,
    `Preserving structural integrity during benchtop preparation requires minimizing thermal cycling and oxidative exposure. Prior to solvent addition, lyophilized vials should be equilibrated briefly to ambient room temperature inside a desiccated environment to prevent atmospheric moisture condensation on the cake. Maintaining disciplined cold-chain logs is especially critical when comparing ${variantC} across sequential experiments.`,
    `### Solvent Selection and Aliquot Planning`,
    `Selecting an appropriate laboratory buffer depends on sequence polarity and isoelectric point. Investigators referencing the [NCBI PubChem chemical repository](https://pubchem.ncbi.nlm.nih.gov/) alongside our internal [peptide reconstitution calculator](/resources/peptide-calculator) can standardize molarity calculations before preparing working stock aliquots.`,
    `1. Inspect the lyophilized vial seal and verify the lot number against the published Certificate of Analysis.`,
    `2. Calculate target concentration and diluent volume using verified molecular weight data before opening the septum.`,
    `3. Partition working solutions into single-use low-bind microcentrifuge aliquots stored at -20°C or -80°C to avoid repeated freeze-thaw cycles.`,
    `4. Record buffer pH, solvent composition, and preparation date directly in the laboratory notebook for audit traceability.`,
    `## Analytical Method Validation and Stability Kinetics`,
    `Beyond initial purity confirmation, analytical teams designing multi-week in vitro assays benefit from documenting solution-phase stability over their expected experimental window. Short-chain peptides and bioregulators can undergo deamidation, oxidation of methionine or cysteine residues, or non-specific adsorption to standard polypropylene tubes if buffered improperly.`,
    `### Mitigating Counter-Ion and Gravimetric Variance`,
    `Solid-phase peptide synthesis routinely leaves trace counter-ions such as trifluoroacetate (TFA) or acetate associated with basic amino acid side chains. Because gross powder weight includes both residual moisture and counter-ion mass, relying on gross weight without consulting net peptide content can introduce systematic concentration errors in quantitative assays. High-transparency COAs and consistent lyophilization protocols minimize this variance between production lots.`,
    `## Sourcing & Catalog Context`,
    `Navigating compound availability requires distinguishing between single-molecule vials, multi-peptide blends, and oral-formulation research capsules. For example, researchers searching for BPC-157 should note that BioLongevity Labs supplies BPC-157 inside Regeno Blend (BPC-157, TB-500, Cartalax) 30mg rather than as a standalone 10mg vial. Teams focusing on short-chain tissue-specific peptides can review our dedicated [bioregulator peptides catalog](/shop/bioregulators) or browse the full [research compound catalog](${targetPage}).`,
    `### Transparent Pricing Without Hidden Promo Gates`,
    `Rather than relying on unverified third-party discount codes, BioLongevity Labs publishes transparent volume discounts starting at 10+ units and provides complimentary shipping on qualifying orders over $400. Researchers comparing analytical formats across vials, capsules, and topical research creams can inspect individual specifications in the [BioLongevity Labs research archive](/research) and [support FAQ](/support/faq).`,
    `## Analytical Troubleshooting & Peer-Reviewed Reference Standards`,
    `When unexpected chromatographic peaks or solubility shifts appear in an assay, comparing retention behavior against reference monographs from [NIST Chemistry WebBook](https://webbook.nist.gov/chemistry/) and peer-reviewed entries indexed on [PubMed](https://pubmed.ncbi.nlm.nih.gov/) helps isolate solvent artifacts from true sequence degradation. Maintaining strict separation between analytical validation records and exploratory assay data ensures reproducibility across multi-center studies.`,
    `### Next Steps for Laboratory Procurement`,
    `Before initiating your next assay series involving ${kw}, confirm your target specifications on the [designated reference page](${targetPage}), verify dilution math with our [laboratory peptide calculator](/resources/peptide-calculator), and review institutional tier pricing on the [wholesale ordering page](/wholesale).`,
    `## Documentation Traceability & Quality Assurance Checklist`,
    `Reproducible in vitro science depends on unbroken documentation from synthesis through benchtop preparation. Every laboratory receiving lyophilized or encapsulated research materials should maintain an intake log linking supplier lot numbers, arrival temperatures, analytical certificates, and aliquot expiration dates. This audit trail protects experimental validity when comparing longitudinal datasets across quarters or sharing protocols between collaborating research groups.`,
    `Standardized intake verification also prevents cross-lot variability from entering sensitive cellular or biochemical assays. Even when two batches share an identical nominal purity above 99%, minor differences in residual salt forms or residual moisture can shift effective gravimetric concentration. Checking the full analytical report—and diluting according to verified analytical specs—improves inter-assay precision and reduces repeat reagent consumption.`,
    `Finally, laboratories operating under formal quality management systems benefit from pairing supplier COAs with periodic in-house verification checks, such as UV-Vis absorbance measurements at 280 nm for aromatic-residue sequences or baseline chromatographic spot checks after extended freezer storage. Combining vendor-supplied HPLC and Mass Spectrometry data with disciplined local storage logs provides complete analytical confidence from receipt through final assay readout.`,
    `In addition, multi-site academic collaborations should standardize container-closure integrity checks, low-binding polypropylene tube selection, and freeze-thaw cycle counters across participating benches. Recording ambient humidity at reconstitution, calibrated pipette tolerances, and UV-protected secondary containment helps ensure that subtle environmental drift is never misattributed to sequence instability when comparing datasets across independent laboratory teams. Establishing clear naming conventions for aliquot labels, solvent batch numbers, and analytical baseline dates further streamlines inter-laboratory peer review and long-term archival audits.`,
    `Equally important is documenting equipment calibration intervals—including analytical balance verification, spectrophotometer wavelength accuracy, and HPLC column backpressure logs—so any subtle variance observed during long-term stability screening can be traced immediately to instrumentation versus reagent behavior. Transparent laboratory record-keeping pairs naturally with supplier-issued Certificates of Analysis to sustain high-confidence, reproducible experimental results.`,
    `In summary, rigorous vendor qualification, conservative cold-chain management, and strict adherence to Research Use Only boundaries form the operational foundation for any credible laboratory program focused on ${kw}.`,
  ];

  const bodyMarkdown = paragraphs.join("\n\n");

  const faq = [
    {
      question: `How can laboratories verify purity for ${kw}?`,
      answer:
        "Every research batch should be accompanied by a lot-specific Certificate of Analysis showing both Reversed-Phase HPLC purity (>99% target) and Mass Spectrometry molecular weight confirmation.",
    },
    {
      question: `Are BioLongevity Labs compounds approved for clinical or human use?`,
      answer:
        "No. All BioLongevity Labs peptides, bioregulators, and blends are strictly classified for in vitro laboratory research use only (RUO) and are not intended for human or veterinary administration.",
    },
    {
      question: `How does bulk pricing work for ${kw}?`,
      answer:
        "BioLongevity Labs offers public wholesale and bulk tier pricing starting at 10+ units directly on /wholesale with no account approval gate.",
    },
    {
      question: `Where can researchers verify dilution calculations for lyophilized vials?`,
      answer:
        "Investigators can use the BioLongevity Labs Peptide Calculator at /resources/peptide-calculator to calculate laboratory molarity and aliquot volumes.",
    },
  ];

  return {
    title,
    metaTitle,
    metaDescription,
    slug,
    excerpt: `Technical laboratory sourcing, HPLC/MS Certificate of Analysis verification, and RUO handling benchmarks for ${kw}.`,
    quickAnswer,
    category: topic.intentGroup === "commercial" ? "Lab Procurement" : "Peptide Research",
    tags: [kw, "HPLC", "COA Verification", "RUO"],
    bodyMarkdown: feedback.length > 0 ? `${bodyMarkdown}\n\n` : bodyMarkdown,
    faq,
    internalLinkSuggestions: [
      { anchor: "Target page", url: targetPage },
      { anchor: "Wholesale tiers", url: "/wholesale" },
      { anchor: "Bioregulator catalog", url: "/shop/bioregulators" },
      { anchor: "Peptide calculator", url: "/resources/peptide-calculator" },
    ],
    outboundSources: [
      { title: "PubMed Biomedical Literature Database (NCBI)", url: "https://pubmed.ncbi.nlm.nih.gov/" },
      { title: "PubChem Open Chemistry Database (NCBI)", url: "https://pubchem.ncbi.nlm.nih.gov/" },
      { title: "NIST Chemistry WebBook & Analytical Reference Data", url: "https://webbook.nist.gov/chemistry/" },
    ],
    imagePrompts: [
      `Clean minimalist scientific macro photograph of clear borosilicate laboratory vials with brushed aluminum caps on a frosted white lab bench under cool clinical blue lighting (#137fec and #0f172a palette), shallow depth of field, no text, no labels, no people, no syringes.`,
      `Abstract clean 3D molecular lattice and analytical chromatography waveform visualization in deep slate (#0f172a) and scientific blue (#137fec) on crisp white background, ultra-clean scientific illustration, no text, no numbers, no people.`,
    ],
    altTexts: [
      `Minimalist laboratory borosilicate research vials prepared for analytical characterization of ${kw}`,
      `Scientific molecular structure and analytical separation diagram illustrating ${kw} quality verification`,
    ],
    claimsToVerify: [],
  };
}

function extractJsonObject(rawText) {
  const trimmed = String(rawText || "").trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error("LLM response did not contain a valid JSON object.");
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}

async function callOpenAi({ model, systemPrompt, userPrompt, apiKey }) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI API error ${res.status}: ${errText.slice(0, 300)}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  const tokens = data?.usage?.total_tokens || 0;
  return { json: extractJsonObject(content), tokens };
}

async function callAnthropic({ model, systemPrompt, userPrompt, apiKey }) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 4096,
      temperature: 0.3,
      system: systemPrompt,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Anthropic API error ${res.status}: ${errText.slice(0, 300)}`);
  }
  const data = await res.json();
  const content = data?.content?.[0]?.text || "";
  const tokens = (data?.usage?.input_tokens || 0) + (data?.usage?.output_tokens || 0);
  return { json: extractJsonObject(content), tokens };
}

async function callGemini({ model, systemPrompt, userPrompt, apiKey }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.3,
        responseMimeType: "application/json",
      },
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error ${res.status}: ${errText.slice(0, 300)}`);
  }
  const data = await res.json();
  const content = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const tokens = data?.usageMetadata?.totalTokenCount || 0;
  return { json: extractJsonObject(content), tokens };
}

export async function generateArticleDraft({
  topic,
  researchNotes,
  workspace,
  providerOverride,
  feedback = [],
  simulateOutage = false,
}) {
  const { config, runState, writerPrompt, facts, outboundSources } = workspace;
  const provider = providerOverride || process.env.BLOG_LLM_PROVIDER || config.llmProvider || "openai";
  const model = process.env.BLOG_LLM_MODEL || config.llmModel || "gpt-4.1-mini";

  if (provider === "mock") {
    return {
      draft: buildMockArticleJson(topic, { feedback }),
      provider: "mock",
      model: "mock",
      tokens: 0,
      costUsd: 0,
    };
  }

  checkBudgetCaps(config, runState);

  const userPrompt = JSON.stringify(
    {
      topic,
      researchNotes,
      facts,
      approvedOutboundDomains: (outboundSources?.approvedDomains || []).map((d) => d.domain),
      constraints: {
        minWords: config.minWords || 1200,
        maxWords: config.maxWords || 2000,
        language: config.defaultLanguage || "en",
      },
      previousGateFeedback: feedback,
    },
    null,
    2
  );

  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      if (simulateOutage) {
        throw new Error("Simulated LLM provider outage (503 Service Unavailable)");
      }
      let result;
      if (provider === "openai") {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) throw new Error("OPENAI_API_KEY is missing.");
        result = await callOpenAi({ model, systemPrompt: writerPrompt, userPrompt, apiKey });
      } else if (provider === "anthropic") {
        const apiKey = process.env.ANTHROPIC_API_KEY;
        if (!apiKey) throw new Error("ANTHROPIC_API_KEY is missing.");
        result = await callAnthropic({ model, systemPrompt: writerPrompt, userPrompt, apiKey });
      } else if (provider === "gemini") {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) throw new Error("GEMINI_API_KEY is missing.");
        result = await callGemini({ model, systemPrompt: writerPrompt, userPrompt, apiKey });
      } else {
        throw new Error(`Unsupported LLM provider: ${provider}`);
      }

      const rate = MODEL_COST_PER_1K_TOKENS_USD[model] ?? 0.002;
      const costUsd = Number(((result.tokens / 1000) * rate).toFixed(4));
      return {
        draft: result.json,
        provider,
        model,
        tokens: result.tokens,
        costUsd,
      };
    } catch (err) {
      lastError = err;
      if (attempt < 3) {
        await sleep(300 * attempt);
      }
    }
  }

  throw lastError;
}
