import * as THREE from 'three';
import {
  CarBodyStyle,
  DecalStyle,
  RimStyle,
  SpoilerStyle,
} from '../../types/game';

export interface CarModelRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  steeringWheel: THREE.Group;
  wheelSteerGroups: [THREE.Group, THREE.Group];
  wheelSpinGroups: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  wheelMountGroups: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  brakeLightMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  reverseLightMat: THREE.MeshStandardMaterial;
  leftSignalMat: THREE.MeshStandardMaterial;
  rightSignalMat: THREE.MeshStandardMaterial;
  headlightBeamGroup: THREE.Group;
  nitroFlames: [THREE.Mesh, THREE.Mesh];
  lightbarMats?: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  setLights?: (opts: {
    headlights: boolean;
    braking: boolean;
    reversing: boolean;
    leftSignal: boolean;
    rightSignal: boolean;
  }) => void;
  setDamageLevel?: (hpRatio: number, destroyed: boolean) => void;
  dispose: () => void;
}

export interface CarModelBuildOptions {
  primaryColor: string;
  accentColor: string;
  caliperColor: string;
  bodyStyle?: CarBodyStyle;
  rimStyle?: RimStyle;
  rimColor?: string;
  decal?: DecalStyle;
  spoiler?: SpoilerStyle;
  plateText?: string;
  isPolice?: boolean;
  maxAnisotropy: number;
  isSoftwareGl?: boolean;
  lightweight?: boolean;
}

function createMetallicFlakeBump(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  let seed = 9001;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < d.length; i += 4) {
    const v = 120 + Math.round((rand() - 0.5) * 32);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

function createCarbonWeaveTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 64;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  cCtx.fillStyle = '#B8BDC7';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const twill = ((x + y) / 4) % 2 === 0;
      cCtx.fillStyle = twill ? 'rgba(255,255,255,0.22)' : 'rgba(20,24,30,0.45)';
      cCtx.fillRect(x, y, 4, 4);
      bCtx.fillStyle = twill ? '#A4A4A4' : '#5C5C5C';
      bCtx.fillRect(x, y, 4, 4);
    }
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(10, 10);
  map.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(bCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(10, 10);
  bump.anisotropy = maxAnisotropy;
  return { map, bump };
}

function createGrilleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#07090D';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#2B3340';
  ctx.lineWidth = 2;
  const step = 12;
  for (let y = -step; y < size + step; y += step) {
    for (let x = -step; x < size + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, y + step * 0.5);
      ctx.lineTo(x + step * 0.5, y);
      ctx.lineTo(x + step, y + step * 0.5);
      ctx.lineTo(x + step * 0.5, y + step);
      ctx.closePath();
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1.5);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createTireTreadTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#191C22';
  ctx.fillRect(0, 0, 128, 256);

  const bCanvas = document.createElement('canvas');
  bCanvas.width = 128;
  bCanvas.height = 256;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#A0A0A0';
  bCtx.fillRect(0, 0, 128, 256);

  ctx.fillStyle = '#0C0E12';
  bCtx.fillStyle = '#383838';
  for (let y = 0; y < 256; y += 16) {
    ctx.fillRect(14, y, 38, 6);
    ctx.fillRect(76, y + 8, 38, 6);
    ctx.fillRect(58, y, 12, 16);
    bCtx.fillRect(14, y, 38, 6);
    bCtx.fillRect(76, y + 8, 38, 6);
    bCtx.fillRect(58, y, 12, 16);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 3);
  map.anisotropy = maxAnisotropy;

  const bump = new THREE.CanvasTexture(bCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(1, 3);
  bump.anisotropy = maxAnisotropy;
  return { map, bump };
}

function createBrakeRotorTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9CA3AF';
  ctx.fillRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(64, 64, 16, 64, 64, 62);
  grad.addColorStop(0, '#374151');
  grad.addColorStop(0.35, '#9CA3AF');
  grad.addColorStop(0.7, '#CBD5E1');
  grad.addColorStop(1, '#6B7280');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(64, 64, 62, 0, Math.PI * 2);
  ctx.fill();

  // Cross-drilled rotor cooling holes
  ctx.fillStyle = '#1F2937';
  for (let a = 0; a < 14; a++) {
    const ang = (a / 14) * Math.PI * 2;
    for (const r of [34, 46, 54]) {
      ctx.beginPath();
      ctx.arc(64 + Math.cos(ang + r * 0.02) * r, 64 + Math.sin(ang + r * 0.02) * r, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGaugeClusterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#070B12';
  ctx.fillRect(0, 0, 256, 64);

  // Twin glowing tachometer/speedo rings
  for (const cx of [74, 182]) {
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, 36, 22, Math.PI * 0.8, Math.PI * 2.2);
    ctx.stroke();
    ctx.strokeStyle = '#FF3B30';
    ctx.beginPath();
    ctx.arc(cx, 36, 22, Math.PI * 1.9, Math.PI * 2.25);
    ctx.stroke();
  }
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 18px "Chakra Petch", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('3', 128, 38);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlateTexture(plateText: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 256, 64);

  ctx.fillStyle = '#1E3A8A';
  ctx.fillRect(0, 0, 256, 12);
  ctx.fillStyle = '#FF3B30';
  ctx.fillRect(0, 0, 24, 64);

  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 32px "Chakra Petch", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((plateText || 'RV-01').toUpperCase().slice(0, 8), 140, 38);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createRoundelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#FF3B30';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 54px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('01', 64, 67);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 28, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.62, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface BodySpec {
  lowerShape: THREE.Shape;
  greenhouseShape: THREE.Shape;
  roofShape: THREE.Shape;
  bodyWidth: number;
  rideLift: number;
  wheelRadius: number;
  roofY: number;
  deckY: number;
  frontZ: number;
  rearZ: number;
  wheelbaseZ: number;
  hoodY: number;
  hoodZ: number;
}

function buildSculptedSpecs(bodyStyle: CarBodyStyle): BodySpec {
  const lowerShape = new THREE.Shape();
  const greenhouseShape = new THREE.Shape();
  const roofShape = new THREE.Shape();

  if (bodyStyle === 'motorcycle') {
    // Sleek Sportbike frame & tapered sport tank/tail cowl silhouette
    lowerShape.moveTo(-0.92, 0.34);
    lowerShape.quadraticCurveTo(-0.78, 0.74, -0.45, 0.90);
    lowerShape.quadraticCurveTo(-0.18, 0.96, 0.05, 0.80);
    lowerShape.lineTo(0.45, 0.84);
    lowerShape.lineTo(0.92, 0.98);
    lowerShape.lineTo(0.84, 0.72);
    lowerShape.lineTo(0.32, 0.56);
    lowerShape.lineTo(-0.56, 0.34);
    lowerShape.closePath();

    greenhouseShape.moveTo(-0.62, 0.86);
    greenhouseShape.lineTo(-0.36, 1.12);
    greenhouseShape.lineTo(-0.22, 0.98);
    greenhouseShape.lineTo(-0.46, 0.82);
    greenhouseShape.closePath();

    roofShape.moveTo(-0.38, 1.11);
    roofShape.lineTo(-0.32, 1.13);
    roofShape.lineTo(-0.28, 1.11);
    roofShape.closePath();

    return {
      lowerShape,
      greenhouseShape,
      roofShape,
      bodyWidth: 0.44,
      rideLift: 0,
      wheelRadius: 0.31,
      roofY: 1.12,
      deckY: 0.92,
      frontZ: -0.94,
      rearZ: 0.94,
      wheelbaseZ: 0.76,
      hoodY: 0.90,
      hoodZ: -0.52,
    };
  }

  if (bodyStyle === 'bus') {
    // City Metro Express Transit Coach silhouette
    lowerShape.moveTo(-3.55, 0.36);
    lowerShape.lineTo(-3.52, 1.24);
    lowerShape.lineTo(3.52, 1.24);
    lowerShape.lineTo(3.55, 0.38);
    lowerShape.closePath();

    greenhouseShape.moveTo(-3.50, 1.24);
    greenhouseShape.lineTo(-3.42, 2.52);
    greenhouseShape.lineTo(3.46, 2.52);
    greenhouseShape.lineTo(3.50, 1.24);
    greenhouseShape.closePath();

    roofShape.moveTo(-3.40, 2.52);
    roofShape.lineTo(3.44, 2.52);
    roofShape.lineTo(3.40, 2.66);
    roofShape.lineTo(-3.36, 2.66);
    roofShape.closePath();

    return {
      lowerShape,
      greenhouseShape,
      roofShape,
      bodyWidth: 2.18,
      rideLift: 0.14,
      wheelRadius: 0.44,
      roofY: 2.64,
      deckY: 1.26,
      frontZ: -3.55,
      rearZ: 3.55,
      wheelbaseZ: 2.16,
      hoodY: 1.22,
      hoodZ: -3.1,
    };
  }

  if (bodyStyle === 'truck') {
    // Cab-Over Commercial Delivery Truck silhouette
    lowerShape.moveTo(-2.78, 0.42);
    lowerShape.quadraticCurveTo(-2.78, 1.05, -2.64, 1.18);
    lowerShape.lineTo(2.74, 1.18);
    lowerShape.lineTo(2.76, 0.46);
    lowerShape.closePath();

    greenhouseShape.moveTo(-2.62, 1.18);
    greenhouseShape.lineTo(-2.34, 2.12);
    greenhouseShape.lineTo(-1.12, 2.12);
    greenhouseShape.lineTo(-1.02, 1.18);
    greenhouseShape.closePath();

    roofShape.moveTo(-2.32, 2.12);
    roofShape.lineTo(-1.14, 2.12);
    roofShape.lineTo(-1.16, 2.20);
    roofShape.lineTo(-2.28, 2.20);
    roofShape.closePath();

    return {
      lowerShape,
      greenhouseShape,
      roofShape,
      bodyWidth: 2.04,
      rideLift: 0.18,
      wheelRadius: 0.44,
      roofY: 2.20,
      deckY: 1.20,
      frontZ: -2.78,
      rearZ: 2.76,
      wheelbaseZ: 1.82,
      hoodY: 1.18,
      hoodZ: -2.2,
    };
  }

  if (bodyStyle === 'ambulance' || bodyStyle === 'firetruck') {
    const isFire = bodyStyle === 'firetruck';
    const lenHalf = isFire ? 3.25 : 2.68;
    lowerShape.moveTo(-lenHalf, 0.40);
    lowerShape.quadraticCurveTo(-lenHalf, 1.02, -lenHalf + 0.14, 1.18);
    lowerShape.lineTo(lenHalf, 1.18);
    lowerShape.lineTo(lenHalf, 0.44);
    lowerShape.closePath();

    greenhouseShape.moveTo(-lenHalf + 0.16, 1.18);
    greenhouseShape.lineTo(-lenHalf + 0.44, isFire ? 2.18 : 2.04);
    greenhouseShape.lineTo(-0.95, isFire ? 2.18 : 2.04);
    greenhouseShape.lineTo(-0.85, 1.18);
    greenhouseShape.closePath();

    roofShape.moveTo(-lenHalf + 0.46, isFire ? 2.18 : 2.04);
    roofShape.lineTo(-0.97, isFire ? 2.18 : 2.04);
    roofShape.lineTo(-0.99, isFire ? 2.26 : 2.12);
    roofShape.lineTo(-lenHalf + 0.50, isFire ? 2.26 : 2.12);
    roofShape.closePath();

    return {
      lowerShape,
      greenhouseShape,
      roofShape,
      bodyWidth: isFire ? 2.14 : 2.02,
      rideLift: 0.16,
      wheelRadius: 0.43,
      roofY: isFire ? 2.26 : 2.12,
      deckY: 1.20,
      frontZ: -lenHalf,
      rearZ: lenHalf,
      wheelbaseZ: isFire ? 2.06 : 1.76,
      hoodY: 1.16,
      hoodZ: -lenHalf + 0.52,
    };
  }

  if (bodyStyle === 'offroad' || bodyStyle === 'suv') {
    const isSuv = bodyStyle === 'suv';
    // Rugged modern Trophy / Executive SUV silhouette with flared hood & boxy cab
    lowerShape.moveTo(-2.16, 0.40);
    lowerShape.quadraticCurveTo(-2.18, 0.76, -2.04, 0.96);
    lowerShape.quadraticCurveTo(-1.55, 1.06, -1.04, 1.12);
    lowerShape.lineTo(1.94, 1.16);
    lowerShape.quadraticCurveTo(2.16, 1.10, 2.18, 0.86);
    lowerShape.lineTo(2.16, 0.44);
    lowerShape.closePath();

    greenhouseShape.moveTo(-1.02, 1.10);
    greenhouseShape.lineTo(-0.54, isSuv ? 1.66 : 1.58);
    greenhouseShape.lineTo(isSuv ? 1.72 : 1.52, isSuv ? 1.64 : 1.56);
    greenhouseShape.lineTo(isSuv ? 2.04 : 1.92, 1.12);
    greenhouseShape.closePath();

    roofShape.moveTo(-0.56, isSuv ? 1.64 : 1.55);
    roofShape.lineTo(isSuv ? 1.70 : 1.52, isSuv ? 1.62 : 1.54);
    roofShape.lineTo(isSuv ? 1.66 : 1.48, isSuv ? 1.71 : 1.61);
    roofShape.lineTo(-0.50, isSuv ? 1.71 : 1.62);
    roofShape.closePath();

    return {
      lowerShape,
      greenhouseShape,
      roofShape,
      bodyWidth: isSuv ? 1.90 : 1.84,
      rideLift: isSuv ? 0.12 : 0.14,
      wheelRadius: isSuv ? 0.40 : 0.42,
      roofY: isSuv ? 1.69 : 1.6,
      deckY: 1.16,
      frontZ: -2.18,
      rearZ: 2.18,
      wheelbaseZ: 1.40,
      hoodY: 1.04,
      hoodZ: -1.48,
    };
  }

  if (bodyStyle === 'super') {
    // Fluid mid-engine European hypercar wedge silhouette
    lowerShape.moveTo(-2.26, 0.22);
    lowerShape.quadraticCurveTo(-2.24, 0.48, -1.96, 0.56);
    lowerShape.quadraticCurveTo(-1.52, 0.66, -1.02, 0.72);
    lowerShape.lineTo(1.62, 0.80);
    lowerShape.quadraticCurveTo(2.16, 0.84, 2.24, 0.72);
    lowerShape.lineTo(2.26, 0.26);
    lowerShape.closePath();

    greenhouseShape.moveTo(-1.02, 0.70);
    greenhouseShape.quadraticCurveTo(-0.62, 1.05, -0.34, 1.09);
    greenhouseShape.lineTo(0.56, 1.08);
    greenhouseShape.quadraticCurveTo(1.22, 0.94, 1.72, 0.77);
    greenhouseShape.closePath();

    roofShape.moveTo(-0.40, 1.07);
    roofShape.quadraticCurveTo(0.1, 1.13, 0.62, 1.07);
    roofShape.lineTo(0.56, 1.11);
    roofShape.quadraticCurveTo(0.1, 1.16, -0.35, 1.10);
    roofShape.closePath();

    return {
      lowerShape,
      greenhouseShape,
      roofShape,
      bodyWidth: 1.84,
      rideLift: -0.04,
      wheelRadius: 0.35,
      roofY: 1.12,
      deckY: 0.83,
      frontZ: -2.26,
      rearZ: 2.24,
      wheelbaseZ: 1.38,
      hoodY: 0.64,
      hoodZ: -1.48,
    };
  }

  if (bodyStyle === 'street') {
    // Sculpted sport coupe / tuner fastback
    lowerShape.moveTo(-2.02, 0.26);
    lowerShape.quadraticCurveTo(-2.00, 0.56, -1.80, 0.66);
    lowerShape.quadraticCurveTo(-1.38, 0.78, -0.96, 0.84);
    lowerShape.lineTo(1.66, 0.88);
    lowerShape.quadraticCurveTo(1.96, 0.86, 2.00, 0.74);
    lowerShape.lineTo(2.02, 0.30);
    lowerShape.closePath();

    greenhouseShape.moveTo(-0.98, 0.82);
    greenhouseShape.quadraticCurveTo(-0.58, 1.22, -0.34, 1.26);
    greenhouseShape.lineTo(0.76, 1.24);
    greenhouseShape.quadraticCurveTo(1.36, 1.06, 1.76, 0.86);
    greenhouseShape.closePath();

    roofShape.moveTo(-0.38, 1.24);
    roofShape.quadraticCurveTo(0.18, 1.29, 0.78, 1.23);
    roofShape.lineTo(0.72, 1.27);
    roofShape.quadraticCurveTo(0.18, 1.32, -0.34, 1.27);
    roofShape.closePath();

    return {
      lowerShape,
      greenhouseShape,
      roofShape,
      bodyWidth: 1.68,
      rideLift: 0,
      wheelRadius: 0.34,
      roofY: 1.28,
      deckY: 0.90,
      frontZ: -2.00,
      rearZ: 2.02,
      wheelbaseZ: 1.24,
      hoodY: 0.77,
      hoodZ: -1.36,
    };
  }

  // Default 'sport' GT Coupe silhouette
  lowerShape.moveTo(-2.22, 0.28);
  lowerShape.quadraticCurveTo(-2.18, 0.56, -1.94, 0.66);
  lowerShape.quadraticCurveTo(-1.50, 0.78, -1.04, 0.85);
  lowerShape.lineTo(1.72, 0.89);
  lowerShape.quadraticCurveTo(2.14, 0.88, 2.20, 0.76);
  lowerShape.lineTo(2.22, 0.32);
  lowerShape.closePath();

  greenhouseShape.moveTo(-1.04, 0.83);
  greenhouseShape.quadraticCurveTo(-0.62, 1.22, -0.34, 1.26);
  greenhouseShape.lineTo(0.68, 1.24);
  greenhouseShape.quadraticCurveTo(1.36, 1.05, 1.84, 0.87);
  greenhouseShape.closePath();

  roofShape.moveTo(-0.38, 1.24);
  roofShape.quadraticCurveTo(0.16, 1.29, 0.72, 1.23);
  roofShape.lineTo(0.66, 1.27);
  roofShape.quadraticCurveTo(0.16, 1.32, -0.34, 1.27);
  roofShape.closePath();

  return {
    lowerShape,
    greenhouseShape,
    roofShape,
    bodyWidth: 1.74,
    rideLift: 0,
    wheelRadius: 0.35,
    roofY: 1.28,
    deckY: 0.90,
    frontZ: -2.22,
    rearZ: 2.22,
    wheelbaseZ: 1.36,
    hoodY: 0.78,
    hoodZ: -1.46,
  };
}

/**
 * Extrude and taper top edges inward so greenhouse/body have authentic automotive tumblehome!
 */
function createTaperedExtrude(
  shape: THREE.Shape,
  width: number,
  bevelThickness: number,
  bevelSize: number,
  bevelSegments: number,
  minYForTaper: number,
  maxYForTaper: number,
  topWidthRatio: number,
): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
  });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);

  // Taper width along X (post-rotation) smoothly from beltline up to roof
  const pos = geo.attributes.position;
  const span = Math.max(0.05, maxYForTaper - minYForTaper);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = THREE.MathUtils.clamp((y - minYForTaper) / span, 0, 1);
    const scaleX = THREE.MathUtils.lerp(1.0, topWidthRatio, t);
    pos.setX(i, x * scaleX);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved wheel-arch fender lip wrapping semi-circularly around top of wheel well
 */
