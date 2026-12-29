import type { HoveredNodeInfo } from '../graph/GalaxyCanvas';

interface NodeTooltipProps {
  info: HoveredNodeInfo | null;
}

export function NodeTooltip({ info }: NodeTooltipProps) {
  if (!info) return null;

  const { node, x, y } = info;
  const clampedX = Math.min(Math.max(x, 120), window.innerWidth - 120);
  const clampedY = Math.max(y - 26, 68);

  return (
    <div
      className="pointer-events-none fixed z-30 -translate-x-1/2 -translate-y-full rounded-md border border-white/25 bg-[#050508]/90 px-3 py-1.5 backdrop-blur-md"
      style={{ left: clampedX, top: clampedY }}
    >
      <div className="flex items-center gap-2 whitespace-nowrap">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            node.isGhost
              ? 'border border-white/60 bg-transparent'
              : node.isHub
                ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]'
                : 'bg-white/75'
          }`}
        />
        <span className="text-xs font-medium tracking-wide text-white">
          {node.title}
        </span>
      </div>
      <div className="font-mono-code mt-0.5 flex items-center gap-2 text-[10px] text-white/45">
        <span>{node.isGhost ? 'UNRESOLVED' : `${node.degree} links`}</span>
        {node.primaryTag && <span>#{node.primaryTag}</span>}
        {node.isHub && <span className="text-white/75">· STAR</span>}
      </div>
    </div>
  );
}
