export interface TocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

/** Extract H2 and H3 headings for Table of Contents rendering. */
export function extractTocHeadings(markdown: string): TocHeading[] {
  if (!markdown) return [];
  const headings: TocHeading[] = [];
  const seen = new Map<string, number>();

  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    const h2 = line.match(/^##\s+(.+)$/);
    const h3 = line.match(/^###\s+(.+)$/);
    if (!h2 && !h3) continue;
    const level: 2 | 3 = h2 ? 2 : 3;
    const text = (h2 ? h2[1] : h3![1]).replace(/\*\*|__/g, "").trim();
    let id = slugifyHeading(text) || "section";
    const count = seen.get(id) ?? 0;
    seen.set(id, count + 1);
    if (count > 0) id = `${id}-${count + 1}`;
    headings.push({ id, text, level });
  }

  return headings;
}

export function estimateReadingTime(markdown: string): number {
  const words = markdown
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/[#*`>|_[\]()!-]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

function formatInline(raw: string): string {
  // Handle markdown images that appear standalone or inline
  let out = escapeHtml(raw);

  // Inline code first so formatting inside backticks isn't altered
  out = out.replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 text-[0.9em] font-mono">$1</code>');

  // Markdown links: [text](url)
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, url: string) => {
    const safeUrl = url.replace(/&amp;/g, "&");
    const isExternal = /^https?:\/\//i.test(safeUrl) && !safeUrl.includes("biolongevitylabss.com");
    if (isExternal) {
      return `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="text-primary font-semibold hover:underline">${label}</a>`;
    }
    return `<a href="${safeUrl}" class="text-primary font-semibold hover:underline">${label}</a>`;
  });

  // Bold & Italic
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong class="font-bold text-slate-900 dark:text-white">$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");

  return out;
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(trimmed);
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

/** Server-safe markdown-to-HTML renderer supporting headings, tables, lists, blockquotes, and lazy images. */
export function renderMarkdown(markdown: string): string {
  if (!markdown) return "";

  const cleaned = markdown.replace(/<!--[\s\S]*?-->/g, "\n");
  const lines = cleaned.split(/\r?\n/);
  const blocks: string[] = [];
  const seenHeadingIds = new Map<string, number>();

  const nextHeadingId = (text: string): string => {
    let id = slugifyHeading(text) || "section";
    const count = seenHeadingIds.get(id) ?? 0;
    seenHeadingIds.set(id, count + 1);
    if (count > 0) id = `${id}-${count + 1}`;
    return id;
  };

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i++;
      continue;
    }

    // Standalone image: ![alt](src "optional caption")
    const imgMatch = line.match(/^!\[([^\]]*)\]\(([^\s)]+)(?:\s+"([^"]+)")?\)$/);
    if (imgMatch) {
      const alt = escapeHtml(imgMatch[1] || "Research illustration");
      const src = escapeHtml(imgMatch[2]);
      const caption = imgMatch[3] ? escapeHtml(imgMatch[3]) : "";
      blocks.push(
        `<figure class="my-8 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">` +
          `<img src="${src}" alt="${alt}" width="1200" height="675" loading="lazy" decoding="async" class="w-full h-auto object-cover" />` +
          (caption ? `<figcaption class="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800">${caption}</figcaption>` : "") +
        `</figure>`
      );
      i++;
      continue;
    }

    // Headings (# treated as H2 inside post body so page keeps a single H1)
    const h3 = line.match(/^###\s+(.+)$/);
    if (h3) {
      const id = nextHeadingId(h3[1]);
      blocks.push(
        `<h3 id="${id}" class="scroll-mt-24 text-xl md:text-2xl font-bold text-slate-900 dark:text-white mt-9 mb-4">${formatInline(h3[1])}</h3>`
      );
      i++;
      continue;
    }

    const h2 = line.match(/^#{1,2}\s+(.+)$/);
    if (h2) {
      const id = nextHeadingId(h2[1]);
      blocks.push(
        `<h2 id="${id}" class="scroll-mt-24 text-2xl md:text-3xl font-black text-slate-900 dark:text-white mt-12 mb-5 tracking-tight">${formatInline(h2[1])}</h2>`
      );
      i++;
      continue;
    }

    // Markdown table
    if (line.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|") && !lines[i].trim().startsWith("#")) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      const thead = `<thead><tr class="bg-slate-100 dark:bg-slate-800/80">${headers
        .map((h) => `<th class="px-4 py-3 text-left text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">${formatInline(h)}</th>`)
        .join("")}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map(
          (row) =>
            `<tr class="border-b border-slate-100 dark:border-slate-800 even:bg-slate-50/60 dark:even:bg-slate-900/40">${headers
              .map((_, colIdx) => `<td class="px-4 py-3 text-sm text-slate-600 dark:text-slate-300 align-top">${formatInline(row[colIdx] ?? "")}</td>`)
              .join("")}</tr>`
        )
        .join("")}</tbody>`;
      blocks.push(
        `<div class="my-8 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800"><table class="w-full border-collapse">${thead}${tbody}</table></div>`
      );
      continue;
    }

    // Blockquote
    if (line.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push(
        `<blockquote class="my-6 border-l-4 border-primary bg-primary/5 dark:bg-primary/10 px-5 py-4 rounded-r-xl text-slate-700 dark:text-slate-300 italic">${formatInline(quoteLines.join(" "))}</blockquote>`
      );
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
        i++;
      }
      blocks.push(
        `<ul class="my-6 space-y-2.5 pl-6 list-disc text-slate-600 dark:text-slate-300 text-lg leading-relaxed">${items
          .map((item) => `<li>${formatInline(item)}</li>`)
          .join("")}</ul>`
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        `<ol class="my-6 space-y-2.5 pl-6 list-decimal text-slate-600 dark:text-slate-300 text-lg leading-relaxed">${items
          .map((item) => `<li>${formatInline(item)}</li>`)
          .join("")}</ol>`
      );
      continue;
    }

    // Paragraph (gather consecutive non-block lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        /^#{1,3}\s+/.test(next) ||
        /^[-*]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        next.startsWith(">") ||
        /^!\[([^\]]*)\]\(([^)]+)\)$/.test(next) ||
        (next.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(next);
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push(
        `<p class="mb-6 text-lg text-slate-600 dark:text-slate-300 font-normal leading-relaxed">${formatInline(paraLines.join(" "))}</p>`
      );
    }
  }

  return blocks.join("\n");
}
