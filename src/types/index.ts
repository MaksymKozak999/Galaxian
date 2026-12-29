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
