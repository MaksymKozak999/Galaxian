import * as THREE from 'three';
import type { GraphData, GraphNode, GraphViewMode } from '../../types';

export interface AnchorMap {
  [id: string]: THREE.Vector3;
}

/**
 * Computes hub anchor coordinates for both layout modes.
 * - solar: primary star at origin, secondary stars on wide tiered orbital rings
 * - spiral: hubs spread along a 2-arm logarithmic spiral galaxy
 */
export function computeHubAnchors(graph: GraphData, mode: GraphViewMode): AnchorMap {
  const anchors: AnchorMap = {};
  const hubIds = graph.hubIds;

  if (hubIds.length === 0) return anchors;

  // Measure outer orbit radius for each hub so systems have breathing room
  const systemExtent = new Map<string, number>();
  for (const hid of hubIds) systemExtent.set(hid, 8);
  for (const node of graph.nodes) {
    if (node.hubId && node.orbitRadius > (systemExtent.get(node.hubId) ?? 0)) {
      systemExtent.set(node.hubId, node.orbitRadius);
    }
  }

  if (mode === 'solar') {
    const primaryId = hubIds[0];
    anchors[primaryId] = new THREE.Vector3(0, 0, 0);

    const primaryExtent = systemExtent.get(primaryId) ?? 18;
    const secondary = hubIds.slice(1);
    const count = secondary.length;

    secondary.forEach((hid, idx) => {
      const extent = systemExtent.get(hid) ?? 14;
      const angle = (idx / Math.max(1, count)) * Math.PI * 2 + 0.35;
      const ringRadius = Math.max(46, primaryExtent + extent + 18) + (idx % 2) * 14;
      const yOffset = Math.sin(angle * 2 + 0.4) * 9;
      anchors[hid] = new THREE.Vector3(
        Math.cos(angle) * ringRadius,
        yOffset,
        Math.sin(angle) * ringRadius,
      );
    });
  } else {
    // 2-arm logarithmic spiral galaxy
    const armCount = hubIds.length >= 4 ? 2 : 1;
    hubIds.forEach((hid, idx) => {
      if (idx === 0) {
        anchors[hid] = new THREE.Vector3(0, 0, 0);
        return;
      }
      const armIndex = idx % armCount;
      const step = Math.ceil(idx / armCount);
      const radius = 34 + step * 28;
      const armOffset = (armIndex * Math.PI * 2) / armCount;
      const twist = step * 1.15;
      const angle = armOffset + twist;
      const yOffset = (idx % 2 === 0 ? 1 : -1) * (4 + step * 1.8);
      anchors[hid] = new THREE.Vector3(
        Math.cos(angle) * radius,
        yOffset,
        Math.sin(angle) * radius,
      );
    });
  }

  return anchors;
}

/**
 * Evaluates a node's target 3D position at simulation time `t`.
 */
export function evaluateNodePosition(
  node: GraphNode,
  hubAnchors: AnchorMap,
  mode: GraphViewMode,
  t: number,
  out: THREE.Vector3,
): THREE.Vector3 {
  if (node.isHub || !node.hubId) {
    const anchor = hubAnchors[node.id];
    if (anchor) {
      out.copy(anchor);
      // Subtle breathing drift for stars
      out.y += Math.sin(t * 0.35 + node.orbitPhase) * 0.45;
    } else {
      out.set(0, 0, 0);
    }
    return out;
  }

  const hubAnchor = hubAnchors[node.hubId];
  if (!hubAnchor) {
    out.set(0, 0, 0);
    return out;
  }

  const speedFactor = mode === 'solar' ? 1.0 : 0.72;
  const r = mode === 'solar' ? node.orbitRadius : node.orbitRadius * 0.88 + 2.2;
  const angle = node.orbitPhase + t * node.orbitSpeed * speedFactor;

  const eccentricity = mode === 'spiral' ? 1.16 : 1.04;
  const inc = mode === 'solar' ? node.orbitInclination : node.orbitInclination * 1.35;

  const localX = Math.cos(angle) * r * eccentricity;
  const localZ = Math.sin(angle) * r;
  const localY = Math.sin(angle) * r * Math.sin(inc);

  out.set(hubAnchor.x + localX, hubAnchor.y + localY, hubAnchor.z + localZ);
  return out;
}

/**
 * Generates vertices for a thin orbital ring matching `evaluateNodePosition`.
 */
export function buildOrbitRingPoints(
  node: GraphNode,
  hubAnchor: THREE.Vector3,
  mode: GraphViewMode,
  segments = 96,
): Float32Array {
  const positions = new Float32Array(segments * 3);
  const r = mode === 'solar' ? node.orbitRadius : node.orbitRadius * 0.88 + 2.2;
  const eccentricity = mode === 'spiral' ? 1.16 : 1.04;
  const inc = mode === 'solar' ? node.orbitInclination : node.orbitInclination * 1.35;

  for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    positions[i * 3] = hubAnchor.x + Math.cos(angle) * r * eccentricity;
    positions[i * 3 + 1] = hubAnchor.y + Math.sin(angle) * r * Math.sin(inc);
    positions[i * 3 + 2] = hubAnchor.z + Math.sin(angle) * r;
  }
  return positions;
}
