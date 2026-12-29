import type { GraphData, GraphEdge, GraphNode, Note } from '../types';
import { extractTags, extractWikilinks, normalizeTitle } from './parser';

const TAG_LUMINANCE_MAP: Record<string, number> = {
  core: 1.0,
  systems: 0.94,
  physics: 0.88,
  astronomy: 0.92,
  pkm: 0.86,
  writing: 0.8,
  design: 0.9,
  focus: 0.84,
  philosophy: 0.82,
};

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function getTagLuminance(tag: string | null): number {
  if (!tag) return 0.72;
  if (TAG_LUMINANCE_MAP[tag] !== undefined) {
    return TAG_LUMINANCE_MAP[tag];
  }
  return 0.68 + hashString(tag) * 0.28;
}

export function buildGraphData(notes: Note[]): GraphData {
  const activeNotes = notes.filter((n) => !n.deletedAt);
  const titleToNote = new Map<string, Note>();
  const idToNote = new Map<string, Note>();

  for (const note of activeNotes) {
    titleToNote.set(normalizeTitle(note.title), note);
    idToNote.set(note.id, note);
  }

  // Collect edges and ghost nodes
  const edgeMap = new Map<string, GraphEdge>();
  const ghostTitles = new Map<string, string>(); // normalized -> display title
  const adjacency = new Map<string, Set<string>>();

  const ensureAdj = (id: string) => {
    let set = adjacency.get(id);
    if (!set) {
      set = new Set();
      adjacency.set(id, set);
    }
    return set;
  };

  for (const note of activeNotes) {
    ensureAdj(note.id);
    const links = extractWikilinks(note.content);

    for (const link of links) {
      const normalized = normalizeTitle(link.target);
      const targetNote = titleToNote.get(normalized);

      let targetId: string;
      let isGhost = false;

      if (targetNote) {
        targetId = targetNote.id;
      } else {
        targetId = `ghost:${normalized}`;
        isGhost = true;
        if (!ghostTitles.has(normalized)) {
          ghostTitles.set(normalized, link.target);
        }
      }

      if (targetId === note.id) continue;

      const pairKey =
        note.id < targetId ? `${note.id}::${targetId}` : `${targetId}::${note.id}`;

      if (!edgeMap.has(pairKey)) {
        edgeMap.set(pairKey, {
          source: note.id,
          target: targetId,
          isGhost,
        });
      }

      ensureAdj(note.id).add(targetId);
      ensureAdj(targetId).add(note.id);
    }
  }

  const edges = Array.from(edgeMap.values());

  // Build preliminary node list
  const rawNodes: GraphNode[] = [];

  for (const note of activeNotes) {
    const degree = adjacency.get(note.id)?.size ?? 0;
    const inlineTags = extractTags(note.content);
    const mergedTags = Array.from(
      new Set([...note.tags.map((t) => t.toLowerCase()), ...inlineTags]),
    );
    const primaryTag = mergedTags[0] ?? null;
    const contentLength = note.content.length;

    const radius = Math.min(
      3.1,
      Math.max(0.75, 0.72 + Math.pow(degree, 0.65) * 0.48 + Math.min(contentLength / 1800, 0.55)),
    );

    rawNodes.push({
      id: note.id,
      title: note.title,
      isGhost: false,
      isHub: false,
      degree,
      contentLength,
      tags: mergedTags,
      primaryTag,
      radius,
      luminance: getTagLuminance(primaryTag),
      hubId: null,
      orbitRadius: 0,
      orbitSpeed: 0,
      orbitPhase: hashString(note.id) * Math.PI * 2,
      orbitInclination: (hashString(`${note.id}:inc`) - 0.5) * 0.36,
      anchorX: 0,
      anchorY: 0,
      anchorZ: 0,
    });
  }

  for (const [normalized, displayTitle] of ghostTitles.entries()) {
    const id = `ghost:${normalized}`;
    const degree = adjacency.get(id)?.size ?? 0;
    rawNodes.push({
      id,
      title: displayTitle,
      isGhost: true,
      isHub: false,
      degree,
      contentLength: 0,
      tags: [],
      primaryTag: null,
      radius: 0.42,
      luminance: 0.36,
      hubId: null,
      orbitRadius: 0,
      orbitSpeed: 0,
      orbitPhase: hashString(id) * Math.PI * 2,
      orbitInclination: (hashString(`${id}:inc`) - 0.5) * 0.45,
      anchorX: 0,
      anchorY: 0,
      anchorZ: 0,
    });
  }

  const nodeMap = new Map(rawNodes.map((n) => [n.id, n]));

  // Select hubs (solar system centers): top connected real notes
  const realNodes = rawNodes
    .filter((n) => !n.isGhost)
    .sort((a, b) => b.degree - a.degree || b.contentLength - a.contentLength);

  const hubIds: string[] = [];
  const targetHubCount = Math.min(
    Math.max(1, Math.round(Math.sqrt(Math.max(1, realNodes.length)) * 1.15)),
    Math.min(7, realNodes.length),
  );

  for (const candidate of realNodes) {
    if (hubIds.length >= targetHubCount) break;
    // Prefer spreading hubs across different neighborhoods after the primary core star
    const neighbors = adjacency.get(candidate.id) ?? new Set<string>();
    const adjacentHubs = hubIds.filter((hid) => neighbors.has(hid)).length;
    if (hubIds.length === 0 || candidate.degree >= 3 || adjacentHubs === 0) {
      if (hubIds.length === 0 || adjacentHubs <= 1 || candidate.degree >= 5) {
        hubIds.push(candidate.id);
        candidate.isHub = true;
        candidate.radius = Math.max(candidate.radius * 1.28, 1.9);
        candidate.luminance = 1.0;
      }
    }
  }

  // Fallback if fewer hubs picked than desired
  if (hubIds.length === 0 && realNodes.length > 0) {
    realNodes[0].isHub = true;
    hubIds.push(realNodes[0].id);
  }

  const hubSet = new Set(hubIds);

  // Assign each non-hub node to the strongest connected hub (or nearest hub via 2-hop / fallback)
  const satellitesByHub = new Map<string, GraphNode[]>();
  for (const hid of hubIds) satellitesByHub.set(hid, []);

  for (const node of rawNodes) {
    if (hubSet.has(node.id)) continue;

    const neighbors = adjacency.get(node.id) ?? new Set<string>();
    let chosenHub: string | null = null;
    let bestScore = -1;

    for (const hid of hubIds) {
      if (neighbors.has(hid)) {
        const hubDegree = nodeMap.get(hid)?.degree ?? 0;
        // Prefer slightly less crowded systems when tied to keep orbits balanced
        const loadPenalty = (satellitesByHub.get(hid)?.length ?? 0) * 0.35;
        const score = 10 + hubDegree * 0.2 - loadPenalty;
        if (score > bestScore) {
          bestScore = score;
          chosenHub = hid;
        }
      }
    }

    // 2-hop fallback
    if (!chosenHub) {
      const twoHopScores = new Map<string, number>();
      for (const nid of neighbors) {
        const secondNeighbors = adjacency.get(nid) ?? new Set<string>();
        for (const hid of hubIds) {
          if (secondNeighbors.has(hid)) {
            twoHopScores.set(hid, (twoHopScores.get(hid) ?? 0) + 1);
          }
        }
      }
      for (const [hid, count] of twoHopScores.entries()) {
        if (count > bestScore) {
          bestScore = count;
          chosenHub = hid;
        }
      }
    }

    // Final fallback: primary hub (outer belt)
    if (!chosenHub && hubIds.length > 0) {
      chosenHub = hubIds[Math.floor(hashString(node.id) * hubIds.length)];
    }

    if (chosenHub) {
      node.hubId = chosenHub;
      satellitesByHub.get(chosenHub)?.push(node);
    }
  }

  // Assign deterministic orbital tracks for each satellite inside its solar system
  for (const [hid, satellites] of satellitesByHub.entries()) {
    const hub = nodeMap.get(hid);
    const baseRadius = (hub?.radius ?? 2) + 4.8;

    satellites.sort((a, b) => {
      if (a.isGhost !== b.isGhost) return a.isGhost ? 1 : -1;
      return b.degree - a.degree || a.title.localeCompare(b.title);
    });

    satellites.forEach((sat, index) => {
      const spacing = sat.isGhost ? 3.4 : 2.95;
      sat.orbitRadius = baseRadius + index * spacing;
      // Kepler-inspired angular speed: inner planets orbit faster
      sat.orbitSpeed = (0.34 / Math.sqrt(sat.orbitRadius * 0.22)) * (sat.isGhost ? 0.8 : 1);
      sat.orbitPhase = (index * 2.39996 + hashString(sat.id) * 0.9) % (Math.PI * 2);
    });
  }

  return {
    nodes: rawNodes,
    edges,
    hubIds,
  };
}
