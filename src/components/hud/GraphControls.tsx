import { Pause, Play, Crosshair } from 'lucide-react';

interface GraphControlsProps {
  paused: boolean;
  onTogglePause: () => void;
  onResetView: () => void;
  selectedTitle: string | null;
  onClearSelection: () => void;
}

export function GraphControls({
  paused,
  onTogglePause,
  onResetView,
  selectedTitle,
  onClearSelection,
}: GraphControlsProps) {
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-20 flex flex-col items-end gap-2 sm:right-6">
      {selectedTitle && (
        <button
          type="button"
          onClick={onClearSelection}
          className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/20 bg-[#08080c]/85 px-3 py-1.5 text-[11px] text-white/85 backdrop-blur-md transition hover:border-white/45"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-white" />
          <span className="max-w-[180px] truncate">{selectedTitle}</span>
          <span className="font-mono-code text-white/40">×</span>
        </button>
      )}

      <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/12 bg-[#08080c]/80 p-1 backdrop-blur-md">
        <button
          type="button"
          onClick={onTogglePause}
          title={paused ? 'Resume orbits (Space)' : 'Pause orbits (Space)'}
          className="flex h-8 w-8 items-center justify-center rounded-full text-white/70 transition hover:bg-white/10 hover:text-white"
        >
          {paused ? (
            <Play className="h-3.5 w-3.5" strokeWidth={1.8} />
          ) : (
            <Pause className="h-3.5 w-3.5" strokeWidth={1.8} />
          )}
        </button>
        <button
          type="button"
          onClick={onResetView}
          title="Reset camera (R)"
          className="flex h-8 w-8 items-center justify-center rounded-full text-white/70 transition hover:bg-white/10 hover:text-white"
        >
          <Crosshair className="h-3.5 w-3.5" strokeWidth={1.8} />
        </button>
      </div>
    </div>
  );
}
