import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function seededRand(seedInit: number): () => number {
  let s = seedInit;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createTerrainDetailTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const cCtx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  // Neutral-bright organic ground grain that multiplies cleanly with vertex biome colors
  cCtx.fillStyle = '#EAEAEA';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const rand = seededRand(4201);
  // Broad organic soil/turf patches
  for (let i = 0; i < 180; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 16;
    const v = Math.round(212 + rand() * 38);
    cCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    cCtx.beginPath();
    cCtx.arc(x, y, r, 0, Math.PI * 2);
    cCtx.fill();

    const bv = Math.round(105 + rand() * 50);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.3)`;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Fine pebbles & grass/sand grit
  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 1 + rand() * 2.2;
    const shade = Math.round(188 + rand() * 64);
    cCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    cCtx.fillRect(x, y, w, w);

    const bShade = Math.round(80 + rand() * 96);
    bCtx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    bCtx.fillRect(x, y, w, w);
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(64, 64);
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(64, 64);
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

export function createAsphaltBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const rand = seededRand(8812);
  for (let i = 0; i < 7000; i++) {
    const v = Math.round(92 + rand() * 72);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }

  // Subtle asphalt tar expansion cracks
  ctx.strokeStyle = 'rgba(40,40,40,0.55)';
  ctx.lineWidth = 1.4;
  for (let c = 0; c < 4; c++) {
    let cx = rand() * size;
    let cy = rand() * size;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (rand() - 0.5) * 38;
      cy += 14 + rand() * 24;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBarkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#5B4330';
  ctx.fillRect(0, 0, size, size);

  const rand = seededRand(9921);
  for (let x = 0; x < size; x += 3) {
    const shade = 52 + Math.round(rand() * 44);
    ctx.fillStyle = `rgb(${shade + 22},${shade + 6},${shade - 6})`;
    ctx.fillRect(x, 0, 2, size);
  }
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(30,18,10,0.45)' : 'rgba(130,104,80,0.28)';
    ctx.fillRect(rand() * size, rand() * size, 2, 10 + rand() * 20);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createFoliageTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#B8C4A8';
  ctx.fillRect(0, 0, size, size);

  const rand = seededRand(5513);
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = Math.round(130 + rand() * 115);
    ctx.fillStyle = `rgba(${Math.round(v * 0.88)},${v},${Math.round(v * 0.78)},0.65)`;
    ctx.beginPath();
    ctx.ellipse(x, y, 2.5 + rand() * 3.5, 1.4 + rand() * 2.2, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBuildingFacadeTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = w;
  cCanvas.height = h;
  const cCtx = cCanvas.getContext('2d')!;

  const eCanvas = document.createElement('canvas');
  eCanvas.width = w;
  eCanvas.height = h;
  const eCtx = eCanvas.getContext('2d')!;

  // Concrete / steel spandrel frame
  cCtx.fillStyle = '#262E3B';
  cCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  const rand = seededRand(7731);
  const floorH = 22;
  const bayW = 24;
  for (let y = 10; y < h - 18; y += floorH) {
    // Horizontal architectural concrete spandrel band
    cCtx.fillStyle = '#333C4A';
    cCtx.fillRect(0, y + 15, w, 5);

    for (let x = 8; x < w - 12; x += bayW) {
      const litRoll = rand();
      // Realistic architectural glass (muted slate/blue-grey reflection by day)
      cCtx.fillStyle = litRoll > 0.72 ? '#475569' : litRoll > 0.3 ? '#1E293B' : '#2A3649';
      cCtx.fillRect(x, y, 18, 14);
      // Window frame mullion highlight
      cCtx.fillStyle = 'rgba(203, 213, 225, 0.16)';
      cCtx.fillRect(x, y, 18, 2);

      // Night interior office lights (warm tungsten + cool fluorescent mix, realistic occupancy)
      if (litRoll > 0.56) {
        const isWarm = rand() > 0.32;
        eCtx.fillStyle = isWarm ? '#FCD34D' : '#BAE6FD';
        eCtx.fillRect(x + 1, y + 1, 16, 12);
      } else if (litRoll > 0.42) {
        eCtx.fillStyle = '#475569';
        eCtx.fillRect(x + 1, y + 1, 16, 12);
      }
    }
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(eCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = maxAnisotropy;

  return { map, emissiveMap };
}

function prepForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  }
  return g;
}

/**
 * Multi-tier irregular conifer pine/cedar (eliminates single toy Disney cones!)
 */
export function createPineTreeGeometries(): {
  trunkGeo: THREE.BufferGeometry;
  foliageGeo: THREE.BufferGeometry;
} {
  const trunk = new THREE.CylinderGeometry(0.18, 0.44, 5.2, 8);
  trunk.translate(0, 2.6, 0);

  const rand = seededRand(31415);
  const tierSpecs = [
    { radius: 2.55, height: 3.1, y: 3.9, lobes: 9 },
    { radius: 2.15, height: 2.9, y: 5.5, lobes: 8 },
    { radius: 1.68, height: 2.7, y: 7.05, lobes: 8 },
    { radius: 1.1, height: 2.4, y: 8.5, lobes: 7 },
  ];

  const parts: THREE.BufferGeometry[] = [];
  for (let t = 0; t < tierSpecs.length; t++) {
    const spec = tierSpecs[t];
    const cone = new THREE.ConeGeometry(spec.radius, spec.height, spec.lobes * 2, 2);
    const pos = cone.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const radial = Math.hypot(x, z);
      if (radial > 0.25) {
        const ang = Math.atan2(z, x);
        // Star-lobed bough indentations + organic unevenness
        const boughWave = 0.8 + 0.26 * Math.sin(ang * spec.lobes + t * 1.4);
        const jitter = 0.9 + rand() * 0.22;
        pos.setX(i, x * boughWave * jitter);
        pos.setZ(i, z * boughWave * jitter);
        // Droop outer branch tips downward naturally
        pos.setY(i, y - radial * 0.14 + (rand() - 0.5) * 0.2);
      }
    }
    cone.computeVertexNormals();
    cone.rotateY(t * 0.72);
    cone.translate((rand() - 0.5) * 0.16, spec.y, (rand() - 0.5) * 0.16);
    parts.push(prepForMerge(cone));
    cone.dispose();
  }

  const foliageGeo = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return { trunkGeo: trunk, foliageGeo };
}

/**
 * California Fan Palm (curved ringed trunk + arched splayed palm fronds)
 */
export function createPalmTreeGeometries(): {
  trunkGeo: THREE.BufferGeometry;
  crownGeo: THREE.BufferGeometry;
} {
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.28, 3.0, 0.12),
    new THREE.Vector3(0.62, 6.4, 0.22),
    new THREE.Vector3(0.84, 9.6, 0.15),
  ]);
  const trunkRaw = new THREE.TubeGeometry(trunkCurve, 12, 0.28, 8, false);
  const tPos = trunkRaw.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const y = tPos.getY(i);
    const pt = trunkCurve.getPoint(THREE.MathUtils.clamp(y / 9.6, 0, 1));
    const taper = THREE.MathUtils.lerp(1.22, 0.68, THREE.MathUtils.clamp(y / 9.6, 0, 1));
    tPos.setX(i, pt.x + (tPos.getX(i) - pt.x) * taper);
    tPos.setZ(i, pt.z + (tPos.getZ(i) - pt.z) * taper);
  }
  trunkRaw.computeVertexNormals();

  // Build crown at top of trunk (0.84, 9.55, 0.15)
  const parts: THREE.BufferGeometry[] = [];
  const frondShape = new THREE.Shape();
  frondShape.moveTo(0, 0);
  frondShape.quadraticCurveTo(0.42, 0.7, 0.55, 1.8);
  frondShape.quadraticCurveTo(0.32, 2.8, 0.0, 3.45);
  frondShape.quadraticCurveTo(-0.32, 2.8, -0.55, 1.8);
  frondShape.quadraticCurveTo(-0.42, 0.7, 0, 0);

  const baseFrond = new THREE.ShapeGeometry(frondShape, 6);
  // Arch the frond outward (+Z) & droop toward tip
  const fPos = baseFrond.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const fx = fPos.getX(i);
    const fy = fPos.getY(i); // 0..3.45 along blade
    const t = fy / 3.45;
    const archY = Math.sin(t * Math.PI * 0.85) * 0.85 - t * t * 1.45;
    // Slight V-fold along midrib
    const vFold = -Math.abs(fx) * 0.25;
    fPos.setXYZ(i, fx, archY + vFold, fy);
  }
  baseFrond.computeVertexNormals();

  const totalFronds = 11;
  for (let f = 0; f < totalFronds; f++) {
    const ring = f < 5 ? 0 : 1;
    const countInRing = ring === 0 ? 5 : 6;
    const idxInRing = ring === 0 ? f : f - 5;
    const yaw = (idxInRing / countInRing) * Math.PI * 2 + ring * 0.52;
    const pitch = ring === 0 ? -0.35 : 0.12;
    const scale = ring === 0 ? 0.85 : 1.05;

    const copy = prepForMerge(baseFrond);
    copy.scale(scale, scale, scale);
    copy.rotateX(pitch);
    copy.rotateY(yaw);
    copy.translate(0.84, 9.55, 0.15);
    parts.push(copy);
  }
  baseFrond.dispose();

  const crownGeo = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return { trunkGeo: trunkRaw, crownGeo };
}

/**
 * California Valley Oak / Boulevard Tree (forked trunk + broad organic multi-lobe canopy)
 */
export function createOakTreeGeometries(): {
  trunkGeo: THREE.BufferGeometry;
  foliageGeo: THREE.BufferGeometry;
} {
  const trunkParts: THREE.BufferGeometry[] = [];
  const mainStem = new THREE.CylinderGeometry(0.26, 0.44, 3.3, 8);
  mainStem.translate(0, 1.65, 0);
  trunkParts.push(prepForMerge(mainStem));
  mainStem.dispose();

  const boughs: Array<[number, number, number]> = [
    [0.42, 0.2, 0.5],
    [-0.38, 2.3, 0.4],
    [0.35, 4.2, -0.35],
  ];
  for (const [tilt, yaw, off] of boughs) {
    const b = new THREE.CylinderGeometry(0.14, 0.24, 2.2, 6);
    b.translate(0, 1.1, 0);
    b.rotateZ(tilt);
    b.rotateY(yaw);
    b.translate(off * 0.2, 2.6, 0);
    trunkParts.push(prepForMerge(b));
    b.dispose();
  }
  const trunkGeo = mergeGeometries(trunkParts);
  trunkParts.forEach((p) => p.dispose());

  const rand = seededRand(61209);
  const lobeSpecs: Array<[number, number, number, number]> = [
    [0, 5.2, 0, 2.35],
    [-1.4, 4.5, 0.85, 1.75],
    [1.45, 4.6, 0.65, 1.8],
    [0.35, 4.4, -1.35, 1.78],
    [-0.5, 5.9, -0.2, 1.65],
  ];
  const folParts: THREE.BufferGeometry[] = [];
  for (const [lx, ly, lz, lr] of lobeSpecs) {
    const ico = new THREE.IcosahedronGeometry(lr, 1);
    const p = ico.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const jitter = 0.86 + rand() * 0.28;
      p.setXYZ(i, p.getX(i) * jitter, p.getY(i) * (0.76 + rand() * 0.18), p.getZ(i) * jitter);
    }
    ico.computeVertexNormals();
    ico.translate(lx, ly, lz);
    folParts.push(prepForMerge(ico));
    ico.dispose();
  }
  const foliageGeo = mergeGeometries(folParts);
  folParts.forEach((p) => p.dispose());
  return { trunkGeo, foliageGeo };
}

/**
 * Stucco, brick & weathered architectural concrete texture pair (albedo + bump)
 */
export function createArchitectureTextures(maxAnisotropy: number): {
  stuccoMap: THREE.CanvasTexture;
  stuccoBump: THREE.CanvasTexture;
  brickMap: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
} {
  const size = 256;
  const sCol = document.createElement('canvas');
  sCol.width = size;
  sCol.height = size;
  const sc = sCol.getContext('2d')!;
  const sBmp = document.createElement('canvas');
  sBmp.width = size;
  sBmp.height = size;
  const sb = sBmp.getContext('2d')!;

  sc.fillStyle = '#DEDAD3';
  sc.fillRect(0, 0, size, size);
  sb.fillStyle = '#808080';
  sb.fillRect(0, 0, size, size);

  const rand = seededRand(7104);
  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 205 + Math.round(rand() * 35);
    sc.fillStyle = `rgb(${v},${v - 2},${v - 5})`;
    sc.fillRect(x, y, 2, 2);
    const bv = 96 + Math.round(rand() * 64);
    sb.fillStyle = `rgb(${bv},${bv},${bv})`;
    sb.fillRect(x, y, 2, 2);
  }
  // Subtle concrete panel reveal lines
  sc.strokeStyle = 'rgba(0,0,0,0.12)';
  sc.lineWidth = 2;
  sb.strokeStyle = '#555555';
  sb.lineWidth = 2;
  for (const gy of [64, 128, 192]) {
    sc.beginPath();
    sc.moveTo(0, gy);
    sc.lineTo(size, gy);
    sc.stroke();
    sb.beginPath();
    sb.moveTo(0, gy);
    sb.lineTo(size, gy);
    sb.stroke();
  }

  // Brick/Clapboard texture for commercial storefronts & cozy houses
  const bCol = document.createElement('canvas');
  bCol.width = size;
  bCol.height = size;
  const bc = bCol.getContext('2d')!;
  const bBmp = document.createElement('canvas');
  bBmp.width = size;
  bBmp.height = size;
  const bb = bBmp.getContext('2d')!;

  bc.fillStyle = '#6B7280'; // Mortar base
  bc.fillRect(0, 0, size, size);
  bb.fillStyle = '#4A4A4A';
  bb.fillRect(0, 0, size, size);

  const rowH = 16;
  const brickW = 32;
  for (let r = 0; r < size / rowH; r++) {
    const offset = (r % 2) * (brickW / 2);
    for (let c = -1; c < size / brickW + 1; c++) {
      const shade = 152 + Math.round(rand() * 44);
      bc.fillStyle = `rgb(${shade},${Math.round(shade * 0.92)},${Math.round(shade * 0.86)})`;
      bc.fillRect(c * brickW + offset + 2, r * rowH + 2, brickW - 3, rowH - 3);
      const bShade = 135 + Math.round(rand() * 35);
      bb.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
      bb.fillRect(c * brickW + offset + 2, r * rowH + 2, brickW - 3, rowH - 3);
    }
  }

  const stuccoMap = new THREE.CanvasTexture(sCol);
  stuccoMap.colorSpace = THREE.SRGBColorSpace;
  stuccoMap.wrapS = THREE.RepeatWrapping;
  stuccoMap.wrapT = THREE.RepeatWrapping;
  stuccoMap.repeat.set(2, 2);
  stuccoMap.anisotropy = maxAnisotropy;

  const stuccoBump = new THREE.CanvasTexture(sBmp);
  stuccoBump.wrapS = THREE.RepeatWrapping;
  stuccoBump.wrapT = THREE.RepeatWrapping;
  stuccoBump.repeat.set(2, 2);
  stuccoBump.anisotropy = maxAnisotropy;

  const brickMap = new THREE.CanvasTexture(bCol);
  brickMap.colorSpace = THREE.SRGBColorSpace;
  brickMap.wrapS = THREE.RepeatWrapping;
  brickMap.wrapT = THREE.RepeatWrapping;
  brickMap.repeat.set(3, 2);
  brickMap.anisotropy = maxAnisotropy;

  const brickBump = new THREE.CanvasTexture(bBmp);
  brickBump.wrapS = THREE.RepeatWrapping;
  brickBump.wrapT = THREE.RepeatWrapping;
  brickBump.repeat.set(3, 2);
  brickBump.anisotropy = maxAnisotropy;

  return { stuccoMap, stuccoBump, brickMap, brickBump };
}

/**
 * Interior Hardwood Plank Floor & Woven Herringbone Area Rug Textures
 */
export function createInteriorTextures(): {
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  rugMap: THREE.CanvasTexture;
} {
  const size = 256;
  const wCol = document.createElement('canvas');
  wCol.width = size;
  wCol.height = size;
  const wc = wCol.getContext('2d')!;
  const wBmp = document.createElement('canvas');
  wBmp.width = size;
  wBmp.height = size;
  const wb = wBmp.getContext('2d')!;

  const rand = seededRand(8123);
  const plankH = 32;
  for (let row = 0; row < size / plankH; row++) {
    const base = 158 + Math.round(rand() * 34);
    wc.fillStyle = `rgb(${base},${Math.round(base * 0.78)},${Math.round(base * 0.6)})`;
    wc.fillRect(0, row * plankH, size, plankH);
    wb.fillStyle = '#909090';
    wb.fillRect(0, row * plankH, size, plankH);

    // Subtle wood grain fibers
    for (let g = 0; g < 18; g++) {
      wc.fillStyle = g % 2 === 0 ? 'rgba(60,32,14,0.08)' : 'rgba(255,235,205,0.06)';
      wc.fillRect(0, row * plankH + rand() * plankH, size, 1.5);
    }

    // Plank seams
    wc.fillStyle = 'rgba(25,14,8,0.45)';
    wc.fillRect(0, row * plankH, size, 2);
    wb.fillStyle = '#404040';
    wb.fillRect(0, row * plankH, size, 2);

    const jointX = ((row * 97) % 180) + 32;
    wc.fillRect(jointX, row * plankH, 2, plankH);
    wb.fillRect(jointX, row * plankH, 2, plankH);
  }

  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256;
  rCanvas.height = 256;
  const rc = rCanvas.getContext('2d')!;
  rc.fillStyle = '#2B303A';
  rc.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      rc.fillStyle = (x + y) % 8 === 0 ? 'rgba(226,232,240,0.12)' : 'rgba(15,23,42,0.22)';
      rc.fillRect(x, y, 3, 3);
    }
  }
  rc.strokeStyle = 'rgba(226,232,240,0.28)';
  rc.lineWidth = 6;
  rc.strokeRect(14, 14, 228, 228);

  const woodMap = new THREE.CanvasTexture(wCol);
  woodMap.colorSpace = THREE.SRGBColorSpace;
  woodMap.wrapS = THREE.RepeatWrapping;
  woodMap.wrapT = THREE.RepeatWrapping;
  woodMap.repeat.set(4, 4);

  const woodBump = new THREE.CanvasTexture(wBmp);
  woodBump.wrapS = THREE.RepeatWrapping;
  woodBump.wrapT = THREE.RepeatWrapping;
  woodBump.repeat.set(4, 4);

  const rugMap = new THREE.CanvasTexture(rCanvas);
  rugMap.colorSpace = THREE.SRGBColorSpace;
  rugMap.wrapS = THREE.RepeatWrapping;
  rugMap.wrapT = THREE.RepeatWrapping;
  return { woodMap, woodBump, rugMap };
}

/**
 * Natural Craggy Sandstone / Granite Boulder (no faceted low-poly toy crystals)
 */
export function createOrganicBoulderGeometry(radius = 2.4): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n1 = Math.sin(x * 1.15 + z * 0.9) * Math.cos(y * 1.4);
    const n2 = Math.sin(z * 2.1 - y * 1.7) * 0.14;
    const scale = 0.86 + n1 * 0.22 + n2;
    const strata = Math.abs(y) < radius * 0.25 ? 1.08 : 0.92;
    pos.setXYZ(i, x * scale * strata, y * (0.72 + n1 * 0.15), z * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

