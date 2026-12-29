import * as THREE from 'three';

export interface ProceduralTextures {
  starGlow: THREE.CanvasTexture;
  softDot: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(): ProceduralTextures {
  // Sharp radial glow sprite for hub stars and bright nodes
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 256;
  glowCanvas.height = 256;
  const gCtx = glowCanvas.getContext('2d')!;
  const gGrad = gCtx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  gGrad.addColorStop(0.12, 'rgba(255, 255, 255, 0.85)');
  gGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.28)');
  gGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.06)');
  gGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  gCtx.fillStyle = gGrad;
  gCtx.fillRect(0, 0, 256, 256);
  const starGlow = new THREE.CanvasTexture(glowCanvas);
  starGlow.needsUpdate = true;

  // Crisp small circular dot for background stars
  const dotCanvas = document.createElement('canvas');
  dotCanvas.width = 64;
  dotCanvas.height = 64;
  const dCtx = dotCanvas.getContext('2d')!;
  const dGrad = dCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
  dGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  dGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.72)');
  dGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  dCtx.fillStyle = dGrad;
  dCtx.fillRect(0, 0, 64, 64);
  const softDot = new THREE.CanvasTexture(dotCanvas);
  softDot.needsUpdate = true;

  return {
    starGlow,
    softDot,
    dispose: () => {
      starGlow.dispose();
      softDot.dispose();
    },
  };
}
