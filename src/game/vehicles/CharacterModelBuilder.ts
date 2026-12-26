import * as THREE from 'three';
import { RacerHairStyle } from '../../types/game';

export interface CharacterAppearanceOptions {
  jacketColor: string;
  helmetColor: string;
  skinTone?: string;
  hairColor?: string;
  hairStyle?: RacerHairStyle;
  helmetOn?: boolean;
  pantsColor?: string;
  lightweight?: boolean;
}

export interface CharacterActionState {
  attackKind?: 'jab' | 'hook' | 'kick';
  attackProgress?: number; // 0..1
  knockedDown?: boolean;
  airborne?: boolean;
  crouching?: boolean;
  sitting?: boolean;
  vaulting?: boolean;
  holdingPhone?: boolean;
  talking?: boolean;
  listening?: boolean;
  waving?: boolean;
  reacting?: 'startle' | 'cheer';
}

export interface CharacterModelRig {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  setColors: (jacketColor: string, helmetColor: string) => void;
  setAppearance: (opts: Partial<CharacterAppearanceOptions>) => void;
  updateWalk: (
    speedMs: number,
    elapsed: number,
    headYaw?: number,
    action?: CharacterActionState,
  ) => void;
  dispose: () => void;
}

function createSkinTextures(size = 256): {
  microMap: THREE.CanvasTexture;
  faceMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  // 1. Neutral dermal micro-grain albedo & pore bump (multiplies cleanly with skinTone)
  const microCanvas = document.createElement('canvas');
  microCanvas.width = size;
  microCanvas.height = size;
  const mCtx = microCanvas.getContext('2d')!;
  mCtx.fillStyle = '#F7EFEA';
  mCtx.fillRect(0, 0, size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let seed = 4109;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Subtle subsurface micro-freckles & skin tone mottling
  for (let i = 0; i < 4800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const warm = rand() > 0.45;
    mCtx.fillStyle = warm ? 'rgba(232, 188, 168, 0.14)' : 'rgba(255, 245, 238, 0.14)';
    mCtx.fillRect(x, y, 2, 2);

    const pv = Math.round(112 + rand() * 34);
    bCtx.fillStyle = `rgb(${pv},${pv},${pv})`;
    bCtx.fillRect(x, y, 1.5, 1.5);
  }

  // 2. Sculpted Face Map centered at u = 0.75 (SphereGeometry front = -Z)
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = size;
  faceCanvas.height = size;
  const fCtx = faceCanvas.getContext('2d')!;
  fCtx.drawImage(microCanvas, 0, 0);

  const cx = size * 0.75; // -Z front face center in SphereGeometry UV
  const drawRadial = (
    x: number,
    y: number,
    rx: number,
    ry: number,
    innerColor: string,
    outerColor: string,
  ) => {
    fCtx.save();
    fCtx.translate(x, y);
    fCtx.scale(1, ry / rx);
    const g = fCtx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    g.addColorStop(0, innerColor);
    g.addColorStop(1, outerColor);
    fCtx.fillStyle = g;
    fCtx.beginPath();
    fCtx.arc(0, 0, rx, 0, Math.PI * 2);
    fCtx.fill();
    fCtx.restore();
  };

  // Eye socket ambient occlusion + subtle under-eye shadow
  drawRadial(cx - 18, size * 0.44, 15, 10, 'rgba(92, 54, 42, 0.24)', 'rgba(92, 54, 42, 0)');
  drawRadial(cx + 18, size * 0.44, 15, 10, 'rgba(92, 54, 42, 0.24)', 'rgba(92, 54, 42, 0)');

  // Natural warm cheek & nose subsurface blush
  drawRadial(cx - 23, size * 0.54, 18, 13, 'rgba(218, 122, 108, 0.18)', 'rgba(218, 122, 108, 0)');
  drawRadial(cx + 23, size * 0.54, 18, 13, 'rgba(218, 122, 108, 0.18)', 'rgba(218, 122, 108, 0)');
  drawRadial(cx, size * 0.52, 11, 14, 'rgba(225, 140, 120, 0.16)', 'rgba(225, 140, 120, 0)');

  // Subtle jaw/chin stubble & neck shadow
  drawRadial(cx, size * 0.69, 34, 20, 'rgba(72, 58, 52, 0.14)', 'rgba(72, 58, 52, 0)');
  // Forehead slight warmth highlight
  drawRadial(cx, size * 0.31, 28, 14, 'rgba(255, 244, 234, 0.16)', 'rgba(255, 244, 234, 0)');

  const microMap = new THREE.CanvasTexture(microCanvas);
  microMap.colorSpace = THREE.SRGBColorSpace;
  microMap.wrapS = THREE.RepeatWrapping;
  microMap.wrapT = THREE.RepeatWrapping;
  microMap.repeat.set(2, 2);

  const faceMap = new THREE.CanvasTexture(faceCanvas);
  faceMap.colorSpace = THREE.SRGBColorSpace;
  faceMap.wrapS = THREE.RepeatWrapping;
  faceMap.wrapT = THREE.ClampToEdgeWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);

  return { microMap, faceMap, bumpMap };
}

function createRealisticEyeTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Soft shaded natural sclera (slightly darker in corners/top under lid, never flat #FFFFFF)
  const scleraGrad = ctx.createRadialGradient(size / 2, size * 0.52, size * 0.08, size / 2, size * 0.5, size * 0.52);
  scleraGrad.addColorStop(0, '#F5F2EE');
  scleraGrad.addColorStop(0.75, '#E4DCD6');
  scleraGrad.addColorStop(1, '#CBBAB2');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle upper eyelid AO shadow along top edge
  const topAo = ctx.createLinearGradient(0, 0, 0, size * 0.36);
  topAo.addColorStop(0, 'rgba(30, 20, 18, 0.45)');
  topAo.addColorStop(1, 'rgba(30, 20, 18, 0)');
  ctx.fillStyle = topAo;
  ctx.fillRect(0, 0, size, size * 0.36);

  // Iris centered on UV front (x=size*0.75 if SphereGeometry, OR x=size*0.5 when eye mesh rotated so u=0.5 faces -Z!)
  const cx = size * 0.5;
  const cy = size * 0.5;
  const irisR = size * 0.21;

  // Limbal dark ring
  ctx.fillStyle = '#1E1A18';
  ctx.beginPath();
  ctx.arc(cx, cy, irisR + 2, 0, Math.PI * 2);
  ctx.fill();

  // Warm hazel/brown iris gradient + radial fiber strokes
  const irisGrad = ctx.createRadialGradient(cx, cy, irisR * 0.22, cx, cy, irisR);
  irisGrad.addColorStop(0, '#785135');
  irisGrad.addColorStop(0.65, '#4A3121');
  irisGrad.addColorStop(1, '#261912');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(180, 130, 82, 0.38)';
  ctx.lineWidth = 1.2;
  for (let a = 0; a < 24; a++) {
    const ang = (a / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * (irisR * 0.35), cy + Math.sin(ang) * (irisR * 0.35));
    ctx.lineTo(cx + Math.cos(ang) * (irisR * 0.92), cy + Math.sin(ang) * (irisR * 0.92));
    ctx.stroke();
  }

  // Deep pupil
  ctx.fillStyle = '#07090D';
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.44, 0, Math.PI * 2);
  ctx.fill();

  // Natural corneal catchlight glint
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.arc(cx - irisR * 0.28, cy - irisR * 0.28, irisR * 0.16, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLeatherGrainTexture(size = 256): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;
  cCtx.fillStyle = '#ECECEC';
  cCtx.fillRect(0, 0, size, size);

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const img = bCtx.getImageData(0, 0, size, size);
  const cImg = cCtx.getImageData(0, 0, size, size);
  const bData = img.data;
  const cData = cImg.data;
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < bData.length; i += 4) {
    const px = (i / 4) % size;
    const py = Math.floor(i / 4 / size);
    const fold = Math.sin(py * 0.14 + Math.sin(px * 0.08) * 1.4) * 10;
    const pebble = Math.sin(px * 0.85 + Math.cos(py * 0.85)) * 12;
    const grain = (rand() - 0.5) * 26 + pebble + fold * 0.5;
    const bv = Math.max(0, Math.min(255, 128 + grain));
    bData[i] = bv;
    bData[i + 1] = bv;
    bData[i + 2] = bv;
    bData[i + 3] = 255;

    const cv = Math.max(195, Math.min(255, 236 + fold * 1.3 + (rand() - 0.5) * 12));
    cData[i] = cv;
    cData[i + 1] = cv;
    cData[i + 2] = cv;
    cData[i + 3] = 255;
  }
  bCtx.putImageData(img, 0, 0);
  cCtx.putImageData(cImg, 0, 0);

  // Subtle jacket panel seam stitching
  cCtx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
  cCtx.setLineDash([4, 3]);
  cCtx.lineWidth = 1.5;
  cCtx.beginPath();
  cCtx.moveTo(0, size * 0.5);
  cCtx.lineTo(size, size * 0.5);
  cCtx.stroke();

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const bump = new THREE.CanvasTexture(bCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(3, 3);
  return { map, bump };
}

