import path from "path";
import { writeJson } from "../lib/config.mjs";

async function searchTavily(query, apiKey) {
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: "basic",
      max_results: 5,
      include_answer: true,
    }),
  });
  if (!res.ok) throw new Error(`Tavily error ${res.status}`);
  const data = await res.json();
  return {
    mode: "live-tavily",
    answer: data.answer || "",
    results: (data.results || []).map((r) => ({
      title: r.title,
      url: r.url,
      snippet: r.content,
    })),
  };
}

async function searchSerper(query, apiKey) {
  const res = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-KEY": apiKey,
    },
    body: JSON.stringify({ q: query, num: 5 }),
  });
  if (!res.ok) throw new Error(`Serper error ${res.status}`);
  const data = await res.json();
  return {
    mode: "live-serper",
    answer: "",
    results: (data.organic || []).map((r) => ({
      title: r.title,
      url: r.link,
      snippet: r.snippet,
    })),
  };
}

/**
 * Perform live web research if a search API key is configured; otherwise fall back
 * cleanly to curated evergreen scientific repositories + facts.json.
 */
export async function researchTopic({ topic, workspace, saveToDisk = true }) {
  const { rootDir, config, facts, outboundSources } = workspace;
  const provider = process.env.BLOG_SEARCH_PROVIDER || config.searchProvider || "tavily";

  let research = null;
  try {
    if (provider === "tavily" && process.env.TAVILY_API_KEY) {
      research = await searchTavily(`${topic.keyword} laboratory research`, process.env.TAVILY_API_KEY);
    } else if (provider === "serper" && process.env.SERPER_API_KEY) {
      research = await searchSerper(`${topic.keyword} laboratory research`, process.env.SERPER_API_KEY);
    }
  } catch (err) {
    console.warn(`[search] Live search failed (${err.message}); falling back to evergreen facts.`);
  }

  if (!research) {
    research = {
      mode: "evergreen-fallback",
      note: "No live search API key active; grounded strictly to seo/facts.json and approved outbound repositories without time-sensitive claims.",
      results: (outboundSources?.seedUrls || []).map((s) => ({
        title: s.title,
        url: s.url,
        snippet: `Approved scientific reference for ${topic.keyword}`,
      })),
      brandFactsSummary: facts?.qualityStandards || {},
    };
  }

  const payload = {
    topicId: topic.id,
    slug: topic.slug,
    keyword: topic.keyword,
    researchedAt: new Date().toISOString(),
    ...research,
  };

  if (saveToDisk) {
    const outPath = path.join(rootDir, ".tmp", "auto-blog", "research", `${topic.slug}.json`);
    writeJson(outPath, payload);
  }

  return payload;
}
