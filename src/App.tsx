import { useEffect, useMemo, useState } from 'react';
import { NoteEditor } from './components/editor/NoteEditor';
import { GalaxyCanvas, type HoveredNodeInfo } from './components/graph/GalaxyCanvas';
import { CommandSidebar } from './components/hud/CommandSidebar';
import { GraphControls } from './components/hud/GraphControls';
import { NodeTooltip } from './components/hud/NodeTooltip';
import { TopBar } from './components/hud/TopBar';
import { buildGraphData } from './lib/graphBuilder';
import { exportVaultAsZip, importVaultFromZip } from './lib/zip';
import { useStore } from './store/useStore';

export default function App() {
  const {
    notes,
    hydrated,
    lastSavedAt,
    selectedNoteId,
    editorOpen,
    sidebarOpen,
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
    setEditorOpen,
    selectNode,
    createNote,
    updateNote,
    deleteNote,
    openWikilink,
  } = useStore();

  const [hoveredInfo, setHoveredInfo] = useState<HoveredNodeInfo | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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
        if (editorOpen) {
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
  }, [editorOpen, sidebarOpen, toggleSidebar, setEditorOpen, setSidebarOpen, selectNode, triggerReset, togglePause]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#030305]">
      <GalaxyCanvas
        graph={graph}
        viewMode={viewMode}
        selectedNodeId={selectedNoteId}
        matchedNodeIds={matchedNodeIds}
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
        hasActiveFilter={hasActiveFilter}
        onToggleSidebar={toggleSidebar}
        onCreateNote={() => createNote()}
      />

      {!editorOpen && !sidebarOpen && <NodeTooltip info={hoveredInfo} />}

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

      <NoteEditor
        note={editorOpen ? selectedNote : null}
        allNotes={activeNotes}
        onClose={() => setEditorOpen(false)}
        onUpdate={updateNote}
        onDelete={deleteNote}
        onOpenWikilink={openWikilink}
        onSelectTag={handleSelectTagFromNote}
      />

      {!editorOpen && (
        <GraphControls
          paused={paused}
          onTogglePause={togglePause}
          onResetView={triggerReset}
          selectedTitle={selectedNote?.title ?? null}
          onClearSelection={() => selectNode(null)}
        />
      )}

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
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-white/65" />
            {hydrated ? 'LOCAL · INDEXEDDB' : 'LOADING...'}
            {lastSavedAt && (
              <span className="text-white/25">
                · SAVED{' '}
                {new Date(lastSavedAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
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