function createDenimTexture(size = 256): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;
  cCtx.fillStyle = '#E6E8EC';
  cCtx.fillRect(0, 0, size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Realistic diagonal denim twill + fabric slub variation
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const diag = (x + y) % 8 < 4;
      const crease = Math.sin(y * 0.16) * 0.04;
      cCtx.fillStyle = diag ? `rgba(255,255,255,${0.14 + crease})` : 'rgba(0,0,0,0.16)';
      cCtx.fillRect(x, y, 2, 2);
      bCtx.fillStyle = diag ? '#9A9A9A' : '#646464';
      bCtx.fillRect(x, y, 2, 2);
    }
  }

  // Subtle side trouser seam accent
  cCtx.fillStyle = 'rgba(0,0,0,0.16)';
  cCtx.fillRect(size * 0.49, 0, 2, size);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(3, 3);
  return { map, bump };
}

function createHairStrandBump(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 2) {
    const shade = 100 + Math.round(Math.sin(x * 0.72) * 32 + ((x * 37) % 28));
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(x, 0, 1, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  return tex;
}

function createSculptedHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.108, 32, 28);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = y / 0.108;
    y *= 1.15;

    if (ny < 0.05) {
      const jawFactor = THREE.MathUtils.clamp(-ny, 0, 1);
      x *= 1 - jawFactor * 0.30;
      if (z < 0) {
        z *= 1 - jawFactor * 0.14;
        y -= jawFactor * 0.013 * (1 - Math.min(1, Math.abs(x) * 8.5));
      } else {
        z *= 1 - jawFactor * 0.36;
      }
    } else {
      x *= 0.94;
      if (z > 0) z *= 1.08;
    }

    if (z < -0.02) {
      // Malar cheekbone volume
      const cheekWeight =
        Math.exp(-Math.pow((ny + 0.08) * 3.6, 2)) *
        Math.exp(-Math.pow((Math.abs(x) - 0.046) * 28, 2));
      z -= cheekWeight * 0.0085;

      // Natural supraorbital brow ridge
      const browWeight =
        Math.exp(-Math.pow((ny - 0.25) * 5.2, 2)) *
        Math.max(0, 1 - Math.abs(x) / 0.075);
      z -= browWeight * 0.0075;

      // Deeper realistic orbital eye sockets so eyeballs sit recessed behind lids
      const socketWeight =
        Math.exp(-Math.pow((ny - 0.09) * 7.2, 2)) *
        Math.exp(-Math.pow((Math.abs(x) - 0.034) * 40, 2));
      z += socketWeight * 0.011;

      // Subtle philtrum / mouth mound cushion under nose
      const mouthMound =
        Math.exp(-Math.pow((ny + 0.44) * 5.5, 2)) *
        Math.max(0, 1 - Math.abs(x) / 0.038);
      z -= mouthMound * 0.005;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSculptedTorsoGeometry(): THREE.BufferGeometry {
  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.145, 0.01),
    new THREE.Vector2(0.140, 0.075),
    new THREE.Vector2(0.146, 0.155),
    new THREE.Vector2(0.168, 0.265),
    new THREE.Vector2(0.180, 0.355),
    new THREE.Vector2(0.158, 0.418),
    new THREE.Vector2(0.094, 0.456),
    new THREE.Vector2(0.062, 0.476),
    new THREE.Vector2(0.0, 0.476),
  ];
  const geo = new THREE.LatheGeometry(profile, 32);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);

    const h = THREE.MathUtils.clamp(y / 0.476, 0, 1);
    const widthScale = THREE.MathUtils.lerp(1.16, 1.32, Math.sin(h * Math.PI * 0.85));
    const depthScale = THREE.MathUtils.lerp(0.84, 0.72, h * 0.6);
    x *= widthScale;
    z *= depthScale;

    if (z < 0) {
      const pec = Math.exp(-Math.pow((h - 0.7) * 5.2, 2)) * (1 - Math.exp(-Math.abs(x) * 28));
      z -= pec * 0.019;
    } else {
      const lumbarDip = Math.exp(-Math.pow((h - 0.28) * 5.5, 2));
      const scapulae = Math.exp(-Math.pow((h - 0.72) * 4.5, 2));
      z = z - lumbarDip * 0.015 + scapulae * 0.013;
    }

    // Subtle fabric drapery folds near lower waist hem
    const crease = Math.sin(Math.atan2(z, x) * 5.0) * Math.exp(-Math.pow((h - 0.14) * 6.0, 2)) * 0.004;
    x += crease;
    z += crease;

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSculptedPelvisGeometry(): THREE.BufferGeometry {
  const profile = [
    new THREE.Vector2(0.0, -0.1),
    new THREE.Vector2(0.115, -0.095),
    new THREE.Vector2(0.148, -0.03),
    new THREE.Vector2(0.152, 0.045),
    new THREE.Vector2(0.144, 0.095),
    new THREE.Vector2(0.0, 0.098),
  ];
  const geo = new THREE.LatheGeometry(profile, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * 1.18;
    const y = pos.getY(i);
    let z = pos.getZ(i) * 0.85;
    if (z > 0 && y < 0.04) z *= 1.12;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createLimbLathe(
  radii: Array<[number, number]>,
  segments = 18,
  xScale = 1,
  zScale = 1,
): THREE.BufferGeometry {
  const pts = radii.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segments);
  if (xScale !== 1 || zScale !== 1) {
    geo.scale(xScale, 1, zScale);
  }
  geo.computeVertexNormals();
  return geo;
}

function createHumanHandGeometry(side: -1 | 1): THREE.BufferGeometry {
  const palmShape = new THREE.Shape();
  palmShape.moveTo(-0.025, 0.005);
  palmShape.quadraticCurveTo(-0.03, -0.045, -0.024, -0.092);
  palmShape.quadraticCurveTo(0.0, -0.105, 0.024, -0.09);
  palmShape.quadraticCurveTo(0.031, -0.042, 0.026, 0.005);
  palmShape.closePath();

  const palmGeo = new THREE.ExtrudeGeometry(palmShape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 3,
  });
  palmGeo.rotateY(Math.PI / 2);
  palmGeo.translate(-0.01, 0, 0);

  const pos = palmGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y < -0.05) {
      const curl = Math.pow((-y - 0.05) / 0.055, 1.5);
      pos.setX(i, x - side * curl * 0.016);
      pos.setZ(i, z - curl * 0.012);
    }
  }
  palmGeo.computeVertexNormals();
  return palmGeo;
}

