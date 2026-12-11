"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Power,
  ShieldAlert,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  Loader2,
  ArrowLeft,
  Sparkles,
  DollarSign,
  Tag,
  ExternalLink,
} from "lucide-react";
import { toast } from "react-hot-toast";

interface CalendarEntry {
  id: string;
  week: number;
  date: string;
  topic: string;
  slug: string;
  primaryKeyword: string;
  contentType: string;
  intent?: string;
  targetPage: string;
  status: string;
  url: string;
  wordCount?: number | null;
  quarantineReason?: string;
  promotionChecklist?: Array<{ channel: string; done: boolean }>;
}

interface KeywordCoverageItem {
  keyword: string;
  variants: string[];
  priority: "high" | "medium" | "low";
  intent: string;
  target: string;
  coverageStatus: "published" | "scheduled" | "queued";
}

interface AutomationPayload {
  config: {
    enabled?: boolean;
    postsPerWeek?: number;
    publishDays?: string[];
    publishTime?: string;
    timezone?: string;
    requireApproval?: boolean;
    llmProvider?: string;
    llmModel?: string;
    caps?: {
      monthlyUsdBudget?: number;
      weeklyTokens?: number;
      weeklyImages?: number;
    };
  };
  effectiveEnabled: boolean;
  calendar: {
    updatedAt?: string;
    entries: CalendarEntry[];
    needsRefresh?: Array<{ slug: string; title: string; lastUpdated: string }>;
  };
  queueStats: {
    total: number;
    queued: number;
    scheduled: number;
    published: number;
    quarantined: number;
    needsRefresh: number;
  };
  quarantinedPosts: CalendarEntry[];
  keywordMode: string;
  keywordCoverage: KeywordCoverageItem[];
  runState: {
    lastPlannerRunAt?: string | null;
    lastPublishRunAt?: string | null;
    monthlySpendUsd?: number;
    weeklyUsage?: { tokens?: number; images?: number; apiCalls?: number };
  };
  keywordLog: string[];
  totalPublishedSitePosts: number;
}

