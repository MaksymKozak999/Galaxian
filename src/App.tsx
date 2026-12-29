import { useState } from 'react';
import { TopBar } from './components/hud/TopBar';
import type { GraphViewMode } from './types';

export default function App() {
  const [viewMode, setViewMode] = useState<GraphViewMode>('solar');

  return (
    <div className="void-backdrop relative h-full w-full overflow-hidden">
      <TopBar
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        noteCount={0}
      />

      {/* Minimalist stage-1 placeholder where the 3D GalaxyCanvas mounts in Stage 2 */}
      <main className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
        <div className="relative mb-8 flex h-44 w-44 items-center justify-center">
          <div className="absolute inset-0 rounded-full border border-white/10" />
          <div className="absolute inset-6 -rotate-12 rounded-full border border-white/20" />
          <div className="h-3 w-3 rounded-full bg-white shadow-[0_0_28px_6px_rgba(255,255,255,0.45)]" />
          <div className="absolute top-6 right-9 h-1.5 w-1.5 rounded-full bg-white/80" />
          <div className="absolute bottom-8 left-7 h-1 w-1 rounded-full bg-white/55" />
        </div>

        <p className="font-mono-code text-[11px] tracking-[0.28em] text-white/45 uppercase">
          {viewMode === 'solar' ? 'Solar System Mode' : 'Spiral Galaxy Mode'}
        </p>
        <h1 className="mt-3 text-2xl font-light tracking-tight text-white sm:text-3xl">
          Your knowledge, in orbit.
        </h1>
        <p className="mt-2 max-w-md text-sm font-light text-white/50">
          Monochrome UI shell initialized. The interactive 3D graph engine connects here next.
        </p>
      </main>

      {/* Subtle bottom status line */}
      <footer className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-center justify-between px-4 py-3 text-[11px] text-white/35 sm:px-6">
        <span className="font-mono-code flex items-center gap-2">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-white/60" />
          LOCAL · GUEST
        </span>
        <span className="font-mono-code hidden sm:inline">
          STAGE 1 / 6 — SHELL READY
        </span>
      </footer>
    </div>
  );
}
