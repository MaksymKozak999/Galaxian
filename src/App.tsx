import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { NoteEditor } from './components/editor/NoteEditor';
import { GalaxyCanvas, type HoveredNodeInfo } from './components/graph/GalaxyCanvas';
import { AuthModal } from './components/hud/AuthModal';
import { CommandSidebar } from './components/hud/CommandSidebar';
import { GraphControls } from './components/hud/GraphControls';
import { NodeTooltip } from './components/hud/NodeTooltip';
import { SettingsPanel } from './components/hud/SettingsPanel';
import { TopBar } from './components/hud/TopBar';
import { buildGraphData } from './lib/graphBuilder';
import { getOAuthRedirectUrl, supabase } from './lib/supabase';
import { syncNotesWithCloud } from './lib/sync';
import { exportVaultAsZip, importVaultFromZip } from './lib/zip';
import { useStore } from './store/useStore';
import type { SyncStatus } from './types';

export default function App() {
  const {
    notes,
    hydrated,
    lastSavedAt,
    selectedNoteId,
    editorOpen,
    sidebarOpen,
    settingsOpen,
    settings,
    searchQuery,
    activeTag,
    viewMode,
    paused,
    resetSignal,
    hydrateLocalVault,
    setNotes,
    setViewMode,
    togglePause,
    triggerReset,
    setSearchQuery,
    setActiveTag,
    setSidebarOpen,
    toggleSidebar,
    setSettingsOpen,
    toggleSettings,
    updateSettings,
    resetSettings,
    setEditorOpen,
    selectNode,
    createNote,
    updateNote,
    deleteNote,
    openWikilink,
  } = useStore();

  const [hoveredInfo, setHoveredInfo] = useState<HoveredNodeInfo | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const syncingRef = useRef(false);
  const applyingRemoteRef = useRef(false);
  const notesRef = useRef(notes);
  notesRef.current = notes;

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Hydrate notes from IndexedDB on startup
  useEffect(() => {
    void hydrateLocalVault();
  }, [hydrateLocalVault]);

  const runSync = useCallback(
    async (targetUser: User, showFeedback = false) => {
      if (!supabase || syncingRef.current) return;
      if (!navigator.onLine) {
        setSyncStatus('offline');
        return;
      }

      syncingRef.current = true;
      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const result = await syncNotesWithCloud(targetUser.id, notesRef.current);
        applyingRemoteRef.current = true;
        setNotes(result.mergedNotes);
        // Let React flush before re-enabling auto-sync trigger
        setTimeout(() => {
          applyingRemoteRef.current = false;
        }, 100);

        setSyncStatus('synced');
        setLastSyncedAt(new Date().toISOString());

        if (showFeedback) {
          showToast(
            `Synced · ${result.pulledCount} pulled · ${result.pushedCount} pushed`,
          );
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Sync failed';
        setSyncStatus('error');
        setSyncError(message);
        if (showFeedback) showToast('Cloud sync failed');
      } finally {
        syncingRef.current = false;
      }
    },
    [setNotes],
  );

  // Supabase auth session listener
  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getSession().then(({ data }) => {
      const sessionUser = data.session?.user ?? null;
      setUser(sessionUser);
      setSyncStatus(sessionUser ? (navigator.onLine ? 'idle' : 'offline') : 'local');
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      const sessionUser = session?.user ?? null;
      setUser(sessionUser);
      if (!sessionUser) {
        setSyncStatus('local');
        setSyncError(null);
      } else {
        setSyncStatus(navigator.onLine ? 'idle' : 'offline');
      }
    });

    return () => {
      subscription.subscription.unsubscribe();
    };
  }, []);

  // Online / offline status listener
  useEffect(() => {
    const onOnline = () => {
      if (user) void runSync(user, false);
    };
    const onOffline = () => {
      if (user) setSyncStatus('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [user, runSync]);

  // Initial sync once local vault is hydrated and user is signed in
  useEffect(() => {
    if (hydrated && user) {
      void runSync(user, false);
    }
  }, [hydrated, user, runSync]);

  // Debounced background cloud sync after local edits
  useEffect(() => {
    if (!hydrated || !user || applyingRemoteRef.current) return;
    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }

    const timer = setTimeout(() => {
      void runSync(user, false);
    }, 1200);

    return () => clearTimeout(timer);
  }, [notes, hydrated, user, runSync]);

  const handleSignInGoogle = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: getOAuthRedirectUrl() },
    });
    if (error) {
      showToast(`Login error: ${error.message}`);
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    setSyncStatus('local');
    setSyncError(null);
    setAuthOpen(false);
    showToast('Signed out · local vault kept');
  };

  const activeNotes = useMemo(
    () => notes.filter((n) => !n.deletedAt),
    [notes],
  );

  const graph = useMemo(() => buildGraphData(activeNotes), [activeNotes]);

  const degreeMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const node of graph.nodes) {
      map.set(node.id, node.degree);
    }
    return map;
  }, [graph.nodes]);

  const hasActiveFilter = Boolean(searchQuery.trim() || activeTag);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeNotes
      .filter((note) => {
        if (activeTag && !note.tags.includes(activeTag)) return false;
        if (!q) return true;
        return (
          note.title.toLowerCase().includes(q) ||
          note.content.toLowerCase().includes(q) ||
          note.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => (degreeMap.get(b.id) ?? 0) - (degreeMap.get(a.id) ?? 0));
  }, [activeNotes, activeTag, searchQuery, degreeMap]);

  const matchedNodeIds = useMemo(() => {
    if (!hasActiveFilter) return null;
    return new Set(filteredNotes.map((n) => n.id));
  }, [hasActiveFilter, filteredNotes]);

  const selectedNote = useMemo(
    () => activeNotes.find((n) => n.id === selectedNoteId) ?? null,
    [activeNotes, selectedNoteId],
  );

  const handleSelectTagFromNote = (tag: string) => {
    setActiveTag(tag);
    setSidebarOpen(true);
  };

  const handleExportZip = async () => {
    try {
      const count = await exportVaultAsZip(notes);
      showToast(`Exported ${count} notes to .zip`);
    } catch (err) {
      console.error(err);
      showToast('Export failed');
    }
  };

  const handleImportZip = async (file: File) => {
    try {
      const result = await importVaultFromZip(file, notes);
      if (result.createdCount === 0 && result.updatedCount === 0) {
        showToast('No .md files found in archive');
        return;
      }
      setNotes(result.notes);
      showToast(
        `Imported ${result.createdCount} new · ${result.updatedCount} updated`,
      );
    } catch (err) {
      console.error(err);
      showToast('Failed to read .zip archive');
    }
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        toggleSidebar();
        return;
      }

      if (e.key === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false);
        } else if (editorOpen) {
          setEditorOpen(false);
        } else if (sidebarOpen) {
          setSidebarOpen(false);
        } else {
          selectNode(null);
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        triggerReset();
      } else if (e.code === 'Space') {
        e.preventDefault();
        togglePause();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, editorOpen, sidebarOpen, toggleSidebar, setSettingsOpen, setEditorOpen, setSidebarOpen, selectNode, triggerReset, togglePause]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#030305]">
      <GalaxyCanvas
        graph={graph}
        viewMode={viewMode}
        selectedNodeId={selectedNoteId}
        matchedNodeIds={matchedNodeIds}
        settings={settings}
        paused={paused}
        resetSignal={resetSignal}
        onSelectNode={(id) => selectNode(id, Boolean(id))}
        onHoverNode={setHoveredInfo}
      />

      <TopBar
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        noteCount={graph.nodes.length}
        linkCount={graph.edges.length}
        sidebarOpen={sidebarOpen}
        settingsOpen={settingsOpen}
        hasActiveFilter={hasActiveFilter}
        user={user}
        syncStatus={syncStatus}
        onToggleSidebar={toggleSidebar}
        onToggleSettings={toggleSettings}
        onCreateNote={() => createNote()}
        onOpenAuth={() => setAuthOpen(true)}
      />

      {!editorOpen && !sidebarOpen && !settingsOpen && <NodeTooltip info={hoveredInfo} />}

      <CommandSidebar
        open={sidebarOpen}
        notes={activeNotes}
        filteredNotes={filteredNotes}
        selectedNoteId={selectedNoteId}
        searchQuery={searchQuery}
        activeTag={activeTag}
        degreeMap={degreeMap}
        onSearchChange={setSearchQuery}
        onToggleTag={setActiveTag}
        onSelectNote={(id) => selectNode(id, true)}
        onCreateNote={(title) => createNote(title)}
        onExportZip={handleExportZip}
        onImportZip={handleImportZip}
        onClose={() => setSidebarOpen(false)}
      />

      <SettingsPanel
        open={settingsOpen}
        settings={settings}
        viewMode={viewMode}
        onUpdate={updateSettings}
        onViewModeChange={setViewMode}
        onReset={resetSettings}
        onClose={() => setSettingsOpen(false)}
      />

      <NoteEditor
        note={editorOpen ? selectedNote : null}
        allNotes={activeNotes}
        onClose={() => setEditorOpen(false)}
        onUpdate={updateNote}
        onDelete={deleteNote}
        onOpenWikilink={openWikilink}
        onSelectTag={handleSelectTagFromNote}
      />

      {!editorOpen && !settingsOpen && (
        <GraphControls
          paused={paused}
          onTogglePause={togglePause}
          onResetView={triggerReset}
          selectedTitle={selectedNote?.title ?? null}
          onClearSelection={() => selectNode(null)}
        />
      )}

      <AuthModal
        open={authOpen}
        user={user}
        syncStatus={syncStatus}
        syncError={syncError}
        lastSyncedAt={lastSyncedAt}
        onClose={() => setAuthOpen(false)}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOut}
        onSyncNow={() => {
          if (user) void runSync(user, true);
        }}
      />

      {/* Minimalist bottom-center toast */}
      {toast && (
        <div
          role="status"
          className="font-mono-code pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/25 bg-[#08080c]/92 px-4 py-1.5 text-[11px] tracking-wide text-white shadow-xl backdrop-blur-md"
        >
          {toast}
        </div>
      )}

      {/* Minimalist bottom-left status hint */}
      {!sidebarOpen && (
        <footer className="pointer-events-none fixed bottom-4 left-4 z-20 flex flex-col gap-1 text-[11px] text-white/35 sm:left-6">
          <span className="font-mono-code flex items-center gap-2">
            <span
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                syncStatus === 'syncing'
                  ? 'animate-pulse bg-white'
                  : syncStatus === 'error'
                    ? 'border border-white bg-transparent'
                    : syncStatus === 'offline'
                      ? 'bg-white/30'
                      : 'bg-white/70'
              }`}
            />
            {!hydrated
              ? 'LOADING...'
              : user
                ? syncStatus === 'syncing'
                  ? 'CLOUD · SYNCING'
                  : syncStatus === 'offline'
                    ? 'OFFLINE · LOCAL'
                    : syncStatus === 'error'
                      ? 'CLOUD · ERROR'
                      : 'CLOUD · SYNCED'
                : 'LOCAL · INDEXEDDB'}
            {(user ? lastSyncedAt : lastSavedAt) && (
              <span className="text-white/25">
                ·{' '}
                {new Date((user ? lastSyncedAt : lastSavedAt)!).toLocaleTimeString(
                  [],
                  {
                    hour: '2-digit',
                    minute: '2-digit',
                  },
                )}
              </span>
            )}
          </span>
          <span className="font-mono-code hidden text-[10px] text-white/25 sm:inline">
            CTRL+K SEARCH · CLICK STAR TO EDIT · R RESET · SPACE PAUSE
          </span>
        </footer>
      )}
    </div>
  );
}
