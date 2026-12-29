import { create } from 'zustand';
import { extractTags, normalizeTitle } from '../lib/parser';
import { SEED_NOTES } from '../lib/seedData';
import { loadSettings, saveSettings } from '../lib/settingsStorage';
import {
  hasInitializedVault,
  loadAllNotes,
  markVaultInitialized,
  saveAllNotes,
} from '../lib/storage';
import { DEFAULT_SETTINGS, type GalaxySettings, type GraphViewMode, type Note } from '../types';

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
  hydrated: boolean;
  lastSavedAt: string | null;
  selectedNoteId: string | null;
  editorOpen: boolean;
  sidebarOpen: boolean;
  settingsOpen: boolean;
  settings: GalaxySettings;
  searchQuery: string;
  activeTag: string | null;
  viewMode: GraphViewMode;
  paused: boolean;
  resetSignal: number;

  hydrateLocalVault: () => Promise<void>;
  setNotes: (notes: Note[]) => void;
  setViewMode: (mode: GraphViewMode) => void;
  togglePause: () => void;
  triggerReset: () => void;
  setSearchQuery: (query: string) => void;
  setActiveTag: (tag: string | null) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setSettingsOpen: (open: boolean) => void;
  toggleSettings: () => void;
  updateSettings: (patch: Partial<GalaxySettings>) => void;
  resetSettings: () => void;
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

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function schedulePersist(notes: Note[], onSaved: (iso: string) => void): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    await saveAllNotes(notes);
    onSaved(new Date().toISOString());
  }, 320);
}

export const useStore = create<GalaxianState>((set, get) => ({
  notes: SEED_NOTES,
  hydrated: false,
  lastSavedAt: null,
  selectedNoteId: null,
  editorOpen: false,
  sidebarOpen: false,
  settingsOpen: false,
  settings: loadSettings(),
  searchQuery: '',
  activeTag: null,
  viewMode: 'solar',
  paused: false,
  resetSignal: 0,

  hydrateLocalVault: async () => {
    const stored = await loadAllNotes();
    if (stored.length > 0 || hasInitializedVault()) {
      set({ notes: stored, hydrated: true, lastSavedAt: new Date().toISOString() });
    } else {
      await saveAllNotes(SEED_NOTES);
      markVaultInitialized();
      set({ notes: SEED_NOTES, hydrated: true, lastSavedAt: new Date().toISOString() });
    }
  },

  setNotes: (notes) => {
    set({ notes });
    markVaultInitialized();
    schedulePersist(notes, (iso) => set({ lastSavedAt: iso }));
  },
  setViewMode: (viewMode) => set({ viewMode }),
  togglePause: () => set((s) => ({ paused: !s.paused })),
  triggerReset: () => set((s) => ({ resetSignal: s.resetSignal + 1 })),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setActiveTag: (activeTag) =>
    set((s) => ({ activeTag: s.activeTag === activeTag ? null : activeTag })),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  toggleSettings: () =>
    set((s) => ({
      settingsOpen: !s.settingsOpen,
      editorOpen: !s.settingsOpen ? false : s.editorOpen,
    })),
  updateSettings: (patch) =>
    set((s) => {
      const next = { ...s.settings, ...patch };
      saveSettings(next);
      return { settings: next };
    }),
  resetSettings: () => {
    saveSettings(DEFAULT_SETTINGS);
    set({ settings: DEFAULT_SETTINGS });
  },
  setEditorOpen: (editorOpen) =>
    set((s) => ({
      editorOpen,
      settingsOpen: editorOpen ? false : s.settingsOpen,
    })),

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

    const nextNotes = [note, ...state.notes];
    set({
      notes: nextNotes,
      selectedNoteId: note.id,
      editorOpen: true,
    });
    markVaultInitialized();
    schedulePersist(nextNotes, (iso) => set({ lastSavedAt: iso }));
    return note;
  },

  updateNote: (id, patch) => {
    const now = new Date().toISOString();
    set((s) => {
      const nextNotes = s.notes.map((note) => {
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
      });
      schedulePersist(nextNotes, (iso) => set({ lastSavedAt: iso }));
      return { notes: nextNotes };
    });
  },

  deleteNote: (id) => {
    const now = new Date().toISOString();
    set((s) => {
      const nextNotes = s.notes.map((n) =>
        n.id === id ? { ...n, deletedAt: now, updatedAt: now } : n,
      );
      schedulePersist(nextNotes, (iso) => set({ lastSavedAt: iso }));
      return {
        notes: nextNotes,
        selectedNoteId: s.selectedNoteId === id ? null : s.selectedNoteId,
        editorOpen: s.selectedNoteId === id ? false : s.editorOpen,
      };
    });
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
