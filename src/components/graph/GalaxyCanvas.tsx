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
  currentPos: THREE.Vector3;
  targetPos: THREE.Vector3;
  baseGlowScale: number;
}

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
    scene.add(orbitsGroup);
    scene.add(nodesGroup);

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

    // Batched edge LineSegments
    let edgeLines: THREE.LineSegments | null = null;
    let edgePosAttr: THREE.BufferAttribute | null = null;
    let edgeColAttr: THREE.BufferAttribute | null = null;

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
      }
      visuals.clear();
      hitMeshes.length = 0;
      nodesGroup.clear();
      orbitsGroup.clear();

      if (edgeLines) {
        scene.remove(edgeLines);
        edgeLines.geometry.dispose();
        (edgeLines.material as THREE.Material).dispose();
        edgeLines = null;
        edgePosAttr = null;
        edgeColAttr = null;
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
        visuals.set(node.id, {
          node,
          group,
          hitMesh,
          bodyMesh,
          bodyMat,
          glowSprite,
          glowMat,
          starRing,
          currentPos: initialPos.clone(),
          targetPos: initialPos.clone(),
          baseGlowScale,
        });
      }

      rebuildOrbits(viewModeRef.current);

      // Build batched edge segments
      const edgeCount = data.edges.length;
      const ePos = new Float32Array(Math.max(edgeCount, 1) * 6);
      const eCol = new Float32Array(Math.max(edgeCount, 1) * 6);
      const eGeo = new THREE.BufferGeometry();
      edgePosAttr = new THREE.BufferAttribute(ePos, 3);
      edgeColAttr = new THREE.BufferAttribute(eCol, 3);
      eGeo.setAttribute('position', edgePosAttr);
      eGeo.setAttribute('color', edgeColAttr);
      eGeo.setDrawRange(0, edgeCount * 2);

      const eMat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      edgeLines = new THREE.LineSegments(eGeo, eMat);
      scene.add(edgeLines);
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
      }

      // Update batched energy filaments
      if (edgePosAttr && edgeColAttr) {
        const posArr = edgePosAttr.array as Float32Array;
        const colArr = edgeColAttr.array as Float32Array;

        for (let i = 0; i < currentGraph.edges.length; i++) {
          const edge = currentGraph.edges[i];
          const a = visuals.get(edge.source);
          const b = visuals.get(edge.target);
          if (!a || !b) continue;

          const base = i * 6;
          posArr[base] = a.currentPos.x;
          posArr[base + 1] = a.currentPos.y;
          posArr[base + 2] = a.currentPos.z;
          posArr[base + 3] = b.currentPos.x;
          posArr[base + 4] = b.currentPos.y;
          posArr[base + 5] = b.currentPos.z;

          const isHighlighted =
            activeFocusId &&
            (edge.source === activeFocusId || edge.target === activeFocusId);

          let c = edge.isGhost ? 0.11 : 0.2;
          if (activeFocusId) {
            c = isHighlighted ? (edge.isGhost ? 0.55 : 0.92) : 0.045;
          }
          c = Math.min(1, c * settingsRef.current.edgeOpacity);

          colArr[base] = c;
          colArr[base + 1] = c;
          colArr[base + 2] = c;
          colArr[base + 3] = c;
          colArr[base + 4] = c;
          colArr[base + 5] = c;
        }

        edgePosAttr.needsUpdate = true;
        edgeColAttr.needsUpdate = true;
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