function createSneakerGeometry(): THREE.BufferGeometry {
  const shoeShape = new THREE.Shape();
  shoeShape.moveTo(-0.055, 0.006);
  shoeShape.lineTo(0.145, 0.006);
  shoeShape.quadraticCurveTo(0.168, 0.014, 0.164, 0.036);
  shoeShape.quadraticCurveTo(0.145, 0.054, 0.092, 0.062);
  shoeShape.quadraticCurveTo(0.052, 0.088, 0.016, 0.096);
  shoeShape.quadraticCurveTo(-0.012, 0.084, -0.042, 0.082);
  shoeShape.quadraticCurveTo(-0.066, 0.052, -0.055, 0.006);

  const geo = new THREE.ExtrudeGeometry(shoeShape, {
    depth: 0.072,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.011,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -0.036);
  geo.rotateY(Math.PI / 2);
  geo.translate(0, -0.045, 0.02);
  geo.computeVertexNormals();
  return geo;
}

function createSneakerSoleGeometry(): THREE.BufferGeometry {
  const soleShape = new THREE.Shape();
  soleShape.moveTo(-0.058, -0.002);
  soleShape.lineTo(0.15, -0.002);
  soleShape.quadraticCurveTo(0.172, 0.004, 0.168, 0.02);
  soleShape.lineTo(-0.058, 0.018);
  soleShape.closePath();

  const geo = new THREE.ExtrudeGeometry(soleShape, {
    depth: 0.078,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.039);
  geo.rotateY(Math.PI / 2);
  geo.translate(0, -0.048, 0.02);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedNoseGeometry(): THREE.BufferGeometry {
  const noseShape = new THREE.Shape();
  noseShape.moveTo(0.003, 0.024);
  noseShape.quadraticCurveTo(-0.014, 0.002, -0.019, -0.011);
  noseShape.quadraticCurveTo(-0.012, -0.019, 0.005, -0.016);
  noseShape.closePath();

  const geo = new THREE.ExtrudeGeometry(noseShape, {
    depth: 0.009,
    bevelEnabled: true,
    bevelThickness: 0.0055,
    bevelSize: 0.005,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -0.0045);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

interface SharedCharTextures {
  leatherMap: THREE.CanvasTexture;
  leatherBump: THREE.CanvasTexture;
  denimMap: THREE.CanvasTexture;
  denimBump: THREE.CanvasTexture;
  skinMicroMap: THREE.CanvasTexture;
  skinFaceMap: THREE.CanvasTexture;
  skinBumpMap: THREE.CanvasTexture;
  eyeTex: THREE.CanvasTexture;
  hairBump: THREE.CanvasTexture;
}

let cachedCharTextures: SharedCharTextures | null = null;
function getSharedCharTextures(): SharedCharTextures {
  if (cachedCharTextures) return cachedCharTextures;
  const leatherTex = createLeatherGrainTexture(256);
  const denimTex = createDenimTexture(256);
  const skinTex = createSkinTextures(256);
  const eyeTex = createRealisticEyeTexture(128);
  const hairBump = createHairStrandBump(128);
  cachedCharTextures = {
    leatherMap: leatherTex.map,
    leatherBump: leatherTex.bump,
    denimMap: denimTex.map,
    denimBump: denimTex.bump,
    skinMicroMap: skinTex.microMap,
    skinFaceMap: skinTex.faceMap,
    skinBumpMap: skinTex.bumpMap,
    eyeTex,
    hairBump,
  };
  return cachedCharTextures;
}

interface SharedCharGeometries {
  pelvisGeo: THREE.BufferGeometry;
  beltGeo: THREE.BufferGeometry;
  buckleGeo: THREE.BufferGeometry;
  chestGeo: THREE.BufferGeometry;
  waistHemGeo: THREE.BufferGeometry;
  teeGeo: THREE.BufferGeometry;
  lapelGeo: THREE.BufferGeometry;
  zipGeo: THREE.BufferGeometry;
  collarGeo: THREE.BufferGeometry;
  neckGeo: THREE.BufferGeometry;
  skullGeo: THREE.BufferGeometry;
  noseGeo: THREE.BufferGeometry;
  lipGeo: THREE.BufferGeometry;
  earGeo: THREE.BufferGeometry;
  eyeballGeo: THREE.BufferGeometry;
  upperLidGeo: THREE.BufferGeometry;
  lashGeo: THREE.BufferGeometry;
  browGeo: THREE.BufferGeometry;
  hairCapGeo: THREE.BufferGeometry;
  crestGeo: THREE.BufferGeometry;
  bobGeo: THREE.BufferGeometry;
  hairTieGeo: THREE.BufferGeometry;
  tailGeo: THREE.BufferGeometry;
  curlGeo: THREE.BufferGeometry;
  helmShellGeo: THREE.BufferGeometry;
  helmVisorGeo: THREE.BufferGeometry;
  chinBarGeo: THREE.BufferGeometry;
  shoulderCapGeo: THREE.BufferGeometry;
  elbowCapGeo: THREE.BufferGeometry;
  upperArmGeo: THREE.BufferGeometry;
  forearmGeo: THREE.BufferGeometry;
  wristCuffGeo: THREE.BufferGeometry;
  handGeoL: THREE.BufferGeometry;
  handGeoR: THREE.BufferGeometry;
  hipCapGeo: THREE.BufferGeometry;
  kneeCapGeo: THREE.BufferGeometry;
  thighGeo: THREE.BufferGeometry;
  calfGeo: THREE.BufferGeometry;
  shoeUpperGeo: THREE.BufferGeometry;
  shoeSoleGeo: THREE.BufferGeometry;
}

let cachedCharGeometries: SharedCharGeometries | null = null;
function getSharedCharGeometries(): SharedCharGeometries {
  if (cachedCharGeometries) return cachedCharGeometries;

  const pelvisGeo = createSculptedPelvisGeometry();
  const beltGeo = createLimbLathe(
    [
      [0.148, -0.018],
      [0.152, 0.0],
      [0.148, 0.018],
    ],
    22,
    1.19,
    0.86,
  );
  const buckleShape = new THREE.Shape();
  buckleShape.moveTo(-0.022, -0.015);
  buckleShape.lineTo(0.022, -0.015);
  buckleShape.lineTo(0.022, 0.015);
  buckleShape.lineTo(-0.022, 0.015);
  buckleShape.closePath();
  const buckleGeo = new THREE.ExtrudeGeometry(buckleShape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  const chestGeo = createSculptedTorsoGeometry();
  const waistHemGeo = createLimbLathe(
    [
      [0.144, 0.0],
      [0.15, 0.025],
      [0.145, 0.048],
    ],
    24,
    1.16,
    0.85,
  );
  const teeShape = new THREE.Shape();
  teeShape.moveTo(-0.052, 0.44);
  teeShape.lineTo(0.052, 0.44);
  teeShape.lineTo(0.024, 0.1);
  teeShape.lineTo(-0.024, 0.1);
  teeShape.closePath();
  const teeGeo = new THREE.ExtrudeGeometry(teeShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  const lapelShape = new THREE.Shape();
  lapelShape.moveTo(0.022, 0.09);
  lapelShape.lineTo(0.048, 0.11);
  lapelShape.lineTo(0.082, 0.42);
  lapelShape.lineTo(0.048, 0.45);
  lapelShape.closePath();
  const lapelGeo = new THREE.ExtrudeGeometry(lapelShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  const zipGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.34, 6);
  const collarGeo = new THREE.TorusGeometry(0.072, 0.02, 10, 22, Math.PI * 1.45);
  collarGeo.rotateX(Math.PI / 2);
  collarGeo.rotateY(Math.PI * 0.78);
  const neckGeo = createLimbLathe(
    [
      [0.068, 0.0],
      [0.056, 0.035],
      [0.050, 0.075],
      [0.052, 0.115],
    ],
    18,
    0.96,
    0.98,
  );
  const skullGeo = createSculptedHeadGeometry();
  const noseGeo = createSculptedNoseGeometry();
  const lipGeo = createLimbLathe(
    [
      [0.0, -0.0055],
      [0.0155, -0.0035],
      [0.0175, 0.0],
      [0.0135, 0.0045],
      [0.0, 0.0055],
    ],
    14,
    1.35,
    0.6,
  );
  const earShape = new THREE.Shape();
  earShape.absellipse(0, 0, 0.012, 0.023, 0, Math.PI * 2, false, 0);
  const earGeo = new THREE.ExtrudeGeometry(earShape, {
    depth: 0.006,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  earGeo.rotateY(Math.PI / 2);
  const eyeballGeo = new THREE.SphereGeometry(0.0135, 16, 14);
  const upperLidGeo = new THREE.SphereGeometry(0.0148, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.44);
  const lashCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.014, -0.001, 0.004),
    new THREE.Vector3(0, 0.0035, -0.003),
    new THREE.Vector3(0.014, -0.001, 0.004),
  );
  const lashGeo = new THREE.TubeGeometry(lashCurve, 10, 0.0016, 6, false);
  const browCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-0.018, -0.002, 0.004),
    new THREE.Vector3(0, 0.0045, -0.002),
    new THREE.Vector3(0.018, 0.0, 0.003),
  );
  const browGeo = new THREE.TubeGeometry(browCurve, 12, 0.0038, 6, false);

  const hairCapGeo = new THREE.SphereGeometry(0.111, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.56);
  const capPos = hairCapGeo.attributes.position;
  for (let i = 0; i < capPos.count; i++) {
    const x = capPos.getX(i) * 0.96;
    const y = capPos.getY(i) * 1.14;
    let z = capPos.getZ(i);
    if (z > 0) z *= 1.1;
    capPos.setXYZ(i, x, y, z);
  }
  hairCapGeo.computeVertexNormals();

  const crestShape = new THREE.Shape();
  crestShape.moveTo(-0.088, 0.008);
  crestShape.quadraticCurveTo(-0.102, 0.048, -0.068, 0.064);
  crestShape.quadraticCurveTo(0.0, 0.072, 0.078, 0.052);
  crestShape.quadraticCurveTo(0.102, 0.025, 0.088, -0.015);
  crestShape.quadraticCurveTo(0.0, 0.018, -0.088, 0.008);
  const crestGeo = new THREE.ExtrudeGeometry(crestShape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.02,
    bevelSegments: 4,
  });
  crestGeo.translate(0, 0, -0.06);
  crestGeo.rotateY(Math.PI / 2);

  const bobProfile = [
    new THREE.Vector2(0.108, 0.095),
    new THREE.Vector2(0.122, 0.055),
    new THREE.Vector2(0.125, -0.01),
    new THREE.Vector2(0.114, -0.082),
    new THREE.Vector2(0.096, -0.098),
  ];
  const bobGeo = new THREE.LatheGeometry(bobProfile, 22, -Math.PI * 0.62, Math.PI * 1.24);
  bobGeo.scale(0.98, 1, 1.06);
  const hairTieGeo = new THREE.TorusGeometry(0.026, 0.007, 8, 14);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0.118),
    new THREE.Vector3(0, -0.015, 0.165),
    new THREE.Vector3(0, -0.085, 0.185),
    new THREE.Vector3(0, -0.155, 0.172),
  ]);
  const tailGeo = new THREE.TubeGeometry(tailCurve, 14, 0.024, 10, false);
  const tailPos = tailGeo.attributes.position;
  for (let i = 0; i < tailPos.count; i++) {
    const py = tailPos.getY(i);
    if (py < 0) {
      const taper = Math.max(0.35, 1 + py * 3.8);
      tailPos.setX(i, tailPos.getX(i) * taper);
    }
  }
  tailGeo.computeVertexNormals();
  const curlGeo = new THREE.SphereGeometry(0.044, 10, 8);

  const helmShellGeo = new THREE.SphereGeometry(0.145, 24, 20);
  const helmVisorGeo = new THREE.CylinderGeometry(
    0.146,
    0.146,
    0.078,
    22,
    1,
    false,
    Math.PI * 0.66,
    Math.PI * 0.68,
  );
  const chinBarGeo = new THREE.CylinderGeometry(
    0.142,
    0.132,
    0.055,
    20,
    1,
    false,
    Math.PI * 0.68,
    Math.PI * 0.64,
  );

  const shoulderCapGeo = new THREE.SphereGeometry(0.062, 14, 12);
  const elbowCapGeo = new THREE.SphereGeometry(0.044, 12, 10);
  const upperArmGeo = createLimbLathe(
    [
      [0.0, 0.062],
      [0.054, 0.046],
      [0.066, 0.0],
      [0.055, -0.08],
      [0.048, -0.18],
      [0.045, -0.25],
      [0.0, -0.27],
    ],
    18,
    0.95,
    1.02,
  );
  const forearmGeo = createLimbLathe(
    [
      [0.0, 0.036],
      [0.044, 0.016],
      [0.049, -0.05],
      [0.04, -0.15],
      [0.035, -0.22],
      [0.028, -0.238],
      [0.0, -0.242],
    ],
    16,
    0.94,
    1.0,
  );
  const wristCuffGeo = new THREE.CylinderGeometry(0.037, 0.034, 0.028, 14);
  const handGeoL = createHumanHandGeometry(-1);
  const handGeoR = createHumanHandGeometry(1);

  const hipCapGeo = new THREE.SphereGeometry(0.072, 14, 12);
  const kneeCapGeo = new THREE.SphereGeometry(0.056, 12, 10);
  const thighGeo = createLimbLathe(
    [
      [0.0, 0.07],
      [0.072, 0.042],
      [0.082, -0.05],
      [0.073, -0.18],
      [0.06, -0.32],
      [0.057, -0.4],
      [0.0, -0.422],
    ],
    18,
    0.96,
    1.06,
  );
  const calfGeo = createLimbLathe(
    [
      [0.0, 0.045],
      [0.056, 0.018],
      [0.062, -0.09],
      [0.051, -0.23],
      [0.044, -0.35],
      [0.043, -0.385],
      [0.0, -0.39],
    ],
    16,
    0.96,
    1.02,
  );
  const shoeUpperGeo = createSneakerGeometry();
  const shoeSoleGeo = createSneakerSoleGeometry();

  cachedCharGeometries = {
    pelvisGeo,
    beltGeo,
    buckleGeo,
    chestGeo,
    waistHemGeo,
    teeGeo,
    lapelGeo,
    zipGeo,
    collarGeo,
    neckGeo,
    skullGeo,
    noseGeo,
    lipGeo,
    earGeo,
    eyeballGeo,
    upperLidGeo,
    lashGeo,
    browGeo,
    hairCapGeo,
    crestGeo,
    bobGeo,
    hairTieGeo,
    tailGeo,
    curlGeo,
    helmShellGeo,
    helmVisorGeo,
    chinBarGeo,
    shoulderCapGeo,
    elbowCapGeo,
    upperArmGeo,
    forearmGeo,
    wristCuffGeo,
    handGeoL,
    handGeoR,
    hipCapGeo,
    kneeCapGeo,
    thighGeo,
    calfGeo,
    shoeUpperGeo,
    shoeSoleGeo,
  };
  return cachedCharGeometries;
}

export function buildCharacterModel(
  jacketColor: string,
  helmetColor: string,
  initialOpts: Partial<CharacterAppearanceOptions> = {},
): CharacterModelRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const lw = Boolean(initialOpts.lightweight);
  const sharedTex = getSharedCharTextures();
  const geo = getSharedCharGeometries();

  const root = new THREE.Group();

  const jacketMat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial = track(
    lw
      ? new THREE.MeshStandardMaterial({
          color: jacketColor,
          map: sharedTex.leatherMap,
          bumpMap: sharedTex.leatherBump,
          bumpScale: 0.007,
          roughness: 0.58,
          metalness: 0.04,
        })
      : new THREE.MeshPhysicalMaterial({
          color: jacketColor,
          map: sharedTex.leatherMap,
          bumpMap: sharedTex.leatherBump,
          bumpScale: 0.007,
          roughness: 0.58,
          metalness: 0.04,
          sheen: 0.45,
          sheenRoughness: 0.68,
          sheenColor: new THREE.Color(jacketColor).lerp(new THREE.Color('#FFFFFF'), 0.35),
        }),
  );
  const jacketTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: '#E2E8F0',
      roughness: 0.48,
      metalness: 0.12,
    }),
  );
  const shirtMat = track(
    lw
      ? new THREE.MeshStandardMaterial({
          color: '#141923',
          roughness: 0.88,
          metalness: 0.0,
        })
      : new THREE.MeshPhysicalMaterial({
          color: '#141923',
          roughness: 0.88,
          metalness: 0.0,
          sheen: 0.35,
          sheenRoughness: 0.85,
          sheenColor: new THREE.Color('#475569'),
        }),
  );
  const pantsMat = track(
    lw
      ? new THREE.MeshStandardMaterial({
          color: initialOpts.pantsColor || '#1E293B',
          map: sharedTex.denimMap,
          bumpMap: sharedTex.denimBump,
          bumpScale: 0.006,
          roughness: 0.88,
          metalness: 0.0,
        })
      : new THREE.MeshPhysicalMaterial({
          color: initialOpts.pantsColor || '#1E293B',
          map: sharedTex.denimMap,
          bumpMap: sharedTex.denimBump,
          bumpScale: 0.006,
          roughness: 0.88,
          metalness: 0.0,
          sheen: 0.42,
          sheenRoughness: 0.82,
          sheenColor: new THREE.Color('#64748B'),
        }),
  );
  const skinToneHex = initialOpts.skinTone || '#D9A788';
  const skinMat = track(
    lw
      ? new THREE.MeshStandardMaterial({
          color: skinToneHex,
          map: sharedTex.skinMicroMap,
          bumpMap: sharedTex.skinBumpMap,
          bumpScale: 0.0028,
          roughness: 0.56,
          metalness: 0.0,
        })
      : new THREE.MeshPhysicalMaterial({
          color: skinToneHex,
          map: sharedTex.skinMicroMap,
          bumpMap: sharedTex.skinBumpMap,
          bumpScale: 0.0028,
          roughness: 0.56,
          metalness: 0.0,
          sheen: 0.22,
          sheenRoughness: 0.62,
          sheenColor: new THREE.Color('#FFAD91'),
          clearcoat: 0.05,
          clearcoatRoughness: 0.65,
        }),
  );
  const faceSkinMat = track(
    lw
      ? new THREE.MeshStandardMaterial({
          color: skinToneHex,
          map: sharedTex.skinFaceMap,
          bumpMap: sharedTex.skinBumpMap,
          bumpScale: 0.0028,
          roughness: 0.54,
          metalness: 0.0,
        })
      : new THREE.MeshPhysicalMaterial({
          color: skinToneHex,
          map: sharedTex.skinFaceMap,
          bumpMap: sharedTex.skinBumpMap,
          bumpScale: 0.0028,
          roughness: 0.54,
          metalness: 0.0,
          sheen: 0.24,
          sheenRoughness: 0.6,
          sheenColor: new THREE.Color('#FFAD91'),
          clearcoat: 0.06,
          clearcoatRoughness: 0.6,
        }),
  );
  const lipMat = track(
    new THREE.MeshStandardMaterial({
      color: '#9F6258',
      roughness: 0.44,
      metalness: 0.0,
    }),
  );
  const hairMat = track(
    lw
      ? new THREE.MeshStandardMaterial({
          color: initialOpts.hairColor || '#1F1B18',
          bumpMap: sharedTex.hairBump,
          bumpScale: 0.009,
          roughness: 0.64,
          metalness: 0.04,
        })
      : new THREE.MeshPhysicalMaterial({
          color: initialOpts.hairColor || '#1F1B18',
          bumpMap: sharedTex.hairBump,
          bumpScale: 0.009,
          roughness: 0.64,
          metalness: 0.04,
          sheen: 0.55,
          sheenRoughness: 0.42,
          sheenColor: new THREE.Color('#CBD5E1'),
        }),
  );
  const shoeMat = track(
    new THREE.MeshStandardMaterial({
      color: '#171B24',
      bumpMap: sharedTex.leatherBump,
      bumpScale: 0.005,
      roughness: 0.48,
      metalness: 0.06,
    }),
  );
  const soleMat = track(
    new THREE.MeshStandardMaterial({
      color: '#DEDAD2',
      roughness: 0.72,
      metalness: 0.02,
    }),
  );
  const metalBuckleMat = track(
    new THREE.MeshStandardMaterial({
      color: '#CBD5E1',
      roughness: 0.26,
      metalness: 0.88,
    }),
  );
  const gloveMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1B2230',
      bumpMap: sharedTex.leatherBump,
      bumpScale: 0.006,
      roughness: 0.48,
      metalness: 0.1,
    }),
  );
  const helmetMat = track(
    lw
      ? new THREE.MeshStandardMaterial({
          color: helmetColor,
          roughness: 0.2,
          metalness: 0.45,
        })
      : new THREE.MeshPhysicalMaterial({
          color: helmetColor,
          roughness: 0.18,
          metalness: 0.48,
          clearcoat: 1.0,
          clearcoatRoughness: 0.06,
        }),
  );
  const visorMat = track(
    lw
      ? new THREE.MeshStandardMaterial({
          color: '#070B12',
          roughness: 0.08,
          metalness: 0.88,
        })
      : new THREE.MeshPhysicalMaterial({
          color: '#070B12',
          roughness: 0.05,
          metalness: 0.9,
          clearcoat: 1.0,
        }),
  );
  const eyeballMat = track(
    new THREE.MeshStandardMaterial({
      map: sharedTex.eyeTex,
      roughness: 0.12,
      metalness: 0.0,
    }),
  );
  const lashMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1A1412',
      roughness: 0.78,
    }),
  );

  // --- PELVIS / WAIST ---
  const pelvis = new THREE.Mesh(geo.pelvisGeo, pantsMat);
  pelvis.position.y = 0.91;
  pelvis.castShadow = !lw;
  root.add(pelvis);

  const belt = new THREE.Mesh(geo.beltGeo, shoeMat);
  belt.position.y = 0.975;
  root.add(belt);

  const buckle = new THREE.Mesh(geo.buckleGeo, metalBuckleMat);
  buckle.position.set(0, 0.975, -0.132);
  root.add(buckle);

  // --- TORSO GROUP ---
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.98, 0);
  root.add(torsoGroup);

  const chest = new THREE.Mesh(geo.chestGeo, jacketMat);
  chest.castShadow = true;
  torsoGroup.add(chest);

  const waistHem = new THREE.Mesh(geo.waistHemGeo, shirtMat);
  torsoGroup.add(waistHem);

  const teeMesh = new THREE.Mesh(geo.teeGeo, shirtMat);
  teeMesh.position.set(0, 0.0, -0.145);
  torsoGroup.add(teeMesh);

  const lapelL = new THREE.Mesh(geo.lapelGeo, jacketMat);
  lapelL.position.set(0, 0, -0.146);
  lapelL.rotation.y = 0.22;
  const lapelR = new THREE.Mesh(geo.lapelGeo, jacketMat);
  lapelR.scale.x = -1;
  lapelR.position.set(0, 0, -0.146);
  lapelR.rotation.y = -0.22;
  torsoGroup.add(lapelL, lapelR);

  const zipMesh = new THREE.Mesh(geo.zipGeo, metalBuckleMat);
  zipMesh.position.set(0, 0.22, -0.132);
  torsoGroup.add(zipMesh);

  const collar = new THREE.Mesh(geo.collarGeo, jacketMat);
  collar.position.set(0, 0.458, 0.006);
  torsoGroup.add(collar);

  const neck = new THREE.Mesh(geo.neckGeo, skinMat);
  neck.position.set(0, 0.45, 0.004);
  torsoGroup.add(neck);

  // --- HEAD & SCULPTED REALISTIC FACE ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.645, -0.004);
  torsoGroup.add(headGroup);

  const facePartsGroup = new THREE.Group();
  headGroup.add(facePartsGroup);

  const skull = new THREE.Mesh(geo.skullGeo, faceSkinMat);
  skull.castShadow = !lw;
  facePartsGroup.add(skull);

  const nose = new THREE.Mesh(geo.noseGeo, faceSkinMat);
  nose.position.set(0, -0.003, -0.095);
  facePartsGroup.add(nose);

  const lips = new THREE.Mesh(geo.lipGeo, lipMat);
  lips.position.set(0, -0.048, -0.092);
  facePartsGroup.add(lips);

  const earL = new THREE.Mesh(geo.earGeo, skinMat);
  earL.position.set(-0.097, 0.002, 0.008);
  earL.rotation.y = -0.22;
  const earR = new THREE.Mesh(geo.earGeo, skinMat);
  earR.position.set(0.091, 0.002, 0.008);
  earR.rotation.y = 0.22;
  facePartsGroup.add(earL, earR);

  const upperLids: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(side * 0.034, 0.014, -0.090);

    const eyeball = new THREE.Mesh(geo.eyeballGeo, eyeballMat);
    eyeball.rotation.y = Math.PI / 2;
    eyeball.scale.set(0.86, 0.92, 1.05);

    const upperLid = new THREE.Mesh(geo.upperLidGeo, faceSkinMat);
    upperLid.rotation.x = -0.25;
    upperLid.scale.set(1.06, 0.92, 0.98);
    upperLids.push(upperLid);

    const lash = new THREE.Mesh(geo.lashGeo, lashMat);
    lash.position.set(0, 0.0048, -0.0105);

    const brow = new THREE.Mesh(geo.browGeo, hairMat);
    brow.position.set(0, 0.022, -0.007);
    brow.rotation.z = side * -0.08;

    eyeSocket.add(eyeball, upperLid, lash, brow);
    facePartsGroup.add(eyeSocket);
  }

  // --- ORGANIC SCULPTED HAIR STYLES ---
  const hairRoot = new THREE.Group();
  facePartsGroup.add(hairRoot);

  const hairCap = new THREE.Mesh(geo.hairCapGeo, hairMat);
  hairCap.position.set(0, 0.012, 0.004);
  hairCap.castShadow = !lw;
  hairRoot.add(hairCap);

  const hairTopMesh = new THREE.Mesh(geo.crestGeo, hairMat);
  hairTopMesh.position.set(0, 0.085, 0.005);
  hairTopMesh.castShadow = !lw;
  hairRoot.add(hairTopMesh);

  const hairBackBob = new THREE.Mesh(geo.bobGeo, hairMat);
  hairBackBob.position.set(0, 0.01, 0.012);
  hairBackBob.castShadow = !lw;
  hairRoot.add(hairBackBob);

  const ponytailGroup = new THREE.Group();
  const hairTie = new THREE.Mesh(geo.hairTieGeo, jacketTrimMat);
  hairTie.position.set(0, 0.02, 0.118);
  hairTie.rotation.x = 0.35;
  const hairTail = new THREE.Mesh(geo.tailGeo, hairMat);
  hairTail.castShadow = !lw;
  ponytailGroup.add(hairTie, hairTail);
  hairRoot.add(ponytailGroup);

  const curlOffsets: Array<[number, number, number, number]> = [
    [-0.052, 0.112, -0.036, 1.05],
    [0.052, 0.112, -0.036, 1.05],
    [0, 0.128, -0.008, 1.18],
    [-0.072, 0.084, 0.024, 0.96],
    [0.072, 0.084, 0.024, 0.96],
    [0, 0.11, 0.058, 1.08],
    [-0.048, 0.092, 0.072, 0.92],
    [0.048, 0.092, 0.072, 0.92],
  ];
  const curlGroup = new THREE.Group();
  for (const [cx, cy, cz, sc] of curlOffsets) {
    const cm = new THREE.Mesh(geo.curlGeo, hairMat);
    cm.position.set(cx, cy, cz);
    cm.scale.setScalar(sc);
    cm.rotation.set(cx * 4, cy * 3, cz * 5);
    curlGroup.add(cm);
  }
  hairRoot.add(curlGroup);

  const applyHairStyle = (style: RacerHairStyle = 'short-fade') => {
    hairTopMesh.visible = style === 'slick' || style === 'undercut' || style === 'short-fade';
    if (style === 'slick') {
      hairTopMesh.scale.set(0.92, 0.92, 1.12);
      hairTopMesh.rotation.x = -0.08;
    } else if (style === 'undercut') {
      hairTopMesh.scale.set(0.76, 1.24, 1.06);
      hairTopMesh.rotation.x = -0.04;
    } else {
      hairTopMesh.scale.set(0.94, 0.68, 0.95);
      hairTopMesh.rotation.x = 0;
    }
    hairBackBob.visible = style === 'bob';
    ponytailGroup.visible = style === 'ponytail';
    curlGroup.visible = style === 'curly';
  };
  applyHairStyle(initialOpts.hairStyle || 'short-fade');

  // --- OPTIONAL FULL-FACE RACING HELMET ---
  const helmetGroup = new THREE.Group();
  const helmShell = new THREE.Mesh(geo.helmShellGeo, helmetMat);
  helmShell.scale.set(0.96, 1.07, 1.12);
  helmShell.castShadow = !lw;
  const helmVisor = new THREE.Mesh(geo.helmVisorGeo, visorMat);
  helmVisor.position.set(0, 0.014, -0.014);
  const chinBar = new THREE.Mesh(geo.chinBarGeo, helmetMat);
  chinBar.position.set(0, -0.058, -0.015);
  helmetGroup.add(helmShell, helmVisor, chinBar);
  headGroup.add(helmetGroup);

  let helmetOn = Boolean(initialOpts.helmetOn);
  const syncHelmetVisibility = () => {
    helmetGroup.visible = helmetOn;
    facePartsGroup.visible = !helmetOn;
  };
  syncHelmetVisibility();

  // --- SEAMLESS ARTICULATED ARMS WITH JOINT CAPS ---
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.205, 0.395, 0.005);

    const shoulderCap = new THREE.Mesh(geo.shoulderCapGeo, jacketMat);
    shoulderCap.scale.set(0.95, 1.0, 1.02);
    const uMesh = new THREE.Mesh(geo.upperArmGeo, jacketMat);
    uMesh.castShadow = !lw;
    shoulder.add(shoulderCap, uMesh);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.248, 0);
    const elbowCap = new THREE.Mesh(geo.elbowCapGeo, jacketMat);
    const fMesh = new THREE.Mesh(geo.forearmGeo, jacketMat);
    fMesh.castShadow = !lw;

    const cuff = new THREE.Mesh(geo.wristCuffGeo, shirtMat);
    cuff.position.set(0, -0.226, 0);

    const handMesh = new THREE.Mesh(
      side === -1 ? geo.handGeoL : geo.handGeoR,
      helmetOn ? gloveMat : skinMat,
    );
    handMesh.position.set(0, -0.236, 0);
    handMesh.castShadow = !lw;

    elbow.add(elbowCap, fMesh, cuff, handMesh);
    shoulder.add(elbow);
    torsoGroup.add(shoulder);
    return { shoulder, elbow, handMesh };
  };

  const lArm = buildArm(-1);
  const rArm = buildArm(1);

  // --- SEAMLESS ARTICULATED LEGS WITH KNEE JOINT BLEND CAPS ---
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.104, 0.865, 0);

    const hipCap = new THREE.Mesh(geo.hipCapGeo, pantsMat);
    const tMesh = new THREE.Mesh(geo.thighGeo, pantsMat);
    tMesh.castShadow = !lw;
    hip.add(hipCap, tMesh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.395, 0);
    const kneeCap = new THREE.Mesh(geo.kneeCapGeo, pantsMat);
    const cMesh = new THREE.Mesh(geo.calfGeo, pantsMat);
    cMesh.castShadow = !lw;

    const shoeUpper = new THREE.Mesh(geo.shoeUpperGeo, shoeMat);
    shoeUpper.position.set(0, -0.395, 0);
    shoeUpper.castShadow = !lw;
    const shoeSole = new THREE.Mesh(geo.shoeSoleGeo, soleMat);
    shoeSole.position.set(0, -0.395, 0);

    knee.add(kneeCap, cMesh, shoeUpper, shoeSole);
    hip.add(knee);
    root.add(hip);
    return { hip, knee };
  };

  const lLeg = buildLeg(-1);
  const rLeg = buildLeg(1);

  const setAppearance = (opts: Partial<CharacterAppearanceOptions>) => {
    if (opts.jacketColor) {
      jacketMat.color.set(opts.jacketColor);
      if (jacketMat instanceof THREE.MeshPhysicalMaterial) {
        jacketMat.sheenColor.set(opts.jacketColor).lerp(new THREE.Color('#FFFFFF'), 0.35);
      }
    }
    if (opts.helmetColor) helmetMat.color.set(opts.helmetColor);
    if (opts.skinTone) {
      skinMat.color.set(opts.skinTone);
      faceSkinMat.color.set(opts.skinTone);
    }
    if (opts.hairColor) hairMat.color.set(opts.hairColor);
    if (opts.pantsColor) pantsMat.color.set(opts.pantsColor);
    if (opts.hairStyle) applyHairStyle(opts.hairStyle);
    if (typeof opts.helmetOn === 'boolean') {
      helmetOn = opts.helmetOn;
      syncHelmetVisibility();
      lArm.handMesh.material = helmetOn ? gloveMat : skinMat;
      rArm.handMesh.material = helmetOn ? gloveMat : skinMat;
    }
  };

  // Per-rig kinetic animation state for non-skating stride phase & damped pose blending
  let lastElapsed = -1;
  let stridePhase = 0;
  let smoothSpeed = 0;
  let prevWorldYaw: number | null = null;
  let turnBank = 0;
  let wasAirborne = false;
  let landSquash = 0;
  let crouchBlend = 0;
  let sitBlend = 0;
  let phoneBlend = 0;
  let talkBlend = 0;
  let listenBlend = 0;
  let waveBlend = 0;
  let startleBlend = 0;
  let cheerBlend = 0;

  const damp = (cur: number, target: number, rate: number, dt: number) =>
    THREE.MathUtils.lerp(cur, target, 1 - Math.exp(-rate * dt));

  return {
    root,
    torsoGroup,
    headGroup,
    leftLeg: lLeg.hip,
    rightLeg: rLeg.hip,
    leftKnee: lLeg.knee,
    rightKnee: rLeg.knee,
    leftArm: lArm.shoulder,
    rightArm: rArm.shoulder,
    leftElbow: lArm.elbow,
    rightElbow: rArm.elbow,
    setColors: (jCol, hCol) => {
      jacketMat.color.set(jCol);
      if (jacketMat instanceof THREE.MeshPhysicalMaterial) {
        jacketMat.sheenColor.set(jCol).lerp(new THREE.Color('#FFFFFF'), 0.35);
      }
      helmetMat.color.set(hCol);
    },
    setAppearance,
    updateWalk: (speedMs, elapsed, headYaw = 0, action) => {
      const dt =
        lastElapsed < 0
          ? 0.016
          : THREE.MathUtils.clamp(elapsed - lastElapsed, 0.001, 0.06);
      lastElapsed = elapsed;

      const curYaw = root.rotation.y;
      if (prevWorldYaw !== null) {
        let dYaw = curYaw - prevWorldYaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        const yawRate = dYaw / Math.max(0.008, dt);
        const targetBank =
          THREE.MathUtils.clamp(yawRate * 0.032, -0.15, 0.15) *
          Math.min(1, smoothSpeed / 2.2);
        turnBank = damp(turnBank, targetBank, 10, dt);
      }
      prevWorldYaw = curYaw;

      const rawSpeed = Math.max(0, speedMs);
      smoothSpeed = damp(smoothSpeed, rawSpeed, rawSpeed > smoothSpeed ? 11 : 14, dt);

      if (wasAirborne && !action?.airborne) {
        landSquash = 1.0;
      }
      wasAirborne = Boolean(action?.airborne);
      if (landSquash > 0) {
        landSquash = Math.max(0, landSquash - dt * 5.0);
      }

      if (action?.knockedDown) {
        lLeg.hip.rotation.set(0.18, 0, -0.18);
        rLeg.hip.rotation.set(-0.12, 0, 0.22);
        lLeg.knee.rotation.x = 0.25;
        rLeg.knee.rotation.x = 0.35;
        lArm.shoulder.rotation.set(-0.35, 0, 0.65);
        rArm.shoulder.rotation.set(0.25, 0, -0.75);
        lArm.elbow.rotation.x = -0.35;
        rArm.elbow.rotation.x = -0.45;
        torsoGroup.rotation.set(0.05, 0, 0);
        torsoGroup.position.set(0, 0.98, 0);
        headGroup.rotation.set(0.15, 0.25, 0);
        return;
      }

      if (action?.attackKind && typeof action.attackProgress === 'number') {
        const p = THREE.MathUtils.clamp(action.attackProgress, 0, 1);
        const strike = Math.sin(p * Math.PI);
        const snap = Math.pow(strike, 0.7);

        if (action.attackKind === 'jab') {
          rArm.shoulder.rotation.set(-1.62 * snap, 0.1 * snap, -0.12);
          rArm.elbow.rotation.x = -0.12 - 0.5 * (1 - snap);
          lArm.shoulder.rotation.set(-0.92 * snap, 0, 0.24);
          lArm.elbow.rotation.x = -1.65 * snap;
          torsoGroup.rotation.set(0.12 * snap, 0.52 * snap, 0);
          lLeg.hip.rotation.set(-0.22 * snap, 0, -0.05);
          rLeg.hip.rotation.set(0.28 * snap, 0, 0.05);
          lLeg.knee.rotation.x = 0.22 * snap;
          rLeg.knee.rotation.x = 0.15 * snap;
        } else if (action.attackKind === 'hook') {
          lArm.shoulder.rotation.set(-1.38 * snap, -0.65 * snap, 0.58 * snap);
          lArm.elbow.rotation.x = -1.15 * snap;
          rArm.shoulder.rotation.set(-0.82 * snap, 0, -0.2);
          rArm.elbow.rotation.x = -1.45 * snap;
          torsoGroup.rotation.set(0.14 * snap, -0.62 * snap, 0);
          lLeg.hip.rotation.set(0.24 * snap, 0, -0.06);
          rLeg.hip.rotation.set(-0.24 * snap, 0, 0.06);
          lLeg.knee.rotation.x = 0.18 * snap;
          rLeg.knee.rotation.x = 0.22 * snap;
        } else {
          rLeg.hip.rotation.set(-1.48 * snap, 0, 0.08);
          rLeg.knee.rotation.x = 0.25 * (1 - snap);
          lLeg.hip.rotation.set(0.18 * snap, 0, -0.05);
          lLeg.knee.rotation.x = 0.22 * snap;
          lArm.shoulder.rotation.set(-0.75 * snap, 0, 0.35);
          rArm.shoulder.rotation.set(0.45 * snap, 0, -0.35);
          lArm.elbow.rotation.x = -1.2 * snap;
          rArm.elbow.rotation.x = -0.9 * snap;
          torsoGroup.rotation.set(-0.18 * snap, 0.32 * snap, 0);
        }
        torsoGroup.position.set(0, 0.98 - 0.04 * snap, 0);
        headGroup.rotation.y = headYaw - torsoGroup.rotation.y * 0.6;
        headGroup.rotation.x = 0.04;
        return;
      }

      if (action?.airborne) {
        lLeg.hip.rotation.x = damp(lLeg.hip.rotation.x, -0.55, 16, dt);
        lLeg.hip.rotation.z = damp(lLeg.hip.rotation.z, -0.05, 16, dt);
        rLeg.hip.rotation.x = damp(rLeg.hip.rotation.x, 0.28, 16, dt);
        rLeg.hip.rotation.z = damp(rLeg.hip.rotation.z, 0.05, 16, dt);
        lLeg.knee.rotation.x = damp(lLeg.knee.rotation.x, 0.92, 16, dt);
        rLeg.knee.rotation.x = damp(rLeg.knee.rotation.x, 0.65, 16, dt);
        lArm.shoulder.rotation.x = damp(lArm.shoulder.rotation.x, -1.15, 16, dt);
        lArm.shoulder.rotation.z = damp(lArm.shoulder.rotation.z, 0.32, 16, dt);
        rArm.shoulder.rotation.x = damp(rArm.shoulder.rotation.x, 0.42, 16, dt);
        rArm.shoulder.rotation.z = damp(rArm.shoulder.rotation.z, -0.32, 16, dt);
        lArm.elbow.rotation.x = damp(lArm.elbow.rotation.x, -0.68, 16, dt);
        rArm.elbow.rotation.x = damp(rArm.elbow.rotation.x, -0.82, 16, dt);
        torsoGroup.rotation.set(0.14, 0, turnBank * 0.5);
        torsoGroup.position.set(0, 0.96, 0);
        headGroup.rotation.y = headYaw;
        headGroup.rotation.x = -0.08;
        return;
      }

      // Smooth pose weights for crouch, sitting, phone & social gestures
      sitBlend = damp(sitBlend, action?.sitting ? 1 : 0, 14, dt);
      crouchBlend = damp(crouchBlend, !action?.sitting && action?.crouching ? 1 : 0, 14, dt);
      phoneBlend = damp(phoneBlend, !action?.sitting && action?.holdingPhone ? 1 : 0, 12, dt);
      talkBlend = damp(talkBlend, action?.talking ? 1 : 0, 10, dt);
      listenBlend = damp(listenBlend, !action?.talking && action?.listening ? 1 : 0, 10, dt);
      waveBlend = damp(waveBlend, action?.waving ? 1 : 0, 12, dt);
      startleBlend = damp(startleBlend, action?.reacting === 'startle' ? 1 : 0, 16, dt);
      cheerBlend = damp(cheerBlend, action?.reacting === 'cheer' ? 1 : 0, 12, dt);

      // Distance-locked stride phase prevents foot skating across walk/jog/sprint speeds
      const isSprint = smoothSpeed > 6.4;
      if (smoothSpeed > 0.14) {
        const strideLen = THREE.MathUtils.lerp(1.62, 2.52, THREE.MathUtils.clamp((smoothSpeed - 1.5) / 6.5, 0, 1));
        stridePhase = (stridePhase + (smoothSpeed / strideLen) * Math.PI * 2 * dt) % (Math.PI * 2);
      }

      const locWeight = THREE.MathUtils.clamp((smoothSpeed - 0.16) / 0.7, 0, 1) * (1 - sitBlend);
      const breathe = Math.sin(elapsed * 1.75);
      const shift = Math.sin(elapsed * 0.58);

      // Compute locomotion target poses (with analytical stance knee clearance & pelvis contact drop)
      const amp = THREE.MathUtils.clamp(smoothSpeed * 0.088, 0.12, isSprint ? 0.76 : 0.60) * (1 - crouchBlend * 0.42);
      const swing = Math.sin(stridePhase) * amp;
      const armSwing = Math.sin(stridePhase - 0.25) * amp * 0.72;
      const squatDepth = crouchBlend * 0.34 + landSquash * 0.055;
      const strideDrop = amp * amp * 0.055;
      const gaitBob = Math.abs(Math.sin(stridePhase)) * (isSprint ? 0.032 : 0.020) * locWeight;

      const lSwingClear = Math.max(0, -Math.cos(stridePhase + 0.18));
      const rSwingClear = Math.max(0, Math.cos(stridePhase + 0.18));
      const lStanceBend = Math.max(0, Math.sin(stridePhase)) * 0.16;
      const rStanceBend = Math.max(0, -Math.sin(stridePhase)) * 0.16;

      const locLHipX = swing - crouchBlend * 0.72;
      const locRHipX = -swing - crouchBlend * 0.72;
      const locLKneeX = lSwingClear * amp * 0.96 + lStanceBend + 0.06 + crouchBlend * 1.15 + landSquash * 0.35;
      const locRKneeX = rSwingClear * amp * 0.96 + rStanceBend + 0.06 + crouchBlend * 1.15 + landSquash * 0.35;

      const idleLHipX = 0.035 - crouchBlend * 0.88;
      const idleRHipX = -0.045 - crouchBlend * 0.88;
      const idleLKneeX = 0.035 + crouchBlend * 1.24 + landSquash * 0.35;
      const idleRKneeX = 0.065 + crouchBlend * 1.24 + landSquash * 0.35;

      const targetLHipX = THREE.MathUtils.lerp(idleLHipX, locLHipX, locWeight);
      const targetRHipX = THREE.MathUtils.lerp(idleRHipX, locRHipX, locWeight);
      const targetLKneeX = THREE.MathUtils.lerp(idleLKneeX, locLKneeX, locWeight);
      const targetRKneeX = THREE.MathUtils.lerp(idleRKneeX, locRKneeX, locWeight);

      const targetLArmX = THREE.MathUtils.lerp(0.035 + breathe * 0.016 - crouchBlend * 0.35, -armSwing - crouchBlend * 0.25, locWeight);
      const targetRArmX = THREE.MathUtils.lerp(-0.028 - breathe * 0.016 - crouchBlend * 0.35, armSwing - crouchBlend * 0.25, locWeight);
      const targetLElbowX = THREE.MathUtils.lerp(-0.25 - shift * 0.02 - crouchBlend * 0.55, -0.34 - Math.max(0, armSwing) * 0.56 - crouchBlend * 0.45, locWeight);
      const targetRElbowX = THREE.MathUtils.lerp(-0.27 + shift * 0.02 - crouchBlend * 0.55, -0.34 - Math.max(0, -armSwing) * 0.56 - crouchBlend * 0.45, locWeight);

      const targetTorsoX =
        THREE.MathUtils.lerp(0.02, isSprint ? 0.135 : 0.05, locWeight) +
        crouchBlend * 0.26 +
        landSquash * 0.12;
      const targetTorsoY = THREE.MathUtils.lerp(shift * 0.028, Math.sin(stridePhase) * 0.095, locWeight);
      const targetTorsoZ = THREE.MathUtils.lerp(shift * 0.012, Math.cos(stridePhase) * 0.026, locWeight) + turnBank;
      const targetTorsoPosY =
        0.98 +
        THREE.MathUtils.lerp(breathe * 0.0055, gaitBob - strideDrop, locWeight) -
        squatDepth -
        sitBlend * 0.36;

      // Apply sitBlend override on final limb targets
      const finalLHipX = THREE.MathUtils.lerp(targetLHipX, -1.38, sitBlend);
      const finalRHipX = THREE.MathUtils.lerp(targetRHipX, -1.38, sitBlend);
      const finalLKneeX = THREE.MathUtils.lerp(targetLKneeX, 1.42, sitBlend);
      const finalRKneeX = THREE.MathUtils.lerp(targetRKneeX, 1.42, sitBlend);
      // Social gesture layers (conversational hand motion, greeting wave, startle/cheer reactions)
      const gesturePhase = elapsed * 3.1 + (torsoGroup.id % 5) * 1.1;
      const talkL = Math.sin(gesturePhase) * 0.24;
      const talkR = Math.sin(gesturePhase * 1.18 + 1.4) * 0.28;
      const waveOsc = Math.sin(elapsed * 9.5 + (torsoGroup.id % 3));
      const cheerOsc = Math.sin(elapsed * 7.2 + (torsoGroup.id % 4));

      const finalLArmX =
        THREE.MathUtils.lerp(targetLArmX, -0.35, sitBlend) +
        talkBlend * (-0.52 + talkL) +
        listenBlend * -0.18 +
        startleBlend * -1.42 +
        cheerBlend * (-1.95 + cheerOsc * 0.35);
      const finalRArmX =
        THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(targetRArmX, -0.35, sitBlend),
          -0.92,
          phoneBlend,
        ) +
        talkBlend * (-0.58 + talkR) +
        listenBlend * -0.14 +
        waveBlend * -2.05 +
        startleBlend * -1.35 +
        cheerBlend * (-1.75 - cheerOsc * 0.32);

      const finalLElbowX =
        THREE.MathUtils.lerp(targetLElbowX, -0.68, sitBlend) +
        talkBlend * (-0.82 - Math.abs(talkL) * 0.45) +
        startleBlend * -0.85 +
        cheerBlend * -0.38;
      const finalRElbowX =
        THREE.MathUtils.lerp(
          THREE.MathUtils.lerp(targetRElbowX, -0.68, sitBlend),
          -1.22,
          phoneBlend,
        ) +
        talkBlend * (-0.86 - Math.abs(talkR) * 0.45) +
        waveBlend * (-0.55 + waveOsc * 0.22) +
        startleBlend * -0.92 +
        cheerBlend * -0.45;

      const rotRate = 18;
      lLeg.hip.rotation.x = damp(lLeg.hip.rotation.x, finalLHipX, rotRate, dt);
      rLeg.hip.rotation.x = damp(rLeg.hip.rotation.x, finalRHipX, rotRate, dt);
      lLeg.hip.rotation.z = damp(
        lLeg.hip.rotation.z,
        THREE.MathUtils.lerp(-0.038, -0.025 + Math.sin(stridePhase) * 0.015, locWeight) - sitBlend * 0.02,
        rotRate,
        dt,
      );
      rLeg.hip.rotation.z = damp(
        rLeg.hip.rotation.z,
        THREE.MathUtils.lerp(0.038, 0.025 + Math.sin(stridePhase) * 0.015, locWeight) + sitBlend * 0.02,
        rotRate,
        dt,
      );
      lLeg.knee.rotation.x = damp(lLeg.knee.rotation.x, finalLKneeX, rotRate, dt);
      rLeg.knee.rotation.x = damp(rLeg.knee.rotation.x, finalRKneeX, rotRate, dt);

      lArm.shoulder.rotation.x = damp(lArm.shoulder.rotation.x, finalLArmX, rotRate, dt);
      rArm.shoulder.rotation.x = damp(rArm.shoulder.rotation.x, finalRArmX, rotRate, dt);
      lArm.shoulder.rotation.y = damp(
        lArm.shoulder.rotation.y,
        Math.max(0, -armSwing) * 0.18 * locWeight + (1 - locWeight) * 0.04 + talkBlend * 0.18,
        rotRate,
        dt,
      );
      rArm.shoulder.rotation.y = damp(
        rArm.shoulder.rotation.y,
        -Math.max(0, armSwing) * 0.18 * locWeight - (1 - locWeight) * 0.04 - phoneBlend * 0.25 - talkBlend * 0.18,
        rotRate,
        dt,
      );
      lArm.shoulder.rotation.z = damp(
        lArm.shoulder.rotation.z,
        0.095 + crouchBlend * 0.08 + sitBlend * 0.05 + talkBlend * 0.12 + startleBlend * 0.34 + cheerBlend * 0.22,
        rotRate,
        dt,
      );
      rArm.shoulder.rotation.z = damp(
        rArm.shoulder.rotation.z,
        -0.095 - crouchBlend * 0.08 - sitBlend * 0.05 - phoneBlend * 0.08 - talkBlend * 0.12 - waveBlend * (0.48 + waveOsc * 0.28) - startleBlend * 0.34 - cheerBlend * 0.22,
        rotRate,
        dt,
      );
      lArm.elbow.rotation.x = damp(lArm.elbow.rotation.x, finalLElbowX, rotRate, dt);
      rArm.elbow.rotation.x = damp(rArm.elbow.rotation.x, finalRElbowX, rotRate, dt);

      torsoGroup.rotation.x = damp(
        torsoGroup.rotation.x,
        THREE.MathUtils.lerp(targetTorsoX, -0.08, sitBlend) - startleBlend * 0.16 + talkBlend * 0.04 + cheerBlend * 0.06,
        rotRate,
        dt,
      );
      torsoGroup.rotation.y = damp(
        torsoGroup.rotation.y,
        targetTorsoY * (1 - sitBlend) + talkBlend * Math.sin(gesturePhase * 0.6) * 0.09,
        rotRate,
        dt,
      );
      torsoGroup.rotation.z = damp(
        torsoGroup.rotation.z,
        targetTorsoZ * (1 - sitBlend) + listenBlend * Math.sin(elapsed * 1.4) * 0.03,
        rotRate,
        dt,
      );
      torsoGroup.position.set(
        THREE.MathUtils.lerp(shift * 0.009, Math.cos(stridePhase) * 0.012, locWeight) * (1 - sitBlend),
        damp(torsoGroup.position.y, targetTorsoPosY + cheerBlend * Math.abs(cheerOsc) * 0.03, 16, dt),
        sitBlend * 0.04 - crouchBlend * 0.04 - startleBlend * 0.03,
      );

      // Hip / pelvis ground-contact compensation so feet stay planted when crouching/sitting/landing
      const basePelvisY = 0.91 - squatDepth - sitBlend * 0.36;
      const baseBeltY = 0.975 - squatDepth - sitBlend * 0.36;
      const baseHipY = 0.865 - squatDepth - sitBlend * 0.36;
      pelvis.position.y = damp(pelvis.position.y, basePelvisY, 16, dt);
      belt.position.y = damp(belt.position.y, baseBeltY, 16, dt);
      buckle.position.y = belt.position.y;
      lLeg.hip.position.y = damp(lLeg.hip.position.y, baseHipY, 16, dt);
      rLeg.hip.position.y = lLeg.hip.position.y;

      const socialNod =
        listenBlend * Math.max(0, Math.sin(elapsed * 2.8 + (torsoGroup.id % 4))) * 0.14 +
        talkBlend * Math.sin(gesturePhase * 0.85) * 0.07;
      const idleHeadScan =
        (1 - locWeight) * (1 - Math.max(talkBlend, listenBlend)) * Math.sin(elapsed * 0.72) * 0.085;
      const targetHeadY = THREE.MathUtils.clamp(headYaw, -0.95, 0.95) - torsoGroup.rotation.y * 0.6 + idleHeadScan;
      const targetHeadX =
        THREE.MathUtils.lerp(
          Math.sin(elapsed * 0.95) * 0.018,
          isSprint ? -0.07 : -0.015,
          locWeight,
        ) -
        crouchBlend * 0.14 +
        phoneBlend * 0.28 +
        sitBlend * 0.03 +
        socialNod;

      headGroup.rotation.y = damp(headGroup.rotation.y, targetHeadY, 12, dt);
      headGroup.rotation.x = damp(headGroup.rotation.x, targetHeadX, 12, dt);
      headGroup.rotation.z = damp(
        headGroup.rotation.z,
        -torsoGroup.rotation.z * 0.65 + listenBlend * 0.08 * Math.sin(elapsed * 0.9 + (torsoGroup.id % 3)),
        12,
        dt,
      );

      // Natural involuntary eyelid blink (~every 3.85s)
      const blinkCycle = (elapsed + (torsoGroup.id % 7) * 0.53) % 3.85;
      const blinkAmt = blinkCycle < 0.14 ? Math.sin((blinkCycle / 0.14) * Math.PI) : 0;
      for (let i = 0; i < upperLids.length; i++) {
        upperLids[i].rotation.x = -0.25 - blinkAmt * 0.85;
      }

      if (action?.vaulting) {
        lLeg.hip.rotation.set(-1.12, 0, -0.08);
        rLeg.hip.rotation.set(0.32, 0, 0.08);
        lLeg.knee.rotation.x = 1.45;
        rLeg.knee.rotation.x = 0.72;
        lArm.shoulder.rotation.set(-1.45, 0, 0.18);
        rArm.shoulder.rotation.set(-1.25, 0, -0.22);
        lArm.elbow.rotation.x = -0.35;
        rArm.elbow.rotation.x = -0.45;
        torsoGroup.rotation.set(0.36, 0, 0);
        headGroup.rotation.x = -0.22;
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
