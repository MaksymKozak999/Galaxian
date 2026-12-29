import { RotateCcw, X } from 'lucide-react';
import type { BackgroundStyle, GalaxySettings, GraphViewMode } from '../../types';

interface SettingsPanelProps {
  open: boolean;
  settings: GalaxySettings;
  viewMode: GraphViewMode;
  onUpdate: (patch: Partial<GalaxySettings>) => void;
  onViewModeChange: (mode: GraphViewMode) => void;
  onReset: () => void;
  onClose: () => void;
}

const BG_OPTIONS: {
  id: BackgroundStyle;
  label: string;
  desc: string;
  swatchStyle: string;
}[] = [
  {
    id: 'void',
    label: 'Void',
    desc: 'Deep space & dust',
    swatchStyle: 'radial-gradient(circle at 50% 50%, #24242b 0%, #030305 78%)',
  },
  {
    id: 'nebula',
    label: 'Nebula',
    desc: 'Silver cosmic haze',
    swatchStyle:
      'radial-gradient(circle at 28% 35%, #2a3346 0%, #0b0e17 52%, #04050a 100%)',
  },
  {
    id: 'obsidian',
    label: 'Obsidian',
    desc: 'Pure matte black',
    swatchStyle: '#000000',
  },
  {
    id: 'grid',
    label: 'Astro Grid',
    desc: 'Polar observatory',
    swatchStyle:
      'radial-gradient(circle at 50% 50%, transparent 28%, rgba(255,255,255,0.22) 29%, transparent 31%, transparent 56%, rgba(255,255,255,0.16) 57%, transparent 59%), #06080d',
  },
];

interface ToggleRowProps {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function ToggleRow({ label, checked, onChange }: ToggleRowProps) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between py-1.5 text-left"
    >
      <span className="text-xs text-white/80">{label}</span>
      <span
        className={`flex h-5 w-9 items-center rounded-full border p-0.5 transition ${
          checked
            ? 'border-white bg-white'
            : 'border-white/20 bg-white/[0.04]'
        }`}
      >
        <span
          className={`h-3.5 w-3.5 rounded-full transition-transform ${
            checked ? 'translate-x-4 bg-black' : 'translate-x-0 bg-white/55'
          }`}
        />
      </span>
    </button>
  );
}

interface SliderRowProps {
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

function SliderRow({
  label,
  valueLabel,
  value,
  min,
  max,
  step,
  onChange,
}: SliderRowProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs text-white/80">{label}</span>
        <span className="font-mono-code text-[11px] text-white/50">
          {valueLabel}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="galaxian-slider w-full cursor-pointer"
      />
    </div>
  );
}