function createCurvedWheelArchGeometry(archRadius: number, flareWidth: number): THREE.BufferGeometry {
  const outerR = archRadius + 0.085;
  const innerR = archRadius + 0.012;
  const arcShape = new THREE.Shape();
  const startAng = Math.PI * 0.05;
  const endAng = Math.PI * 0.95;
  arcShape.absarc(0, 0, outerR, startAng, endAng, false);
  arcShape.absarc(0, 0, innerR, endAng, startAng, true);
  arcShape.closePath();

  const geo = new THREE.ExtrudeGeometry(arcShape, {
    depth: flareWidth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.022,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -flareWidth / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted Lathe Tire Geometry with realistic rounded rubber shoulder & sidewall bulge
 */
function createRealisticTireGeometry(radius: number, width: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const rimR = radius * 0.64;
  const pts = [
    new THREE.Vector2(rimR, -hw * 0.92),
    new THREE.Vector2(radius * 0.78, -hw * 1.03),
    new THREE.Vector2(radius * 0.93, -hw * 1.0),
    new THREE.Vector2(radius, -hw * 0.8),
    new THREE.Vector2(radius, hw * 0.8),
    new THREE.Vector2(radius * 0.93, hw * 1.0),
    new THREE.Vector2(radius * 0.78, hw * 1.03),
    new THREE.Vector2(rimR, hw * 0.92),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createTaperedSpokeGeometry(length: number, baseW: number, tipW: number, depth: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-baseW * 0.5, 0.035);
  s.lineTo(-tipW * 0.5, length);
  s.lineTo(tipW * 0.5, length);
  s.lineTo(baseW * 0.5, 0.035);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createHeadlightBeamTexture(): THREE.CanvasTexture {
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 64;
  beamCanvas.height = 128;
  const bCtx = beamCanvas.getContext('2d')!;
  const bGrad = bCtx.createLinearGradient(0, 128, 0, 0);
  bGrad.addColorStop(0, 'rgba(240, 248, 255, 0.42)');
  bGrad.addColorStop(0.55, 'rgba(219, 234, 254, 0.14)');
  bGrad.addColorStop(1, 'rgba(219, 234, 254, 0)');
  bCtx.fillStyle = bGrad;
  bCtx.beginPath();
  bCtx.moveTo(22, 128);
  bCtx.lineTo(42, 128);
  bCtx.lineTo(64, 0);
  bCtx.lineTo(0, 0);
  bCtx.closePath();
  bCtx.fill();
  const beamTex = new THREE.CanvasTexture(beamCanvas);
  beamTex.colorSpace = THREE.SRGBColorSpace;
  return beamTex;
}

interface SharedCarTextures {
  flakeBump: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  carbonBump: THREE.CanvasTexture;
  grilleTex: THREE.CanvasTexture;
  tireMap: THREE.CanvasTexture;
  tireBump: THREE.CanvasTexture;
  rotorTex: THREE.CanvasTexture;
  gaugeTex: THREE.CanvasTexture;
  beamTex: THREE.CanvasTexture;
  roundelTex: THREE.CanvasTexture;
  shadowTex: THREE.CanvasTexture;
}

let cachedCarTextures: SharedCarTextures | null = null;
const cachedPlateTextures = new Map<string, THREE.CanvasTexture>();

function getSharedCarTextures(maxAnisotropy: number): SharedCarTextures {
  if (cachedCarTextures) return cachedCarTextures;
  const flakeBump = createMetallicFlakeBump(128);
  const carbon = createCarbonWeaveTexture(maxAnisotropy);
  const grilleTex = createGrilleTexture(maxAnisotropy);
  const tire = createTireTreadTexture(maxAnisotropy);
  const rotorTex = createBrakeRotorTexture();
  const gaugeTex = createGaugeClusterTexture();
  const beamTex = createHeadlightBeamTexture();
  const roundelTex = createRoundelTexture(maxAnisotropy);
  const shadowTex = createContactShadowTexture();
  cachedCarTextures = {
    flakeBump,
    carbonMap: carbon.map,
    carbonBump: carbon.bump,
    grilleTex,
    tireMap: tire.map,
    tireBump: tire.bump,
    rotorTex,
    gaugeTex,
    beamTex,
    roundelTex,
    shadowTex,
  };
  return cachedCarTextures;
}

function getCachedPlateTexture(plateText: string, maxAnisotropy: number): THREE.CanvasTexture {
  const key = (plateText || 'RV-01').toUpperCase().slice(0, 8);
  const existing = cachedPlateTextures.get(key);
  if (existing) return existing;
  const tex = createPlateTexture(key, maxAnisotropy);
  if (cachedPlateTextures.size < 40) {
    cachedPlateTextures.set(key, tex);
  }
  return tex;
}

export function buildCarModel(options: CarModelBuildOptions): CarModelRig {
  const {
    primaryColor,
    accentColor,
    caliperColor,
    bodyStyle = 'sport',
    rimStyle = '5-spoke',
    rimColor = '#CBD5E1',
    decal = 'none',
    spoiler = 'gt-wing',
    plateText = 'RV-01',
    maxAnisotropy,
    lightweight = false,
  } = options;
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const spec = buildSculptedSpecs(bodyStyle);
  const sharedTex = getSharedCarTextures(maxAnisotropy);

  const paintMat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial = track(
    lightweight
      ? new THREE.MeshStandardMaterial({
          color: primaryColor,
          metalness: 0.62,
          roughness: 0.24,
          envMapIntensity: 1.15,
        })
      : new THREE.MeshPhysicalMaterial({
          color: primaryColor,
          metalness: 0.68,
          roughness: 0.19,
          clearcoat: 1.0,
          clearcoatRoughness: 0.045,
          bumpMap: sharedTex.flakeBump,
          bumpScale: 0.0018,
          envMapIntensity: 1.35,
        }),
  );
  const carbonMat = track(
    lightweight
      ? new THREE.MeshStandardMaterial({
          color: accentColor,
          map: sharedTex.carbonMap,
          metalness: 0.18,
          roughness: 0.45,
        })
      : new THREE.MeshPhysicalMaterial({
          color: accentColor,
          map: sharedTex.carbonMap,
          bumpMap: sharedTex.carbonBump,
          bumpScale: 0.004,
          metalness: 0.18,
          roughness: 0.42,
          clearcoat: 0.45,
          clearcoatRoughness: 0.18,
        }),
  );
  const glassMat = track(
    lightweight
      ? new THREE.MeshStandardMaterial({
          color: '#0A1018',
          metalness: 0.25,
          roughness: 0.08,
          transparent: true,
          opacity: 0.68,
        })
      : new THREE.MeshPhysicalMaterial({
          color: '#0A1018',
          metalness: 0.12,
          roughness: 0.04,
          transparent: true,
          opacity: 0.62,
          clearcoat: 1.0,
          clearcoatRoughness: 0.03,
          envMapIntensity: 1.5,
        }),
  );
  const pillarMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0C0F14',
      metalness: 0.25,
      roughness: 0.18,
    }),
  );
  const rimMat = track(
    new THREE.MeshStandardMaterial({
      color: rimColor,
      metalness: 0.9,
      roughness: 0.16,
      envMapIntensity: 1.3,
    }),
  );
  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: '#E2E8F0',
      metalness: 0.95,
      roughness: 0.1,
      envMapIntensity: 1.4,
    }),
  );
  const darkCavityMat = track(
    new THREE.MeshStandardMaterial({
      color: '#07090D',
      roughness: 0.92,
      metalness: 0.05,
    }),
  );
  const grilleMat = track(
    new THREE.MeshStandardMaterial({
      map: sharedTex.grilleTex,
      roughness: 0.52,
      metalness: 0.45,
    }),
  );
  const brakeLightMat = track(
    new THREE.MeshStandardMaterial({
      color: '#6E0D0D',
      emissive: '#FF1A1A',
      emissiveIntensity: 1.15,
      roughness: 0.18,
    }),
  );
  const amberMat = track(
    new THREE.MeshStandardMaterial({
      color: '#B45309',
      emissive: '#F59E0B',
      emissiveIntensity: 0.65,
      roughness: 0.22,
    }),
  );
  const headlightMat = track(
    new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      emissive: '#E0F2FE',
      emissiveIntensity: 1.9,
      roughness: 0.08,
    }),
  );
  const reverseLightMat = track(
    new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      emissive: '#FFFFFF',
      emissiveIntensity: 0.08,
      roughness: 0.12,
    }),
  );
  const leftSignalMat = track(
    new THREE.MeshStandardMaterial({
      color: '#92400E',
      emissive: '#F59E0B',
      emissiveIntensity: 0.12,
      roughness: 0.22,
    }),
  );
  const rightSignalMat = track(
    new THREE.MeshStandardMaterial({
      color: '#92400E',
      emissive: '#F59E0B',
      emissiveIntensity: 0.12,
      roughness: 0.22,
    }),
  );
  const interiorMat = track(
    new THREE.MeshStandardMaterial({
      color: '#11141B',
      roughness: 0.84,
      metalness: 0.06,
    }),
  );
  const decalMat = track(
    new THREE.MeshStandardMaterial({
      color: primaryColor === '#E2E8F0' || primaryColor === '#F8FAFC' ? '#FF3B30' : '#F8FAFC',
      roughness: 0.24,
      metalness: 0.22,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );

  const isMoto = bodyStyle === 'motorcycle';
  const isTruck = bodyStyle === 'truck';
  const isBus = bodyStyle === 'bus';
  const isAmbulance = bodyStyle === 'ambulance';
  const isFiretruck = bodyStyle === 'firetruck';

  // 1. Soft Grounded Contact Shadow
  const shadowW = isMoto ? 1.05 : isBus || isTruck ? 3.05 : 2.65;
  const shadowL = isMoto ? 2.45 : isBus ? 7.8 : isTruck ? 6.4 : 5.25;
  const shadowGeo = track(new THREE.PlaneGeometry(shadowW, shadowL));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: sharedTex.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.025;
  root.add(contactShadow);

  // 2. Sculpted Carbon Lower Aero Rocker Skirts, Front Splitter & Rear Diffuser
  const rockerLen = isMoto ? 1.15 : isBus ? 6.8 : isTruck ? 5.2 : bodyStyle === 'street' ? 3.8 : 4.24;
  const rockerGeo = track(new THREE.BoxGeometry(spec.bodyWidth + (isMoto ? 0.04 : 0.16), 0.11, rockerLen));
  const rockerMesh = new THREE.Mesh(rockerGeo, carbonMat);
  rockerMesh.position.set(0, (isMoto ? 0.34 : 0.24) + spec.rideLift, 0);
  rockerMesh.castShadow = !lightweight;
  bodyGroup.add(rockerMesh);

  const splitterGeo = track(new THREE.BoxGeometry(spec.bodyWidth + 0.18, 0.055, 0.36));
  const splitterMesh = new THREE.Mesh(splitterGeo, carbonMat);
  splitterMesh.position.set(0, 0.21 + spec.rideLift, spec.frontZ + 0.12);
  bodyGroup.add(splitterMesh);

  // Rear Venturi Diffuser Fins
  const diffuserBaseGeo = track(new THREE.BoxGeometry(spec.bodyWidth - 0.16, 0.14, 0.22));
  const diffuserBase = new THREE.Mesh(diffuserBaseGeo, carbonMat);
  diffuserBase.position.set(0, 0.26 + spec.rideLift, spec.rearZ - 0.04);
  const finGeo = track(new THREE.BoxGeometry(0.032, 0.16, 0.26));
  for (const fx of [-0.46, -0.18, 0.18, 0.46]) {
    const fin = new THREE.Mesh(finGeo, carbonMat);
    fin.position.set(fx, 0.24 + spec.rideLift, spec.rearZ - 0.01);
    bodyGroup.add(fin);
  }
  bodyGroup.add(diffuserBase);

  // 3. Sculpted Tapered Lower Body Shell (curves along beltline & fenders!)
  const mainBodyGeo = track(
    createTaperedExtrude(
      spec.lowerShape,
      spec.bodyWidth - 0.08,
      0.09,
      0.075,
      5,
      0.28 + spec.rideLift,
      spec.deckY,
      0.92,
    ),
  );
  const mainBody = new THREE.Mesh(mainBodyGeo, paintMat);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  bodyGroup.add(mainBody);

  // Curved Sculpted Wheel Arch Fenders & Recessed Dark Wheel-Well Cavities
  const wRad = spec.wheelRadius;
  const archGeo = track(createCurvedWheelArchGeometry(wRad + 0.035, 0.16));
  const linerGeo = track(new THREE.CylinderGeometry(wRad + 0.045, wRad + 0.045, 0.34, 16, 1, false, 0, Math.PI));
  linerGeo.rotateZ(Math.PI / 2);
  linerGeo.rotateY(Math.PI / 2);

  for (const wz of [-spec.wheelbaseZ, spec.wheelbaseZ]) {
    for (const side of [-1, 1]) {
      const arch = new THREE.Mesh(archGeo, paintMat);
      arch.position.set(side * (spec.bodyWidth * 0.475), wRad + 0.02, wz);
      arch.castShadow = !lightweight;
      bodyGroup.add(arch);

      const liner = new THREE.Mesh(linerGeo, darkCavityMat);
      liner.position.set(side * (spec.bodyWidth * 0.41), wRad + 0.01, wz);
      bodyGroup.add(liner);
    }
  }

  // Side Intake Vent Scoops (mid-rear flank) & Flush Metallic Door Handles
  const scoopGeo = track(new THREE.BoxGeometry(0.06, 0.24, 0.46));
  const handleGeo = track(new THREE.BoxGeometry(0.035, 0.036, 0.18));
  for (const side of [-1, 1]) {
    const scoop = new THREE.Mesh(scoopGeo, carbonMat);
    scoop.position.set(side * (spec.bodyWidth * 0.48), 0.56 + spec.rideLift, 0.52);
    scoop.rotation.y = side * -0.06;
    const handle = new THREE.Mesh(handleGeo, chromeMat);
    handle.position.set(side * (spec.bodyWidth * 0.485), 0.72 + spec.rideLift, 0.18);
    bodyGroup.add(scoop, handle);
  }

  // Off-road / SUV expedition rack & roof LED bar
  if (bodyStyle === 'offroad' || bodyStyle === 'suv') {
    const rackGeo = track(new THREE.BoxGeometry(1.36, 0.06, 1.55));
    const rackMesh = new THREE.Mesh(rackGeo, carbonMat);
    rackMesh.position.set(0, spec.roofY + 0.08, 0.35);
    rackMesh.castShadow = true;
    const ledBarGeo = track(new THREE.BoxGeometry(1.18, 0.075, 0.09));
    const ledBar = new THREE.Mesh(ledBarGeo, headlightMat);
    ledBar.position.set(0, spec.roofY + 0.1, -0.44);
    bodyGroup.add(rackMesh, ledBar);
  }

  // Commercial Freight Truck / Ambulance / Fire Engine Rear Superstructures
  if (isTruck || isAmbulance || isFiretruck) {
    const cargoLen = isFiretruck ? 4.35 : 3.82;
    const cargoH = isFiretruck ? 1.48 : 1.85;
    const cargoY = isFiretruck ? 1.85 : 2.02;
    const cargoZ = isFiretruck ? 0.98 : 0.96;
    const cargoGeo = track(new THREE.BoxGeometry(isFiretruck ? 2.16 : 2.12, cargoH, cargoLen));
    const cargoMat = track(
      new THREE.MeshStandardMaterial({
        color: isFiretruck ? '#B91C1C' : isAmbulance ? '#F8FAFC' : '#E2E8F0',
        roughness: 0.42,
        metalness: 0.28,
      }),
    );
    const cargoBox = new THREE.Mesh(cargoGeo, cargoMat);
    cargoBox.position.set(0, cargoY, cargoZ);
    cargoBox.castShadow = true;
    cargoBox.receiveShadow = true;
    const cargoStripeGeo = track(new THREE.BoxGeometry(2.19, 0.22, cargoLen + 0.03));
    const cargoStripeMat = isAmbulance || isFiretruck ? brakeLightMat : paintMat;
    const cargoStripe = new THREE.Mesh(cargoStripeGeo, cargoStripeMat);
    cargoStripe.position.set(0, cargoY + 0.08, cargoZ);
    bodyGroup.add(cargoBox, cargoStripe);

    if (isFiretruck) {
      const ladderGeo = track(new THREE.BoxGeometry(0.68, 0.14, 4.8));
      const ladder = new THREE.Mesh(ladderGeo, chromeMat);
      ladder.position.set(0, 2.7, 0.72);
      ladder.castShadow = true;
      bodyGroup.add(ladder);
    }
  }

  // Metro Transit Bus Roof HVAC Units & Illuminated Front Header
  if (isBus) {
    const acGeo = track(new THREE.BoxGeometry(1.35, 0.26, 1.65));
    for (const az of [-1.2, 1.35]) {
      const ac = new THREE.Mesh(acGeo, rimMat);
      ac.position.set(0, spec.roofY + 0.14, az);
      bodyGroup.add(ac);
    }
    const destGeo = track(new THREE.BoxGeometry(1.42, 0.22, 0.08));
    const destMat = track(
      new THREE.MeshStandardMaterial({
        color: '#F59E0B',
        emissive: '#F59E0B',
        emissiveIntensity: 1.5,
      }),
    );
    const dest = new THREE.Mesh(destGeo, destMat);
    dest.position.set(0, 2.38, spec.frontZ + 0.06);
    bodyGroup.add(dest);
  }

  // Motorcycle Handlebars & Telescopic Front Fork + Seated Rider
  if (isMoto) {
    const forkGeo = track(new THREE.CylinderGeometry(0.025, 0.025, 0.68, 8));
    for (const side of [-1, 1]) {
      const fork = new THREE.Mesh(forkGeo, chromeMat);
      fork.position.set(side * 0.11, 0.54, -0.62);
      fork.rotation.x = 0.36;
      bodyGroup.add(fork);
    }
    const barGeo = track(new THREE.CylinderGeometry(0.018, 0.018, 0.68, 8));
    barGeo.rotateZ(Math.PI / 2);
    const bar = new THREE.Mesh(barGeo, carbonMat);
    bar.position.set(0, 0.96, -0.45);
    bodyGroup.add(bar);
  }

  // Realistic Driver Silhouette seated behind steering wheel / moto seat
  const driverMat = track(new THREE.MeshStandardMaterial({ color: '#1F2937', roughness: 0.72 }));
  const helmetDriverMat = track(new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.22, metalness: 0.2 }));
  const driverTorsoGeo = track(new THREE.BoxGeometry(0.36, 0.42, 0.22));
  const driverHeadGeo = track(new THREE.SphereGeometry(0.135, 12, 10));
  const drvX = isMoto ? 0 : isBus || isTruck ? -0.52 : -0.36;
  const drvY = isMoto ? 0.98 : isBus ? 1.65 : isTruck ? 1.58 : spec.roofY - 0.34;
  const drvZ = isMoto ? 0.08 : isBus ? -2.75 : isTruck ? -1.78 : 0.12;
  const drvTorso = new THREE.Mesh(driverTorsoGeo, driverMat);
  drvTorso.position.set(drvX, drvY, drvZ);
  drvTorso.rotation.x = isMoto ? 0.42 : -0.15;
  const drvHead = new THREE.Mesh(driverHeadGeo, isMoto ? helmetDriverMat : driverMat);
  drvHead.position.set(drvX, drvY + 0.31, drvZ - (isMoto ? 0.14 : 0.03));
  bodyGroup.add(drvTorso, drvHead);

  // 4. Sculpted Sloped Tumblehome Greenhouse Cabin + Contoured Roof Cap (Zero Boxy Canopy!)
  const greenhouseMinY = spec.deckY - 0.12;
  const greenhouseGeo = track(
    createTaperedExtrude(
      spec.greenhouseShape,
      spec.bodyWidth * 0.84,
      0.035,
      0.03,
      3,
      greenhouseMinY,
      spec.roofY,
      0.80,
    ),
  );
  const greenhouseMesh = new THREE.Mesh(greenhouseGeo, glassMat);
  bodyGroup.add(greenhouseMesh);

  const roofGeo = track(
    createTaperedExtrude(
      spec.roofShape,
      spec.bodyWidth * 0.68,
      0.025,
      0.02,
      3,
      spec.roofY - 0.05,
      spec.roofY + 0.03,
      0.96,
    ),
  );
  const roofMesh = new THREE.Mesh(roofGeo, bodyStyle === 'super' ? carbonMat : paintMat);
  roofMesh.castShadow = true;
  bodyGroup.add(roofMesh);

  // Dark Sculpted A-Pillars + C-Pillars matching greenhouse angle
  const aPillarGeo = track(new THREE.CylinderGeometry(0.028, 0.034, 0.62, 8));
  for (const side of [-1, 1]) {
    const ap = new THREE.Mesh(aPillarGeo, pillarMat);
    ap.position.set(side * (spec.bodyWidth * 0.36), spec.roofY - 0.21, -0.66);
    ap.rotation.x = -0.82;
    ap.rotation.z = side * 0.22;
    bodyGroup.add(ap);
  }

  // Sculpted Aerodynamic Side Mirrors on Angled Stalks
  const mirrorHousingGeo = track(new THREE.BoxGeometry(0.18, 0.085, 0.13));
  const mirrorStalkGeo = track(new THREE.CylinderGeometry(0.016, 0.02, 0.1, 8));
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(mirrorStalkGeo, pillarMat);
    stalk.position.set(side * (spec.bodyWidth * 0.48), spec.deckY - 0.02, -0.58);
    stalk.rotation.z = side * -0.55;
    const housing = new THREE.Mesh(mirrorHousingGeo, paintMat);
    housing.position.set(side * (spec.bodyWidth * 0.54), spec.deckY + 0.03, -0.56);
    housing.rotation.y = side * 0.14;
    housing.castShadow = true;
    bodyGroup.add(stalk, housing);
  }

  // Contoured Hood Intake Scoop
  const hoodVentGeo = track(new THREE.BoxGeometry(0.68, 0.032, 0.46));
  const hoodVent = new THREE.Mesh(hoodVentGeo, carbonMat);
  hoodVent.position.set(0, spec.hoodY + 0.025, spec.hoodZ + 0.08);
  hoodVent.rotation.x = 0.14;
  bodyGroup.add(hoodVent);

  // 5. Decals
  if (decal === 'twin-stripe') {
    const stripeGeo = track(new THREE.BoxGeometry(0.16, 0.018, 1.3));
    const hoodSL = new THREE.Mesh(stripeGeo, decalMat);
    hoodSL.position.set(-0.2, spec.hoodY + 0.035, spec.hoodZ);
    hoodSL.rotation.x = 0.16;
    const hoodSR = new THREE.Mesh(stripeGeo, decalMat);
    hoodSR.position.set(0.2, spec.hoodY + 0.035, spec.hoodZ);
    hoodSR.rotation.x = 0.16;

    const roofStripeGeo = track(new THREE.BoxGeometry(0.16, 0.018, 1.05));
    const rL = new THREE.Mesh(roofStripeGeo, decalMat);
    rL.position.set(-0.2, spec.roofY + 0.022, 0.14);
    const rR = new THREE.Mesh(roofStripeGeo, decalMat);
    rR.position.set(0.2, spec.roofY + 0.022, 0.14);
    bodyGroup.add(hoodSL, hoodSR, rL, rR);
  } else if (decal === 'side-flash') {
    const flashGeo = track(new THREE.BoxGeometry(0.022, 0.14, 2.05));
    const fL = new THREE.Mesh(flashGeo, decalMat);
    fL.position.set(-(spec.bodyWidth * 0.48), 0.56 + spec.rideLift, 0.02);
    fL.rotation.x = -0.06;
    const fR = new THREE.Mesh(flashGeo, decalMat);
    fR.position.set(spec.bodyWidth * 0.48, 0.56 + spec.rideLift, 0.02);
    fR.rotation.x = -0.06;
    bodyGroup.add(fL, fR);
  } else if (decal === 'roundel') {
    const rMat = track(
      new THREE.MeshStandardMaterial({
        map: sharedTex.roundelTex,
        transparent: true,
        roughness: 0.35,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    const rGeo = track(new THREE.PlaneGeometry(0.52, 0.52));
    const rL = new THREE.Mesh(rGeo, rMat);
    rL.position.set(-(spec.bodyWidth * 0.485), 0.62 + spec.rideLift, 0.02);
    rL.rotation.y = -Math.PI / 2;
    const rR = new THREE.Mesh(rGeo, rMat);
    rR.position.set(spec.bodyWidth * 0.485, 0.62 + spec.rideLift, 0.02);
    rR.rotation.y = Math.PI / 2;
    bodyGroup.add(rL, rR);
  }

  // 6. Detailed Cockpit Interior (Curved Dash Binnacle, Digital Cluster, Center Console, Shifter, Mirror & Steering Wheel)
  const dashGeo = track(new THREE.BoxGeometry(1.28, 0.18, 0.34));
  const dashMesh = new THREE.Mesh(dashGeo, interiorMat);
  dashMesh.position.set(0, spec.roofY - 0.34, -0.5);
  bodyGroup.add(dashMesh);

  const consoleGeo = track(new THREE.BoxGeometry(0.24, 0.22, 0.95));
  const consoleMesh = new THREE.Mesh(consoleGeo, interiorMat);
  consoleMesh.position.set(0, spec.roofY - 0.52, -0.02);
  const shifterGeo = track(new THREE.CylinderGeometry(0.016, 0.014, 0.14, 8));
  const shifter = new THREE.Mesh(shifterGeo, chromeMat);
  shifter.position.set(0, spec.roofY - 0.37, -0.18);
  const rvmGeo = track(new THREE.BoxGeometry(0.22, 0.055, 0.035));
  const rvm = new THREE.Mesh(rvmGeo, chromeMat);
  rvm.position.set(0, spec.roofY - 0.11, -0.44);
  bodyGroup.add(consoleMesh, shifter, rvm);

  const gaugeMat = track(
    new THREE.MeshBasicMaterial({ map: sharedTex.gaugeTex }),
  );
  const gaugeGeo = track(new THREE.PlaneGeometry(0.32, 0.09));
  const gaugeCluster = new THREE.Mesh(gaugeGeo, gaugeMat);
  gaugeCluster.position.set(-0.34, spec.roofY - 0.25, -0.32);
  gaugeCluster.rotation.x = -0.15;
  bodyGroup.add(gaugeCluster);

  const seatGeo = track(new THREE.BoxGeometry(0.42, 0.56, 0.12));
  for (const sx of [-0.36, 0.36]) {
    const seat = new THREE.Mesh(seatGeo, interiorMat);
    seat.position.set(sx, spec.roofY - 0.34, 0.32);
    seat.rotation.x = -0.22;
    bodyGroup.add(seat);
  }

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(-0.34, spec.roofY - 0.29, -0.34);
  steeringWheel.rotation.x = -0.34;
  const steerRimGeo = track(new THREE.TorusGeometry(0.14, 0.018, 8, 22));
  const rimMesh = new THREE.Mesh(steerRimGeo, carbonMat);
  const hubGeo = track(new THREE.CylinderGeometry(0.042, 0.042, 0.024, 12));
  hubGeo.rotateX(Math.PI / 2);
  const hubMesh = new THREE.Mesh(hubGeo, chromeMat);
  const steerSpokeGeo = track(new THREE.BoxGeometry(0.25, 0.022, 0.016));
  const steerSpoke = new THREE.Mesh(steerSpokeGeo, carbonMat);
  steeringWheel.add(rimMesh, hubMesh, steerSpoke);
  bodyGroup.add(steeringWheel);

  // 7. Rear Spoiler Selection (tapered airfoil wing + beveled carbon endplates)
  const spoilerZ = spec.rearZ - 0.22;
  if (spoiler === 'lip') {
    const lipGeo = track(new THREE.BoxGeometry(spec.bodyWidth - 0.04, 0.075, 0.18));
    const lipMesh = new THREE.Mesh(lipGeo, carbonMat);
    lipMesh.position.set(0, spec.deckY + 0.04, spoilerZ + 0.02);
    lipMesh.rotation.x = 0.22;
    lipMesh.castShadow = true;
    bodyGroup.add(lipMesh);
  } else {
    const isSwan = spoiler === 'swan-neck';
    const wingY = spec.deckY + (isSwan ? 0.34 : 0.24);
    const wingBladeGeo = track(new THREE.BoxGeometry(spec.bodyWidth + 0.12, 0.042, isSwan ? 0.34 : 0.28));
    const wingBlade = new THREE.Mesh(wingBladeGeo, carbonMat);
    wingBlade.position.set(0, wingY, spoilerZ);
    wingBlade.rotation.x = 0.1;
    wingBlade.castShadow = true;

    const strutGeo = track(new THREE.BoxGeometry(0.04, isSwan ? 0.36 : 0.25, 0.18));
    const strutL = new THREE.Mesh(strutGeo, carbonMat);
    strutL.position.set(-0.52, spec.deckY + (isSwan ? 0.18 : 0.12), spoilerZ - 0.02);
    const strutR = new THREE.Mesh(strutGeo, carbonMat);
    strutR.position.set(0.52, spec.deckY + (isSwan ? 0.18 : 0.12), spoilerZ - 0.02);

    const endplateGeo = track(new THREE.BoxGeometry(0.032, 0.16, 0.36));
    const endL = new THREE.Mesh(endplateGeo, paintMat);
    endL.position.set(-(spec.bodyWidth * 0.5 + 0.06), wingY, spoilerZ);
    const endR = new THREE.Mesh(endplateGeo, paintMat);
    endR.position.set(spec.bodyWidth * 0.5 + 0.06, wingY, spoilerZ);

    bodyGroup.add(wingBlade, strutL, strutR, endL, endR);
  }

  // 8. Honeycomb Front Grille + Projector Headlights + Full-Width LED Taillight Housing + Exhaust Tips
  const frontGrilleGeo = track(new THREE.BoxGeometry(spec.bodyWidth * 0.56, 0.18, 0.06));
  const frontGrille = new THREE.Mesh(frontGrilleGeo, grilleMat);
  frontGrille.position.set(0, 0.37 + spec.rideLift, spec.frontZ - 0.02);
  bodyGroup.add(frontGrille);

  const hlBezelGeo = track(new THREE.BoxGeometry(isMoto ? 0.24 : 0.38, 0.11, 0.08));
  const hlDrlGeo = track(new THREE.BoxGeometry(isMoto ? 0.22 : 0.35, 0.024, 0.09));
  const hlProjGeo = track(new THREE.SphereGeometry(0.034, 10, 8));
  const hlSignalGeo = track(new THREE.BoxGeometry(0.06, 0.035, 0.09));
  const sigSides: Array<-1 | 1> = [-1, 1];
  for (const side of sigSides) {
    const sigMat = side < 0 ? leftSignalMat : rightSignalMat;
    const hx = isMoto ? side * 0.08 : side * (spec.bodyWidth * 0.34);
    const hy = (isMoto ? 0.72 : isBus || isTruck ? 0.78 : 0.54) + spec.rideLift;
    const hz = spec.frontZ + 0.04;
    const bezel = new THREE.Mesh(hlBezelGeo, darkCavityMat);
    bezel.position.set(hx, hy, hz);
    bezel.rotation.y = isMoto ? 0 : side * -0.14;
    const drl = new THREE.Mesh(hlDrlGeo, headlightMat);
    drl.position.set(hx, hy - 0.026, hz - 0.01);
    drl.rotation.y = isMoto ? 0 : side * -0.14;
    const p1 = new THREE.Mesh(hlProjGeo, headlightMat);
    p1.position.set(hx - side * 0.05, hy + 0.012, hz - 0.02);
    const p2 = new THREE.Mesh(hlProjGeo, headlightMat);
    p2.position.set(hx + side * 0.05, hy + 0.012, hz - 0.02);
    const sig = new THREE.Mesh(hlSignalGeo, sigMat);
    sig.position.set(hx + side * (isMoto ? 0.14 : 0.14), hy + 0.012, hz);
    bodyGroup.add(bezel, drl, p1, p2, sig);
  }

  // Ground-projected Forward High-Beam Headlight Cones (illuminates tarmac cleanly at night/rain!)
  const headlightBeamGroup = new THREE.Group();
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      map: sharedTex.beamTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const beamGeo = track(new THREE.PlaneGeometry(3.8, 16.5));
  beamGeo.rotateX(-Math.PI / 2);
  for (const side of (isMoto ? [0] : [-1, 1])) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(side * (spec.bodyWidth * 0.34), 0.12, spec.frontZ - 8.2);
    headlightBeamGroup.add(beam);
  }
  headlightBeamGroup.visible = false;
  bodyGroup.add(headlightBeamGroup);

  // Rear Smoked LED Taillight Housing + Crisp Brake Blade + Reverse Lamps + Rear Turn Signals
  const tlHousingGeo = track(new THREE.BoxGeometry(Math.max(0.32, spec.bodyWidth - 0.14), 0.11, 0.06));
  const tlHousing = new THREE.Mesh(tlHousingGeo, darkCavityMat);
  tlHousing.position.set(0, (isMoto ? 0.88 : 0.72) + spec.rideLift, spec.rearZ + 0.02);
  const tlBarGeo = track(new THREE.BoxGeometry(Math.max(0.26, spec.bodyWidth - 0.22), 0.045, 0.07));
  const tlBar = new THREE.Mesh(tlBarGeo, brakeLightMat);
  tlBar.position.set(0, (isMoto ? 0.88 : 0.72) + spec.rideLift, spec.rearZ + 0.03);
  bodyGroup.add(tlHousing, tlBar);

  const revGeo = track(new THREE.BoxGeometry(0.16, 0.045, 0.06));
  const rearSigGeo = track(new THREE.BoxGeometry(0.12, 0.045, 0.06));
  for (const side of [-1, 1]) {
    const revMesh = new THREE.Mesh(revGeo, reverseLightMat);
    revMesh.position.set(side * (isMoto ? 0.08 : spec.bodyWidth * 0.24), (isMoto ? 0.78 : 0.64) + spec.rideLift, spec.rearZ + 0.032);
    const rSigMesh = new THREE.Mesh(rearSigGeo, side < 0 ? leftSignalMat : rightSignalMat);
    rSigMesh.position.set(side * (isMoto ? 0.16 : spec.bodyWidth * 0.40), (isMoto ? 0.82 : 0.72) + spec.rideLift, spec.rearZ + 0.035);
    bodyGroup.add(revMesh, rSigMesh);
  }

  // Crisp License Plate (cached by string to prevent texture churn)
  const plateTex = getCachedPlateTexture(plateText, maxAnisotropy);
  const plateMat = track(new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.38 }));
  const plateGeo = track(new THREE.PlaneGeometry(isMoto ? 0.24 : 0.54, isMoto ? 0.12 : 0.135));
  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.position.set(0, (isMoto ? 0.66 : 0.50) + spec.rideLift, spec.rearZ + 0.068);
  bodyGroup.add(rearPlate);

  // Twin Beveled Titanium Exhaust Tips with Dark Inner Bore
  const exhaustOuterGeo = track(new THREE.CylinderGeometry(0.056, 0.062, 0.18, 14));
  exhaustOuterGeo.rotateX(Math.PI / 2);
  const exhaustBoreGeo = track(new THREE.CylinderGeometry(0.044, 0.044, 0.19, 12));
  exhaustBoreGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    for (const dx of [0.34, 0.49]) {
      const tip = new THREE.Mesh(exhaustOuterGeo, chromeMat);
      tip.position.set(side * dx, 0.27 + spec.rideLift, spec.rearZ + 0.03);
      const bore = new THREE.Mesh(exhaustBoreGeo, darkCavityMat);
      bore.position.set(side * dx, 0.27 + spec.rideLift, spec.rearZ + 0.032);
      bodyGroup.add(tip, bore);
    }
  }

  const flameGeo = track(new THREE.ConeGeometry(0.085, 0.62, 10));
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.31);
  const flameMat = track(
    new THREE.MeshBasicMaterial({
      color: '#38BDF8',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const flameL = new THREE.Mesh(flameGeo, flameMat);
  flameL.position.set(-0.41, 0.27 + spec.rideLift, spec.rearZ + 0.05);
  flameL.visible = false;
  const flameR = new THREE.Mesh(flameGeo, flameMat);
  flameR.position.set(0.41, 0.27 + spec.rideLift, spec.rearZ + 0.05);
  flameR.visible = false;
  bodyGroup.add(flameL, flameR);

  // 9. Realistic Rounded Tires, Cross-Drilled Brake Rotors, Sculpted Tapered Alloys & Calipers
  const tireMat = track(
    new THREE.MeshStandardMaterial({
      map: sharedTex.tireMap,
      bumpMap: sharedTex.tireBump,
      bumpScale: 0.014,
      roughness: 0.86,
      metalness: 0.04,
    }),
  );
  const caliperMat = track(
    lightweight
      ? new THREE.MeshStandardMaterial({
          color: caliperColor,
          roughness: 0.28,
          metalness: 0.35,
        })
      : new THREE.MeshPhysicalMaterial({
          color: caliperColor,
          roughness: 0.26,
          metalness: 0.35,
          clearcoat: 0.85,
        }),
  );
  const rotorMat = track(
    new THREE.MeshStandardMaterial({
      map: sharedTex.rotorTex,
      roughness: 0.32,
      metalness: 0.85,
    }),
  );

  const tireWidth = isMoto ? 0.16 : bodyStyle === 'offroad' || bodyStyle === 'suv' || isTruck || isBus ? 0.34 : 0.28;
  const tireGeo = track(createRealisticTireGeometry(wRad, tireWidth));
  const rimLipGeo = track(new THREE.TorusGeometry(wRad * 0.635, 0.022, 10, 26));
  rimLipGeo.rotateY(Math.PI / 2);
  const rimBarrelGeo = track(
    new THREE.CylinderGeometry(wRad * 0.62, wRad * 0.62, tireWidth * 0.82, 22, 1, true),
  );
  rimBarrelGeo.rotateZ(Math.PI / 2);
  const hubCapGeo = track(new THREE.CylinderGeometry(wRad * 0.16, wRad * 0.18, tireWidth * 0.3, 14));
  hubCapGeo.rotateZ(Math.PI / 2);
  const lugGeo = track(new THREE.CylinderGeometry(0.012, 0.012, 0.025, 6));
  lugGeo.rotateZ(Math.PI / 2);

  const spokeMainGeo = track(createTaperedSpokeGeometry(wRad * 0.61, 0.056, 0.032, 0.028));
  const spokeThinGeo = track(createTaperedSpokeGeometry(wRad * 0.61, 0.036, 0.022, 0.024));
  const rotorGeo = track(new THREE.CylinderGeometry(wRad * 0.54, wRad * 0.54, 0.032, 20));
  rotorGeo.rotateZ(Math.PI / 2);
  const caliperGeo = track(new THREE.BoxGeometry(0.09, 0.17, 0.11));

  const trackHalf = isMoto ? 0 : spec.bodyWidth / 2 + 0.04;
  const wheelOffsets: Array<[number, number, number]> = [
    [-trackHalf, wRad, -spec.wheelbaseZ],
    [trackHalf, wRad, -spec.wheelbaseZ],
    [-(trackHalf + (isMoto ? 0 : 0.02)), wRad, spec.wheelbaseZ],
    [trackHalf + (isMoto ? 0 : 0.02), wRad, spec.wheelbaseZ],
  ];

  const mountGroups: THREE.Group[] = [];
  const steerGroups: THREE.Group[] = [];
  const spinGroups: THREE.Group[] = [];

  for (let i = 0; i < 4; i++) {
    const [wx, wy, wz] = wheelOffsets[i];
    const sideSign = wx < 0 ? -1 : 1;
    const faceX = sideSign * (tireWidth * 0.41);

    const mount = new THREE.Group();
    mount.position.set(wx, wy, wz);
    if (isMoto && (i === 1 || i === 3)) {
      mount.visible = false;
    }

    const steer = new THREE.Group();
    const spin = new THREE.Group();

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = !lightweight;
    const barrel = new THREE.Mesh(rimBarrelGeo, darkCavityMat);
    const outerLip = new THREE.Mesh(rimLipGeo, rimMat);
    outerLip.position.x = faceX;
    const hubCap = new THREE.Mesh(hubCapGeo, rimMat);
    hubCap.position.x = faceX * 0.68;

    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = faceX * 0.25;
    spin.add(tire, barrel, outerLip, hubCap, rotor);

    for (let l = 0; l < 5; l++) {
      const ang = (l / 5) * Math.PI * 2;
      const lug = new THREE.Mesh(lugGeo, chromeMat);
      lug.position.set(faceX * 0.92, Math.cos(ang) * (wRad * 0.1), Math.sin(ang) * (wRad * 0.1));
      spin.add(lug);
    }

    if (rimStyle === '5-spoke') {
      for (let sp = 0; sp < 5; sp++) {
        const spoke = new THREE.Mesh(spokeMainGeo, rimMat);
        spoke.position.x = faceX * 0.88;
        spoke.rotation.x = (sp * Math.PI * 2) / 5;
        spin.add(spoke);
      }
    } else if (rimStyle === 'mesh') {
      for (let sp = 0; sp < 10; sp++) {
        const spoke = new THREE.Mesh(spokeThinGeo, rimMat);
        spoke.position.x = faceX * 0.88;
        spoke.rotation.x = (sp * Math.PI * 2) / 10;
        spin.add(spoke);
      }
    } else if (rimStyle === 'turbofan') {
      const dish = new THREE.Mesh(rotorGeo, rimMat);
      dish.position.x = faceX * 0.82;
      dish.scale.set(0.7, 1.08, 1.08);
      spin.add(dish);
      for (let sp = 0; sp < 6; sp++) {
        const vane = new THREE.Mesh(spokeThinGeo, carbonMat);
        vane.position.x = faceX * 0.92;
        vane.rotation.x = (sp * Math.PI * 2) / 6;
        spin.add(vane);
      }
    } else {
      for (let sp = 0; sp < 6; sp++) {
        const spoke = new THREE.Mesh(spokeMainGeo, carbonMat);
        spoke.position.x = faceX * 0.86;
        spoke.rotation.x = (sp * Math.PI * 2) / 6;
        spin.add(spoke);
      }
    }

    // Wrap-around Brake Caliper fixed inside wheel hub
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(faceX * 0.3, 0.05, i < 2 ? 0.11 : -0.11);
    steer.add(spin, caliper);
    mount.add(steer);
    root.add(mount);

    mountGroups.push(mount);
    steerGroups.push(steer);
    spinGroups.push(spin);
  }

  let lightbarMats: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] | undefined;
  if (options.isPolice || isAmbulance || isFiretruck) {
    const barZ = isAmbulance || isFiretruck ? -1.42 : 0.08;
    const barBaseGeo = track(new THREE.BoxGeometry(1.12, 0.075, 0.22));
    const barBase = new THREE.Mesh(barBaseGeo, carbonMat);
    barBase.position.set(0, spec.roofY + 0.055, barZ);

    const redLampMat = track(
      new THREE.MeshStandardMaterial({
        color: '#FF1E1E',
        emissive: '#FF1E1E',
        emissiveIntensity: 3.0,
        roughness: 0.18,
      }),
    );
    const blueLampMat = track(
      new THREE.MeshStandardMaterial({
        color: isAmbulance || isFiretruck ? '#F8FAFC' : '#0EA5E9',
        emissive: isAmbulance || isFiretruck ? '#F59E0B' : '#2563EB',
        emissiveIntensity: 0.5,
        roughness: 0.18,
      }),
    );
    const lampGeo = track(new THREE.BoxGeometry(0.48, 0.09, 0.2));
    const redLamp = new THREE.Mesh(lampGeo, redLampMat);
    redLamp.position.set(-0.27, spec.roofY + 0.095, barZ);
    const blueLamp = new THREE.Mesh(lampGeo, blueLampMat);
    blueLamp.position.set(0.27, spec.roofY + 0.095, barZ);

    bodyGroup.add(barBase, redLamp, blueLamp);
    lightbarMats = [redLampMat, blueLampMat];
  }

  const basePrimary = new THREE.Color(primaryColor);
  const baseAccent = new THREE.Color(accentColor);
  const scorchedPaint = new THREE.Color('#191B20');
  const scorchedAccent = new THREE.Color('#101115');

  let isCarWrecked = false;
  let hpSavedRatio = 1;

  const setDamageLevel = (hpRatio: number, destroyed: boolean) => {
    const clamped = THREE.MathUtils.clamp(hpRatio, 0, 1);
    hpSavedRatio = clamped;
    isCarWrecked = destroyed || clamped <= 0;
    if (isCarWrecked) {
      paintMat.color.copy(scorchedPaint);
      paintMat.roughness = 0.94;
      paintMat.metalness = 0.14;
      if (paintMat instanceof THREE.MeshPhysicalMaterial) {
        paintMat.clearcoat = 0;
      }
      carbonMat.color.copy(scorchedAccent);
      headlightMat.emissiveIntensity = 0;
      brakeLightMat.emissiveIntensity = 0;
      reverseLightMat.emissiveIntensity = 0;
      leftSignalMat.emissiveIntensity = 0;
      rightSignalMat.emissiveIntensity = 0;
      headlightBeamGroup.visible = false;
      glassMat.opacity = 0.24;
      bodyGroup.position.y = -0.09;
      bodyGroup.rotation.set(0.035, 0, 0.055);
      flameL.visible = false;
      flameR.visible = false;
      if (lightbarMats) {
        lightbarMats[0].emissiveIntensity = 0;
        lightbarMats[1].emissiveIntensity = 0;
      }
      return;
    }

    const dmg = 1 - clamped;
    paintMat.color.copy(basePrimary).lerp(scorchedPaint, dmg * 0.55);
    paintMat.roughness = THREE.MathUtils.lerp(0.19, 0.68, dmg);
    paintMat.metalness = THREE.MathUtils.lerp(0.68, 0.35, dmg);
    if (paintMat instanceof THREE.MeshPhysicalMaterial) {
      paintMat.clearcoat = THREE.MathUtils.lerp(1.0, 0.15, dmg);
    }
    carbonMat.color.copy(baseAccent).lerp(scorchedAccent, dmg * 0.4);
    headlightMat.emissiveIntensity = clamped < 0.35 ? 0.35 : 1.9;
    glassMat.opacity = THREE.MathUtils.lerp(0.62, 0.4, dmg);
    bodyGroup.position.y = -dmg * 0.035;
    bodyGroup.rotation.set(dmg * 0.018, 0, dmg * 0.025);
  };

  const setLights = (opts: {
    headlights: boolean;
    braking: boolean;
    reversing: boolean;
    leftSignal: boolean;
    rightSignal: boolean;
  }) => {
    if (isCarWrecked) return;
    const dmgScale = hpSavedRatio < 0.35 ? 0.4 : 1.0;
    headlightMat.emissiveIntensity = (opts.headlights ? 2.6 : 0.75) * dmgScale;
    headlightBeamGroup.visible = opts.headlights && hpSavedRatio >= 0.25;
    brakeLightMat.emissiveIntensity = opts.braking ? 3.2 : opts.headlights ? 1.25 : 0.42;
    reverseLightMat.emissiveIntensity = opts.reversing ? 2.6 : 0.06;
    leftSignalMat.emissiveIntensity = opts.leftSignal ? 2.8 : 0.08;
    rightSignalMat.emissiveIntensity = opts.rightSignal ? 2.8 : 0.08;
  };

  void amberMat;

  return {
    root,
    bodyGroup,
    steeringWheel,
    wheelSteerGroups: [steerGroups[0], steerGroups[1]],
    wheelSpinGroups: [spinGroups[0], spinGroups[1], spinGroups[2], spinGroups[3]],
    wheelMountGroups: [mountGroups[0], mountGroups[1], mountGroups[2], mountGroups[3]],
    brakeLightMat,
    headlightMat,
    reverseLightMat,
    leftSignalMat,
    rightSignalMat,
    headlightBeamGroup,
    nitroFlames: [flameL, flameR],
    lightbarMats,
    setLights,
    setDamageLevel,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
