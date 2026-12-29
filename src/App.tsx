import { useEffect, useMemo, useState } from 'react';
import { GalaxyCanvas, type HoveredNodeInfo } from './components/graph/GalaxyCanvas';
import { GraphControls } from './components/hud/GraphControls';
import { NodeTooltip } from './components/hud/NodeTooltip';
import { TopBar } from './components/hud/TopBar';
import { buildGraphData } from './lib/graphBuilder';
import { SEED_NOTES } from './lib/seedData';
import type { GraphViewMode } from './types';

export default function App() {
  const [viewMode, setViewMode] = useState<GraphViewMode>('solar');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredInfo, setHoveredInfo] = useState<HoveredNodeInfo | null>(null);
  const [paused, setPaused] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  const graph = useMemo(() => buildGraphData(SEED_NOTES), []);

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph.nodes, selectedNodeId],
  );

  // Keyboard shortcuts: R = reset camera, Space = toggle orbit motion, Esc = deselect
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
        setResetSignal((n) => n + 1);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === 'Escape') {
        setSelectedNodeId(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#030305]">
      <GalaxyCanvas
        graph={graph}
        viewMode={viewMode}
        selectedNodeId={selectedNodeId}
        paused={paused}
        resetSignal={resetSignal}
        onSelectNode={setSelectedNodeId}
        onHoverNode={setHoveredInfo}
      />

      <TopBar
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        noteCount={graph.nodes.length}
        linkCount={graph.edges.length}
      />

      <NodeTooltip info={hoveredInfo} />

      <GraphControls
        paused={paused}
        onTogglePause={() => setPaused((p) => !p)}
        onResetView={() => setResetSignal((n) => n + 1)}
        selectedTitle={selectedNode?.title ?? null}
        onClearSelection={() => setSelectedNodeId(null)}
      />

      {/* Minimalist bottom-left status hint */}
      <footer className="pointer-events-none fixed bottom-4 left-4 z-20 flex flex-col gap-1 text-[11px] text-white/35 sm:left-6">
        <span className="font-mono-code flex items-center gap-2">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-white/65" />
          LOCAL · DEMO VAULT
        </span>
        <span className="font-mono-code hidden text-[10px] text-white/25 sm:inline">
          DRAG ORBIT · SCROLL ZOOM · CLICK FOCUS · R RESET · SPACE PAUSE
        </span>
      </footer>
    </div>
  );
}
