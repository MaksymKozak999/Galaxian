import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  BackgroundStyle,
  GalaxySettings,
  GraphData,
  GraphNode,
  GraphViewMode,
} from '../../types';
import {
  buildOrbitRingPoints,
  computeHubAnchors,
  evaluateNodePosition,
} from './layout';
import { createProceduralTextures } from './textures';

export interface HoveredNodeInfo {
  node: GraphNode;
  x: number;
  y: number;
}

interface GalaxyCanvasProps {
  graph: GraphData;
  viewMode: GraphViewMode;
  selectedNodeId: string | null;
  matchedNodeIds: Set<string> | null;
  settings: GalaxySettings;
  paused: boolean;
  resetSignal: number;
  onSelectNode: (nodeId: string | null) => void;
  onHoverNode: (info: HoveredNodeInfo | null) => void;
}

interface NodeVisual {
  node: GraphNode;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  bodyMesh: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  glowSprite?: THREE.Sprite;
  glowMat?: THREE.SpriteMaterial;
  starRing?: THREE.LineLoop;
  orbitRing?: THREE.LineLoop;
  orbitMat?: THREE.LineBasicMaterial;
  trailLine?: THREE.Line;
  trailPosAttr?: THREE.BufferAttribute;
  trailColAttr?: THREE.BufferAttribute;
  trailMat?: THREE.LineBasicMaterial;
  currentPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  baseGlowScale: number;
}

const CURVE_SEGMENTS = 16;
const PULSES_PER_EDGE = 2;
const TRAIL_SEGMENTS = 28;

interface CameraTween {
  active: boolean;
  progress: number;
  duration: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
}

const DEFAULT_CAMERA_SOLAR = new THREE.Vector3(0, 72, 138);
const DEFAULT_CAMERA_SPIRAL = new THREE.Vector3(0, 96, 128);
const MAX_STARS = 5000;

interface BackgroundConfig {
  bg: string;
  fog: string;
  fogDensity: number;
  starSize: number;
  starOpacity: number;
}

const BG_CONFIGS: Record<BackgroundStyle, BackgroundConfig> = {
  void: {
    bg: '#030305',
    fog: '#030305',
    fogDensity: 0.0022,
    starSize: 1.85,
    starOpacity: 0.78,
  },
  nebula: {
    bg: '#06070c',
    fog: '#070912',
    fogDensity: 0.0018,
    starSize: 2.0,
    starOpacity: 0.85,
  },
  obsidian: {
    bg: '#000000',
    fog: '#000000',
    fogDensity: 0.0012,
    starSize: 1.45,
    starOpacity: 0.68,
  },
  grid: {
    bg: '#05070b',
    fog: '#05070b',
    fogDensity: 0.0021,
    starSize: 1.55,
    starOpacity: 0.52,
  },
};

interface EnvironmentLayers {
  starsGroup: THREE.Group;
  starGeo: THREE.BufferGeometry;
  starMat: THREE.PointsMaterial;
  dustPoints: THREE.Points;
  nebulaGroup: THREE.Group;
  astroGridGroup: THREE.Group;
  nebulaTex: THREE.CanvasTexture;
}

function createNebulaCloudTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 256, 8, 256, 256, 256);
  grad.addColorStop(0, 'rgba(185, 200, 232, 0.36)');
  grad.addColorStop(0.32, 'rgba(120, 138, 178, 0.16)');
  grad.addColorStop(0.68, 'rgba(65, 76, 108, 0.05)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createAstroGrid(): THREE.Group {
  const group = new THREE.Group();
  const y = -28;

  // Concentric polar rings
  const ringRadii = [30, 60, 95, 135, 180, 235];
  const segments = 128;
  for (let rIdx = 0; rIdx < ringRadii.length; rIdx++) {
    const r = ringRadii[rIdx];
    const pts = new Float32Array(segments * 3);
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts[i * 3] = Math.cos(a) * r;
      pts[i * 3 + 1] = y;
      pts[i * 3 + 2] = Math.sin(a) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: '#cfd8eb',
      transparent: true,
      opacity: rIdx % 2 === 0 ? 0.14 : 0.075,
      depthWrite: false,
    });
    group.add(new THREE.LineLoop(geo, mat));
  }

  // Radial azimuth spokes (12 sectors)
  const spokeCount = 12;
  const spokePts = new Float32Array(spokeCount * 6);
  for (let i = 0; i < spokeCount; i++) {
    const a = (i / spokeCount) * Math.PI * 2;
    const base = i * 6;
    spokePts[base] = Math.cos(a) * 16;
    spokePts[base + 1] = y;
    spokePts[base + 2] = Math.sin(a) * 16;
    spokePts[base + 3] = Math.cos(a) * 235;
    spokePts[base + 4] = y;
    spokePts[base + 5] = Math.sin(a) * 235;
  }
  const spokeGeo = new THREE.BufferGeometry();
  spokeGeo.setAttribute('position', new THREE.BufferAttribute(spokePts, 3));
  const spokeMat = new THREE.LineBasicMaterial({
    color: '#cfd8eb',
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
  });
  group.add(new THREE.LineSegments(spokeGeo, spokeMat));

  return group;
}

