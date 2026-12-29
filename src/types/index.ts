export interface Note {
  id: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export type GraphViewMode = 'solar' | 'spiral';

export type BackgroundStyle = 'void' | 'nebula' | 'obsidian' | 'grid';

export interface GalaxySettings {
  backgroundStyle: BackgroundStyle;
  starCount: number;
  showOrbitRings: boolean;
  showDustBand: boolean;
  showOrbitTrails: boolean;
  trailLength: number;
  showLinkPulses: boolean;
  linkCurvature: number;
  orbitSpeed: number;
  edgeOpacity: number;
  glowIntensity: number;
}

export const DEFAULT_SETTINGS: GalaxySettings = {
  backgroundStyle: 'void',
  starCount: 2000,
  showOrbitRings: true,
  showDustBand: true,
  showOrbitTrails: true,
  trailLength: 1.0,
  showLinkPulses: true,
  linkCurvature: 1.0,
  orbitSpeed: 1.0,
  edgeOpacity: 1.0,
  glowIntensity: 1.0,
};

export type SyncStatus =
  | 'local'
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error';

export interface GraphNode {
  id: string;
  title: string;
  isGhost: boolean;
  isHub: boolean;
  degree: number;
  contentLength: number;
  tags: string[];
  primaryTag: string | null;
  radius: number;
  luminance: number;
  hubId: string | null;
  orbitRadius: number;
  orbitSpeed: number;
  orbitPhase: number;
  orbitInclination: number;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  isGhost: boolean;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  hubIds: string[];
}
