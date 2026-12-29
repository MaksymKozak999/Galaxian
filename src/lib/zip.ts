import JSZip from 'jszip';
import type { Note } from '../types';
import { extractTags, normalizeTitle } from './parser';

function sanitizeFilename(title: string): string {
  const cleaned = title
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.+$/, '');
  return cleaned || 'Untitled Note';
}

function buildMarkdownFile(note: Note): string {
  const lines: string[] = ['---'];
  if (note.tags.length > 0) {
    lines.push(`tags: [${note.tags.join(', ')}]`);
  }
  lines.push(`created: ${note.createdAt}`);
  lines.push(`updated: ${note.updatedAt}`);
  lines.push('---', '');
  return `${lines.join('\n')}${note.content}`;
}

function parseFrontmatter(raw: string): { tags: string[]; body: string } {
  const normalized = raw.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { tags: [], body: normalized };
  }

  const endIdx = normalized.indexOf('\n---', 4);
  if (endIdx === -1) {
    return { tags: [], body: normalized };
  }

  const fmBlock = normalized.slice(4, endIdx);
  let body = normalized.slice(endIdx + 4);
  if (body.startsWith('\n')) body = body.slice(1);
  if (body.startsWith('\n')) body = body.slice(1);

  const tags: string[] = [];
  const fmLines = fmBlock.split('\n');
  let readingTagList = false;

  for (const line of fmLines) {
    const inlineMatch = line.match(/^tags:\s*\[([^\]]*)\]/i);
    if (inlineMatch) {
      readingTagList = false;
      for (const item of inlineMatch[1].split(',')) {
        const t = item.trim().replace(/^['"#]+|['"]+$/g, '').toLowerCase();
        if (t) tags.push(t);
      }
      continue;
    }

    const singleMatch = line.match(/^tags:\s*(.+)$/i);
    if (singleMatch && singleMatch[1].trim()) {
      readingTagList = false;
      for (const item of singleMatch[1].split(/[,\s]+/)) {
        const t = item.trim().replace(/^['"#]+|['"]+$/g, '').toLowerCase();
        if (t) tags.push(t);
      }
      continue;
    }

    if (/^tags:\s*$/i.test(line)) {
      readingTagList = true;
      continue;
    }

    if (readingTagList) {
      const listMatch = line.match(/^\s*-\s*(.+)$/);
      if (listMatch) {
        const t = listMatch[1].trim().replace(/^['"#]+|['"]+$/g, '').toLowerCase();
        if (t) tags.push(t);
      } else if (/^\S/.test(line)) {
        readingTagList = false;
      }
    }
  }

  return { tags: Array.from(new Set(tags)), body };
}

export async function exportVaultAsZip(notes: Note[]): Promise<number> {
  const activeNotes = notes.filter((n) => !n.deletedAt);
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const note of activeNotes) {
    const base = sanitizeFilename(note.title);
    let fileName = `${base}.md`;
    let suffix = 2;
    while (usedNames.has(fileName.toLowerCase())) {
      fileName = `${base} ${suffix}.md`;
      suffix++;
    }
    usedNames.add(fileName.toLowerCase());
    zip.file(fileName, buildMarkdownFile(note));
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `galaxian-vault-${dateStamp}.zip`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);

  return activeNotes.length;
}

export interface ImportResult {
  notes: Note[];
  createdCount: number;
  updatedCount: number;
}

export async function importVaultFromZip(
  file: File,
  existingNotes: Note[],
): Promise<ImportResult> {
  const zip = await JSZip.loadAsync(file);
  const now = new Date().toISOString();

  const nextMap = new Map<string, Note>();
  const titleToId = new Map<string, string>();

  for (const note of existingNotes) {
    nextMap.set(note.id, note);
    if (!note.deletedAt) {
      titleToId.set(normalizeTitle(note.title), note.id);
    }
  }

  let createdCount = 0;
  let updatedCount = 0;

  const entries = Object.values(zip.files).filter((entry) => {
    if (entry.dir) return false;
    const p = entry.name;
    if (!p.toLowerCase().endsWith('.md')) return false;
    if (
      p.includes('__MACOSX/') ||
      p.startsWith('.obsidian/') ||
      p.includes('/.obsidian/') ||
      p.startsWith('.trash/') ||
      p.includes('/.trash/')
    ) {
      return false;
    }
    return true;
  });

  for (const entry of entries) {
    const rawContent = await entry.async('string');
    const fileName = entry.name.split('/').pop() ?? entry.name;
    const title = fileName.replace(/\.md$/i, '').trim() || 'Untitled Note';
    const { tags: fmTags, body } = parseFrontmatter(rawContent);
    const mergedTags = Array.from(new Set([...fmTags, ...extractTags(body)]));

    const existingId = titleToId.get(normalizeTitle(title));
    if (existingId) {
      const prev = nextMap.get(existingId)!;
      nextMap.set(existingId, {
        ...prev,
        title,
        content: body,
        tags: mergedTags,
        updatedAt: now,
        deletedAt: null,
      });
      updatedCount++;
    } else {
      const id =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `note-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const created: Note = {
        id,
        title,
        content: body,
        tags: mergedTags,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      nextMap.set(id, created);
      titleToId.set(normalizeTitle(title), id);
      createdCount++;
    }
  }

  return {
    notes: Array.from(nextMap.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    ),
    createdCount,
    updatedCount,
  };
}
