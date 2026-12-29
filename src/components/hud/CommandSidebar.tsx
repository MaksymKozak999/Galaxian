import { useEffect, useMemo, useRef } from 'react';
import { Search, X, Plus, Hash, Download, Upload } from 'lucide-react';
import type { Note } from '../../types';

interface CommandSidebarProps {
  open: boolean;
  notes: Note[];
  filteredNotes: Note[];
  selectedNoteId: string | null;
  searchQuery: string;
  activeTag: string | null;
  degreeMap: Map<string, number>;
  onSearchChange: (q: string) => void;
  onToggleTag: (tag: string | null) => void;
  onSelectNote: (id: string) => void;
  onCreateNote: (title?: string) => void;
  onExportZip: () => void;
  onImportZip: (file: File) => void;
  onClose: () => void;
}

export function CommandSidebar({
  open,
  notes,
  filteredNotes,
  selectedNoteId,
  searchQuery,
  activeTag,
  degreeMap,
  onSearchChange,
  onToggleTag,
  onSelectNote,
  onCreateNote,
  onExportZip,
  onImportZip,
  onClose,
}: CommandSidebarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  const tagCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const note of notes) {
      if (note.deletedAt) continue;
      for (const tag of note.tags) {
        map.set(tag, (map.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [notes]);

  if (!open) return null;

  return (
    <aside
      aria-label="Notes and tag filter"
      className="fixed inset-y-3 left-3 z-40 flex w-[calc(100%-1.5rem)] max-w-[320px] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#060609]/92 shadow-2xl backdrop-blur-xl sm:top-[68px] sm:bottom-4 sm:left-4"
    >
      {/* Search bar */}
      <div className="flex items-center gap-2 border-b border-white/10 px-3.5 py-3">
        <Search className="h-4 w-4 shrink-0 text-white/40" strokeWidth={1.7} />
        <input
          ref={inputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search notes or #tags..."
          className="w-full bg-transparent text-sm text-white placeholder-white/30 outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="text-white/40 hover:text-white"
            title="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="ml-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/45 transition hover:bg-white/10 hover:text-white"
          title="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tag filter strip */}
      {tagCounts.length > 0 && (
        <div className="border-b border-white/10 px-3.5 py-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-mono-code flex items-center gap-1 text-[10px] tracking-wider text-white/35 uppercase">
              <Hash className="h-3 w-3" />
              Tags
            </span>
            {activeTag && (
              <button
                type="button"
                onClick={() => onToggleTag(null)}
                className="font-mono-code text-[10px] text-white/50 hover:text-white"
              >
                clear
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {tagCounts.map(([tag, count]) => {
              const active = activeTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onToggleTag(tag)}
                  className={`font-mono-code rounded-full border px-2 py-0.5 text-[10px] transition ${
                    active
                      ? 'border-white bg-white text-black'
                      : 'border-white/12 bg-white/[0.03] text-white/65 hover:border-white/35 hover:text-white'
                  }`}
                >
                  #{tag} <span className="opacity-55">{count}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Note list */}
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {filteredNotes.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-4 py-10 text-center">
            <p className="text-xs text-white/40">No matching notes found.</p>
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => onCreateNote(searchQuery.trim())}
                className="flex items-center gap-1.5 rounded-full border border-white/25 bg-white px-3 py-1.5 text-xs font-medium text-black transition hover:bg-white/85"
              >
                <Plus className="h-3.5 w-3.5" />
                Create “{searchQuery.trim()}”
              </button>
            )}
          </div>
        ) : (
          <ul className="space-y-0.5">
            {filteredNotes.map((note) => {
              const active = selectedNoteId === note.id;
              const degree = degreeMap.get(note.id) ?? 0;
              return (
                <li key={note.id}>
                  <button
                    type="button"
                    onClick={() => onSelectNote(note.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition ${
                      active
                        ? 'bg-white text-black'
                        : 'text-white/80 hover:bg-white/[0.07] hover:text-white'
                    }`}
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      <div className="truncate text-xs font-medium">
                        {note.title}
                      </div>
                      {note.tags.length > 0 && (
                        <div
                          className={`font-mono-code mt-0.5 truncate text-[10px] ${
                            active ? 'text-black/55' : 'text-white/35'
                          }`}
                        >
                          {note.tags.slice(0, 3).map((t) => `#${t}`).join(' ')}
                        </div>
                      )}
                    </div>
                    <span
                      className={`font-mono-code shrink-0 text-[10px] ${
                        active ? 'text-black/60' : 'text-white/35'
                      }`}
                    >
                      {degree}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Footer create & zip actions */}
      <div className="space-y-2 border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() => onCreateNote(searchQuery.trim() || undefined)}
          className="flex w-full items-center justify-center gap-1.5 rounded-full bg-white py-2 text-xs font-medium text-black transition hover:bg-white/85"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
          New Note
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Import Obsidian .zip vault"
            className="flex items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] py-1.5 text-[11px] text-white/75 transition hover:border-white/40 hover:text-white"
          >
            <Upload className="h-3 w-3" strokeWidth={1.8} />
            Import .zip
          </button>
          <button
            type="button"
            onClick={onExportZip}
            title="Export all notes as Obsidian .zip"
            className="flex items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] py-1.5 text-[11px] text-white/75 transition hover:border-white/40 hover:text-white"
          >
            <Download className="h-3 w-3" strokeWidth={1.8} />
            Export .zip
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".zip,application/zip"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportZip(file);
            e.target.value = '';
          }}
        />
      </div>
    </aside>
  );
}
