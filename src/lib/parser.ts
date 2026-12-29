const CODE_FENCE_RE = /```[\s\S]*?```/g;
const INLINE_CODE_RE = /`[^`\n]+`/g;
const WIKILINK_RE = /\[\[([^\[\]|#]+)(?:#[^\[\]|]+)?(?:\|([^\[\]]+))?\]\]/g;
const TAG_RE = /(?:^|[\s,;(])#([a-zA-Zа-яА-ЯёЁ0-9][a-zA-Zа-яА-ЯёЁ0-9_/-]*)/g;

export interface ParsedLink {
  target: string;
  alias: string | null;
}

function stripCode(content: string): string {
  return content.replace(CODE_FENCE_RE, '').replace(INLINE_CODE_RE, '');
}

export function extractWikilinks(content: string): ParsedLink[] {
  const cleaned = stripCode(content);
  const links: ParsedLink[] = [];
  const seen = new Set<string>();

  for (const match of cleaned.matchAll(WIKILINK_RE)) {
    const target = match[1].trim();
    if (!target) continue;
    const key = target.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    links.push({
      target,
      alias: match[2]?.trim() || null,
    });
  }

  return links;
}

export function extractTags(content: string): string[] {
  const cleaned = stripCode(content);
  const tags: string[] = [];
  const seen = new Set<string>();

  for (const match of cleaned.matchAll(TAG_RE)) {
    const tag = match[1].trim().toLowerCase();
    if (!tag || /^\d+$/.test(tag) || seen.has(tag)) continue;
    seen.add(tag);
    tags.push(tag);
  }

  return tags;
}

export function normalizeTitle(title: string): string {
  return title.trim().toLowerCase();
}