export function SettingsPanel({
  open,
  settings,
  viewMode,
  onUpdate,
  onViewModeChange,
  onReset,
  onClose,
}: SettingsPanelProps) {
  if (!open) return null;

  return (
    <aside
      aria-label="Galaxy settings"
      className="fixed top-[68px] right-3 z-40 flex max-h-[calc(100%-5.25rem)] w-[calc(100%-1.5rem)] max-w-[320px] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#060609]/92 shadow-2xl backdrop-blur-xl sm:right-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <p className="font-mono-code text-[10px] tracking-[0.2em] text-white/40 uppercase">
            Preferences
          </p>
          <h2 className="text-sm font-medium text-white">Settings</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Close settings (Esc)"
          className="flex h-8 w-8 items-center justify-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {/* Background Style */}
        <section className="space-y-2.5">
          <span className="font-mono-code text-[10px] tracking-[0.18em] text-white/40 uppercase">
            Background Style
          </span>
          <div className="grid grid-cols-2 gap-2">
            {BG_OPTIONS.map((opt) => {
              const active = settings.backgroundStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdate({ backgroundStyle: opt.id })}
                  className={`flex flex-col gap-2 rounded-xl border p-2.5 text-left transition ${
                    active
                      ? 'border-white bg-white/[0.08]'
                      : 'border-white/12 bg-white/[0.02] hover:border-white/30'
                  }`}
                >
                  <span
                    className="h-9 w-full rounded-lg border border-white/15"
                    style={{ background: opt.swatchStyle }}
                  />
                  <div>
                    <div className="text-xs font-medium text-white">
                      {opt.label}
                    </div>
                    <div className="text-[10px] text-white/40">{opt.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Stars & Space */}
        <section className="space-y-3 border-t border-white/10 pt-4">
          <span className="font-mono-code text-[10px] tracking-[0.18em] text-white/40 uppercase">
            Space & Atmosphere
          </span>
          <SliderRow
            label="Background Stars"
            valueLabel={settings.starCount.toLocaleString()}
            value={settings.starCount}
            min={0}
            max={5000}
            step={100}
            onChange={(starCount) => onUpdate({ starCount })}
          />
          <ToggleRow
            label="Galactic Dust Band"
            checked={settings.showDustBand}
            onChange={(showDustBand) => onUpdate({ showDustBand })}
          />
          <ToggleRow
            label="Orbital Rings"
            checked={settings.showOrbitRings}
            onChange={(showOrbitRings) => onUpdate({ showOrbitRings })}
          />
          <ToggleRow
            label="Orbital Trails"
            checked={settings.showOrbitTrails}
            onChange={(showOrbitTrails) => onUpdate({ showOrbitTrails })}
          />
          {settings.showOrbitTrails && (
            <SliderRow
              label="Trail Length"
              valueLabel={`${Math.round(settings.trailLength * 100)}%`}
              value={settings.trailLength}
              min={0.2}
              max={2.0}
              step={0.1}
              onChange={(trailLength) => onUpdate({ trailLength })}
            />
          )}
        </section>

        {/* Graph Dynamics */}
        <section className="space-y-3 border-t border-white/10 pt-4">
          <span className="font-mono-code text-[10px] tracking-[0.18em] text-white/40 uppercase">
            Graph Dynamics
          </span>
          <div className="flex items-center justify-between">
            <span className="text-xs text-white/80">Layout Mode</span>
            <div className="flex rounded-full border border-white/12 bg-white/[0.03] p-0.5">
              {(['solar', 'spiral'] as GraphViewMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onViewModeChange(mode)}
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium capitalize transition ${
                    viewMode === mode
                      ? 'bg-white text-black'
                      : 'text-white/55 hover:text-white'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
          <SliderRow
            label="Orbit Speed"
            valueLabel={`${settings.orbitSpeed.toFixed(1)}×`}
            value={settings.orbitSpeed}
            min={0.1}
            max={3.0}
            step={0.1}
            onChange={(orbitSpeed) => onUpdate({ orbitSpeed })}
          />
          <SliderRow
            label="Connection Lines"
            valueLabel={`${Math.round(settings.edgeOpacity * 100)}%`}
            value={settings.edgeOpacity}
            min={0}
            max={1.8}
            step={0.05}
            onChange={(edgeOpacity) => onUpdate({ edgeOpacity })}
          />
          <SliderRow
            label="Link Curvature"
            valueLabel={`${Math.round(settings.linkCurvature * 100)}%`}
            value={settings.linkCurvature}
            min={0}
            max={1.8}
            step={0.05}
            onChange={(linkCurvature) => onUpdate({ linkCurvature })}
          />
          <ToggleRow
            label="Flowing Link Pulses"
            checked={settings.showLinkPulses}
            onChange={(showLinkPulses) => onUpdate({ showLinkPulses })}
          />
          <SliderRow
            label="Star Glow"
            valueLabel={`${Math.round(settings.glowIntensity * 100)}%`}
            value={settings.glowIntensity}
            min={0}
            max={1.8}
            step={0.05}
            onChange={(glowIntensity) => onUpdate({ glowIntensity })}
          />
        </section>
      </div>

      {/* Footer */}
      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={onReset}
          className="flex w-full items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] py-2 text-xs text-white/75 transition hover:border-white/40 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.7} />
          Reset defaults
        </button>
      </div>
    </aside>
  );
}
