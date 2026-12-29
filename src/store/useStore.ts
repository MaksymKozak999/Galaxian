import { create } from 'zustand';
import { extractTags, normalizeTitle } from '../lib/parser';
import { SEED_NOTES } from '../lib/seedData';
import type { GraphViewMode, Note } from '../types';

function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `note-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function makeUniqueTitle(existing: Note[], desired: string): string {
  const taken = new Set(
    existing.filter((n) => !n.deletedAt).map((n) => normalizeTitle(n.title)),
  );
  const base = desired.trim() || 'Untitled Note';
  if (!taken.has(normalizeTitle(base))) return base;

  let i = 2;
  while (taken.has(normalizeTitle(`${base} ${i}`))) i++;
  return `${base} ${i}`;
}

interface GalaxianState {
  notes: Note[];
  selectedNoteId: string | null;
  editorOpen: boolean;
  sidebarOpen: boolean;
  searchQuery: string;
  activeTag: string | null;
  viewMode: GraphViewMode;
  paused: boolean;
  resetSignal: number;

  setNotes: (notes: Note[]) => void;
  setViewMode: (mode: GraphViewMode) => void;
  togglePause: () => void;
  triggerReset: () => void;
  setSearchQuery: (query: string) => void;
  setActiveTag: (tag: string | null) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setEditorOpen: (open: boolean) => void;

  selectNode: (nodeId: string | null, openEditor?: boolean) => void;
  createNote: (title?: string, content?: string) => Note;
  updateNote: (
    id: string,
    patch: Partial<Pick<Note, 'title' | 'content' | 'tags'>>,
  ) => void;
  deleteNote: (id: string) => void;
  openWikilink: (targetTitle: string) => void;
}

export const useStore = create<GalaxianState>((set, get) => ({
  notes: SEED_NOTES,
  selectedNoteId: null,
  editorOpen: false,
  sidebarOpen: false,
  searchQuery: '',
  activeTag: null,
  viewMode: 'solar',
  paused: false,
  resetSignal: 0,

  setNotes: (notes) => set({ notes }),
  setViewMode: (viewMode) => set({ viewMode }),
  togglePause: () => set((s) => ({ paused: !s.paused })),
  triggerReset: () => set((s) => ({ resetSignal: s.resetSignal + 1 })),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setActiveTag: (activeTag) =>
    set((s) => ({ activeTag: s.activeTag === activeTag ? null : activeTag })),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setEditorOpen: (editorOpen) => set({ editorOpen }),

  selectNode: (nodeId, openEditor = true) => {
    if (!nodeId) {
      set({ selectedNoteId: null, editorOpen: false });
      return;
    }

    // Materialize ghost nodes into real notes immediately on click
    if (nodeId.startsWith('ghost:')) {
      const titleSlug = nodeId.slice('ghost:'.length);
      const created = get().createNote(
        titleSlug
          .split(/\s+/)
          .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
          .join(' '),
        `# ${titleSlug
          .split(/\s+/)
          .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
          .join(' ')}\n\n`,
      );
      set({ selectedNoteId: created.id, editorOpen: openEditor });
      return;
    }

    set({ selectedNoteId: nodeId, editorOpen: openEditor });
  },

  createNote: (desiredTitle, initialContent) => {
    const state = get();
    const title = makeUniqueTitle(state.notes, desiredTitle ?? 'Untitled Note');
    const now = new Date().toISOString();
    const content =
      initialContent ??
      `# ${title}\n\nWrite your thoughts here. Link another star with \`[[Knowledge Graph]]\` or tag with #idea.\n`;

    const note: Note = {
      id: generateId(),
      title,
      content,
      tags: extractTags(content),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    set({
      notes: [note, ...state.notes],
      selectedNoteId: note.id,
      editorOpen: true,
    });
    return note;
  },

  updateNote: (id, patch) => {
    const now = new Date().toISOString();
    set((s) => ({
      notes: s.notes.map((note) => {
        if (note.id !== id) return note;
        const nextContent = patch.content ?? note.content;
        const nextTitle = patch.title ?? note.title;
        const nextTags =
          patch.tags !== undefined
            ? patch.tags
            : patch.content !== undefined
              ? extractTags(nextContent)
              : note.tags;
        return {
          ...note,
          title: nextTitle,
          content: nextContent,
          tags: nextTags,
          updatedAt: now,
        };
      }),
    }));
  },

  deleteNote: (id) => {
    const now = new Date().toISOString();
    set((s) => ({
      notes: s.notes.map((n) =>
        n.id === id ? { ...n, deletedAt: now, updatedAt: now } : n,
      ),
      selectedNoteId: s.selectedNoteId === id ? null : s.selectedNoteId,
      editorOpen: s.selectedNoteId === id ? false : s.editorOpen,
    }));
  },

  openWikilink: (targetTitle) => {
    const normalized = normalizeTitle(targetTitle);
    const existing = get().notes.find(
      (n) => !n.deletedAt && normalizeTitle(n.title) === normalized,
    );
    if (existing) {
      set({ selectedNoteId: existing.id, editorOpen: true });
    } else {
      get().createNote(targetTitle, `# ${targetTitle}\n\n`);
    }
  },
}));
