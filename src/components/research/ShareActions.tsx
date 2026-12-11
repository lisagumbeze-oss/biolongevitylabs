"use client";

import React from "react";
import { Share2, Check, Link as LinkIcon } from "lucide-react";

interface ShareActionsProps {
  title: string;
  url: string;
}

export default function ShareActions({ title, url }: ShareActionsProps) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored when unavailable
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== "undefined" && "share" in navigator) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // User cancelled or share failed; fall back to copy
      }
    }
    await handleCopy();
  };

  return (
    <div className="flex items-center gap-3">
      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Share:</span>
      <button
        type="button"
        onClick={handleNativeShare}
        aria-label="Share article"
        className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-primary hover:text-white transition-colors"
      >
        <Share2 className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={handleCopy}
        aria-label="Copy article link"
        className="inline-flex items-center gap-1.5 px-3 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-primary hover:text-white transition-colors"
      >
        {copied ? <Check className="w-3.5 h-3.5" /> : <LinkIcon className="w-3.5 h-3.5" />}
        {copied ? "Copied" : "Copy Link"}
      </button>
    </div>
  );
}
