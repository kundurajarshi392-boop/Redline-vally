import * as THREE from 'three';
import { TrackSpline } from './TrackSpline';
import { GraphicsQuality, TrackLayoutId } from '../../types/game';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  createAsphaltBumpTexture,
  createBarkTexture,
  createFoliageTexture,
  createOrganicBoulderGeometry,
  createPalmTreeGeometries,
  createPineTreeGeometries,
  createTerrainDetailTextures,
} from '../world/ProceduralNature';
import { applyWetAsphaltPuddleShader } from '../shaders/WorldShaders';

export interface BuiltTrackEnvironment {
  root: THREE.Group;
  startLights: THREE.Mesh[];
  skyUniforms: {
    uTime: { value: number };
    uZenith: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uStarAlpha: { value: number };
  };
  treeFoliageMesh: THREE.InstancedMesh;
  setRoadWetness: (wetness: number) => void;
  updateTrackVisuals: (elapsed: number) => void;
  dispose: () => void;
}

function createAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base tarmac
  ctx.fillStyle = '#252830';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle aggregate grain
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 30 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle dual tire racing groove darkening
  const grooveGradL = ctx.createLinearGradient(120, 0, 210, 0);
  grooveGradL.addColorStop(0, 'rgba(12,14,18,0)');
  grooveGradL.addColorStop(0.5, 'rgba(12,14,18,0.28)');
  grooveGradL.addColorStop(1, 'rgba(12,14,18,0)');
  ctx.fillStyle = grooveGradL;
  ctx.fillRect(120, 0, 90, 512);

  const grooveGradR = ctx.createLinearGradient(302, 0, 392, 0);
  grooveGradR.addColorStop(0, 'rgba(12,14,18,0)');
  grooveGradR.addColorStop(0.5, 'rgba(12,14,18,0.28)');
  grooveGradR.addColorStop(1, 'rgba(12,14,18,0)');
  ctx.fillStyle = grooveGradR;
  ctx.fillRect(302, 0, 90, 512);

  // Crisp outer white boundary lines
  ctx.fillStyle = '#E5E7EB';
  ctx.fillRect(14, 0, 10, 512);
  ctx.fillRect(488, 0, 10, 512);

  // Subtle shoulder red/amber accent dashes near edges
  ctx.fillStyle = 'rgba(255, 59, 48, 0.35)';
  ctx.fillRect(28, 0, 3, 512);
  ctx.fillRect(481, 0, 3, 512);

  // Center dashed line
  ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
  ctx.fillRect(253, 30, 6, 175);
  ctx.fillRect(253, 286, 6, 175);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createKerbTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#D92626';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(0, 128, 128, 128);

  // Subtle rubber scuffing
  ctx.fillStyle = 'rgba(15,15,20,0.12)';
  for (let i = 0; i < 600; i++) {
    ctx.fillRect(Math.random() * 128, Math.random() * 256, 4, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBannerTexture(
  maxAnisotropy: number,
  layoutId: TrackLayoutId,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0F131A';
  ctx.fillRect(0, 0, 1024, 192);

  // Crimson racing stripe
  ctx.fillStyle = layoutId === 'coastal' ? '#0EA5E9' : layoutId === 'alpine' ? '#10B981' : '#FF3B30';
  ctx.fillRect(0, 0, 1024, 18);
  ctx.fillRect(0, 174, 1024, 18);

  // Checkered left/right blocks
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 4; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#F8FAFC' : '#1E293B';
      ctx.fillRect(24 + c * 22, 32 + r * 22, 22, 22);
      ctx.fillRect(912 + c * 22, 32 + r * 22, 22, 22);
    }
  }

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 62px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('REDLINE VALLEY', 512, 84);

  const sub =
    layoutId === 'coastal'
      ? 'SOLSTICE BAYWAY CIRCUIT  ·  KORSAKOV MOTORS'
      : layoutId === 'alpine'
        ? 'TIMBERCREST ALPINE LOOP  ·  KORSAKOV MOTORS'
        : 'SUNCREST CANYON CIRCUIT  ·  KORSAKOV MOTORS';
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(sub, 512, 138);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createCheckeredLineTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const cols = 16;
  const rows = 4;
  const cw = 512 / cols;
  const ch = 128 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#F8FAFC' : '#11151C';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function buildTrackEnvironment(
  spline: TrackSpline,
  maxAnisotropy: number,
  quality: GraphicsQuality,
  layoutId: TrackLayoutId = spline.layoutId,
): BuiltTrackEnvironment {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const samples = spline.samples;
  const n = samples.length;
  const halfW = spline.roadWidth * 0.5;

  // 1. Dynamic Sky Dome (Day / Golden Sunset / Night + Drifting Clouds)
  const skyUniforms = {
    uTime: { value: 0 },
    uZenith: { value: new THREE.Color('#1B68D1') },
    uHorizon: { value: new THREE.Color('#D5E7F7') },
    uSunDir: { value: new THREE.Vector3(0.45, 0.58, -0.68).normalize() },
    uStarAlpha: { value: 0 },
  };
  const skyGeo = new THREE.SphereGeometry(2200, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform float uStarAlpha;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 sky = mix(uHorizon, uZenith, smoothstep(0.0, 0.55, h));

        vec3 sunDir = normalize(uSunDir);
        float sunAmt = max(dot(dir, sunDir), 0.0);
        float sunHeight = clamp(sunDir.y + 0.15, 0.0, 1.0);
        sky += vec3(1.0, 0.84, 0.6) * pow(sunAmt, 12.0) * 0.38 * sunHeight;
        sky += vec3(1.0, 0.97, 0.88) * smoothstep(0.996, 0.9992, sunAmt) * 1.4 * sunHeight;

        if (uStarAlpha > 0.02 && dir.y > 0.05) {
          vec2 starUv = floor(dir.xz / (dir.y + 0.35) * 140.0);
          if (hash(starUv) > 0.992) {
            sky += vec3(0.92, 0.95, 1.0) * uStarAlpha * smoothstep(0.05, 0.25, dir.y);
          }
        }

        if (dir.y > 0.03) {
          vec2 cloudUv = dir.xz / (dir.y + 0.18) * 1.2 + vec2(uTime * 0.008, uTime * 0.003);
          float n1 = noise(cloudUv * 1.5);
          float n2 = noise(cloudUv * 3.2 + 4.1);
          float cloud = smoothstep(0.54, 0.82, n1 * 0.65 + n2 * 0.35);
          float horizonFade = smoothstep(0.03, 0.18, dir.y);
          vec3 cloudTint = mix(vec3(0.99, 0.99, 1.0), uHorizon * 1.1, uStarAlpha * 0.75);
          sky = mix(sky, cloudTint, cloud * 0.45 * horizonFade * (1.0 - uStarAlpha * 0.55));
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyMesh);
  disposables.push(skyGeo, skyMat);

  // 2. Valley Terrain Mesh
  const terrainSize = 2600;
  const terrainSegs = quality === 'low' ? 84 : 136;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const tPos = terrainGeo.attributes.position;
  const tColors = new Float32Array(tPos.count * 3);
  const cValleyGrass = new THREE.Color(
    layoutId === 'coastal' ? '#5E8A58' : layoutId === 'alpine' ? '#365C3B' : '#657B48',
  );
  const cDryEarth = new THREE.Color(
    layoutId === 'coastal' ? '#D6C39A' : layoutId === 'alpine' ? '#546E5A' : '#9D825D',
  );
  const cSandstone = new THREE.Color(
    layoutId === 'coastal' ? '#B9A47B' : layoutId === 'alpine' ? '#6D7A86' : '#B57953',
  );
  const cRidge = new THREE.Color(
    layoutId === 'coastal' ? '#7E8E7A' : layoutId === 'alpine' ? '#E2E8F0' : '#7C695A',
  );
  const tempCol = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i) + 100;
    const vz = tPos.getZ(i);
    tPos.setX(i, vx);
    const vy = spline.groundHeightAt(vx, vz);
    tPos.setY(i, vy);

    // Procedural biome coloration by elevation & noise
    const nVal = Math.sin(vx * 0.035) * Math.cos(vz * 0.035) * 0.5 + 0.5;
    if (layoutId === 'coastal' && vy < -0.8) {
      tempCol.copy(cDryEarth); // Sandy shoreline
    } else if (vy < 4) {
      tempCol.copy(cValleyGrass).lerp(cDryEarth, nVal * 0.65);
    } else if (vy < 18) {
      tempCol.copy(cDryEarth).lerp(cSandstone, THREE.MathUtils.clamp((vy - 4) / 14, 0, 1));
    } else {
      tempCol.copy(cSandstone).lerp(cRidge, THREE.MathUtils.clamp((vy - 18) / (layoutId === 'alpine' ? 32 : 45), 0, 1));
    }
    tColors[i * 3] = tempCol.r;
    tColors[i * 3 + 1] = tempCol.g;
    tColors[i * 3 + 2] = tempCol.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();

  const terrainDetail = createTerrainDetailTextures(maxAnisotropy);
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: terrainDetail.map,
    bumpMap: terrainDetail.bumpMap,
    bumpScale: 0.45,
    roughness: 0.94,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat, terrainDetail.map, terrainDetail.bumpMap);

  // Coastal Ocean Water Plane for Solstice Bayway
  let waterMesh: THREE.Mesh | null = null;
  if (layoutId === 'coastal') {
    const waterGeo = new THREE.PlaneGeometry(1800, 2600);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#0D5E8C',
      bumpMap: terrainDetail.bumpMap,
      bumpScale: 0.14,
      roughness: 0.14,
      metalness: 0.72,
      transparent: true,
      opacity: 0.92,
    });
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.set(920, -2.4, 0);
    root.add(waterMesh);
    disposables.push(waterGeo, waterMat);
  }

  // 3. Road Ribbon Geometry
  const roadPositions: number[] = [];
  const roadNormals: number[] = [];
  const roadUvs: number[] = [];
  const roadIndices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const leftX = s.position.x - s.right.x * halfW;
    const leftY = s.position.y - s.right.y * halfW + 0.04;
    const leftZ = s.position.z - s.right.z * halfW;

    const rightX = s.position.x + s.right.x * halfW;
    const rightY = s.position.y + s.right.y * halfW + 0.04;
    const rightZ = s.position.z + s.right.z * halfW;

    roadPositions.push(leftX, leftY, leftZ, rightX, rightY, rightZ);
    roadNormals.push(s.normal.x, s.normal.y, s.normal.z, s.normal.x, s.normal.y, s.normal.z);

    const vCoord = (i / n) * (spline.totalLength / 14);
    roadUvs.push(0, vCoord, 1, vCoord);

    if (i < n) {
      const base = i * 2;
      roadIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
  roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNormals, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(roadIndices);

  const asphaltTex = createAsphaltTexture(maxAnisotropy);
  const asphaltBump = createAsphaltBumpTexture(maxAnisotropy);
  const roadWetnessUniform = { value: 0 };
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    bumpMap: asphaltBump,
    bumpScale: 0.035,
    roughness: 0.78,
    metalness: 0.06,
  });
  applyWetAsphaltPuddleShader(roadMat, roadWetnessUniform, 'track');
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  root.add(roadMesh);
  disposables.push(roadGeo, roadMat, asphaltTex, asphaltBump);

  // 4. Racing Kerbs along curves
  const kerbTex = createKerbTexture(maxAnisotropy);
  const kerbMat = new THREE.MeshStandardMaterial({
    map: kerbTex,
    roughness: 0.65,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(kerbTex, kerbMat);

  const kerbPos: number[] = [];
  const kerbNorm: number[] = [];
  const kerbUv: number[] = [];
  const kerbIdx: number[] = [];
  let kerbVertCount = 0;

  const kerbWidth = 1.35;
  for (const side of [-1, 1]) {
    let inKerb = false;
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const next = samples[(i + 1) % n];
      const needsKerb = s.curvature > 0.0042;
      if (needsKerb) {
        const innerOffset = side * (halfW - 0.15);
        const outerOffset = side * (halfW + kerbWidth);
        const p0x = s.position.x + s.right.x * innerOffset;
        const p0y = s.position.y + s.right.y * innerOffset + 0.065;
        const p0z = s.position.z + s.right.z * innerOffset;

        const p1x = s.position.x + s.right.x * outerOffset;
        const p1y = s.position.y + s.right.y * outerOffset + 0.095;
        const p1z = s.position.z + s.right.z * outerOffset;

        const n0x = next.position.x + next.right.x * innerOffset;
        const n0y = next.position.y + next.right.y * innerOffset + 0.065;
        const n0z = next.position.z + next.right.z * innerOffset;

        const n1x = next.position.x + next.right.x * outerOffset;
        const n1y = next.position.y + next.right.y * outerOffset + 0.095;
        const n1z = next.position.z + next.right.z * outerOffset;

        const base = kerbVertCount;
        kerbPos.push(p0x, p0y, p0z, p1x, p1y, p1z, n0x, n0y, n0z, n1x, n1y, n1z);
        for (let k = 0; k < 4; k++) {
          kerbNorm.push(s.normal.x, s.normal.y, s.normal.z);
        }
        const v0 = i * 0.65;
        const v1 = (i + 1) * 0.65;
        kerbUv.push(0, v0, 1, v0, 0, v1, 1, v1);

        if (side > 0) {
          kerbIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        } else {
          kerbIdx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
        }
        kerbVertCount += 4;
        inKerb = true;
      } else {
        inKerb = false;
      }
      void inKerb;
    }
  }

  if (kerbVertCount > 0) {
    const kerbGeo = new THREE.BufferGeometry();
    kerbGeo.setAttribute('position', new THREE.Float32BufferAttribute(kerbPos, 3));
    kerbGeo.setAttribute('normal', new THREE.Float32BufferAttribute(kerbNorm, 3));
    kerbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(kerbUv, 2));
    kerbGeo.setIndex(kerbIdx);
    const kerbMesh = new THREE.Mesh(kerbGeo, kerbMat);
    kerbMesh.receiveShadow = true;
    root.add(kerbMesh);
    disposables.push(kerbGeo);
  }

  // 5. Guardrails (continuous low-profile barrier along outer safety perimeter)
  const railPos: number[] = [];
  const railNorm: number[] = [];
  const railIdx: number[] = [];
  let railVerts = 0;
  const railOffset = halfW + 3.2;
  const railHeight = 0.85;

  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i += 2) {
      const s = samples[i];
      const next = samples[(i + 2) % n];

      const ox = s.position.x + s.right.x * (side * railOffset);
      const oy = s.position.y + s.right.y * (side * railOffset);
      const oz = s.position.z + s.right.z * (side * railOffset);

      const nx = next.position.x + next.right.x * (side * railOffset);
      const ny = next.position.y + next.right.y * (side * railOffset);
      const nz = next.position.z + next.right.z * (side * railOffset);

      const base = railVerts;
      railPos.push(
        ox, oy, oz,
        ox, oy + railHeight, oz,
        nx, ny, nz,
        nx, ny + railHeight, nz,
      );
      const normX = -side * s.right.x;
      const normZ = -side * s.right.z;
      for (let k = 0; k < 4; k++) {
        railNorm.push(normX, 0.15, normZ);
      }
      if (side > 0) {
        railIdx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      } else {
        railIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
      railVerts += 4;
    }
  }

  const railGeo = new THREE.BufferGeometry();
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  railGeo.setAttribute('normal', new THREE.Float32BufferAttribute(railNorm, 3));
  railGeo.setIndex(railIdx);
  const railMat = new THREE.MeshStandardMaterial({
    color: '#94A3B8',
    metalness: 0.65,
    roughness: 0.35,
    side: THREE.DoubleSide,
  });
  const railMesh = new THREE.Mesh(railGeo, railMat);
  railMesh.castShadow = true;
  railMesh.receiveShadow = true;
  root.add(railMesh);
  disposables.push(railGeo, railMat);

  // 6. Start/Finish Checkered Line & Gantry Arch (at sample 65 on main straight)
  const startSample = spline.getSampleAtDistance(0);
  const gantryGroup = new THREE.Group();
  gantryGroup.position.copy(startSample.position);
  const headingAngle = Math.atan2(startSample.tangent.x, startSample.tangent.z);
  gantryGroup.rotation.y = headingAngle;

  // Checkered tarmac strip
  const checkTex = createCheckeredLineTexture(maxAnisotropy);
  const checkGeo = new THREE.PlaneGeometry(spline.roadWidth, 3.2);
  checkGeo.rotateX(-Math.PI / 2);
  const checkMat = new THREE.MeshStandardMaterial({
    map: checkTex,
    roughness: 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const checkMesh = new THREE.Mesh(checkGeo, checkMat);
  checkMesh.position.y = 0.06;
  checkMesh.receiveShadow = true;
  gantryGroup.add(checkMesh);
  disposables.push(checkTex, checkGeo, checkMat);

  // Steel towers & overhead bridge
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#1E242E',
    metalness: 0.75,
    roughness: 0.32,
  });
  const towerGeo = new THREE.BoxGeometry(0.9, 8.2, 0.9);
  const leftTower = new THREE.Mesh(towerGeo, steelMat);
  leftTower.position.set(-(halfW + 1.8), 4.1, 0);
  leftTower.castShadow = true;
  const rightTower = new THREE.Mesh(towerGeo, steelMat);
  rightTower.position.set(halfW + 1.8, 4.1, 0);
  rightTower.castShadow = true;

  const spanW = spline.roadWidth + 4.5;
  const bridgeGeo = new THREE.BoxGeometry(spanW, 1.9, 1.2);
  const bridgeMesh = new THREE.Mesh(bridgeGeo, steelMat);
  bridgeMesh.position.set(0, 7.6, 0);
  bridgeMesh.castShadow = true;

  const bannerTex = createBannerTexture(maxAnisotropy, layoutId);
  const bannerGeo = new THREE.PlaneGeometry(spanW - 0.8, 1.65);
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex,
    roughness: 0.45,
    metalness: 0.1,
  });
  const bannerFront = new THREE.Mesh(bannerGeo, bannerMat);
  bannerFront.position.set(0, 7.6, 0.62);
  const bannerBack = new THREE.Mesh(bannerGeo, bannerMat);
  bannerBack.position.set(0, 7.6, -0.62);
  bannerBack.rotation.y = Math.PI;

  gantryGroup.add(leftTower, rightTower, bridgeMesh, bannerFront, bannerBack);
  disposables.push(steelMat, towerGeo, bridgeGeo, bannerTex, bannerGeo, bannerMat);

  // 5 Race Start Lights
  const startLights: THREE.Mesh[] = [];
  const lightGeo = new THREE.SphereGeometry(0.24, 16, 12);
  for (let i = 0; i < 5; i++) {
    const lMat = new THREE.MeshStandardMaterial({
      color: '#220808',
      emissive: '#FF2A1F',
      emissiveIntensity: 0,
      roughness: 0.2,
    });
    const lMesh = new THREE.Mesh(lightGeo, lMat);
    lMesh.position.set(-2.4 + i * 1.2, 6.25, 0.65);
    gantryGroup.add(lMesh);
    startLights.push(lMesh);
    disposables.push(lMat);
  }
  disposables.push(lightGeo);
  root.add(gantryGroup);

  // 7. Main Straight Grandstand & Spectators
  const standGroup = new THREE.Group();
  const standSample = spline.getSampleAtDistance(spline.totalLength * 0.965);
  standGroup.position.copy(standSample.position);
  standGroup.rotation.y = Math.atan2(standSample.tangent.x, standSample.tangent.z);

  const concreteMat = new THREE.MeshStandardMaterial({ color: '#3B4250', roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#D92626', roughness: 0.4, metalness: 0.35 });
  const baseGeo = new THREE.BoxGeometry(10, 4.5, 42);
  const standMesh = new THREE.Mesh(baseGeo, concreteMat);
  standMesh.position.set(-(halfW + 11.5), 2.25, 0);
  standMesh.castShadow = true;
  standMesh.receiveShadow = true;

  const roofGeo = new THREE.BoxGeometry(12, 0.45, 44);
  const standRoof = new THREE.Mesh(roofGeo, roofMat);
  standRoof.position.set(-(halfW + 11.0), 8.2, 0);
  standRoof.rotation.z = -0.12;
  standRoof.castShadow = true;

  standGroup.add(standMesh, standRoof);
  root.add(standGroup);
  disposables.push(concreteMat, roofMat, baseGeo, roofGeo);

  // Instanced spectators in grandstand (human torso + head silhouette)
  const specCount = 90;
  const specTorso = new THREE.CylinderGeometry(0.18, 0.21, 0.62, 8);
  specTorso.translate(0, 0.31, 0);
  const specHead = new THREE.SphereGeometry(0.12, 8, 8);
  specHead.translate(0, 0.76, 0);
  const specGeo = mergeGeometries([specTorso.toNonIndexed(), specHead.toNonIndexed()]);
  specTorso.dispose();
  specHead.dispose();
  const specMat = new THREE.MeshStandardMaterial({ roughness: 0.82 });
  const specInst = new THREE.InstancedMesh(specGeo, specMat, specCount);
  const dummy = new THREE.Object3D();
  const specPalette = [
    new THREE.Color('#B91C1C'),
    new THREE.Color('#E2E8F0'),
    new THREE.Color('#1D4ED8'),
    new THREE.Color('#D97706'),
    new THREE.Color('#047857'),
  ];
  const specBases: Array<{ x: number; y: number; z: number; sc: number; phase: number }> = [];
  for (let i = 0; i < specCount; i++) {
    const row = Math.floor(i / 30);
    const col = i % 30;
    const bx = -(halfW + 8.5 + row * 2.1);
    const by = 2.25 + row * 1.1;
    const bz = -19 + col * 1.3 + (Math.random() - 0.5) * 0.4;
    const sc = 0.9 + Math.random() * 0.2;
    specBases.push({ x: bx, y: by, z: bz, sc, phase: i * 0.65 });
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    specInst.setMatrixAt(i, dummy.matrix);
    specInst.setColorAt(i, specPalette[i % specPalette.length]);
  }
  specInst.instanceMatrix.needsUpdate = true;
  if (specInst.instanceColor) specInst.instanceColor.needsUpdate = true;
  specInst.computeBoundingSphere();
  standGroup.add(specInst);
  disposables.push(specGeo, specMat);

  // 8. Instanced Realistic Multi-Tier Conifers & Coastal Palms (subtle natural breeze, no cartoon sway)
  const windTime = { value: 0 };
  const treeCount = quality === 'low' ? 130 : quality === 'medium' ? 220 : 310;
  const barkTex = createBarkTexture(maxAnisotropy);
  const foliageTex = createFoliageTexture(maxAnisotropy);
  const treeSpec = layoutId === 'coastal' ? createPalmTreeGeometries() : createPineTreeGeometries();
  const trunkGeo = treeSpec.trunkGeo;
  const foliageGeo = 'crownGeo' in treeSpec ? treeSpec.crownGeo : treeSpec.foliageGeo;

  const trunkMat = new THREE.MeshStandardMaterial({
    color: layoutId === 'coastal' ? '#7B634E' : '#6D513B',
    map: barkTex,
    bumpMap: barkTex,
    bumpScale: 0.05,
    roughness: 0.94,
  });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  trunkInst.castShadow = true;

  const foliageMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: foliageTex,
    roughness: 0.86,
    side: layoutId === 'coastal' ? THREE.DoubleSide : THREE.FrontSide,
  });
  foliageMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windTime;
    shader.vertexShader = `uniform float uWindTime;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float windFactor = max(0.0, (position.y - 3.0) * 0.009);
       transformed.x += sin(uWindTime * 1.15 + instanceMatrix[3][0] * 0.09 + instanceMatrix[3][2] * 0.09) * windFactor;
       transformed.z += cos(uWindTime * 0.95 + instanceMatrix[3][2] * 0.1) * windFactor * 0.55;`,
    );
  };
  const foliageInst = new THREE.InstancedMesh(foliageGeo, foliageMat, treeCount);
  foliageInst.castShadow = true;
  foliageInst.receiveShadow = true;

  let placedTrees = 0;
  let attempts = 0;
  while (placedTrees < treeCount && attempts < treeCount * 10) {
    attempts++;
    const rx = (Math.random() - 0.5) * 950 + 100;
    const rz = (Math.random() - 0.5) * 900;
    const proj = spline.projectPoint(rx, rz);
    if (Math.abs(proj.lateralOffset) < halfW + 14) continue;
    const gy = spline.groundHeightAt(rx, rz);
    if (gy > 38) continue;

    const sc = 0.82 + Math.random() * 0.42;
    dummy.position.set(rx, gy - 0.12, rz);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.9 + Math.random() * 0.25), sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(placedTrees, dummy.matrix);
    foliageInst.setMatrixAt(placedTrees, dummy.matrix);

    if (layoutId === 'coastal') {
      tempCol.setHSL(0.25 + (Math.random() - 0.5) * 0.04, 0.34, 0.31 + Math.random() * 0.08);
    } else if (layoutId === 'alpine') {
      tempCol.setHSL(0.32 + (Math.random() - 0.5) * 0.04, 0.28, 0.23 + Math.random() * 0.08);
    } else {
      tempCol.setHSL(0.26 + (Math.random() - 0.5) * 0.04, 0.3, 0.24 + Math.random() * 0.09);
    }
    foliageInst.setColorAt(placedTrees, tempCol);
    placedTrees++;
  }
  trunkInst.count = placedTrees;
  foliageInst.count = placedTrees;
  trunkInst.instanceMatrix.needsUpdate = true;
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  foliageInst.computeBoundingSphere();
  root.add(trunkInst, foliageInst);
  disposables.push(barkTex, foliageTex, trunkGeo, trunkMat, foliageGeo, foliageMat);

  // Canyon Boulders (organic sculpted sandstone outcrops)
  const rockCount = quality === 'low' ? 75 : 140;
  const rockGeo = createOrganicBoulderGeometry(2.2);
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#9C7356',
    map: terrainDetail.map,
    bumpMap: terrainDetail.bumpMap,
    bumpScale: 0.35,
    roughness: 0.93,
    metalness: 0.02,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;

  let placedRocks = 0;
  attempts = 0;
  while (placedRocks < rockCount && attempts < rockCount * 10) {
    attempts++;
    const rx = (Math.random() - 0.5) * 860 + 100;
    const rz = (Math.random() - 0.5) * 800;
    const proj = spline.projectPoint(rx, rz);
    if (Math.abs(proj.lateralOffset) < halfW + 10) continue;
    const gy = spline.groundHeightAt(rx, rz);

    dummy.position.set(rx, gy + 0.25, rz);
    dummy.rotation.set(Math.random() * 0.45, Math.random() * Math.PI * 2, Math.random() * 0.45);
    dummy.scale.set(
      0.65 + Math.random() * 1.5,
      0.5 + Math.random() * 0.95,
      0.65 + Math.random() * 1.5,
    );
    dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, dummy.matrix);

    tempCol.set('#9C7356').offsetHSL((Math.random() - 0.5) * 0.03, 0, (Math.random() - 0.5) * 0.12);
    rockInst.setColorAt(placedRocks, tempCol);
    placedRocks++;
  }
  rockInst.count = placedRocks;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  root.add(rockInst);
  disposables.push(rockGeo, rockMat);

  const specAnimDummy = new THREE.Object3D();

  return {
    root,
    startLights,
    skyUniforms,
    treeFoliageMesh: foliageInst,
    setRoadWetness: (wetness: number) => {
      const w = THREE.MathUtils.clamp(wetness, 0, 1);
      roadWetnessUniform.value = w;
      roadMat.roughness = THREE.MathUtils.lerp(0.78, 0.24, w);
      roadMat.metalness = THREE.MathUtils.lerp(0.06, 0.36, w);
      roadMat.envMapIntensity = THREE.MathUtils.lerp(1.0, 1.65, w);
    },
    updateTrackVisuals: (elapsed: number) => {
      skyUniforms.uTime.value = elapsed;
      windTime.value = elapsed;
      for (let i = 0; i < specBases.length; i++) {
        const b = specBases[i];
        const cheerBounce = Math.abs(Math.sin(elapsed * 4.8 + b.phase)) * 0.24;
        specAnimDummy.position.set(b.x, b.y + cheerBounce, b.z);
        specAnimDummy.rotation.set(0, Math.sin(elapsed * 2.2 + b.phase) * 0.15, 0);
        specAnimDummy.scale.setScalar(b.sc);
        specAnimDummy.updateMatrix();
        specInst.setMatrixAt(i, specAnimDummy.matrix);
      }
      specInst.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