export default function AutoBlogDashboardPage() {
  const [data, setData] = useState<AutomationPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const [newKeyword, setNewKeyword] = useState("");
  const [newVariants, setNewVariants] = useState("");
  const [newPriority, setNewPriority] = useState<"high" | "medium" | "low">("high");
  const [newIntent, setNewIntent] = useState("informational");
  const [newTarget, setNewTarget] = useState("/shop");

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/blog/automation");
      const json = (await res.json()) as AutomationPayload;
      setData(json);
    } catch {
      toast.error("Failed to load Auto Blog Engine state");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleToggleEnabled = async () => {
    if (!data) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/blog/automation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_enabled", enabled: !data.config.enabled }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to toggle kill switch");
      toast.success(json.enabled ? "Auto Blog Engine enabled" : "Kill switch activated (paused)");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Toggle failed");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleApproval = async () => {
    if (!data) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/blog/automation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_approval",
          requireApproval: !data.config.requireApproval,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to toggle approval mode");
      toast.success(json.requireApproval ? "Approval mode turned ON" : "Automatic publishing mode restored");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  };

  const handleAddKeyword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyword.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/blog/automation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_keyword",
          keyword: newKeyword,
          variants: newVariants,
          priority: newPriority,
          intent: newIntent,
          target: newTarget,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not add keyword");
      toast.success(`Added "${json.keyword}". Run npm run blog:plan to schedule new topics.`);
      setNewKeyword("");
      setNewVariants("");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Add keyword failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="p-20 flex flex-col items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin mb-4" />
        <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">
          Loading Content Calendar &amp; Pipeline State...
        </p>
      </div>
    );
  }

  const entries = data.calendar?.entries || [];
  const thisWeeksPosts = entries.filter((e) => e.week === 1).slice(0, 3);
  const filteredEntries =
    statusFilter === "all" ? entries : entries.filter((e) => e.status === statusFilter);
  const monthlyBudget = data.config.caps?.monthlyUsdBudget || 35;
  const monthlySpend = data.runState?.monthlySpendUsd || 0;

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header & Kill Switch Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <Link
            href="/admin/blog"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Research CMS
          </Link>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-primary" />
            Auto Blog Engine &amp; Content Calendar
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {data.config.postsPerWeek || 3} posts/week ({(data.config.publishDays || []).join(", ")} at{" "}
            {data.config.publishTime || "09:00"} {data.config.timezone || "America/New_York"}) • Mode:{" "}
            <strong className="uppercase">{data.keywordMode}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={handleToggleApproval}
            className={`px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider border transition-colors ${
              data.config.requireApproval
                ? "bg-amber-50 text-amber-700 border-amber-300"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:border-primary"
            }`}
          >
            {data.config.requireApproval ? "Approval: ON" : "Auto-Publish: ON"}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleToggleEnabled}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-white shadow-lg transition-all ${
              data.effectiveEnabled
                ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20"
                : "bg-red-600 hover:bg-red-700 shadow-red-600/20"
            }`}
          >
            <Power className="w-4 h-4" />
            {data.effectiveEnabled ? "Automation LIVE (Click to Kill)" : "Automation PAUSED (Click to Enable)"}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Published Live</p>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{data.totalPublishedSitePosts}</p>
          <p className="text-xs text-slate-500 mt-1">{data.queueStats.published} via auto-blog</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">12-Week Planned</p>
          <p className="text-2xl font-black text-primary mt-1">{data.queueStats.scheduled}</p>
          <p className="text-xs text-slate-500 mt-1">{data.queueStats.queued} more in backlog</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Quarantined</p>
          <p className={`text-2xl font-black mt-1 ${data.queueStats.quarantined > 0 ? "text-amber-600" : "text-slate-900 dark:text-white"}`}>
            {data.queueStats.quarantined}
          </p>
          <p className="text-xs text-slate-500 mt-1">{data.queueStats.needsRefresh} need refresh</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <DollarSign className="w-3.5 h-3.5" /> Monthly Spend
          </p>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            ${monthlySpend.toFixed(2)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Cap: ${monthlyBudget}/mo</p>
        </div>
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> Last Run
          </p>
          <p className="text-sm font-bold text-slate-900 dark:text-white mt-2">
            {data.runState.lastPublishRunAt
              ? new Date(data.runState.lastPublishRunAt).toLocaleDateString()
              : "No publish run yet"}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Plan: {data.runState.lastPlannerRunAt ? new Date(data.runState.lastPlannerRunAt).toLocaleDateString() : "Pending"}
          </p>
        </div>
      </div>

      {/* This Week's 3 Posts */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800">
        <h2 className="text-lg font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
          <Calendar className="w-5 h-5 text-primary" />
          This Week&apos;s 3 Scheduled Posts (PM Promotion View)
        </h2>
        <div className="grid md:grid-cols-3 gap-4">
          {thisWeeksPosts.map((post) => (
            <div key={post.id} className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-black uppercase tracking-wider text-primary">{post.date}</span>
                  <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                    {post.status}
                  </span>
                </div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm leading-snug mb-2">
                  {post.topic}
                </h3>
                <p className="text-xs text-slate-500 mb-3">
                  Keyword: <code className="text-primary">{post.primaryKeyword}</code> • Target:{" "}
                  <code>{post.targetPage}</code>
                </p>
              </div>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Promotion Checklist
                </p>
                {(post.promotionChecklist || []).map((c) => (
                  <div key={c.channel} className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-slate-400" />
                    {c.channel}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quarantined Posts Alert */}
      {data.quarantinedPosts.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/20 p-6 rounded-3xl border border-amber-300 dark:border-amber-800">
          <h2 className="text-lg font-black text-amber-900 dark:text-amber-200 mb-3 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5" />
            Quarantined Posts ({data.quarantinedPosts.length})
          </h2>
          <div className="space-y-3">
            {data.quarantinedPosts.map((q) => (
              <div key={q.id} className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-amber-200">
                <p className="font-bold text-sm text-slate-900 dark:text-white">{q.topic}</p>
                <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> {q.quarantineReason || "Failed automated quality gate"}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 12-Week Content Calendar */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <h2 className="text-lg font-black text-slate-900 dark:text-white">
            12-Week Content Calendar ({filteredEntries.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {["all", "planned", "published", "quarantined"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider ${
                  statusFilter === st
                    ? "bg-primary text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-400">
                <th className="py-3 pr-4">Week / Date</th>
                <th className="py-3 pr-4">Topic</th>
                <th className="py-3 pr-4">Keyword</th>
                <th className="py-3 pr-4">Type</th>
                <th className="py-3 pr-4">Target</th>
                <th className="py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredEntries.map((entry) => (
                <tr key={entry.id} className="border-b border-slate-100 dark:border-slate-800/60">
                  <td className="py-3 pr-4 whitespace-nowrap text-xs font-semibold text-slate-500">
                    W{entry.week} • {entry.date}
                  </td>
                  <td className="py-3 pr-4 font-bold text-slate-900 dark:text-white">
                    {entry.status === "published" ? (
                      <Link href={entry.url} className="hover:text-primary inline-flex items-center gap-1">
                        {entry.topic} <ExternalLink className="w-3 h-3" />
                      </Link>
                    ) : (
                      entry.topic
                    )}
                  </td>
                  <td className="py-3 pr-4 text-xs font-mono text-primary">{entry.primaryKeyword}</td>
                  <td className="py-3 pr-4 text-xs text-slate-500">{entry.contentType}</td>
                  <td className="py-3 pr-4 text-xs font-mono text-slate-500">{entry.targetPage}</td>
                  <td className="py-3">
                    <span
                      className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full ${
                        entry.status === "published"
                          ? "bg-emerald-100 text-emerald-700"
                          : entry.status === "quarantined"
                          ? "bg-red-100 text-red-700"
                          : "bg-blue-100 text-blue-700"
                      }`}
                    >
                      {entry.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Keyword Coverage + Quick Add */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800">
          <h2 className="text-lg font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
            <Tag className="w-5 h-5 text-primary" />
            Keyword Coverage ({data.keywordCoverage.length})
          </h2>
          <div className="space-y-2 max-h-96 overflow-y-auto pr-2">
            {data.keywordCoverage.map((k) => (
              <div
                key={k.keyword}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{k.keyword}</p>
                  <p className="text-xs text-slate-500">
                    {k.priority} • {k.intent} • {k.target}
                  </p>
                </div>
                <span
                  className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full ${
                    k.coverageStatus === "published"
                      ? "bg-emerald-100 text-emerald-700"
                      : k.coverageStatus === "scheduled"
                      ? "bg-blue-100 text-blue-700"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {k.coverageStatus}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800">
          <h2 className="text-lg font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
            <Plus className="w-5 h-5 text-primary" />
            Add Keyword to Queue
          </h2>
          <form onSubmit={handleAddKeyword} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Primary Keyword
              </label>
              <input
                type="text"
                required
                value={newKeyword}
                onChange={(e) => setNewKeyword(e.target.value)}
                placeholder="e.g., peptide hplc chromatogram verification"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Variants (comma-separated)
              </label>
              <input
                type="text"
                value={newVariants}
                onChange={(e) => setNewVariants(e.target.value)}
                placeholder="hplc purity report, peptide mass spec"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Priority</label>
                <select
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as "high" | "medium" | "low")}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                >
                  <option value="high">high</option>
                  <option value="medium">medium</option>
                  <option value="low">low</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Intent</label>
                <select
                  value={newIntent}
                  onChange={(e) => setNewIntent(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                >
                  <option value="informational">informational</option>
                  <option value="commercial">commercial</option>
                  <option value="transactional">transactional</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Target URL</label>
                <input
                  type="text"
                  value={newTarget}
                  onChange={(e) => setNewTarget(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-primary text-white font-black text-sm hover:bg-primary/90 transition-colors"
            >
              Add Keyword to Queue
            </button>
          </form>

          {data.keywordLog.length > 0 && (
            <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-bold uppercase text-slate-400 mb-2">Recent Keyword Change Log</p>
              <pre className="text-[11px] bg-slate-50 dark:bg-slate-950 p-3 rounded-xl overflow-x-auto max-h-36 text-slate-600 dark:text-slate-300">
                {data.keywordLog.slice(0, 8).join("\n")}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
