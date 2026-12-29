import { useEffect, useMemo, useState } from 'react';
import { X, Trash2, Link2, ArrowUpRight } from 'lucide-react';
import { extractWikilinks, normalizeTitle } from '../../lib/parser';
import type { Note } from '../../types';
import { MarkdownPreview } from './MarkdownPreview';

type EditorTab = 'edit' | 'split' | 'preview';

interface NoteEditorProps {
  note: Note | null;
  allNotes: Note[];
  onClose: () => void;
  onUpdate: (id: string, patch: Partial<Pick<Note, 'title' | 'content'>>) => void;
  onDelete: (id: string) => void;
  onOpenWikilink: (title: string) => void;
  onSelectTag: (tag: string) => void;
}

export function NoteEditor({
  note,
  allNotes,
  onClose,
  onUpdate,
  onDelete,
  onOpenWikilink,
  onSelectTag,
}: NoteEditorProps) {
  const [tab, setTab] = useState<EditorTab>(() =>
    window.innerWidth >= 1024 ? 'split' : 'edit',
  );
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [note?.id]);

  const activeNotes = useMemo(
    () => allNotes.filter((n) => !n.deletedAt),
    [allNotes],
  );

  const existingTitles = useMemo(
    () => new Set(activeNotes.map((n) => normalizeTitle(n.title))),
    [activeNotes],
  );

  const outgoingLinks = useMemo(() => {
    if (!note) return [];
    return extractWikilinks(note.content);
  }, [note]);

  const backlinks = useMemo(() => {
    if (!note) return [];
    const target = normalizeTitle(note.title);
    return activeNotes.filter(
      (candidate) =>
        candidate.id !== note.id &&
        extractWikilinks(candidate.content).some(
          (l) => normalizeTitle(l.target) === target,
        ),
    );
  }, [activeNotes, note]);

  if (!note) return null;

  const wordCount = note.content.trim()
    ? note.content.trim().split(/\s+/).length
    : 0;

  return (
    <aside
      aria-label="Note editor"
      className="fixed inset-y-3 right-3 z-40 flex w-[calc(100%-1.5rem)] max-w-[720px] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#060609]/92 shadow-2xl backdrop-blur-xl sm:inset-y-4 sm:right-4 sm:top-[68px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <div className="flex items-center rounded-full border border-white/12 bg-white/[0.03] p-0.5">
          {(['edit', 'split', 'preview'] as EditorTab[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setTab(mode)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium capitalize transition ${
                tab === mode
                  ? 'bg-white text-black'
                  : 'text-white/55 hover:text-white'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {confirmDelete ? (
            <div className="flex items-center gap-1 rounded-full border border-white/30 bg-white/10 px-2 py-1">
              <span className="font-mono-code text-[10px] text-white/80">
                Delete?
              </span>
              <button
                type="button"
                onClick={() => onDelete(note.id)}
                className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-black hover:bg-white/85"
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-1.5 text-[10px] text-white/60 hover:text-white"
              >
                No
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              title="Delete note"
              className="flex h-8 w-8 items-center justify-center rounded-full text-white/45 transition hover:bg-white/10 hover:text-white"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Close editor (Esc)"
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/55 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" strokeWidth={1.7} />
          </button>
        </div>
      </div>

      {/* Title & Tags */}
      <div className="border-b border-white/10 px-5 pt-4 pb-3">
        <input
          type="text"
          value={note.title}
          onChange={(e) => onUpdate(note.id, { title: e.target.value })}
          placeholder="Note title..."
          className="w-full bg-transparent text-xl font-medium tracking-tight text-white placeholder-white/25 outline-none"
        />
        {note.tags.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {note.tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onSelectTag(tag)}
                className="font-mono-code rounded-full border border-white/15 bg-white/[0.04] px-2 py-0.5 text-[10px] text-white/70 transition hover:border-white/50 hover:text-white"
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Body: Edit / Split / Preview */}
      <div
        className={`grid min-h-0 flex-1 ${
          tab === 'split' ? 'grid-cols-1 md:grid-cols-2 md:divide-x md:divide-white/10' : 'grid-cols-1'
        }`}
      >
        {(tab === 'edit' || tab === 'split') && (
          <textarea
            value={note.content}
            onChange={(e) => onUpdate(note.id, { content: e.target.value })}
            placeholder="Write Markdown... link notes with [[Another Note]] and tag with #topic"
            spellCheck={false}
            className="font-mono-code h-full min-h-[180px] w-full resize-none bg-transparent p-5 text-[13px] leading-relaxed text-white/90 placeholder-white/25 outline-none"
          />
        )}

        {(tab === 'preview' || tab === 'split') && (
          <div className="h-full overflow-y-auto p-5">
            <MarkdownPreview
              content={note.content}
              existingTitles={existingTitles}
              onOpenWikilink={onOpenWikilink}
              onSelectTag={onSelectTag}
            />
          </div>
        )}
      </div>

      {/* Footer: Links & Backlinks */}
      <div className="flex flex-col gap-2 border-t border-white/10 bg-white/[0.02] px-5 py-3">
        {(outgoingLinks.length > 0 || backlinks.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {outgoingLinks.length > 0 && (
              <span className="font-mono-code mr-1 flex items-center gap-1 text-[10px] text-white/35">
                <ArrowUpRight className="h-3 w-3" />
                OUT
              </span>
            )}
            {outgoingLinks.map((link) => {
              const exists = existingTitles.has(normalizeTitle(link.target));
              return (
                <button
                  key={`out:${link.target}`}
                  type="button"
                  onClick={() => onOpenWikilink(link.target)}
                  className={`rounded-full border px-2 py-0.5 text-[11px] transition ${
                    exists
                      ? 'border-white/20 text-white/80 hover:border-white hover:text-white'
                      : 'border-dashed border-white/20 text-white/45 hover:border-white/50 hover:text-white/80'
                  }`}
                >
                  {link.target}
                </button>
              );
            })}

            {backlinks.length > 0 && (
              <span className="font-mono-code mr-1 ml-2 flex items-center gap-1 text-[10px] text-white/35">
                <Link2 className="h-3 w-3" />
                BACK
              </span>
            )}
            {backlinks.map((bl) => (
              <button
                key={`back:${bl.id}`}
                type="button"
                onClick={() => onOpenWikilink(bl.title)}
                className="rounded-full border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[11px] text-white/75 transition hover:border-white/45 hover:text-white"
              >
                {bl.title}
              </button>
            ))}
          </div>
        )}

        <div className="font-mono-code flex items-center justify-between text-[10px] text-white/35">
          <span>
            {wordCount} words · {note.content.length} chars
          </span>
          <span>
            {outgoingLinks.length} out · {backlinks.length} backlinks
          </span>
        </div>
      </div>
    </aside>
  );
}
