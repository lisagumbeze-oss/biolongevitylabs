"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

interface ResearchSearchBarProps {
  initialQuery?: string;
}

export default function ResearchSearchBar({ initialQuery = "" }: ResearchSearchBarProps) {
  const [query, setQuery] = React.useState(initialQuery);
  const router = useRouter();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      router.push("/research");
    } else {
      router.push(`/research?q=${encodeURIComponent(trimmed)}`);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="relative" role="search" aria-label="Search research articles">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search articles..."
        className="w-full bg-white border-2 border-slate-200 rounded-xl px-4 py-3 pl-10 pr-20 text-slate-900 focus:outline-none focus:border-primary transition-colors text-sm"
      />
      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <button
        type="submit"
        className="absolute right-2 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-primary text-white text-xs font-bold rounded-lg hover:bg-primary/90 transition-colors"
      >
        Search
      </button>
    </form>
  );
}