function createEnvironment(softDot: THREE.CanvasTexture): EnvironmentLayers {
  const starsGroup = new THREE.Group();

  // Pre-allocated 5000-star buffer for instant 60 FPS slider updates via setDrawRange
  const positions = new Float32Array(MAX_STARS * 3);
  const colors = new Float32Array(MAX_STARS * 3);

  for (let i = 0; i < MAX_STARS; i++) {
    const r = 230 + Math.random() * 560;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);

    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);

    const b = 0.24 + Math.pow(Math.random(), 2.2) * 0.74;
    colors[i * 3] = b;
    colors[i * 3 + 1] = b;
    colors[i * 3 + 2] = b;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const starMat = new THREE.PointsMaterial({
    size: 1.85,
    map: softDot,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  starsGroup.add(new THREE.Points(starGeo, starMat));

  // Subtle galactic dust spiral band for spatial depth
  const dustCount = 950;
  const dustPos = new Float32Array(dustCount * 3);
  const dustCol = new Float32Array(dustCount * 3);

  for (let i = 0; i < dustCount; i++) {
    const arm = i % 2;
    const dist = 16 + Math.pow(Math.random(), 0.85) * 185;
    const angle = arm * Math.PI + dist * 0.036 + (Math.random() - 0.5) * 0.85;
    const spreadY = (Math.random() - 0.5) * (10 + dist * 0.06);

    dustPos[i * 3] = Math.cos(angle) * dist;
    dustPos[i * 3 + 1] = spreadY;
    dustPos[i * 3 + 2] = Math.sin(angle) * dist;

    const b = 0.1 + Math.random() * 0.28;
    dustCol[i * 3] = b;
    dustCol[i * 3 + 1] = b;
    dustCol[i * 3 + 2] = b;
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));

  const dustMat = new THREE.PointsMaterial({
    size: 1.35,
    map: softDot,
    vertexColors: true,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const dustPoints = new THREE.Points(dustGeo, dustMat);
  starsGroup.add(dustPoints);

  // Subtle silver nebula cloud sprites (used in `nebula` style)
  const nebulaTex = createNebulaCloudTexture();
  const nebulaGroup = new THREE.Group();
  const clouds = [
    { pos: [-160, 40, -210], scale: 360, op: 0.42, tint: '#a4b4d8' },
    { pos: [190, -50, -180], scale: 320, op: 0.34, tint: '#c5cfe6' },
    { pos: [-40, 120, 220], scale: 340, op: 0.28, tint: '#8d9cb8' },
    { pos: [110, -90, 190], scale: 290, op: 0.26, tint: '#b5bfd6' },
    { pos: [0, 0, -260], scale: 420, op: 0.22, tint: '#7f8ca8' },
  ];
  for (const c of clouds) {
    const mat = new THREE.SpriteMaterial({
      map: nebulaTex,
      color: c.tint,
      transparent: true,
      opacity: c.op,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(c.pos[0], c.pos[1], c.pos[2]);
    sprite.scale.setScalar(c.scale);
    nebulaGroup.add(sprite);
  }
  nebulaGroup.visible = false;

  // Polar observatory coordinate grid (used in `grid` style)
  const astroGridGroup = createAstroGrid();
  astroGridGroup.visible = false;

  return {
    starsGroup,
    starGeo,
    starMat,
    dustPoints,
    nebulaGroup,
    astroGridGroup,
    nebulaTex,
  };
}

export function GalaxyCanvas({
  graph,
  viewMode,
  selectedNodeId,
  matchedNodeIds,
  settings,
  paused,
  resetSignal,
  onSelectNode,
  onHoverNode,
}: GalaxyCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Refs so animation loop reads live props without recreating the WebGL renderer
  const viewModeRef = useRef(viewMode);
  const selectedIdRef = useRef(selectedNodeId);
  const matchedIdsRef = useRef(matchedNodeIds);
  const settingsRef = useRef(settings);
  const pausedRef = useRef(paused);
  const onSelectRef = useRef(onSelectNode);
  const onHoverRef = useRef(onHoverNode);

  viewModeRef.current = viewMode;
  selectedIdRef.current = selectedNodeId;
  matchedIdsRef.current = matchedNodeIds;
  settingsRef.current = settings;
  pausedRef.current = paused;
  onSelectRef.current = onSelectNode;
  onHoverRef.current = onHoverNode;

  // Imperative handles shared between React effects and the Three.js scene
  const sceneApiRef = useRef<{
    rebuildGraph: (data: GraphData) => void;
    updateLayoutMode: (mode: GraphViewMode) => void;
    applySettings: (next: GalaxySettings) => void;
    focusNode: (nodeId: string | null) => void;
    resetView: () => void;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#030305');
    scene.fog = new THREE.FogExp2('#030305', 0.0022);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 1600);
    camera.position.copy(
      viewModeRef.current === 'solar' ? DEFAULT_CAMERA_SOLAR : DEFAULT_CAMERA_SPIRAL,
    );

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 12;
    controls.maxDistance = 420;
    controls.panSpeed = 0.85;
    controls.rotateSpeed = 0.7;

    // Subtle monochrome lighting so planets show crisp 3D shading
    const ambient = new THREE.AmbientLight('#ffffff', 0.42);
    scene.add(ambient);

    const coreLight = new THREE.PointLight('#ffffff', 2.4, 340, 1.2);
    coreLight.position.set(0, 18, 0);
    scene.add(coreLight);

    const rimLight = new THREE.DirectionalLight('#ffffff', 0.85);
    rimLight.position.set(-80, 90, 100);
    scene.add(rimLight);

    const textures = createProceduralTextures();
    const env = createEnvironment(textures.softDot);
    scene.add(env.starsGroup);
    scene.add(env.nebulaGroup);
    scene.add(env.astroGridGroup);

    // Dynamic groups
    const nodesGroup = new THREE.Group();
    const orbitsGroup = new THREE.Group();
    const trailsGroup = new THREE.Group();
    scene.add(orbitsGroup);
    scene.add(trailsGroup);
    scene.add(nodesGroup);

    // Batched edge LineSegments (Quadratic Bezier curves) & flowing pulse Points
    let edgeLines: THREE.LineSegments | null = null;
    let edgePosAttr: THREE.BufferAttribute | null = null;
    let edgeColAttr: THREE.BufferAttribute | null = null;
    let pulsePoints: THREE.Points | null = null;
    let pulsePosAttr: THREE.BufferAttribute | null = null;
    let pulseColAttr: THREE.BufferAttribute | null = null;

    const applySettings = (next: GalaxySettings) => {
      const cfg = BG_CONFIGS[next.backgroundStyle];
      scene.background = new THREE.Color(cfg.bg);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set(cfg.fog);
        scene.fog.density = cfg.fogDensity;
      }

      env.starGeo.setDrawRange(0, Math.min(MAX_STARS, Math.max(0, next.starCount)));
      env.starMat.size = cfg.starSize;
      env.starMat.opacity = cfg.starOpacity;

      env.dustPoints.visible =
        next.showDustBand && next.backgroundStyle !== 'obsidian';
      env.nebulaGroup.visible = next.backgroundStyle === 'nebula';
      env.astroGridGroup.visible = next.backgroundStyle === 'grid';
      orbitsGroup.visible = next.showOrbitRings;
      trailsGroup.visible = next.showOrbitTrails;
      if (pulsePoints) {
        pulsePoints.visible = next.showLinkPulses;
      }
    };

    applySettings(settingsRef.current);

    // Selection reticle ring
    const reticlePts: number[] = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      reticlePts.push(Math.cos(a), 0, Math.sin(a));
    }
    const reticleGeo = new THREE.BufferGeometry();
    reticleGeo.setAttribute('position', new THREE.Float32BufferAttribute(reticlePts, 3));
    const reticleMat = new THREE.LineBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
    });
    const reticle = new THREE.LineLoop(reticleGeo, reticleMat);
    reticle.visible = false;
    scene.add(reticle);

    // Shared sphere geometries for crisp performance
    const sphereGeo = new THREE.SphereGeometry(1, 24, 24);
    const ghostGeo = new THREE.IcosahedronGeometry(1, 1);

    let currentGraph: GraphData = { nodes: [], edges: [], hubIds: [] };
    let hubAnchors = computeHubAnchors(currentGraph, viewModeRef.current);
    const visuals = new Map<string, NodeVisual>();
    const hitMeshes: THREE.Mesh[] = [];
    const adjacency = new Map<string, Set<string>>();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-10, -10);
    let pointerActive = false;
    let hoveredId: string | null = null;
    let pointerDownPos = { x: 0, y: 0 };

    const tempVec = new THREE.Vector3();
    const trailVec = new THREE.Vector3();
    const curveMid = new THREE.Vector3();
    const curveCtrl = new THREE.Vector3();
    const curveDir = new THREE.Vector3();
    const projVec = new THREE.Vector3();

    const tween: CameraTween = {
      active: false,
      progress: 0,
      duration: 0.95,
      startPos: new THREE.Vector3(),
      endPos: new THREE.Vector3(),
      startTarget: new THREE.Vector3(),
      endTarget: new THREE.Vector3(),
    };

    const startTween = (endPos: THREE.Vector3, endTarget: THREE.Vector3, duration = 0.95) => {
      tween.active = true;
      tween.progress = 0;
      tween.duration = duration;
      tween.startPos.copy(camera.position);
      tween.endPos.copy(endPos);
      tween.startTarget.copy(controls.target);
      tween.endTarget.copy(endTarget);
    };

    // Cancel camera fly-to when user takes manual control
    const cancelTween = () => {
      tween.active = false;
    };
    controls.addEventListener('start', cancelTween);

    const clearDynamicScene = () => {
      for (const v of visuals.values()) {
        v.bodyMat.dispose();
        v.glowMat?.dispose();
        if (v.starRing) {
          v.starRing.geometry.dispose();
          (v.starRing.material as THREE.Material).dispose();
        }
        if (v.orbitRing) {
          v.orbitRing.geometry.dispose();
          v.orbitMat?.dispose();
        }
        if (v.trailLine) {
          v.trailLine.geometry.dispose();
          v.trailMat?.dispose();
        }
      }
      visuals.clear();
      hitMeshes.length = 0;
      nodesGroup.clear();
      orbitsGroup.clear();
      trailsGroup.clear();

      if (edgeLines) {
        scene.remove(edgeLines);
        edgeLines.geometry.dispose();
        (edgeLines.material as THREE.Material).dispose();
        edgeLines = null;
        edgePosAttr = null;
        edgeColAttr = null;
      }

      if (pulsePoints) {
        scene.remove(pulsePoints);
        pulsePoints.geometry.dispose();
        (pulsePoints.material as THREE.Material).dispose();
        pulsePoints = null;
        pulsePosAttr = null;
        pulseColAttr = null;
      }
    };

    const rebuildOrbits = (mode: GraphViewMode) => {
      orbitsGroup.clear();
      for (const v of visuals.values()) {
        if (v.orbitRing) {
          v.orbitRing.geometry.dispose();
          v.orbitMat?.dispose();
          v.orbitRing = undefined;
          v.orbitMat = undefined;
        }
        if (v.node.isHub || !v.node.hubId) continue;
        const anchor = hubAnchors[v.node.hubId];
        if (!anchor) continue;

        const pts = buildOrbitRingPoints(v.node, anchor, mode, 96);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
        const mat = new THREE.LineBasicMaterial({
          color: '#ffffff',
          transparent: true,
          opacity: v.node.isGhost
            ? 0.045
            : mode === 'solar'
              ? 0.12
              : 0.065,
          depthWrite: false,
        });
        const ring = new THREE.LineLoop(geo, mat);
        v.orbitRing = ring;
        v.orbitMat = mat;
        orbitsGroup.add(ring);
      }
    };

    let simTime = 0;

    const rebuildGraph = (data: GraphData) => {
      // Preserve live positions so typing inside the editor never jars the galaxy
      const prevPositions = new Map<string, THREE.Vector3>();
      for (const [id, v] of visuals.entries()) {
        prevPositions.set(id, v.currentPos.clone());
      }

      clearDynamicScene();
      currentGraph = data;
      hubAnchors = computeHubAnchors(data, viewModeRef.current);

      adjacency.clear();
      for (const node of data.nodes) adjacency.set(node.id, new Set());
      for (const edge of data.edges) {
        adjacency.get(edge.source)?.add(edge.target);
        adjacency.get(edge.target)?.add(edge.source);
      }

      for (const node of data.nodes) {
        const group = new THREE.Group();
        const computedPos = evaluateNodePosition(
          node,
          hubAnchors,
          viewModeRef.current,
          simTime,
          new THREE.Vector3(),
        );
        const initialPos = prevPositions.get(node.id) ?? computedPos;
        group.position.copy(initialPos);

        let bodyMat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
        let bodyMesh: THREE.Mesh;
        let glowSprite: THREE.Sprite | undefined;
        let glowMat: THREE.SpriteMaterial | undefined;
        let starRing: THREE.LineLoop | undefined;
        let baseGlowScale = node.radius * 4.5;

        if (node.isGhost) {
          bodyMat = new THREE.MeshBasicMaterial({
            color: '#ffffff',
            wireframe: true,
            transparent: true,
            opacity: 0.34,
          });
          bodyMesh = new THREE.Mesh(ghostGeo, bodyMat);
          bodyMesh.scale.setScalar(node.radius * 1.15);
          group.add(bodyMesh);
        } else if (node.isHub) {
          bodyMat = new THREE.MeshBasicMaterial({
            color: '#ffffff',
          });
          bodyMesh = new THREE.Mesh(sphereGeo, bodyMat);
          bodyMesh.scale.setScalar(node.radius);
          group.add(bodyMesh);

          // Bright radial star corona
          baseGlowScale = node.radius * 6.4;
          glowMat = new THREE.SpriteMaterial({
            map: textures.starGlow,
            color: '#ffffff',
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          glowSprite = new THREE.Sprite(glowMat);
          glowSprite.scale.setScalar(baseGlowScale);
          group.add(glowSprite);

          // Subtle tilted equatorial halo ring around star
          const ringSegs = 64;
          const ringPts = new Float32Array(ringSegs * 3);
          const rr = node.radius * 1.95;
          for (let i = 0; i < ringSegs; i++) {
            const a = (i / ringSegs) * Math.PI * 2;
            ringPts[i * 3] = Math.cos(a) * rr;
            ringPts[i * 3 + 1] = Math.sin(a) * rr * 0.18;
            ringPts[i * 3 + 2] = Math.sin(a) * rr;
          }
          const ringGeo = new THREE.BufferGeometry();
          ringGeo.setAttribute('position', new THREE.BufferAttribute(ringPts, 3));
          const ringMat = new THREE.LineBasicMaterial({
            color: '#ffffff',
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
          });
          starRing = new THREE.LineLoop(ringGeo, ringMat);
          group.add(starRing);
        } else {
          const lumHex = Math.round(node.luminance * 255);
          const color = new THREE.Color(`rgb(${lumHex},${lumHex},${lumHex})`);
          bodyMat = new THREE.MeshStandardMaterial({
            color,
            roughness: 0.48,
            metalness: 0.18,
            emissive: color,
            emissiveIntensity: 0.34,
          });
          bodyMesh = new THREE.Mesh(sphereGeo, bodyMat);
          bodyMesh.scale.setScalar(node.radius);
          group.add(bodyMesh);

          baseGlowScale = node.radius * 4.2;
          glowMat = new THREE.SpriteMaterial({
            map: textures.starGlow,
            color: '#ffffff',
            transparent: true,
            opacity: 0.26 + node.luminance * 0.22,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          glowSprite = new THREE.Sprite(glowMat);
          glowSprite.scale.setScalar(baseGlowScale);
          group.add(glowSprite);
        }

        // Invisible larger hit sphere for effortless mouse picking
        const hitMesh = new THREE.Mesh(
          sphereGeo,
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        hitMesh.scale.setScalar(Math.max(node.radius * 2.1, 2.0));
        hitMesh.userData.nodeId = node.id;
        group.add(hitMesh);
        hitMeshes.push(hitMesh);

        nodesGroup.add(group);

        // Create fading orbital trail for non-hub planets (including ghost moons)
        let trailLine: THREE.Line | undefined;
        let trailPosAttr: THREE.BufferAttribute | undefined;
        let trailColAttr: THREE.BufferAttribute | undefined;
        let trailMat: THREE.LineBasicMaterial | undefined;

        if (!node.isHub && node.hubId) {
          const tPos = new Float32Array((TRAIL_SEGMENTS + 1) * 3);
          const tCol = new Float32Array((TRAIL_SEGMENTS + 1) * 3);
          const tGeo = new THREE.BufferGeometry();
          trailPosAttr = new THREE.BufferAttribute(tPos, 3);
          trailColAttr = new THREE.BufferAttribute(tCol, 3);
          tGeo.setAttribute('position', trailPosAttr);
          tGeo.setAttribute('color', trailColAttr);

          trailMat = new THREE.LineBasicMaterial({
            vertexColors: true,
            transparent: true,
            opacity: node.isGhost ? 0.5 : 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          trailLine = new THREE.Line(tGeo, trailMat);
          trailsGroup.add(trailLine);
        }

        visuals.set(node.id, {
          node,
          group,
          hitMesh,
          bodyMesh,
          bodyMat,
          glowSprite,
          glowMat,
          starRing,
          trailLine,
          trailPosAttr,
          trailColAttr,
          trailMat,
          currentPos: initialPos.clone(),
          targetPos: initialPos.clone(),
          baseGlowScale,
        });
      }

      rebuildOrbits(viewModeRef.current);

      // Build batched Quadratic Bezier curve segments for all edges
      const edgeCount = data.edges.length;
      const vertsPerEdge = CURVE_SEGMENTS * 2;
      const ePos = new Float32Array(Math.max(edgeCount, 1) * vertsPerEdge * 3);
      const eCol = new Float32Array(Math.max(edgeCount, 1) * vertsPerEdge * 3);
      const eGeo = new THREE.BufferGeometry();
      edgePosAttr = new THREE.BufferAttribute(ePos, 3);
      edgeColAttr = new THREE.BufferAttribute(eCol, 3);
      eGeo.setAttribute('position', edgePosAttr);
      eGeo.setAttribute('color', edgeColAttr);
      eGeo.setDrawRange(0, edgeCount * vertsPerEdge);

      const eMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      edgeLines = new THREE.LineSegments(eGeo, eMat);
      scene.add(edgeLines);

      // Build batched flowing pulse dots traveling along each Bezier edge
      const totalPulses = Math.max(edgeCount, 1) * PULSES_PER_EDGE;
      const pPos = new Float32Array(totalPulses * 3);
      const pCol = new Float32Array(totalPulses * 3);
      const pGeo = new THREE.BufferGeometry();
      pulsePosAttr = new THREE.BufferAttribute(pPos, 3);
      pulseColAttr = new THREE.BufferAttribute(pCol, 3);
      pGeo.setAttribute('position', pulsePosAttr);
      pGeo.setAttribute('color', pulseColAttr);
      pGeo.setDrawRange(0, edgeCount * PULSES_PER_EDGE);

      const pMat = new THREE.PointsMaterial({
        size: 1.55,
        map: textures.softDot,
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      });

      pulsePoints = new THREE.Points(pGeo, pMat);
      pulsePoints.visible = settingsRef.current.showLinkPulses;
      scene.add(pulsePoints);
    };

    const updateLayoutMode = (mode: GraphViewMode) => {
      hubAnchors = computeHubAnchors(currentGraph, mode);
      rebuildOrbits(mode);
      if (!selectedIdRef.current) {
        const dest = mode === 'solar' ? DEFAULT_CAMERA_SOLAR : DEFAULT_CAMERA_SPIRAL;
        startTween(dest, new THREE.Vector3(0, 0, 0), 1.05);
      }
    };

    const focusNode = (nodeId: string | null) => {
      if (!nodeId) return;
      const visual = visuals.get(nodeId);
      if (!visual) return;

      const target = visual.currentPos.clone();
      const offsetDir = camera.position.clone().sub(controls.target);
      if (offsetDir.lengthSq() < 1) offsetDir.set(0.4, 0.5, 1);
      offsetDir.normalize();

      const focusDist = visual.node.isHub ? 24 : 18;
      const endPos = target.clone().addScaledVector(offsetDir, focusDist);
      startTween(endPos, target, 0.85);
    };

    const resetView = () => {
      const dest =
        viewModeRef.current === 'solar' ? DEFAULT_CAMERA_SOLAR : DEFAULT_CAMERA_SPIRAL;
      startTween(dest, new THREE.Vector3(0, 0, 0), 0.95);
    };

    sceneApiRef.current = {
      rebuildGraph,
      updateLayoutMode,
      applySettings,
      focusNode,
      resetView,
    };

    rebuildGraph(graph);

    // Pointer listeners
    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointerActive = true;
    };

    const onPointerLeave = () => {
      pointerActive = false;
      hoveredId = null;
      onHoverRef.current(null);
      renderer.domElement.style.cursor = 'grab';
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      renderer.domElement.style.cursor = 'grabbing';
    };

    const onPointerUp = (e: PointerEvent) => {
      renderer.domElement.style.cursor = hoveredId ? 'pointer' : 'grab';
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 5) return; // Ignore drags

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);

      if (hits.length > 0) {
        const nodeId = hits[0].object.userData.nodeId as string;
        onSelectRef.current(nodeId);
        focusNode(nodeId);
      } else {
        onSelectRef.current(null);
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = entry.contentRect.width;
      const h = entry.contentRect.height;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop
    let animId = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (!pausedRef.current) {
        simTime += dt * settingsRef.current.orbitSpeed;
        env.starsGroup.rotation.y += dt * 0.008;
        env.nebulaGroup.rotation.y += dt * 0.003;
      }

      // Raycast hover
      if (pointerActive && hitMeshes.length > 0) {
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(hitMeshes, false);
        const nextHover = hits.length > 0 ? (hits[0].object.userData.nodeId as string) : null;
        hoveredId = nextHover;
        renderer.domElement.style.cursor = nextHover ? 'pointer' : 'grab';

        if (nextHover) {
          const v = visuals.get(nextHover);
          if (v) {
            projVec.copy(v.currentPos).project(camera);
            const rect = renderer.domElement.getBoundingClientRect();
            const sx = (projVec.x * 0.5 + 0.5) * rect.width;
            const sy = (-projVec.y * 0.5 + 0.5) * rect.height;
            onHoverRef.current({ node: v.node, x: sx, y: sy });
          }
        } else {
          onHoverRef.current(null);
        }
      }

      const activeFocusId = hoveredId ?? selectedIdRef.current;
      const activeNeighbors = activeFocusId ? adjacency.get(activeFocusId) : null;
      const filterSet = matchedIdsRef.current;
      const hasFilter = Boolean(filterSet);

      // Update nodes smoothly
      const lerpAlpha = 1 - Math.exp(-dt * 4.5);
      for (const v of visuals.values()) {
        evaluateNodePosition(v.node, hubAnchors, viewModeRef.current, simTime, tempVec);
        v.targetPos.copy(tempVec);
        v.currentPos.lerp(v.targetPos, lerpAlpha);
        v.group.position.copy(v.currentPos);

        if (v.starRing) {
          v.starRing.rotation.y += dt * 0.35;
        }
        if (v.node.isGhost) {
          v.bodyMesh.rotation.y += dt * 0.45;
          v.bodyMesh.rotation.x += dt * 0.2;
        }

        const isFocused = activeFocusId === v.node.id;
        const isNeighbor = Boolean(activeNeighbors?.has(v.node.id));
        const hasFocus = Boolean(activeFocusId);
        const matchesFilter = !hasFilter || Boolean(filterSet?.has(v.node.id));

        let brightness = 1;
        if (hasFocus) {
          brightness = isFocused ? 1.0 : isNeighbor ? 0.92 : 0.22;
        }
        if (hasFilter && !matchesFilter) {
          brightness = Math.min(brightness, 0.14);
        }

        const dimmed = hasFocus || hasFilter;
        const glowMul = settingsRef.current.glowIntensity;

        if (v.node.isGhost) {
          v.bodyMat.opacity = dimmed ? 0.08 + brightness * 0.42 : 0.32;
        } else if (v.node.isHub && v.glowSprite && v.glowMat) {
          const pulse = 1 + Math.sin(simTime * 1.4 + v.node.orbitPhase) * 0.06;
          v.glowSprite.scale.setScalar(v.baseGlowScale * pulse * (isFocused ? 1.24 : 1));
          v.glowMat.opacity = Math.min(
            1,
            (dimmed ? 0.1 + brightness * 0.8 : 0.85) * glowMul,
          );
        } else if (v.glowSprite && v.glowMat) {
          v.glowSprite.scale.setScalar(v.baseGlowScale * (isFocused ? 1.38 : 1));
          v.glowMat.opacity = Math.min(
            1,
            (dimmed
              ? 0.04 + brightness * 0.56
              : 0.24 + v.node.luminance * 0.22) * glowMul,
          );
          if (v.bodyMat instanceof THREE.MeshStandardMaterial) {
            v.bodyMat.emissiveIntensity = dimmed
              ? 0.05 + brightness * 0.52
              : 0.34;
          }
        }

        if (v.orbitMat) {
          const baseOp = v.node.isGhost
            ? 0.045
            : viewModeRef.current === 'solar'
              ? 0.12
              : 0.065;
          if (hasFocus && (isFocused || activeFocusId === v.node.hubId)) {
            v.orbitMat.opacity = 0.3;
          } else {
            v.orbitMat.opacity = dimmed ? baseOp * 0.35 : baseOp;
          }
        }

        // Update fading orbital trail behind moving planets
        if (
          settingsRef.current.showOrbitTrails &&
          v.trailPosAttr &&
          v.trailColAttr &&
          !v.node.isHub &&
          v.node.hubId
        ) {
          const tPos = v.trailPosAttr.array as Float32Array;
          const tCol = v.trailColAttr.array as Float32Array;
          const mode = viewModeRef.current;
          const speedFactor = mode === 'solar' ? 1.0 : 0.72;
          const angularVel = v.node.orbitSpeed * speedFactor;
          const arcSpan =
            Math.min(1.8, Math.max(0.28, angularVel * 1.65)) *
            settingsRef.current.trailLength;
          const dTime = angularVel > 0 ? arcSpan / angularVel : 0;

          // Keep trail anchored smoothly to the planet's live interpolated position
          const offsetX = v.currentPos.x - v.targetPos.x;
          const offsetY = v.currentPos.y - v.targetPos.y;
          const offsetZ = v.currentPos.z - v.targetPos.z;

          let headIntensity = v.node.isGhost ? 0.24 : 0.52;
          if (hasFocus) {
            if (isFocused || isNeighbor || activeFocusId === v.node.hubId) {
              headIntensity = v.node.isGhost ? 0.36 : 0.78;
            } else {
              headIntensity = 0.09;
            }
          } else if (hasFilter && !matchesFilter) {
            headIntensity = 0.08;
          }
          headIntensity = Math.min(1, headIntensity * Math.max(0.4, glowMul));

          for (let s = 0; s <= TRAIL_SEGMENTS; s++) {
            const frac = s / TRAIL_SEGMENTS;
            evaluateNodePosition(
              v.node,
              hubAnchors,
              mode,
              simTime - frac * dTime,
              trailVec,
            );
            const idx = s * 3;
            tPos[idx] = trailVec.x + offsetX;
            tPos[idx + 1] = trailVec.y + offsetY;
            tPos[idx + 2] = trailVec.z + offsetZ;

            const fade = Math.pow(1 - frac, 2.2) * headIntensity;
            tCol[idx] = fade;
            tCol[idx + 1] = fade;
            tCol[idx + 2] = fade;
          }
          v.trailPosAttr.needsUpdate = true;
          v.trailColAttr.needsUpdate = true;
        }
      }

      // Update batched curved Quadratic Bezier filaments & flowing pulse dots
      if (edgePosAttr && edgeColAttr) {
        const posArr = edgePosAttr.array as Float32Array;
        const colArr = edgeColAttr.array as Float32Array;
        const pPosArr = pulsePosAttr ? (pulsePosAttr.array as Float32Array) : null;
        const pColArr = pulseColAttr ? (pulseColAttr.array as Float32Array) : null;
        const curvature = settingsRef.current.linkCurvature;
        const edgeMul = settingsRef.current.edgeOpacity;
        const glowMul = Math.max(0.35, settingsRef.current.glowIntensity);

        for (let i = 0; i < currentGraph.edges.length; i++) {
          const edge = currentGraph.edges[i];
          const a = visuals.get(edge.source);
          const b = visuals.get(edge.target);
          if (!a || !b) continue;

          // Compute arched control point perpendicular to the link
          curveMid.addVectors(a.currentPos, b.currentPos).multiplyScalar(0.5);
          curveDir.subVectors(b.currentPos, a.currentPos);
          const dist = curveDir.length();
          const archSign = i % 2 === 0 ? 1 : -1;
          const archAmount = Math.min(dist * 0.16, 15) * curvature;

          let perpX = -curveDir.z;
          let perpY = dist * 0.52 * archSign;
          let perpZ = curveDir.x;
          const perpLen = Math.hypot(perpX, perpY, perpZ) || 1;
          perpX /= perpLen;
          perpY /= perpLen;
          perpZ /= perpLen;

          curveCtrl.set(
            curveMid.x + perpX * archAmount * archSign,
            curveMid.y + perpY * archAmount,
            curveMid.z + perpZ * archAmount * archSign,
          );

          const isHighlighted = Boolean(
            activeFocusId &&
              (edge.source === activeFocusId || edge.target === activeFocusId),
          );

          let baseC = edge.isGhost ? 0.11 : 0.2;
          if (activeFocusId) {
            baseC = isHighlighted ? (edge.isGhost ? 0.5 : 0.85) : 0.04;
          }
          baseC = Math.min(1, baseC * edgeMul);

          const edgeBaseVert = i * CURVE_SEGMENTS * 6;
          const flowSpeed = isHighlighted ? 0.55 : 0.22;
          const wavePhase = (simTime * flowSpeed + i * 0.37) % 1;

          // Sample CURVE_SEGMENTS quadratic Bezier segments
          let prevX = a.currentPos.x;
          let prevY = a.currentPos.y;
          let prevZ = a.currentPos.z;
          let prevC = baseC;

          for (let s = 1; s <= CURVE_SEGMENTS; s++) {
            const u = s / CURVE_SEGMENTS;
            const inv = 1 - u;
            const x =
              inv * inv * a.currentPos.x +
              2 * inv * u * curveCtrl.x +
              u * u * b.currentPos.x;
            const y =
              inv * inv * a.currentPos.y +
              2 * inv * u * curveCtrl.y +
              u * u * b.currentPos.y;
            const z =
              inv * inv * a.currentPos.z +
              2 * inv * u * curveCtrl.z +
              u * u * b.currentPos.z;

            // Subtle traveling energy sheen along highlighted filaments
            let c = baseC;
            if (isHighlighted && settingsRef.current.showLinkPulses) {
              const d = Math.abs(u - wavePhase);
              const wrapped = Math.min(d, 1 - d);
              const sheen = Math.exp(-(wrapped * wrapped) * 32) * 0.42;
              c = Math.min(1, baseC + sheen);
            }

            const vOff = edgeBaseVert + (s - 1) * 6;
            posArr[vOff] = prevX;
            posArr[vOff + 1] = prevY;
            posArr[vOff + 2] = prevZ;
            posArr[vOff + 3] = x;
            posArr[vOff + 4] = y;
            posArr[vOff + 5] = z;

            colArr[vOff] = prevC;
            colArr[vOff + 1] = prevC;
            colArr[vOff + 2] = prevC;
            colArr[vOff + 3] = c;
            colArr[vOff + 4] = c;
            colArr[vOff + 5] = c;

            prevX = x;
            prevY = y;
            prevZ = z;
            prevC = c;
          }

          // Update flowing pulse dots traveling from source -> target along the Bezier curve
          if (pPosArr && pColArr && settingsRef.current.showLinkPulses) {
            const pSpeed = isHighlighted ? 0.52 : 0.2;
            const pPeak = isHighlighted
              ? edge.isGhost
                ? 0.65
                : 1.0
              : activeFocusId
                ? 0.06
                : edge.isGhost
                  ? 0.22
                  : 0.36;

            for (let p = 0; p < PULSES_PER_EDGE; p++) {
              const u = (simTime * pSpeed + i * 0.27 + p / PULSES_PER_EDGE) % 1;
              const inv = 1 - u;
              const px =
                inv * inv * a.currentPos.x +
                2 * inv * u * curveCtrl.x +
                u * u * b.currentPos.x;
              const py =
                inv * inv * a.currentPos.y +
                2 * inv * u * curveCtrl.y +
                u * u * b.currentPos.y;
              const pz =
                inv * inv * a.currentPos.z +
                2 * inv * u * curveCtrl.z +
                u * u * b.currentPos.z;

              const envFade = Math.sin(u * Math.PI);
              const intensity = Math.min(1, pPeak * envFade * glowMul);

              const pIdx = (i * PULSES_PER_EDGE + p) * 3;
              pPosArr[pIdx] = px;
              pPosArr[pIdx + 1] = py;
              pPosArr[pIdx + 2] = pz;
              pColArr[pIdx] = intensity;
              pColArr[pIdx + 1] = intensity;
              pColArr[pIdx + 2] = intensity;
            }
          }
        }

        edgePosAttr.needsUpdate = true;
        edgeColAttr.needsUpdate = true;
        if (pulsePosAttr && pulseColAttr && settingsRef.current.showLinkPulses) {
          pulsePosAttr.needsUpdate = true;
          pulseColAttr.needsUpdate = true;
        }
      }

      // Update selection reticle
      const selectedVisual = selectedIdRef.current
        ? visuals.get(selectedIdRef.current)
        : null;
      if (selectedVisual) {
        reticle.visible = true;
        reticle.position.copy(selectedVisual.currentPos);
        reticle.scale.setScalar(selectedVisual.node.radius * 1.9 + 0.6);
        reticle.rotation.y += dt * 0.9;
        reticle.rotation.x = Math.sin(simTime * 0.6) * 0.22;
      } else {
        reticle.visible = false;
      }

      // Smooth cubic ease-out camera fly-to
      if (tween.active) {
        tween.progress = Math.min(1, tween.progress + dt / tween.duration);
        const ease = 1 - Math.pow(1 - tween.progress, 3);
        camera.position.lerpVectors(tween.startPos, tween.endPos, ease);
        controls.target.lerpVectors(tween.startTarget, tween.endTarget, ease);
        if (tween.progress >= 1) tween.active = false;
      }

      controls.update();
      renderer.render(scene, camera);
    };

    animId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelTween);
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);

      clearDynamicScene();
      sphereGeo.dispose();
      ghostGeo.dispose();
      reticleGeo.dispose();
      reticleMat.dispose();
      env.starGeo.dispose();
      env.starMat.dispose();
      env.dustPoints.geometry.dispose();
      (env.dustPoints.material as THREE.Material).dispose();
      env.nebulaTex.dispose();
      env.nebulaGroup.traverse((obj) => {
        if (obj instanceof THREE.Sprite) {
          obj.material.dispose();
        }
      });
      env.astroGridGroup.traverse((obj) => {
        if (obj instanceof THREE.Line || obj instanceof THREE.LineSegments || obj instanceof THREE.LineLoop) {
          obj.geometry.dispose();
          (obj.material as THREE.Material).dispose();
        }
      });
      textures.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
    // Scene initializes once; subsequent updates flow through sceneApiRef
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneApiRef.current?.rebuildGraph(graph);
  }, [graph]);

  useEffect(() => {
    sceneApiRef.current?.updateLayoutMode(viewMode);
  }, [viewMode]);

  useEffect(() => {
    sceneApiRef.current?.applySettings(settings);
  }, [settings]);

  useEffect(() => {
    if (selectedNodeId) {
      sceneApiRef.current?.focusNode(selectedNodeId);
    }
  }, [selectedNodeId]);

  useEffect(() => {
    if (resetSignal > 0) {
      sceneApiRef.current?.resetView();
    }
  }, [resetSignal]);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 h-full w-full select-none"
      aria-label="3D Knowledge Galaxy"
    />
  );
}
