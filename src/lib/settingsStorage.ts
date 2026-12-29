import { DEFAULT_SETTINGS, type BackgroundStyle, type GalaxySettings } from '../types';

const SETTINGS_KEY = 'galaxian:settings';
const VALID_BG: BackgroundStyle[] = ['void', 'nebula', 'obsidian', 'grid'];

export function loadSettings(): GalaxySettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GalaxySettings>;
    return {
      backgroundStyle: VALID_BG.includes(parsed.backgroundStyle as BackgroundStyle)
        ? (parsed.backgroundStyle as BackgroundStyle)
        : DEFAULT_SETTINGS.backgroundStyle,
      starCount:
        typeof parsed.starCount === 'number'
          ? Math.min(5000, Math.max(0, Math.round(parsed.starCount)))
          : DEFAULT_SETTINGS.starCount,
      showOrbitRings:
        typeof parsed.showOrbitRings === 'boolean'
          ? parsed.showOrbitRings
          : DEFAULT_SETTINGS.showOrbitRings,
      showDustBand:
        typeof parsed.showDustBand === 'boolean'
          ? parsed.showDustBand
          : DEFAULT_SETTINGS.showDustBand,
      showOrbitTrails:
        typeof parsed.showOrbitTrails === 'boolean'
          ? parsed.showOrbitTrails
          : DEFAULT_SETTINGS.showOrbitTrails,
      trailLength:
        typeof parsed.trailLength === 'number'
          ? Math.min(2.0, Math.max(0.2, parsed.trailLength))
          : DEFAULT_SETTINGS.trailLength,
      showLinkPulses:
        typeof parsed.showLinkPulses === 'boolean'
          ? parsed.showLinkPulses
          : DEFAULT_SETTINGS.showLinkPulses,
      linkCurvature:
        typeof parsed.linkCurvature === 'number'
          ? Math.min(1.8, Math.max(0, parsed.linkCurvature))
          : DEFAULT_SETTINGS.linkCurvature,
      orbitSpeed:
        typeof parsed.orbitSpeed === 'number'
          ? Math.min(3, Math.max(0.1, parsed.orbitSpeed))
          : DEFAULT_SETTINGS.orbitSpeed,
      edgeOpacity:
        typeof parsed.edgeOpacity === 'number'
          ? Math.min(1.8, Math.max(0, parsed.edgeOpacity))
          : DEFAULT_SETTINGS.edgeOpacity,
      glowIntensity:
        typeof parsed.glowIntensity === 'number'
          ? Math.min(1.8, Math.max(0, parsed.glowIntensity))
          : DEFAULT_SETTINGS.glowIntensity,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GalaxySettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage restrictions
  }
}
