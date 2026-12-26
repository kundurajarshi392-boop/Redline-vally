import * as THREE from 'three';
import { OpenWorldMap } from './OpenWorldMap';
import {
  WORLD_BUSINESSES,
  WORLD_HOUSES,
  WORLD_TOKENS,
  WORLD_ZONES,
} from '../../data/phase3WorldContent';
import {
  INITIAL_CONSTRUCTION_BLUEPRINTS,
  VALLEY_TRANSIT_STOPS,
} from '../../data/worldInfinityData';
import { GraphicsQuality, RacerHairStyle, SeasonType } from '../../types/game';
import { buildCharacterModel, CharacterModelRig } from '../vehicles/CharacterModelBuilder';
import {
  applyOceanWaterShader,
  applyWetAsphaltPuddleShader,
  OceanWaterUniforms,
} from '../shaders/WorldShaders';
import {
  createArchitectureTextures,
  createAsphaltBumpTexture,
  createBarkTexture,
  createBuildingFacadeTextures,
  createFoliageTexture,
  createOakTreeGeometries,
  createOrganicBoulderGeometry,
  createPalmTreeGeometries,
  createPineTreeGeometries,
  createTerrainDetailTextures,
} from './ProceduralNature';

export interface BusinessAnchor {
  id: string;
  x: number;
  y: number;
  z: number;
  doorX: number;
  doorZ: number;
}

export interface TransitStopAnchor {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
}

export interface WorldCollider {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  yaw: number;
  height: number;
  radius?: number;
  kind?: 'building' | 'prop' | 'tree' | 'rock' | 'bench' | 'pole';
}

export interface WorldBench {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface ShopkeeperAnchor {
  id: string;
  rig: CharacterModelRig;
  phase: number;
  baseRotY: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  talkingToPedId: string | null;
  talkingRole: 'speaker' | 'listener';
  startleTimer: number;
  lookTargetX?: number;
  lookTargetZ?: number;
}

export interface DestructibleProp {
  id: string;
  kind: 'hydrant' | 'crate' | 'cone';
  x: number;
  y: number;
  z: number;
  mesh: THREE.Object3D;
  hit: boolean;
  respawnTimer: number;
  waterSprayTimer: number;
}

export interface WorldPedestrian {
  id: string;
  rig: CharacterModelRig;
  x: number;
  y: number;
  z: number;
  heading: number;
  vx: number;
  vy: number;
  vz: number;
  hp: number;
  maxHp: number;
  isFighter: boolean;
  personality?: 'calm' | 'commuter' | 'shopper' | 'athlete' | 'brawler';
  state: 'walking' | 'phone' | 'sitting' | 'socializing' | 'shopping' | 'greeting' | 'fleeing' | 'fighting' | 'knocked' | 'witnessing';
  knockTimer: number;
  pitch: number;
  roll: number;
  spinVel: number;
  attackCooldown: number;
  attackAnimTimer: number;
  baseSampleIdx: number;
  side: -1 | 1;
  latOffset: number;
  spanSamples: number;
  speed: number;
  phase: number;
  stateTimer?: number;
  benchIndex?: number;
  headLookYaw?: number;
  walkDist?: number;
  dirSign?: 1 | -1;
  partnerId?: string | null;
  shopkeeperIdx?: number | null;
  chatCooldown?: number;
  chatTimer?: number;
  chatRole?: 'speaker' | 'listener';
  witnessTimer?: number;
  witnessKind?: 'startle' | 'cheer';
  witnessX?: number;
  witnessZ?: number;
  phoneCooldown?: number;
  curSpeed?: number;
}

export interface TrafficSignalNode {
  id: string;
  sampleIdx: number;
  distanceAlongTrack: number;
  x: number;
  z: number;
  phaseOffset: number;
  state: 'green' | 'amber' | 'red';
  pedWalkActive: boolean;
}

export interface BuiltOpenWorld {
  root: THREE.Group;
  skyUniforms: {
    uTime: { value: number };
    uZenith: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uStarAlpha: { value: number };
  };
  waterMesh: THREE.Mesh;
  buildingWindowMat: THREE.MeshStandardMaterial;
  lampBulbMat: THREE.MeshStandardMaterial;
  tokenMeshes: Map<string, THREE.Mesh>;
  houseDoorPads: Map<string, THREE.Mesh>;
  businessDoorPads: Map<string, THREE.Mesh>;
  businessAnchors: Map<string, BusinessAnchor>;
  busStops: TransitStopAnchor[];
  pedestrians: WorldPedestrian[];
  shopkeepers: ShopkeeperAnchor[];
  trafficSignals: TrafficSignalNode[];
  colliders: WorldCollider[];
  benches: WorldBench[];
  destructibles: DestructibleProp[];
  setRoadWetness: (wetness: number) => void;
  setDeliveryTarget: (target: { x: number; z: number } | null) => void;
  setWaypointTarget: (target: { x: number; z: number } | null) => void;
  updateVisuals: (
    elapsed: number,
    nightFactor: number,
    collectedIds: string[],
    focusX?: number,
    focusZ?: number,
    options?: {
      windStrength?: number;
      season?: SeasonType;
      constructionStages?: Record<string, 0 | 1 | 2 | 3>;
      openBusinessIds?: Set<string>;
      pedestrianDetailRadius?: number;
      pedestrianUpdateStride?: number;
    },
  ) => void;
  dispose: () => void;
}

function createHighwayTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#252932';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 16000; i++) {
    const v = 30 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  // Subtle realistic rubber tire-track wear along left & right driving lanes
  for (const laneX of [130, 382]) {
    const g = ctx.createLinearGradient(laneX - 54, 0, laneX + 54, 0);
    g.addColorStop(0, 'rgba(10, 12, 16, 0)');
    g.addColorStop(0.5, 'rgba(10, 12, 16, 0.28)');
    g.addColorStop(1, 'rgba(10, 12, 16, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(laneX - 54, 0, 108, 512);
  }

  // Slightly weathered edge lines
  ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
  ctx.fillRect(18, 0, 8, 512);
  ctx.fillRect(486, 0, 8, 512);

  // Double amber center divider
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(247, 0, 5, 512);
  ctx.fillRect(260, 0, 5, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createSidewalkTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#6B7280';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 4200; i++) {
    const v = 92 + Math.floor(Math.random() * 30);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  // Paving slab seams & concrete curb stone edges
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
  ctx.lineWidth = 3;
  for (let y = 0; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(0, 0, 18, 256);
  ctx.fillRect(238, 0, 18, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBusinessSignTexture(
  name: string,
  category: string,
  accentColor: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0B0F17';
  ctx.fillRect(0, 0, 512, 128);

  ctx.fillStyle = accentColor;
  ctx.fillRect(0, 0, 512, 10);
  ctx.fillRect(0, 118, 512, 10);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(category.toUpperCase(), 256, 40);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 34px "Chakra Petch", sans-serif';
  ctx.fillText(name.slice(0, 26), 256, 88);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createHighwayOverheadSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0B462B';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 28px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SKYLINE PLAZA   |   COASTAL HWY', 256, 48);
  ctx.fillStyle = '#FACC15';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('◀ DOWNTOWN GRID          RED MESA / PASS ▶', 256, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createSpeedSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 128, 160);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 116, 148);
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SPEED', 64, 34);
  ctx.fillText('LIMIT', 64, 58);
  ctx.font = '700 58px "Chakra Petch", sans-serif';
  ctx.fillText('55', 64, 122);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildOpenWorld(
  worldMap: OpenWorldMap,
  maxAnisotropy: number,
  quality: GraphicsQuality,
): BuiltOpenWorld {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. Dynamic Day-Night Sky Dome
  const skyUniforms = {
    uTime: { value: 0 },
    uZenith: { value: new THREE.Color('#1B68D1') },
    uHorizon: { value: new THREE.Color('#CFE4F7') },
    uSunDir: { value: new THREE.Vector3(0.45, 0.58, -0.68).normalize() },
    uStarAlpha: { value: 0 },
  };
  const skyGeo = new THREE.SphereGeometry(2400, 32, 20);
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

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 sky = mix(uHorizon, uZenith, smoothstep(0.0, 0.58, h));

        vec3 sunDir = normalize(uSunDir);
        float sunAmt = max(dot(dir, sunDir), 0.0);
        float sunHeight = clamp(sunDir.y + 0.18, 0.0, 1.0);
        sky += vec3(1.0, 0.80, 0.52) * pow(sunAmt, 9.0) * 0.42 * sunHeight;
        sky += vec3(1.0, 0.96, 0.88) * smoothstep(0.9965, 0.9994, sunAmt) * 1.45 * sunHeight;

        if (uStarAlpha > 0.02 && dir.y > 0.04) {
          vec2 starUv = floor(dir.xz / (dir.y + 0.35) * 145.0);
          float s = hash(starUv);
          if (s > 0.992) {
            sky += vec3(0.92, 0.95, 1.0) * uStarAlpha * smoothstep(0.04, 0.25, dir.y);
          }
        }

        if (dir.y > 0.02) {
          vec2 cloudUv = dir.xz / (dir.y + 0.18) * 1.15 + vec2(uTime * 0.0055, uTime * 0.0022);
          float c = fbm(cloudUv * 1.35);
          float cloudMask = smoothstep(0.50, 0.78, c);
          float horizonFade = smoothstep(0.02, 0.16, dir.y);
          vec3 cloudLit = mix(vec3(0.98, 0.98, 1.0), uHorizon * 1.12, uStarAlpha * 0.72);
          cloudLit += vec3(1.0, 0.78, 0.55) * pow(sunAmt, 4.0) * 0.25 * sunHeight;
          sky = mix(sky, cloudLit, cloudMask * 0.48 * horizonFade * (1.0 - uStarAlpha * 0.55));
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyMesh);
  disposables.push(skyGeo, skyMat);

  // 2. Multi-Biome Terrain (2600m x 2600m)
  const terrainSegs = quality === 'low' ? 96 : 152;
  const terrainGeo = new THREE.PlaneGeometry(2600, 2600, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);

  const cCity = new THREE.Color('#334155');
  const cCoast = new THREE.Color('#D6BE93');
  const cVillage = new THREE.Color('#5A8A45');
  const cForest = new THREE.Color('#2F5C33');
  const cDesert = new THREE.Color('#BA784E');
  const cMountain = new THREE.Color('#6B707B');
  const cSnow = new THREE.Color('#E8EEF5');
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = worldMap.groundHeightAt(vx, vz);
    posAttr.setY(i, vy);

    const zone = worldMap.getZoneAt(vx, vz);
    if (zone === 'neon-city') tmpColor.copy(cCity);
    else if (zone === 'coastal-highway') tmpColor.copy(cCoast).lerp(cVillage, 0.2);
    else if (zone === 'village') tmpColor.copy(cVillage);
    else if (zone === 'forest') tmpColor.copy(cForest);
    else if (zone === 'desert') tmpColor.copy(cDesert);
    else if (zone === 'mountain-pass') tmpColor.copy(cMountain).lerp(cForest, vy < 12 ? 0.45 : 0.1);
    else tmpColor.copy(vy > 14 ? cSnow : cMountain);

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainDetail = createTerrainDetailTextures(maxAnisotropy);
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: terrainDetail.map,
    bumpMap: terrainDetail.bumpMap,
    bumpScale: 0.45,
    roughness: 0.93,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat, terrainDetail.map, terrainDetail.bumpMap);

  // 3. Coastal Ocean Water Plane on West Coast (animated Gerstner waves, Fresnel sky reflection & surf foam)
  const waterSegs = quality === 'low' ? 24 : 52;
  const waterGeo = new THREE.PlaneGeometry(1400, 2600, waterSegs, waterSegs);
  waterGeo.rotateX(-Math.PI / 2);
  const waterBumpCanvas = document.createElement('canvas');
  waterBumpCanvas.width = 128;
  waterBumpCanvas.height = 128;
  const wbCtx = waterBumpCanvas.getContext('2d')!;
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 3) {
    for (let x = 0; x < 128; x += 3) {
      const wave = 128 + Math.round(Math.sin(x * 0.24 + y * 0.14) * 32 + Math.cos(y * 0.31) * 24);
      wbCtx.fillStyle = `rgb(${wave},${wave},${wave})`;
      wbCtx.fillRect(x, y, 3, 3);
    }
  }
  const waterBumpTex = new THREE.CanvasTexture(waterBumpCanvas);
  waterBumpTex.wrapS = THREE.RepeatWrapping;
  waterBumpTex.wrapT = THREE.RepeatWrapping;
  waterBumpTex.repeat.set(42, 72);
  waterBumpTex.anisotropy = maxAnisotropy;

  const waterUniforms: OceanWaterUniforms = {
    uWaterTime: { value: 0 },
    uWaterSunDir: { value: new THREE.Vector3(0.45, 0.58, -0.68).normalize() },
    uWaterHorizon: { value: new THREE.Color('#CFE4F7') },
    uWaterNight: { value: 0 },
  };
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#0B4B72',
    bumpMap: waterBumpTex,
    bumpScale: 0.2,
    roughness: 0.12,
    metalness: 0.78,
    transparent: true,
    opacity: 0.92,
  });
  applyOceanWaterShader(waterMat, waterUniforms);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(-1190, -0.35, 0);
  root.add(waterMesh);
  disposables.push(waterGeo, waterBumpTex, waterMat);

  const colliders: WorldCollider[] = [];
  const benches: WorldBench[] = [];
  const destructibles: DestructibleProp[] = [];
  const roadWetnessUniform = { value: 0 };

  // 4. Connected 7-Zone Highway Ribbon + Continuous Raised Concrete Footpaths
  const samples = worldMap.samples;
  const n = samples.length;
  const halfW = worldMap.roadWidth * 0.5;
  const sidewalkInner = halfW + 0.15;
  const sidewalkOuter = halfW + 4.35;
  const sidewalkHeight = 0.22;

  const roadPos: number[] = [];
  const roadNorm: number[] = [];
  const roadUv: number[] = [];
  const roadIdx: number[] = [];

  const swPos: number[] = [];
  const swNorm: number[] = [];
  const swUv: number[] = [];
  const swIdx: number[] = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    roadPos.push(
      s.position.x - s.right.x * halfW,
      s.position.y + 0.05,
      s.position.z - s.right.z * halfW,
      s.position.x + s.right.x * halfW,
      s.position.y + 0.05,
      s.position.z + s.right.z * halfW,
    );
    roadNorm.push(s.normal.x, s.normal.y, s.normal.z, s.normal.x, s.normal.y, s.normal.z);
    const vCoord = (i / n) * (worldMap.totalLength / 14);
    roadUv.push(0, vCoord, 1, vCoord);
    if (i < n) {
      const base = i * 2;
      roadIdx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }

    // Left & Right Raised Sidewalk Strips (4 vertices per sample)
    const swCoord = (i / n) * (worldMap.totalLength / 5);
    // Left inner, Left outer, Right inner, Right outer
    swPos.push(
      s.position.x - s.right.x * sidewalkInner,
      s.position.y + sidewalkHeight,
      s.position.z - s.right.z * sidewalkInner,
      s.position.x - s.right.x * sidewalkOuter,
      s.position.y + sidewalkHeight,
      s.position.z - s.right.z * sidewalkOuter,
      s.position.x + s.right.x * sidewalkInner,
      s.position.y + sidewalkHeight,
      s.position.z + s.right.z * sidewalkInner,
      s.position.x + s.right.x * sidewalkOuter,
      s.position.y + sidewalkHeight,
      s.position.z + s.right.z * sidewalkOuter,
    );
    for (let k = 0; k < 4; k++) {
      swNorm.push(s.normal.x, s.normal.y, s.normal.z);
    }
    swUv.push(0, swCoord, 1, swCoord, 0, swCoord, 1, swCoord);
    if (i < n) {
      const b = i * 4;
      // Left strip (facing up)
      swIdx.push(b, b + 4, b + 1, b + 1, b + 4, b + 5);
      // Right strip (facing up)
      swIdx.push(b + 2, b + 3, b + 6, b + 3, b + 7, b + 6);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNorm, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
  roadGeo.setIndex(roadIdx);

  const highwayTex = createHighwayTexture(maxAnisotropy);
  const highwayBump = createAsphaltBumpTexture(maxAnisotropy);
  const roadMat = new THREE.MeshStandardMaterial({
    map: highwayTex,
    bumpMap: highwayBump,
    bumpScale: 0.035,
    roughness: 0.76,
    metalness: 0.08,
  });
  applyWetAsphaltPuddleShader(roadMat, roadWetnessUniform, 'openworld-highway');
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  root.add(roadMesh);
  disposables.push(roadGeo, highwayTex, highwayBump, roadMat);

  const sidewalkGeo = new THREE.BufferGeometry();
  sidewalkGeo.setAttribute('position', new THREE.Float32BufferAttribute(swPos, 3));
  sidewalkGeo.setAttribute('normal', new THREE.Float32BufferAttribute(swNorm, 3));
  sidewalkGeo.setAttribute('uv', new THREE.Float32BufferAttribute(swUv, 2));
  sidewalkGeo.setIndex(swIdx);

  const sidewalkTex = createSidewalkTexture(maxAnisotropy);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    roughness: 0.88,
    metalness: 0.04,
  });
  const sidewalkMesh = new THREE.Mesh(sidewalkGeo, sidewalkMat);
  sidewalkMesh.receiveShadow = true;
  root.add(sidewalkMesh);
  disposables.push(sidewalkGeo, sidewalkTex, sidewalkMat);

  // 4b. Zebra Crosswalks at Major Locality Hubs
  const zebraGeo = new THREE.BoxGeometry(0.9, 0.04, 3.6);
  const zebraMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.8 });
  const crosswalkSamples = [0, 145, 290, 460, 620, 770];
  const zebraInst = new THREE.InstancedMesh(zebraGeo, zebraMat, crosswalkSamples.length * 7);
  const dummy = new THREE.Object3D();
  let zebraIdx = 0;
  for (const sIdx of crosswalkSamples) {
    const s = samples[sIdx % n];
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    for (let stripe = -3; stripe <= 3; stripe++) {
      const lat = stripe * 2.0;
      dummy.position.set(
        s.position.x + s.right.x * lat,
        s.position.y + 0.075,
        s.position.z + s.right.z * lat,
      );
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      zebraInst.setMatrixAt(zebraIdx++, dummy.matrix);
    }
  }
  zebraInst.count = zebraIdx;
  zebraInst.instanceMatrix.needsUpdate = true;
  root.add(zebraInst);
  disposables.push(zebraGeo, zebraMat);

  // 4c. City Cross-Street Intersections, Stop Lines, 3-Aspect Working Traffic Light Gantries & Road Signs
  const trafficSignalSpecs = [
    { id: 'sig-skyline', sampleIdx: 0, phaseOffset: 0 },
    { id: 'sig-west-ave', sampleIdx: 62, phaseOffset: 5.5 },
    { id: 'sig-village', sampleIdx: 290, phaseOffset: 10.5 },
    { id: 'sig-east-city', sampleIdx: 850, phaseOffset: 3.0 },
  ];

  const trafficSignals: TrafficSignalNode[] = [];
  const signalLampGroups: Array<{
    redMat: THREE.MeshStandardMaterial;
    amberMat: THREE.MeshStandardMaterial;
    greenMat: THREE.MeshStandardMaterial;
    pedWalkMat: THREE.MeshStandardMaterial;
  }> = [];

  const crossStreetMat = new THREE.MeshStandardMaterial({
    color: '#252932',
    bumpMap: highwayBump,
    bumpScale: 0.03,
    roughness: 0.78,
    metalness: 0.08,
  });
  applyWetAsphaltPuddleShader(crossStreetMat, roadWetnessUniform, 'openworld-cross');
  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#64748B',
    roughness: 0.86,
    metalness: 0.06,
  });
  const steelDarkMat = new THREE.MeshStandardMaterial({
    color: '#1F2937',
    roughness: 0.36,
    metalness: 0.78,
  });
  const laneWhiteMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.75 });
  const laneYellowMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.75 });
  const stopSignMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.35 });
  const speedSignTex = createSpeedSignTexture();
  const speedSignMat = new THREE.MeshStandardMaterial({ map: speedSignTex, roughness: 0.35 });

  disposables.push(
    crossStreetMat,
    concreteMat,
    steelDarkMat,
    laneWhiteMat,
    laneYellowMat,
    stopSignMat,
    speedSignTex,
    speedSignMat,
  );

  const crossRoadGeo = new THREE.BoxGeometry(118, 0.06, 12.2);
  const crossCurbGeo = new THREE.BoxGeometry(118, 0.22, 2.4);
  const stopBarGeo = new THREE.BoxGeometry(1.1, 0.03, 7.2);
  const centerLineGeo = new THREE.BoxGeometry(112, 0.025, 0.24);
  const sigPoleGeo = new THREE.CylinderGeometry(0.16, 0.21, 6.4, 8);
  const sigArmGeo = new THREE.BoxGeometry(0.16, 0.16, 8.8);
  const sigBoxGeo = new THREE.BoxGeometry(0.36, 1.05, 0.38);
  const sigLensGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const speedPostGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.8, 6);
  const speedPlateGeo = new THREE.BoxGeometry(0.75, 0.95, 0.04);
  const stopOctGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.05, 8);
  stopOctGeo.rotateX(Math.PI / 2);

  disposables.push(
    crossRoadGeo,
    crossCurbGeo,
    stopBarGeo,
    centerLineGeo,
    sigPoleGeo,
    sigArmGeo,
    sigBoxGeo,
    sigLensGeo,
    speedPostGeo,
    speedPlateGeo,
    stopOctGeo,
  );

  for (const specSig of trafficSignalSpecs) {
    const s = samples[specSig.sampleIdx % n];
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    const interGroup = new THREE.Group();
    interGroup.position.set(s.position.x, s.position.y + 0.015, s.position.z);
    interGroup.rotation.y = yaw;

    // Perpendicular cross avenue + flanking sidewalks + double center line
    const roadA = new THREE.Mesh(crossRoadGeo, crossStreetMat);
    roadA.position.set(0, 0.01, 0);
    roadA.receiveShadow = true;

    const curbN = new THREE.Mesh(crossCurbGeo, concreteMat);
    curbN.position.set(0, 0.11, -7.3);
    curbN.receiveShadow = true;
    const curbS = new THREE.Mesh(crossCurbGeo, concreteMat);
    curbS.position.set(0, 0.11, 7.3);
    curbS.receiveShadow = true;

    const cLine = new THREE.Mesh(centerLineGeo, laneYellowMat);
    cLine.position.set(0, 0.045, 0);

    // Painted Highway Stop Bars ahead of intersection
    const stopFwd = new THREE.Mesh(stopBarGeo, laneWhiteMat);
    stopFwd.position.set(3.8, 0.05, -8.8);
    stopFwd.rotation.y = Math.PI / 2;
    const stopRev = new THREE.Mesh(stopBarGeo, laneWhiteMat);
    stopRev.position.set(-3.8, 0.05, 8.8);
    stopRev.rotation.y = Math.PI / 2;

    // Dedicated glowing Red/Amber/Green signal materials per intersection
    const rMat = new THREE.MeshStandardMaterial({
      color: '#450A0A',
      emissive: '#EF4444',
      emissiveIntensity: 0.1,
      roughness: 0.2,
    });
    const aMat = new THREE.MeshStandardMaterial({
      color: '#451A03',
      emissive: '#F59E0B',
      emissiveIntensity: 0.1,
      roughness: 0.2,
    });
    const gMat = new THREE.MeshStandardMaterial({
      color: '#052E16',
      emissive: '#22C55E',
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });
    const pedMat = new THREE.MeshStandardMaterial({
      color: '#0F172A',
      emissive: '#F8FAFC',
      emissiveIntensity: 0.15,
      roughness: 0.3,
    });
    disposables.push(rMat, aMat, gMat, pedMat);
    signalLampGroups.push({ redMat: rMat, amberMat: aMat, greenMat: gMat, pedWalkMat: pedMat });

    // Twin diagonal overhead signal mast gantries + pedestrian crosswalk signal heads
    for (const sideSign of [-1, 1]) {
      const gx = sideSign * (halfW + 1.4);
      const gz = sideSign * 7.6;

      const pole = new THREE.Mesh(sigPoleGeo, steelDarkMat);
      pole.position.set(gx, 3.2, gz);
      pole.castShadow = true;

      const arm = new THREE.Mesh(sigArmGeo, steelDarkMat);
      arm.position.set(gx - sideSign * 4.2, 6.25, gz);
      arm.rotation.y = Math.PI / 2;

      const boxMain = new THREE.Mesh(sigBoxGeo, steelDarkMat);
      boxMain.position.set(gx - sideSign * 4.8, 5.75, gz);

      const lRed = new THREE.Mesh(sigLensGeo, rMat);
      lRed.position.set(gx - sideSign * 4.8, 6.06, gz - sideSign * 0.18);
      const lAmb = new THREE.Mesh(sigLensGeo, aMat);
      lAmb.position.set(gx - sideSign * 4.8, 5.75, gz - sideSign * 0.18);
      const lGrn = new THREE.Mesh(sigLensGeo, gMat);
      lGrn.position.set(gx - sideSign * 4.8, 5.44, gz - sideSign * 0.18);

      const pedBox = new THREE.Mesh(sigBoxGeo, steelDarkMat);
      pedBox.scale.set(0.75, 0.45, 0.75);
      pedBox.position.set(gx, 2.75, gz);
      const pedLens = new THREE.Mesh(sigLensGeo, pedMat);
      pedLens.scale.setScalar(1.2);
      pedLens.position.set(gx - sideSign * 0.16, 2.75, gz);

      // STOP sign on cross-street entry
      const stopPost = new THREE.Mesh(speedPostGeo, steelDarkMat);
      stopPost.position.set(gx + sideSign * 3.5, 1.4, -gz);
      const stopOct = new THREE.Mesh(stopOctGeo, stopSignMat);
      stopOct.position.set(gx + sideSign * 3.5, 2.55, -gz);
      stopOct.rotation.z = Math.PI / 8;

      interGroup.add(pole, arm, boxMain, lRed, lAmb, lGrn, pedBox, pedLens, stopPost, stopOct);

      // Register world-space solid colliders for signal gantry poles and stop sign posts
      const iYaw = interGroup.rotation.y;
      const cosI = Math.cos(iYaw);
      const sinI = Math.sin(iYaw);
      const poleWX = s.position.x + gx * cosI + gz * sinI;
      const poleWZ = s.position.z - gx * sinI + gz * cosI;
      colliders.push({
        x: poleWX,
        z: poleWZ,
        halfW: 0.28,
        halfD: 0.28,
        radius: 0.28,
        yaw: 0,
        height: 6.4,
        kind: 'pole',
      });
      const stopLX = gx + sideSign * 3.5;
      const stopLZ = -gz;
      const stopWX = s.position.x + stopLX * cosI + stopLZ * sinI;
      const stopWZ = s.position.z - stopLX * sinI + stopLZ * cosI;
      colliders.push({
        x: stopWX,
        z: stopWZ,
        halfW: 0.16,
        halfD: 0.16,
        radius: 0.16,
        yaw: 0,
        height: 2.8,
        kind: 'pole',
      });
    }

    interGroup.add(roadA, curbN, curbS, cLine, stopFwd, stopRev);
    root.add(interGroup);

    trafficSignals.push({
      id: specSig.id,
      sampleIdx: specSig.sampleIdx,
      distanceAlongTrack: s.distance,
      x: s.position.x,
      z: s.position.z,
      phaseOffset: specSig.phaseOffset,
      state: 'green',
      pedWalkActive: false,
    });
  }

  // Speed Limit Signs along major straightways
  for (const sIdx of [30, 180, 390, 560, 775]) {
    const s = samples[sIdx % n];
    const side = sIdx % 2 === 0 ? 1 : -1;
    const signGroup = new THREE.Group();
    signGroup.position.set(
      s.position.x + s.right.x * (side * (halfW + 1.8)),
      s.position.y + sidewalkHeight,
      s.position.z + s.right.z * (side * (halfW + 1.8)),
    );
    signGroup.rotation.y = Math.atan2(-s.tangent.x, -s.tangent.z);
    const post = new THREE.Mesh(speedPostGeo, steelDarkMat);
    post.position.y = 1.4;
    const plate = new THREE.Mesh(speedPlateGeo, speedSignMat);
    plate.position.y = 2.55;
    signGroup.add(post, plate);
    root.add(signGroup);
  }

  // 4d. Overhead Expressway Directional Gantry in Neon City + Elevated Overpass Skybridge + Mountain Tunnel
  {
    const gantrySample = samples[24];
    const gGroup = new THREE.Group();
    gGroup.position.set(gantrySample.position.x, gantrySample.position.y, gantrySample.position.z);
    gGroup.rotation.y = Math.atan2(-gantrySample.tangent.x, -gantrySample.tangent.z);

    const gPoleGeo = new THREE.CylinderGeometry(0.24, 0.28, 8.2, 8);
    const gSpanGeo = new THREE.BoxGeometry(worldMap.roadWidth + 7.5, 0.55, 0.55);
    const gBoardTex = createHighwayOverheadSignTexture(maxAnisotropy);
    const gBoardMat = new THREE.MeshStandardMaterial({
      map: gBoardTex,
      emissiveMap: gBoardTex,
      emissive: '#FFFFFF',
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    const gBoardGeo = new THREE.BoxGeometry(11.5, 2.85, 0.24);
    for (const sx of [-(halfW + 3.2), halfW + 3.2]) {
      const p = new THREE.Mesh(gPoleGeo, steelDarkMat);
      p.position.set(sx, 4.1, 0);
      p.castShadow = true;
      gGroup.add(p);
    }
    const spanBar = new THREE.Mesh(gSpanGeo, steelDarkMat);
    spanBar.position.set(0, 7.9, 0);
    const signPanel = new THREE.Mesh(gBoardGeo, gBoardMat);
    signPanel.position.set(0, 7.4, 0.28);
    gGroup.add(spanBar, signPanel);
    root.add(gGroup);
    disposables.push(gPoleGeo, gSpanGeo, gBoardTex, gBoardMat, gBoardGeo);
  }

  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: '#FEF3C7',
    emissive: '#FBBF24',
    emissiveIntensity: 0.1,
    roughness: 0.2,
  });

  // Architectural Elevated Expressway Overpass Skybridge crossing high above Downtown West (sample 46)
  {
    const ovSample = samples[46];
    const ovGroup = new THREE.Group();
    ovGroup.position.set(ovSample.position.x, ovSample.position.y, ovSample.position.z);
    ovGroup.rotation.y = Math.atan2(-ovSample.tangent.x, -ovSample.tangent.z);

    const deckGeo = new THREE.BoxGeometry(92, 1.35, 11.4);
    const parapetWallGeo = new THREE.BoxGeometry(92, 0.95, 0.45);
    const pierGeo = new THREE.BoxGeometry(1.8, 9.2, 2.6);
    const underLightGeo = new THREE.BoxGeometry(2.6, 0.14, 0.8);

    const deck = new THREE.Mesh(deckGeo, concreteMat);
    deck.position.set(0, 8.6, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;

    const wallN = new THREE.Mesh(parapetWallGeo, concreteMat);
    wallN.position.set(0, 9.75, -5.4);
    const wallS = new THREE.Mesh(parapetWallGeo, concreteMat);
    wallS.position.set(0, 9.75, 5.4);

    for (const px of [-24, -14.5, 14.5, 24, -40, 40]) {
      const pier = new THREE.Mesh(pierGeo, concreteMat);
      pier.position.set(px, 4.2, 0);
      pier.castShadow = true;
      ovGroup.add(pier);
    }
    for (const lx of [-5, 5]) {
      const soffit = new THREE.Mesh(underLightGeo, lampBulbMat);
      soffit.position.set(lx, 7.88, 0);
      ovGroup.add(soffit);
    }
    ovGroup.add(deck, wallN, wallS);
    root.add(ovGroup);
    disposables.push(deckGeo, parapetWallGeo, pierGeo, underLightGeo);
  }

  // Mountain Pass Concrete Tunnel Gallery (samples 708..732) with ceiling amber lights
  {
    const tunnelWallMat = new THREE.MeshStandardMaterial({
      color: '#3F4652',
      roughness: 0.86,
      metalness: 0.1,
    });
    const ribMat = new THREE.MeshStandardMaterial({
      color: '#2B313D',
      roughness: 0.78,
      metalness: 0.18,
    });
    const tSideGeo = new THREE.BoxGeometry(0.95, 7.0, 9.5);
    const tRoofGeo = new THREE.BoxGeometry(worldMap.roadWidth + 4.4, 0.9, 9.5);
    const tLightGeo = new THREE.BoxGeometry(0.55, 0.12, 3.6);
    disposables.push(tunnelWallMat, ribMat, tSideGeo, tRoofGeo, tLightGeo);

    for (let sIdx = 708; sIdx <= 732; sIdx += 2) {
      const ts = samples[sIdx % n];
      const segGroup = new THREE.Group();
      segGroup.position.set(ts.position.x, ts.position.y, ts.position.z);
      segGroup.rotation.y = Math.atan2(-ts.tangent.x, -ts.tangent.z);

      const wallHalf = halfW + 1.9;
      const wL = new THREE.Mesh(tSideGeo, sIdx % 4 === 0 ? ribMat : tunnelWallMat);
      wL.position.set(-wallHalf, 3.4, 0);
      wL.castShadow = true;
      wL.receiveShadow = true;

      const wR = new THREE.Mesh(tSideGeo, sIdx % 4 === 0 ? ribMat : tunnelWallMat);
      wR.position.set(wallHalf, 3.4, 0);
      wR.castShadow = true;
      wR.receiveShadow = true;

      const roofSlab = new THREE.Mesh(tRoofGeo, sIdx === 708 || sIdx === 732 ? concreteMat : tunnelWallMat);
      roofSlab.position.set(0, 7.1, 0);
      roofSlab.castShadow = true;

      const lightStrip = new THREE.Mesh(tLightGeo, lampBulbMat);
      lightStrip.position.set(0, 6.62, 0);

      segGroup.add(wL, wR, roofSlab, lightStrip);
      root.add(segGroup);
    }
  }

  // 4e. Skyline Parking Plaza & City Fountain Park (Neon City Pocket Park at x: -82, z: -318)
  {
    const parkX = -82;
    const parkZ = -318;
    const parkY = worldMap.groundHeightAt(parkX, parkZ);
    const parkGroup = new THREE.Group();
    parkGroup.position.set(parkX, parkY + 0.05, parkZ);

    const lotGeo = new THREE.BoxGeometry(28, 0.14, 24);
    const lotMesh = new THREE.Mesh(lotGeo, crossStreetMat);
    lotMesh.position.set(0, 0.02, 0);
    lotMesh.receiveShadow = true;
    parkGroup.add(lotMesh);

    const stallLineGeo = new THREE.BoxGeometry(0.14, 0.02, 4.6);
    const wheelStopGeo = new THREE.BoxGeometry(2.1, 0.16, 0.22);
    for (let s = -10; s <= 10; s += 3.4) {
      for (const rowZ of [-7.5, 7.5]) {
        const line = new THREE.Mesh(stallLineGeo, laneWhiteMat);
        line.position.set(s, 0.1, rowZ);
        parkGroup.add(line);
        if (s < 9) {
          const stop = new THREE.Mesh(wheelStopGeo, concreteMat);
          stop.position.set(s + 1.7, 0.14, rowZ + (rowZ < 0 ? 1.8 : -1.8));
          parkGroup.add(stop);
        }
      }
    }

    // Green pocket lawn & stone fountain pool adjacent to parking plaza
    const lawnGeo = new THREE.BoxGeometry(16, 0.18, 24);
    const lawnMat = new THREE.MeshStandardMaterial({ color: '#3E6B3B', roughness: 0.9 });
    const lawn = new THREE.Mesh(lawnGeo, lawnMat);
    lawn.position.set(22, 0.05, 0);
    lawn.receiveShadow = true;

    const fountainRimGeo = new THREE.CylinderGeometry(3.6, 3.9, 0.65, 24);
    const fountainRim = new THREE.Mesh(fountainRimGeo, concreteMat);
    fountainRim.position.set(22, 0.36, 0);

    const fountainWaterGeo = new THREE.CylinderGeometry(3.15, 3.15, 0.52, 24);
    const fountainWater = new THREE.Mesh(fountainWaterGeo, waterMat);
    fountainWater.position.set(22, 0.42, 0);

    const fountainSpireGeo = new THREE.CylinderGeometry(0.45, 0.72, 1.85, 14);
    const fountainSpire = new THREE.Mesh(fountainSpireGeo, concreteMat);
    fountainSpire.position.set(22, 1.15, 0);

    parkGroup.add(lawn, fountainRim, fountainWater, fountainSpire);
    root.add(parkGroup);
    disposables.push(
      lotGeo,
      stallLineGeo,
      wheelStopGeo,
      lawnGeo,
      lawnMat,
      fountainRimGeo,
      fountainWaterGeo,
      fountainSpireGeo,
    );
  }

  // 5. Downtown Skyline Towers (Architectural Glass Facades + Stepped Rooftop Penthouses)
  const facadeTex = createBuildingFacadeTextures(maxAnisotropy);
  const buildingWindowMat = new THREE.MeshStandardMaterial({
    map: facadeTex.map,
    emissiveMap: facadeTex.emissiveMap,
    emissive: new THREE.Color('#FFF6DE'),
    emissiveIntensity: 0.16,
    roughness: 0.28,
    metalness: 0.62,
  });
  const bldgCount = 52;
  const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
  bldgGeo.translate(0, 0.5, 0);
  const bldgInst = new THREE.InstancedMesh(bldgGeo, buildingWindowMat, bldgCount);
  bldgInst.castShadow = true;
  bldgInst.receiveShadow = true;

  const penthouseGeo = new THREE.BoxGeometry(1, 1, 1);
  penthouseGeo.translate(0, 0.5, 0);
  const penthouseMat = new THREE.MeshStandardMaterial({
    color: '#333C4A',
    roughness: 0.62,
    metalness: 0.35,
  });
  const penthouseInst = new THREE.InstancedMesh(penthouseGeo, penthouseMat, bldgCount);
  penthouseInst.castShadow = true;

  let placedBldg = 0;
  let attempts = 0;
  while (placedBldg < bldgCount && attempts < 500) {
    attempts++;
    const bx = (Math.random() - 0.5) * 330;
    const bz = -380 + (Math.random() - 0.5) * 280;
    const proj = worldMap.projectPoint(bx, bz);
    if (Math.abs(proj.lateralOffset) < halfW + 19) continue;
    let nearLandmark = false;
    for (const h of WORLD_HOUSES) {
      if (Math.hypot(bx - h.x, bz - h.z) < 26) nearLandmark = true;
    }
    for (const biz of WORLD_BUSINESSES) {
      if (Math.hypot(bx - biz.x, bz - biz.z) < 26) nearLandmark = true;
    }
    if (nearLandmark) continue;

    const gy = worldMap.groundHeightAt(bx, bz);
    const w = 14 + Math.random() * 17;
    const d = 14 + Math.random() * 17;
    const h = 24 + Math.random() * 72;
    const yaw = Math.floor(Math.random() * 4) * (Math.PI / 2);

    // Prevent skyscraper-to-skyscraper and building overlaps
    const footprintR = Math.hypot(w * 0.5, d * 0.5);
    let overlapsExisting = false;
    for (let ci = 0; ci < colliders.length; ci++) {
      const c = colliders[ci];
      const otherR = c.radius ?? Math.hypot(c.halfW, c.halfD);
      if (Math.hypot(bx - c.x, bz - c.z) < footprintR + otherR + 3.2) {
        overlapsExisting = true;
        break;
      }
    }
    if (overlapsExisting) continue;

    dummy.position.set(bx, gy - 0.5, bz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    bldgInst.setMatrixAt(placedBldg, dummy.matrix);

    // Rooftop stepped architectural crown / mechanical penthouse
    dummy.position.set(bx, gy - 0.5 + h, bz);
    dummy.scale.set(w * 0.58, 3.2 + Math.random() * 5.5, d * 0.58);
    dummy.updateMatrix();
    penthouseInst.setMatrixAt(placedBldg, dummy.matrix);
    colliders.push({
      x: bx,
      z: bz,
      halfW: w * 0.5,
      halfD: d * 0.5,
      yaw,
      height: h,
      kind: 'building',
    });
    placedBldg++;
  }
  bldgInst.count = placedBldg;
  penthouseInst.count = placedBldg;
  bldgInst.instanceMatrix.needsUpdate = true;
  penthouseInst.instanceMatrix.needsUpdate = true;
  bldgInst.computeBoundingSphere();
  penthouseInst.computeBoundingSphere();
  root.add(bldgInst, penthouseInst);
  disposables.push(facadeTex.map, facadeTex.emissiveMap, buildingWindowMat, bldgGeo, penthouseGeo, penthouseMat);

  // 6. Gooseneck Streetlamps, Slatted Park Benches, Hydrants & Curbside Bins
  const lampCount = 72;
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.17, 6.2, 8);
  poleGeo.translate(0, 3.1, 0);
  const poleMat = new THREE.MeshStandardMaterial({ color: '#2B3442', metalness: 0.72, roughness: 0.36 });
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);

  const armGeo = new THREE.BoxGeometry(1.55, 0.1, 0.12);
  armGeo.translate(-0.7, 6.18, 0);
  const armInst = new THREE.InstancedMesh(armGeo, poleMat, lampCount);

  const bulbGeo = new THREE.BoxGeometry(0.55, 0.1, 0.24);
  const bulbInst = new THREE.InstancedMesh(bulbGeo, lampBulbMat, lampCount);

  const lampBeamGeo = new THREE.ConeGeometry(3.4, 5.9, 10, 1, true);
  lampBeamGeo.translate(0, -3.0, 0);
  const lampBeamMat = new THREE.MeshBasicMaterial({
    color: '#FCD34D',
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const lampBeamInst = new THREE.InstancedMesh(lampBeamGeo, lampBeamMat, lampCount);

  const benchGeo = new THREE.BoxGeometry(2.1, 0.14, 0.56);
  benchGeo.translate(0, 0.44, 0);
  const benchMat = new THREE.MeshStandardMaterial({ color: '#784421', roughness: 0.78 });
  const benchInst = new THREE.InstancedMesh(benchGeo, benchMat, 36);

  const benchLegGeo = new THREE.BoxGeometry(1.9, 0.44, 0.42);
  benchLegGeo.translate(0, 0.22, 0);
  const benchLegInst = new THREE.InstancedMesh(benchLegGeo, poleMat, 36);

  const hydrantGeo = new THREE.CylinderGeometry(0.13, 0.17, 0.8, 10);
  hydrantGeo.translate(0, 0.4, 0);
  const hydrantMat = new THREE.MeshStandardMaterial({ color: '#C92A2A', roughness: 0.38, metalness: 0.32 });

  const grateGeo = new THREE.BoxGeometry(0.95, 0.03, 0.6);
  const grateMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.45, metalness: 0.75 });
  const grateInst = new THREE.InstancedMesh(grateGeo, grateMat, 36);

  const binGeo = new THREE.CylinderGeometry(0.28, 0.24, 0.92, 10);
  binGeo.translate(0, 0.46, 0);
  const binMat = new THREE.MeshStandardMaterial({ color: '#1F2937', roughness: 0.65, metalness: 0.25 });
  const binInst = new THREE.InstancedMesh(binGeo, binMat, 36);

  for (let i = 0; i < lampCount; i++) {
    const s = samples[Math.floor((i / lampCount) * n)];
    const side = i % 2 === 0 ? 1 : -1;
    const lx = s.position.x + s.right.x * (side * (halfW + 3.7));
    const ly = s.position.y + sidewalkHeight;
    const lz = s.position.z + s.right.z * (side * (halfW + 3.7));
    const lampYaw = Math.atan2(s.right.x * side, s.right.z * side) + Math.PI / 2;

    dummy.position.set(lx, ly, lz);
    dummy.rotation.set(0, lampYaw, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);
    armInst.setMatrixAt(i, dummy.matrix);
    colliders.push({
      x: lx,
      z: lz,
      halfW: 0.24,
      halfD: 0.24,
      radius: 0.24,
      yaw: 0,
      height: 6.2,
      kind: 'pole',
    });

    const bx = lx - s.right.x * side * 1.25;
    const bz = lz - s.right.z * side * 1.25;
    dummy.position.set(bx, ly + 6.1, bz);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);
    lampBeamInst.setMatrixAt(i, dummy.matrix);

    if (i % 2 === 0 && i / 2 < 36) {
      const idx = i / 2;
      const benchYaw = Math.atan2(s.tangent.x, s.tangent.z);
      const benchX = s.position.x + s.right.x * (side * (halfW + 3.1));
      const benchZ = s.position.z + s.right.z * (side * (halfW + 3.1));
      dummy.position.set(benchX, ly, benchZ);
      dummy.rotation.set(0, benchYaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      benchInst.setMatrixAt(idx, dummy.matrix);
      benchLegInst.setMatrixAt(idx, dummy.matrix);
      benches.push({ id: `bench-${idx}`, x: benchX, y: ly, z: benchZ, yaw: benchYaw });
      colliders.push({
        x: benchX,
        z: benchZ,
        halfW: 1.06,
        halfD: 0.34,
        yaw: benchYaw,
        height: 0.65,
        kind: 'bench',
      });

      // Individual destructible Fire Hydrant mesh
      const hx = s.position.x + s.right.x * (-side * (halfW + 0.65));
      const hz = s.position.z + s.right.z * (-side * (halfW + 0.65));
      const hydMesh = new THREE.Mesh(hydrantGeo, hydrantMat);
      hydMesh.position.set(hx, ly, hz);
      hydMesh.castShadow = true;
      root.add(hydMesh);
      destructibles.push({
        id: `hydrant-${idx}`,
        kind: 'hydrant',
        x: hx,
        y: ly,
        z: hz,
        mesh: hydMesh,
        hit: false,
        respawnTimer: 0,
        waterSprayTimer: 0,
      });

      // Roadside Curb Storm Drain Grate
      dummy.position.set(
        s.position.x + s.right.x * (-side * (halfW - 0.55)),
        s.position.y + 0.06,
        s.position.z + s.right.z * (-side * (halfW - 0.55)),
      );
      dummy.rotation.set(0, benchYaw, 0);
      dummy.updateMatrix();
      grateInst.setMatrixAt(idx, dummy.matrix);

      const binX = s.position.x + s.right.x * (side * (halfW + 3.3)) + s.tangent.x * 1.8;
      const binZ = s.position.z + s.right.z * (side * (halfW + 3.3)) + s.tangent.z * 1.8;
      dummy.position.set(binX, ly, binZ);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      binInst.setMatrixAt(idx, dummy.matrix);
      colliders.push({
        x: binX,
        z: binZ,
        halfW: 0.32,
        halfD: 0.32,
        radius: 0.32,
        yaw: 0,
        height: 0.92,
        kind: 'prop',
      });
    }
  }
  for (const im of [poleInst, armInst, bulbInst, lampBeamInst, benchInst, benchLegInst, grateInst, binInst]) {
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
  }
  root.add(poleInst, armInst, bulbInst, lampBeamInst, benchInst, benchLegInst, grateInst, binInst);
  disposables.push(
    poleGeo,
    armGeo,
    poleMat,
    bulbGeo,
    lampBeamGeo,
    lampBeamMat,
    lampBulbMat,
    benchGeo,
    benchLegGeo,
    benchMat,
    hydrantGeo,
    hydrantMat,
    grateGeo,
    grateMat,
    binGeo,
    binMat,
  );

  // 6b. 3 Multi-Stage Evolving Construction Projects + 6c. 6 Valley Transit Bus Shelters
  const constructionControllers: Array<{
    id: string;
    stage1Group: THREE.Group;
    stage2Group: THREE.Group;
    stage3Group: THREE.Group;
    craneGroup: THREE.Group;
  }> = [];

  {
    const craneYellowMat = new THREE.MeshStandardMaterial({ color: '#EAB308', roughness: 0.44, metalness: 0.35 });
    const steelGirderMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.42, metalness: 0.72 });
    const finishedGlassMat = new THREE.MeshStandardMaterial({
      color: '#BAE6FD',
      emissive: '#0EA5E9',
      emissiveIntensity: 0.35,
      roughness: 0.14,
      metalness: 0.78,
    });
    const crateGeo = new THREE.BoxGeometry(1.3, 1.3, 1.3);
    crateGeo.translate(0, 0.65, 0);
    const crateMat = new THREE.MeshStandardMaterial({ color: '#A16207', roughness: 0.85 });
    const coneGeo = new THREE.ConeGeometry(0.28, 0.72, 10);
    coneGeo.translate(0, 0.36, 0);
    const coneMat = new THREE.MeshStandardMaterial({ color: '#F97316', roughness: 0.45 });
    const dirtPadGeo = new THREE.BoxGeometry(24, 0.24, 22);
    const mastGeo = new THREE.BoxGeometry(1.4, 26, 1.4);
    const jibGeo = new THREE.BoxGeometry(22, 1.0, 1.0);
    const counterGeo = new THREE.BoxGeometry(4.2, 2.0, 2.2);
    const colGeo = new THREE.BoxGeometry(0.75, 11.5, 0.75);
    const beamGeo = new THREE.BoxGeometry(13, 0.65, 0.65);

    disposables.push(
      craneYellowMat,
      steelGirderMat,
      finishedGlassMat,
      crateGeo,
      crateMat,
      coneGeo,
      coneMat,
      dirtPadGeo,
      mastGeo,
      jibGeo,
      counterGeo,
      colGeo,
      beamGeo,
    );

    INITIAL_CONSTRUCTION_BLUEPRINTS.forEach((bp, bpIdx) => {
      const czX = bp.x;
      const czZ = bp.z;
      const czY = worldMap.groundHeightAt(czX, czZ);
      const czGroup = new THREE.Group();
      czGroup.position.set(czX, czY, czZ);

      // Stage 0: Foundation pad & safety cones
      const dirtPad = new THREE.Mesh(dirtPadGeo, concreteMat);
      dirtPad.position.set(0, 0.12, 0);
      dirtPad.receiveShadow = true;
      czGroup.add(dirtPad);

      // Stage 1: Steel Framing & Crane
      const stage1Group = new THREE.Group();
      const craneGroup = new THREE.Group();
      const mast = new THREE.Mesh(mastGeo, craneYellowMat);
      mast.position.set(-4, 13, -4);
      mast.castShadow = true;
      const jib = new THREE.Mesh(jibGeo, craneYellowMat);
      jib.position.set(3, 25.5, -4);
      jib.castShadow = true;
      const counter = new THREE.Mesh(counterGeo, concreteMat);
      counter.position.set(-9, 25.2, -4);
      craneGroup.add(mast, jib, counter);
      stage1Group.add(craneGroup);

      for (const sx of [-5.5, 0, 5.5]) {
        for (const sz of [-4.5, 4.5]) {
          const col = new THREE.Mesh(colGeo, steelGirderMat);
          col.position.set(sx, 5.8, sz);
          col.castShadow = true;
          stage1Group.add(col);
        }
      }
      const topBeam = new THREE.Mesh(beamGeo, steelGirderMat);
      topBeam.position.set(0, 11.4, -4.5);
      const topBeam2 = new THREE.Mesh(beamGeo, steelGirderMat);
      topBeam2.position.set(0, 11.4, 4.5);
      stage1Group.add(topBeam, topBeam2);

      // Stage 2: Cladding & Upper Core
      const stage2Group = new THREE.Group();
      const coreGeo = new THREE.BoxGeometry(11.6, 14.5, 9.6);
      const coreMesh = new THREE.Mesh(coreGeo, concreteMat);
      coreMesh.position.set(0, 7.25, 0);
      coreMesh.castShadow = true;
      coreMesh.receiveShadow = true;
      stage2Group.add(coreMesh);
      disposables.push(coreGeo);

      // Stage 3: Completed Landmark Architecture (replaces crane with finished facade & lighting)
      const stage3Group = new THREE.Group();
      const isTower = bp.id === 'proj-skyline-tower';
      const isPavilion = bp.id === 'proj-solstice-promenade';
      const towerHeight = isTower ? 28 : isPavilion ? 10 : 12;
      const bodyGeo = new THREE.BoxGeometry(13.2, towerHeight, 10.6);
      const bodyMesh = new THREE.Mesh(bodyGeo, finishedGlassMat);
      bodyMesh.position.set(0, towerHeight * 0.5 + 0.2, 0);
      bodyMesh.castShadow = true;
      const crownGeo = new THREE.BoxGeometry(14.0, 0.9, 11.4);
      const crownMat = new THREE.MeshStandardMaterial({
        color: isTower ? '#38BDF8' : isPavilion ? '#F59E0B' : '#10B981',
        emissive: isTower ? '#0284C7' : isPavilion ? '#D97706' : '#059669',
        emissiveIntensity: 1.25,
      });
      const crown = new THREE.Mesh(crownGeo, crownMat);
      crown.position.set(0, towerHeight + 0.65, 0);
      stage3Group.add(bodyMesh, crown);
      stage3Group.visible = false;
      disposables.push(bodyGeo, crownGeo, crownMat);

      czGroup.add(stage1Group, stage2Group, stage3Group);
      root.add(czGroup);

      constructionControllers.push({
        id: bp.id,
        stage1Group,
        stage2Group,
        stage3Group,
        craneGroup,
      });

      colliders.push({ x: czX, z: czZ, halfW: 6.8, halfD: 5.5, yaw: 0, height: 24, kind: 'building' });

      if (bpIdx === 0) {
        for (let c = 0; c < 6; c++) {
          const cx = czX - 6 + c * 2.4;
          const cz = czZ + 9.2;
          const cone = new THREE.Mesh(coneGeo, coneMat);
          cone.position.set(cx, czY + 0.22, cz);
          root.add(cone);
          destructibles.push({
            id: `cone-${c}`,
            kind: 'cone',
            x: cx,
            y: czY + 0.22,
            z: cz,
            mesh: cone,
            hit: false,
            respawnTimer: 0,
            waterSprayTimer: 0,
          });
        }
        for (let k = 0; k < 4; k++) {
          const kx = czX + 7.5 + (k % 2) * 2.1;
          const kz = czZ + 2 + Math.floor(k / 2) * 2.1;
          const crate = new THREE.Mesh(crateGeo, crateMat);
          crate.position.set(kx, czY + 0.22, kz);
          crate.castShadow = true;
          root.add(crate);
          destructibles.push({
            id: `crate-${k}`,
            kind: 'crate',
            x: kx,
            y: czY + 0.22,
            z: kz,
            mesh: crate,
            hit: false,
            respawnTimer: 0,
            waterSprayTimer: 0,
          });
        }
      }
    });
  }

  // 6c. 6 Valley Transit Bus Shelters across the Valley
  const busStops: TransitStopAnchor[] = [];
  {
    const shelterPadGeo = new THREE.BoxGeometry(5.8, 0.22, 3.2);
    const shelterPostGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.75, 8);
    const shelterRoofGeo = new THREE.BoxGeometry(5.4, 0.16, 2.4);
    const shelterGlassGeo = new THREE.BoxGeometry(4.8, 2.1, 0.1);
    const pylonGeo = new THREE.BoxGeometry(0.42, 3.2, 0.42);
    const beaconRingGeo = new THREE.RingGeometry(1.15, 1.5, 22);
    beaconRingGeo.rotateX(-Math.PI / 2);

    const shelterSteelMat = new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.72, roughness: 0.3 });
    const shelterGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#BAE6FD',
      transparent: true,
      opacity: 0.42,
      roughness: 0.1,
      metalness: 0.15,
    });
    const busStopGlowMat = new THREE.MeshBasicMaterial({ color: '#38BDF8', side: THREE.DoubleSide });
    disposables.push(
      shelterPadGeo,
      shelterPostGeo,
      shelterRoofGeo,
      shelterGlassGeo,
      pylonGeo,
      beaconRingGeo,
      shelterSteelMat,
      shelterGlassMat,
      busStopGlowMat,
    );

    for (const stop of VALLEY_TRANSIT_STOPS) {
      const proj = worldMap.projectPoint(stop.x, stop.z);
      const yawToRoad = Math.atan2(
        proj.nearestPoint.x - stop.x,
        proj.nearestPoint.z - stop.z,
      );
      const gy = worldMap.groundHeightAt(stop.x, stop.z);
      const sGroup = new THREE.Group();
      sGroup.position.set(stop.x, gy, stop.z);
      sGroup.rotation.y = yawToRoad;

      const pad = new THREE.Mesh(shelterPadGeo, concreteMat);
      pad.position.set(0, 0.11, 0);
      pad.receiveShadow = true;

      const postL = new THREE.Mesh(shelterPostGeo, shelterSteelMat);
      postL.position.set(-2.2, 1.48, -0.75);
      const postR = new THREE.Mesh(shelterPostGeo, shelterSteelMat);
      postR.position.set(2.2, 1.48, -0.75);

      const glassBack = new THREE.Mesh(shelterGlassGeo, shelterGlassMat);
      glassBack.position.set(0, 1.35, -0.82);

      const roof = new THREE.Mesh(shelterRoofGeo, shelterSteelMat);
      roof.position.set(0, 2.86, 0.15);
      roof.castShadow = true;

      const pylon = new THREE.Mesh(pylonGeo, shelterSteelMat);
      pylon.position.set(2.6, 1.65, 0.6);

      const pylonTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.55, 0.46), busStopGlowMat);
      pylonTop.position.set(2.6, 3.05, 0.6);

      const padRing = new THREE.Mesh(beaconRingGeo, busStopGlowMat);
      padRing.position.set(0, 0.25, 2.1);

      sGroup.add(pad, postL, postR, glassBack, roof, pylon, pylonTop, padRing);
      root.add(sGroup);

      colliders.push({ x: stop.x, z: stop.z, halfW: 2.6, halfD: 1.4, yaw: yawToRoad, height: 3.0, kind: 'building' });
      busStops.push({ id: stop.id, name: stop.name, x: stop.x, y: gy, z: stop.z });
    }
  }

  // 7. Realistic Multi-Species California Trees (Fan Palms, Multi-Tier Conifers, Valley Oaks)
  const windTime = { value: 0 };
  const windStrength = { value: 1.0 };
  const barkTex = createBarkTexture(maxAnisotropy);
  const foliageTex = createFoliageTexture(maxAnisotropy);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: '#6E523C',
    map: barkTex,
    bumpMap: barkTex,
    bumpScale: 0.05,
    roughness: 0.94,
  });
  const makeFoliageMat = (doubleSided = false) => {
    const m = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: foliageTex,
      roughness: 0.85,
      side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windTime;
      shader.uniforms.uWindStrength = windStrength;
      shader.vertexShader = `uniform float uWindTime;\nuniform float uWindStrength;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float windFactor = max(0.0, (position.y - 3.2) * 0.008) * uWindStrength;
         transformed.x += sin(uWindTime * 1.15 + instanceMatrix[3][0] * 0.08 + instanceMatrix[3][2] * 0.08) * windFactor;
         transformed.z += cos(uWindTime * 0.95 + instanceMatrix[3][2] * 0.09) * windFactor * 0.55;`,
      );
    };
    return m;
  };
  const pineFoliageMat = makeFoliageMat(false);
  const palmFoliageMat = makeFoliageMat(true);
  const oakFoliageMat = makeFoliageMat(false);

  const pineSpec = createPineTreeGeometries();
  const palmSpec = createPalmTreeGeometries();
  const oakSpec = createOakTreeGeometries();

  const pineCap = quality === 'low' ? 110 : quality === 'medium' ? 190 : 260;
  const palmCap = quality === 'low' ? 56 : quality === 'medium' ? 88 : 120;
  const oakCap = quality === 'low' ? 48 : quality === 'medium' ? 80 : 110;

  const pineTrunkInst = new THREE.InstancedMesh(pineSpec.trunkGeo, trunkMat, pineCap);
  const pineFolInst = new THREE.InstancedMesh(pineSpec.foliageGeo, pineFoliageMat, pineCap);
  pineFolInst.castShadow = true;

  const palmTrunkInst = new THREE.InstancedMesh(palmSpec.trunkGeo, trunkMat, palmCap);
  const palmFolInst = new THREE.InstancedMesh(palmSpec.crownGeo, palmFoliageMat, palmCap);
  palmFolInst.castShadow = true;

  const oakTrunkInst = new THREE.InstancedMesh(oakSpec.trunkGeo, trunkMat, oakCap);
  const oakFolInst = new THREE.InstancedMesh(oakSpec.foliageGeo, oakFoliageMat, oakCap);
  oakFolInst.castShadow = true;

  let placedPines = 0;
  let placedPalms = 0;
  let placedOaks = 0;

  // 7a. Line Downtown & Coastal Boulevards with iconic GTA V California Fan Palms
  for (let i = 0; i < n && placedPalms < Math.floor(palmCap * 0.55); i += 16) {
    const s = samples[i];
    const zone = worldMap.getZoneAt(s.position.x, s.position.z);
    if (zone !== 'neon-city' && zone !== 'coastal-highway') continue;
    const side = (i / 16) % 2 === 0 ? 1 : -1;
    const px = s.position.x + s.right.x * (side * (halfW + 5.2));
    const pz = s.position.z + s.right.z * (side * (halfW + 5.2));
    let nearLandmark = false;
    for (const biz of WORLD_BUSINESSES) {
      if (Math.hypot(px - biz.x, pz - biz.z) < 16) nearLandmark = true;
    }
    if (nearLandmark) continue;

    const sc = 0.88 + Math.random() * 0.28;
    let blockedPalm = false;
    for (const sig of trafficSignals) {
      if (Math.hypot(px - sig.x, pz - sig.z) < 12) blockedPalm = true;
    }
    for (const st of busStops) {
      if (Math.hypot(px - st.x, pz - st.z) < 7) blockedPalm = true;
    }
    if (blockedPalm) continue;

    dummy.position.set(px, s.position.y, pz);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    palmTrunkInst.setMatrixAt(placedPalms, dummy.matrix);
    palmFolInst.setMatrixAt(placedPalms, dummy.matrix);
    tmpColor.setHSL(0.25 + (Math.random() - 0.5) * 0.03, 0.34, 0.31 + Math.random() * 0.07);
    palmFolInst.setColorAt(placedPalms, tmpColor);
    colliders.push({
      x: px,
      z: pz,
      halfW: 0.42 * sc,
      halfD: 0.42 * sc,
      radius: 0.42 * sc,
      yaw: 0,
      height: 11 * sc,
      kind: 'tree',
    });
    placedPalms++;
  }

  // 7b. Scatter biome-appropriate trees across valleys, hillsides, coasts, and village meadows
  attempts = 0;
  const maxTreeAttempts = (pineCap + palmCap + oakCap) * 8;
  while (
    (placedPines < pineCap || placedPalms < palmCap || placedOaks < oakCap) &&
    attempts < maxTreeAttempts
  ) {
    attempts++;
    const tx = (Math.random() - 0.5) * 1150;
    const tz = (Math.random() - 0.5) * 1150;
    if (tx < -470) continue;
    const zone = worldMap.getZoneAt(tx, tz);
    if (zone === 'neon-city' || zone === 'desert') continue;

    const proj = worldMap.projectPoint(tx, tz);
    if (Math.abs(proj.lateralOffset) < halfW + 14) continue;

    let nearProp = false;
    for (const biz of WORLD_BUSINESSES) {
      if (Math.hypot(tx - biz.x, tz - biz.z) < 20) nearProp = true;
    }
    for (const h of WORLD_HOUSES) {
      if (Math.hypot(tx - h.x, tz - h.z) < 16) nearProp = true;
    }
    if (nearProp) continue;

    const gy = worldMap.groundHeightAt(tx, tz);
    const sc = 0.85 + Math.random() * 0.5;
    dummy.position.set(tx, gy - 0.12, tz);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.92 + Math.random() * 0.28), sc);
    dummy.updateMatrix();

    if (zone === 'coastal-highway') {
      if (placedPalms >= palmCap) continue;
      palmTrunkInst.setMatrixAt(placedPalms, dummy.matrix);
      palmFolInst.setMatrixAt(placedPalms, dummy.matrix);
      tmpColor.setHSL(0.25 + (Math.random() - 0.5) * 0.04, 0.34, 0.31 + Math.random() * 0.07);
      palmFolInst.setColorAt(placedPalms, tmpColor);
      colliders.push({
        x: tx,
        z: tz,
        halfW: 0.42 * sc,
        halfD: 0.42 * sc,
        radius: 0.42 * sc,
        yaw: 0,
        height: 11 * sc,
        kind: 'tree',
      });
      placedPalms++;
    } else if (zone === 'village' || (zone === 'forest' && Math.random() < 0.35)) {
      if (placedOaks >= oakCap) continue;
      oakTrunkInst.setMatrixAt(placedOaks, dummy.matrix);
      oakFolInst.setMatrixAt(placedOaks, dummy.matrix);
      tmpColor.setHSL(0.27 + (Math.random() - 0.5) * 0.05, 0.32, 0.27 + Math.random() * 0.08);
      oakFolInst.setColorAt(placedOaks, tmpColor);
      colliders.push({
        x: tx,
        z: tz,
        halfW: 0.58 * sc,
        halfD: 0.58 * sc,
        radius: 0.58 * sc,
        yaw: 0,
        height: 9.5 * sc,
        kind: 'tree',
      });
      placedOaks++;
    } else {
      if (placedPines >= pineCap) continue;
      pineTrunkInst.setMatrixAt(placedPines, dummy.matrix);
      pineFolInst.setMatrixAt(placedPines, dummy.matrix);
      if (zone === 'snow-peaks') {
        tmpColor.set('#CBD5E1').lerp(cForest, 0.42);
      } else {
        tmpColor.setHSL(0.31 + (Math.random() - 0.5) * 0.04, 0.3, 0.22 + Math.random() * 0.09);
      }
      pineFolInst.setColorAt(placedPines, tmpColor);
      colliders.push({
        x: tx,
        z: tz,
        halfW: 0.5 * sc,
        halfD: 0.5 * sc,
        radius: 0.5 * sc,
        yaw: 0,
        height: 12 * sc,
        kind: 'tree',
      });
      placedPines++;
    }
  }

  for (const [inst, count] of [
    [pineTrunkInst, placedPines],
    [pineFolInst, placedPines],
    [palmTrunkInst, placedPalms],
    [palmFolInst, placedPalms],
    [oakTrunkInst, placedOaks],
    [oakFolInst, placedOaks],
  ] as Array<[THREE.InstancedMesh, number]>) {
    inst.count = count;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
  }
  root.add(pineTrunkInst, pineFolInst, palmTrunkInst, palmFolInst, oakTrunkInst, oakFolInst);
  disposables.push(
    barkTex,
    foliageTex,
    trunkMat,
    pineFoliageMat,
    palmFoliageMat,
    oakFoliageMat,
    pineSpec.trunkGeo,
    pineSpec.foliageGeo,
    palmSpec.trunkGeo,
    palmSpec.crownGeo,
    oakSpec.trunkGeo,
    oakSpec.foliageGeo,
  );

  // 8. Natural Stratified Sandstone & Granite Boulders
  const rockCount = quality === 'low' ? 80 : 140;
  const rockGeo = createOrganicBoulderGeometry(3.0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#9A6B4A',
    map: terrainDetail.map,
    bumpMap: terrainDetail.bumpMap,
    bumpScale: 0.35,
    roughness: 0.94,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  let placedRocks = 0;
  attempts = 0;
  while (placedRocks < rockCount && attempts < rockCount * 8) {
    attempts++;
    const rx = (Math.random() - 0.5) * 1100;
    const rz = (Math.random() - 0.5) * 1100;
    if (rx < -470) continue;
    const proj = worldMap.projectPoint(rx, rz);
    if (Math.abs(proj.lateralOffset) < halfW + 15) continue;

    let nearProp = false;
    for (const biz of WORLD_BUSINESSES) {
      if (Math.hypot(rx - biz.x, rz - biz.z) < 20) nearProp = true;
    }
    for (const h of WORLD_HOUSES) {
      if (Math.hypot(rx - h.x, rz - h.z) < 18) nearProp = true;
    }
    if (nearProp) continue;

    const gy = worldMap.groundHeightAt(rx, rz);
    const zone = worldMap.getZoneAt(rx, rz);
    const mesaBoost = zone === 'desert' ? 2.2 : 1.0;
    const sx = (0.7 + Math.random() * 1.4) * mesaBoost;
    const sy = (0.55 + Math.random() * 1.0) * mesaBoost;
    const sz = (0.7 + Math.random() * 1.4) * mesaBoost;
    const rockR = 2.15 * Math.max(sx, sz) * 0.8;
    // Skip rocks that would clip into already-placed buildings or large boulders
    let overlapRock = false;
    for (let ci = 0; ci < colliders.length; ci++) {
      const c = colliders[ci];
      if (c.kind === 'pole' || c.kind === 'bench' || c.kind === 'prop') continue;
      const otherR = c.radius ?? Math.hypot(c.halfW, c.halfD);
      if (Math.hypot(rx - c.x, rz - c.z) < rockR + otherR) {
        overlapRock = true;
        break;
      }
    }
    if (overlapRock) continue;

    dummy.position.set(rx, gy + 0.35, rz);
    dummy.rotation.set(Math.random() * 0.5, Math.random() * Math.PI * 2, Math.random() * 0.5);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, dummy.matrix);
    tmpColor.set(zone === 'desert' ? '#AD6E48' : '#7D766D').offsetHSL((Math.random() - 0.5) * 0.03, 0, (Math.random() - 0.5) * 0.12);
    rockInst.setColorAt(placedRocks, tmpColor);
    colliders.push({
      x: rx,
      z: rz,
      halfW: rockR,
      halfD: rockR,
      radius: rockR,
      yaw: 0,
      height: 3.0 * sy,
      kind: 'rock',
    });
    placedRocks++;
  }
  rockInst.count = placedRocks;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  root.add(rockInst);
  disposables.push(rockGeo, rockMat);

  // 9. 6 Realistic Architectural Safehouses (Stucco/Brick Walls, Framed Windows, Porch Columns, Overhanging Roofs)
  const archTex = createArchitectureTextures(maxAnisotropy);
  disposables.push(archTex.stuccoMap, archTex.stuccoBump, archTex.brickMap, archTex.brickBump);

  const houseDoorPads = new Map<string, THREE.Mesh>();
  const wallMat = new THREE.MeshStandardMaterial({
    color: '#EAE4DA',
    map: archTex.stuccoMap,
    bumpMap: archTex.stuccoBump,
    bumpScale: 0.03,
    roughness: 0.84,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#1F2530', roughness: 0.62, metalness: 0.22 });
  const frameDarkMat = new THREE.MeshStandardMaterial({ color: '#181C24', roughness: 0.52, metalness: 0.28 });
  const doorWoodMat = new THREE.MeshStandardMaterial({ color: '#5A3825', roughness: 0.68 });
  const sconceMat = new THREE.MeshStandardMaterial({
    color: '#FEF3C7',
    emissive: '#F59E0B',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#1E293B',
    emissive: '#FDBA74',
    emissiveIntensity: 0.28,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
  });
  disposables.push(wallMat, roofMat, frameDarkMat, doorWoodMat, sconceMat, glassMat);

  const hFrameGeo = new THREE.BoxGeometry(2.55, 2.15, 0.26);
  const hPaneGeo = new THREE.BoxGeometry(2.3, 1.9, 0.3);
  const hDoorGeo = new THREE.BoxGeometry(1.35, 2.45, 0.28);
  const hPorchRoofGeo = new THREE.BoxGeometry(3.6, 0.18, 2.2);
  const hColGeo = new THREE.CylinderGeometry(0.11, 0.12, 2.9, 10);
  const hSconceGeo = new THREE.BoxGeometry(0.18, 0.32, 0.18);
  disposables.push(hFrameGeo, hPaneGeo, hDoorGeo, hPorchRoofGeo, hColGeo, hSconceGeo);

  for (const h of WORLD_HOUSES) {
    const hGroup = new THREE.Group();
    const gy = worldMap.groundHeightAt(h.x, h.z);
    hGroup.position.set(h.x, gy, h.z);
    hGroup.rotation.y = h.rotationY;

    const baseGeo = new THREE.BoxGeometry(12.2, 0.48, 10.2);
    const baseMesh = new THREE.Mesh(baseGeo, roofMat);
    baseMesh.position.y = 0.24;
    baseMesh.receiveShadow = true;

    const bodyGeo = new THREE.BoxGeometry(10.6, 4.7, 8.2);
    const bodyMesh = new THREE.Mesh(bodyGeo, wallMat);
    bodyMesh.position.y = 2.8;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;

    const isModern = h.zoneId === 'neon-city' || h.zoneId === 'desert';
    const rGeo = isModern
      ? new THREE.BoxGeometry(11.6, 0.52, 9.2)
      : new THREE.ConeGeometry(8.2, 2.8, 4);
    const rMesh = new THREE.Mesh(rGeo, roofMat);
    if (isModern) {
      rMesh.position.y = 5.4;
    } else {
      rMesh.position.y = 6.55;
      rMesh.rotation.y = Math.PI / 4;
    }
    rMesh.castShadow = true;

    // Framed Front Panoramic Windows + Entry Door + Porch Awning + Columns + Sconce Lights
    const winLFrame = new THREE.Mesh(hFrameGeo, frameDarkMat);
    winLFrame.position.set(-2.9, 2.7, 4.12);
    const winLPane = new THREE.Mesh(hPaneGeo, glassMat);
    winLPane.position.set(-2.9, 2.7, 4.14);

    const winRFrame = new THREE.Mesh(hFrameGeo, frameDarkMat);
    winRFrame.position.set(2.9, 2.7, 4.12);
    const winRPane = new THREE.Mesh(hPaneGeo, glassMat);
    winRPane.position.set(2.9, 2.7, 4.14);

    const frontDoor = new THREE.Mesh(hDoorGeo, doorWoodMat);
    frontDoor.position.set(0, 1.7, 4.12);
    const porchRoof = new THREE.Mesh(hPorchRoofGeo, roofMat);
    porchRoof.position.set(0, 3.25, 5.1);
    porchRoof.castShadow = true;
    const colL = new THREE.Mesh(hColGeo, wallMat);
    colL.position.set(-1.55, 1.85, 5.95);
    const colR = new THREE.Mesh(hColGeo, wallMat);
    colR.position.set(1.55, 1.85, 5.95);

    const scL = new THREE.Mesh(hSconceGeo, sconceMat);
    scL.position.set(-1.0, 2.45, 4.22);
    const scR = new THREE.Mesh(hSconceGeo, sconceMat);
    scR.position.set(1.0, 2.45, 4.22);

    const trimMat = new THREE.MeshStandardMaterial({ color: h.themeColor, roughness: 0.4 });
    const trimGeo = new THREE.BoxGeometry(10.85, 0.24, 8.45);
    const trimMesh = new THREE.Mesh(trimGeo, trimMat);
    trimMesh.position.y = 5.1;

    const padGeo = new THREE.RingGeometry(1.35, 1.75, 28);
    padGeo.rotateX(-Math.PI / 2);
    const padMat = new THREE.MeshBasicMaterial({
      color: h.themeColor,
      side: THREE.DoubleSide,
    });
    const padMesh = new THREE.Mesh(padGeo, padMat);
    padMesh.position.set(0, 0.14, 6.2);

    hGroup.add(
      baseMesh,
      bodyMesh,
      rMesh,
      winLFrame,
      winLPane,
      winRFrame,
      winRPane,
      frontDoor,
      porchRoof,
      colL,
      colR,
      scL,
      scR,
      trimMesh,
      padMesh,
    );
    root.add(hGroup);
    houseDoorPads.set(h.id, padMesh);
    colliders.push({ x: h.x, z: h.z, halfW: 5.5, halfD: 4.3, yaw: h.rotationY, height: 6.5, kind: 'building' });
    disposables.push(baseGeo, bodyGeo, rGeo, trimMat, trimGeo, padGeo, padMat);
  }

  // 9b. 13 GTA-Style Brick/Concrete Commercial Storefronts & Walkable Sidewalk NPCs
  const businessDoorPads = new Map<string, THREE.Mesh>();
  const businessAnchors = new Map<string, BusinessAnchor>();
  const npcRigs: ShopkeeperAnchor[] = [];

  const shopWallMat = new THREE.MeshStandardMaterial({
    color: '#3A4250',
    map: archTex.brickMap,
    bumpMap: archTex.brickBump,
    bumpScale: 0.032,
    roughness: 0.78,
  });
  const apronMat = new THREE.MeshStandardMaterial({
    color: '#525B69',
    map: sidewalkTex,
    roughness: 0.88,
  });
  const warmGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#2B2F3A',
    emissive: '#F59E0B',
    emissiveIntensity: 0.42,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
  });
  const pumpMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.36, metalness: 0.45 });
  disposables.push(shopWallMat, apronMat, warmGlassMat, pumpMat);

  const npcHairStyles: RacerHairStyle[] = ['short-fade', 'bob', 'slick', 'curly', 'ponytail', 'undercut'];

  WORLD_BUSINESSES.forEach((biz, idx) => {
    const proj = worldMap.projectPoint(biz.x, biz.z);
    let bx = biz.x;
    let bz = biz.z;
    const minDistFromRoad = halfW + 10.8;
    if (Math.abs(proj.lateralOffset) < minDistFromRoad) {
      const sign = proj.lateralOffset >= 0 ? 1 : -1;
      bx = proj.nearestPoint.x + proj.right.x * (sign * minDistFromRoad);
      bz = proj.nearestPoint.z + proj.right.z * (sign * minDistFromRoad);
    }

    const gy = worldMap.groundHeightAt(bx, bz);
    const yawToRoad = Math.atan2(proj.nearestPoint.x - bx, proj.nearestPoint.z - bz);

    const bGroup = new THREE.Group();
    bGroup.position.set(bx, gy, bz);
    bGroup.rotation.y = yawToRoad;

    const apronGeo = new THREE.BoxGeometry(13.5, 0.32, 14.5);
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.position.set(0, 0.16, 1.8);
    apron.receiveShadow = true;

    const shopBodyGeo = new THREE.BoxGeometry(11.0, 4.7, 8.2);
    const shopBody = new THREE.Mesh(shopBodyGeo, shopWallMat);
    shopBody.position.set(0, 2.5, -1.2);
    shopBody.castShadow = true;
    shopBody.receiveShadow = true;

    // Rooftop Parapet Cap & HVAC Condenser Box
    const parapetGeo = new THREE.BoxGeometry(11.3, 0.32, 8.5);
    const parapet = new THREE.Mesh(parapetGeo, roofMat);
    parapet.position.set(0, 4.95, -1.2);
    const hvacGeo = new THREE.BoxGeometry(1.6, 0.9, 1.3);
    const hvac = new THREE.Mesh(hvacGeo, frameDarkMat);
    hvac.position.set(-2.8, 5.45, -2.0);

    // Framed Storefront Glass & Vertical Aluminum Mullions
    const winFrameGeo = new THREE.BoxGeometry(8.0, 2.65, 0.24);
    const winFrame = new THREE.Mesh(winFrameGeo, frameDarkMat);
    winFrame.position.set(0, 1.98, 2.91);
    const shopWinGeo = new THREE.BoxGeometry(7.6, 2.35, 0.26);
    const shopWin = new THREE.Mesh(shopWinGeo, warmGlassMat);
    shopWin.position.set(0, 1.98, 2.94);

    const mullGeo = new THREE.BoxGeometry(0.14, 2.5, 0.3);
    for (const mx of [-2.4, 0, 2.4]) {
      const m = new THREE.Mesh(mullGeo, frameDarkMat);
      m.position.set(mx, 1.98, 2.95);
      bGroup.add(m);
    }

    const awningMat = new THREE.MeshStandardMaterial({
      color: biz.accentColor,
      roughness: 0.42,
      metalness: 0.18,
    });
    const awningGeo = new THREE.BoxGeometry(9.6, 0.24, 2.4);
    const awning = new THREE.Mesh(awningGeo, awningMat);
    awning.position.set(0, 3.45, 4.05);
    awning.rotation.x = 0.14;
    awning.castShadow = true;

    const signTex = createBusinessSignTexture(biz.name, biz.category, biz.accentColor, maxAnisotropy);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissiveMap: signTex,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveIntensity: 0.48,
      roughness: 0.35,
    });
    const signGeo = new THREE.BoxGeometry(8.4, 1.75, 0.28);
    const signBoard = new THREE.Mesh(signGeo, signMat);
    signBoard.position.set(0, 4.75, 3.05);

    bGroup.add(apron, shopBody, parapet, hvac, winFrame, shopWin, awning, signBoard);
    disposables.push(
      apronGeo,
      shopBodyGeo,
      parapetGeo,
      hvacGeo,
      winFrameGeo,
      shopWinGeo,
      mullGeo,
      awningMat,
      awningGeo,
      signTex,
      signMat,
      signGeo,
    );

    if (biz.category === 'fuel') {
      const canopyGeo = new THREE.BoxGeometry(9.2, 0.42, 4.8);
      const canopy = new THREE.Mesh(canopyGeo, awningMat);
      canopy.position.set(0, 4.0, 6.2);
      const pilGeo = new THREE.CylinderGeometry(0.18, 0.2, 3.85, 10);
      for (const px of [-3.6, 3.6]) {
        const pil = new THREE.Mesh(pilGeo, frameDarkMat);
        pil.position.set(px, 2.05, 6.2);
        bGroup.add(pil);
      }
      bGroup.add(canopy);
      const pumpGeo = new THREE.BoxGeometry(0.85, 1.85, 0.72);
      for (const px of [-2.0, 2.0]) {
        const pump = new THREE.Mesh(pumpGeo, pumpMat);
        pump.position.set(px, 1.1, 6.2);
        pump.castShadow = true;
        bGroup.add(pump);
      }
      disposables.push(canopyGeo, pilGeo, pumpGeo);
    } else if (biz.category === 'cafe' || biz.category === 'market') {
      const tblGeo = new THREE.CylinderGeometry(0.65, 0.65, 0.08, 12);
      const tblLegGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.85, 8);
      const umbGeo = new THREE.ConeGeometry(1.25, 0.48, 8);
      for (const tx of [-3.2, 3.2]) {
        const tbl = new THREE.Mesh(tblGeo, pumpMat);
        tbl.position.set(tx, 1.15, 5.2);
        const leg = new THREE.Mesh(tblLegGeo, roofMat);
        leg.position.set(tx, 0.72, 5.2);
        const umb = new THREE.Mesh(umbGeo, awningMat);
        umb.position.set(tx, 2.45, 5.2);
        bGroup.add(tbl, leg, umb);
      }
      disposables.push(tblGeo, tblLegGeo, umbGeo);
    } else if (biz.category === 'garage' || biz.category === 'dealer' || biz.category === 'fire') {
      const bayGeo = new THREE.BoxGeometry(4.4, 3.1, 0.28);
      const bayMat = biz.category === 'fire' ? awningMat : roofMat;
      const bayDoor = new THREE.Mesh(bayGeo, bayMat);
      bayDoor.position.set(0, 1.85, 3.0);
      bGroup.add(bayDoor);
      disposables.push(bayGeo);
      if (biz.category === 'fire') {
        const hoseTowerGeo = new THREE.BoxGeometry(3.2, 8.8, 3.2);
        const hoseTower = new THREE.Mesh(hoseTowerGeo, shopWallMat);
        hoseTower.position.set(-4.2, 4.4, -2.5);
        hoseTower.castShadow = true;
        bGroup.add(hoseTower);
        disposables.push(hoseTowerGeo);
      }
    } else if (biz.category === 'hospital') {
      const crossMat = new THREE.MeshBasicMaterial({ color: '#EF4444' });
      const crossVGeo = new THREE.BoxGeometry(0.65, 2.2, 0.22);
      const crossHGeo = new THREE.BoxGeometry(2.2, 0.65, 0.22);
      const cv = new THREE.Mesh(crossVGeo, crossMat);
      cv.position.set(-4.1, 5.2, 2.95);
      const ch = new THREE.Mesh(crossHGeo, crossMat);
      ch.position.set(-4.1, 5.2, 2.95);
      const padHGeo = new THREE.RingGeometry(2.2, 2.75, 24);
      padHGeo.rotateX(-Math.PI / 2);
      const padH = new THREE.Mesh(padHGeo, crossMat);
      padH.position.set(0, 5.15, -1.2);
      bGroup.add(cv, ch, padH);
      disposables.push(crossMat, crossVGeo, crossHGeo, padHGeo);
    } else if (biz.category === 'police') {
      const badgeMat = new THREE.MeshBasicMaterial({ color: '#3B82F6' });
      const stripGeo = new THREE.BoxGeometry(11.1, 0.35, 8.3);
      const strip = new THREE.Mesh(stripGeo, badgeMat);
      strip.position.set(0, 4.95, -1.2);
      const antGeo = new THREE.CylinderGeometry(0.08, 0.14, 5.2, 6);
      const ant = new THREE.Mesh(antGeo, frameDarkMat);
      ant.position.set(3.2, 7.6, -2.2);
      bGroup.add(strip, ant);
      disposables.push(badgeMat, stripGeo, antGeo);
    } else if (biz.category === 'hotel') {
      const towerGeo = new THREE.BoxGeometry(10.2, 16.0, 7.6);
      const tower = new THREE.Mesh(towerGeo, shopWallMat);
      tower.position.set(0, 10.5, -1.2);
      tower.castShadow = true;
      bGroup.add(tower);
      disposables.push(towerGeo);
    } else if (biz.category === 'airport') {
      const runwayGeo = new THREE.BoxGeometry(18.0, 0.14, 145.0);
      const runway = new THREE.Mesh(runwayGeo, crossStreetMat);
      runway.position.set(16.0, 0.08, -28.0);
      runway.receiveShadow = true;
      const hangarGeo = new THREE.BoxGeometry(16.0, 8.0, 22.0);
      const hangarMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.55, roughness: 0.42 });
      const hangar = new THREE.Mesh(hangarGeo, hangarMat);
      hangar.position.set(-14.0, 4.1, -18.0);
      hangar.castShadow = true;
      const towerStemGeo = new THREE.CylinderGeometry(1.4, 2.0, 15.0, 12);
      const towerStem = new THREE.Mesh(towerStemGeo, concreteMat);
      towerStem.position.set(0, 7.5, -9.0);
      const towerCabGeo = new THREE.CylinderGeometry(3.4, 2.5, 3.0, 12);
      const towerCab = new THREE.Mesh(towerCabGeo, warmGlassMat);
      towerCab.position.set(0, 15.5, -9.0);
      bGroup.add(runway, hangar, towerStem, towerCab);
      disposables.push(runwayGeo, hangarGeo, hangarMat, towerStemGeo, towerCabGeo);
    }

    // Glowing Sidewalk Interaction Pad
    const bizPadGeo = new THREE.RingGeometry(1.15, 1.6, 26);
    bizPadGeo.rotateX(-Math.PI / 2);
    const bizPadMat = new THREE.MeshBasicMaterial({
      color: biz.accentColor,
      side: THREE.DoubleSide,
    });
    const bizPad = new THREE.Mesh(bizPadGeo, bizPadMat);
    bizPad.position.set(0, 0.34, 6.2);
    bGroup.add(bizPad);
    businessDoorPads.set(biz.id, bizPad);
    disposables.push(bizPadGeo, bizPadMat);

    // Local NPC Contact standing right on the sidewalk beside the pad
    const npcRig = buildCharacterModel(biz.npcShirtColor, biz.accentColor, {
      skinTone: biz.npcSkinTone,
      hairColor: biz.npcHairColor,
      hairStyle: npcHairStyles[idx % npcHairStyles.length],
      helmetOn: false,
      pantsColor: '#1E293B',
      lightweight: true,
    });
    npcRig.root.position.set(2.1, 0.32, 5.6);
    npcRig.root.rotation.y = Math.PI * 0.92;
    bGroup.add(npcRig.root);
    const npcWorldX = bx + Math.sin(yawToRoad) * 5.6 + Math.cos(yawToRoad) * 2.1;
    const npcWorldZ = bz + Math.cos(yawToRoad) * 5.6 - Math.sin(yawToRoad) * 2.1;
    npcRigs.push({
      id: `shop-${biz.id}`,
      rig: npcRig,
      phase: idx * 1.3,
      baseRotY: yawToRoad + Math.PI * 0.92,
      worldX: npcWorldX,
      worldY: gy + 0.32,
      worldZ: npcWorldZ,
      talkingToPedId: null,
      talkingRole: idx % 2 === 0 ? 'speaker' : 'listener',
      startleTimer: 0,
    });
    disposables.push(npcRig);

    root.add(bGroup);

    // Solid building collider (offset slightly behind storefront doorway)
    const collCenterX = bx - Math.sin(yawToRoad) * 1.2;
    const collCenterZ = bz - Math.cos(yawToRoad) * 1.2;
    colliders.push({
      x: collCenterX,
      z: collCenterZ,
      halfW: 5.5,
      halfD: 4.1,
      yaw: yawToRoad,
      height: biz.category === 'hotel' ? 18 : 6.0,
      kind: 'building',
    });

    const doorWorldX = bx + Math.sin(yawToRoad) * 6.2;
    const doorWorldZ = bz + Math.cos(yawToRoad) * 6.2;
    businessAnchors.set(biz.id, {
      id: biz.id,
      x: bx,
      y: gy,
      z: bz,
      doorX: doorWorldX,
      doorZ: doorWorldZ,
    });
  });

  // 10. 21 Hidden World Tokens across all 7 zones
  const tokenMeshes = new Map<string, THREE.Mesh>();
  const tokenGeo = new THREE.TorusGeometry(0.95, 0.24, 10, 22);
  const tokenMat = new THREE.MeshStandardMaterial({
    color: '#FACC15',
    emissive: '#F59E0B',
    emissiveIntensity: 0.85,
    metalness: 0.85,
    roughness: 0.18,
  });
  disposables.push(tokenGeo, tokenMat);

  for (const tok of WORLD_TOKENS) {
    const gy = worldMap.groundHeightAt(tok.x, tok.z);
    const tMesh = new THREE.Mesh(tokenGeo, tokenMat);
    tMesh.position.set(tok.x, gy + 1.55, tok.z);
    tMesh.castShadow = true;
    root.add(tMesh);
    tokenMeshes.set(tok.id, tMesh);
  }

  // 10b. Active Courier Delivery Waypoint Beacon
  const deliveryGeo = new THREE.CylinderGeometry(0.85, 0.85, 36, 12, 1, true);
  const deliveryMat = new THREE.MeshBasicMaterial({
    color: '#22D3EE',
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const deliveryBeacon = new THREE.Mesh(deliveryGeo, deliveryMat);
  deliveryBeacon.visible = false;
  root.add(deliveryBeacon);
  disposables.push(deliveryGeo, deliveryMat);

  // 10c. Custom GTA GPS Magenta Waypoint Sky-Beacon
  const wpMat = new THREE.MeshBasicMaterial({
    color: '#D946EF',
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const wpBeacon = new THREE.Mesh(deliveryGeo, wpMat);
  wpBeacon.visible = false;
  root.add(wpBeacon);
  disposables.push(wpMat);

  // Zone Landmark Beacons
  const beaconGeo = new THREE.CylinderGeometry(0.4, 0.4, 24, 8);
  for (const z of WORLD_ZONES) {
    const bMat = new THREE.MeshBasicMaterial({
      color: z.accentColor,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const bMesh = new THREE.Mesh(beaconGeo, bMat);
    const gy = worldMap.groundHeightAt(z.centerX, z.centerZ);
    bMesh.position.set(z.centerX, gy + 12, z.centerZ);
    root.add(bMesh);
    disposables.push(bMat);
  }
  disposables.push(beaconGeo);

  // 11. Articulated Living Sidewalk Pedestrians walking along raised footpaths
  const pedActors: WorldPedestrian[] = [];
  const pedCount = quality === 'low' ? 18 : quality === 'medium' ? 28 : 38;
  const jacketChoices = ['#38BDF8', '#E11D48', '#F59E0B', '#10B981', '#8B5CF6', '#EC4899', '#CBD5E1'];
  const skinChoices = ['#F0CBB4', '#D9A788', '#BA815E', '#9C6644', '#E8C1A8'];
  const hairChoices = ['#1F1B18', '#4E2A1E', '#C89B54', '#14171F', '#5C3A21'];

  const personalities: Array<NonNullable<WorldPedestrian['personality']>> = [
    'commuter',
    'shopper',
    'athlete',
    'calm',
    'brawler',
  ];

  for (let i = 0; i < pedCount; i++) {
    const isFighter = i % 4 === 3;
    const personality = isFighter ? 'brawler' : personalities[i % 4];
    const rig = buildCharacterModel(
      isFighter ? '#991B1B' : jacketChoices[i % jacketChoices.length],
      isFighter ? '#F59E0B' : '#1E293B',
      {
        skinTone: skinChoices[i % skinChoices.length],
        hairColor: hairChoices[i % hairChoices.length],
        hairStyle: npcHairStyles[i % npcHairStyles.length],
        helmetOn: false,
        pantsColor: isFighter ? '#111827' : i % 2 === 0 ? '#1E293B' : '#334155',
        lightweight: true,
      },
    );
    root.add(rig.root);
    disposables.push(rig);

    // Spawn pedestrians in lively sidewalk pairs & mini-clusters so humans actually meet and converse
    const clusterIdx = Math.floor(i / 2);
    const totalClusters = Math.max(1, Math.ceil(pedCount / 2));
    const baseSampleIdx = (Math.floor((clusterIdx / totalClusters) * n) + (i % 2 === 1 ? 2 : 0)) % n;
    const side: -1 | 1 = clusterIdx % 2 === 0 ? 1 : -1;
    const latOffset = halfW + 1.65 + (i % 2) * 0.75 + (clusterIdx % 2) * 0.25;
    const s = samples[baseSampleIdx];
    const initX = s.position.x + s.right.x * (side * latOffset);
    const initZ = s.position.z + s.right.z * (side * latOffset);
    const initY = s.position.y + sidewalkHeight;
    const dirSign: 1 | -1 = i % 2 === 0 ? 1 : -1;
    const initYaw = Math.atan2(-s.tangent.x * dirSign, -s.tangent.z * dirSign);
    rig.root.position.set(initX, initY, initZ);
    rig.root.rotation.y = initYaw;

    // Match nearest bench if one lies within ~18m so calm/shopper NPCs occasionally sit & rest
    let nearestBenchIdx = -1;
    let bestBenchSq = 18 * 18;
    for (let bi = 0; bi < benches.length; bi++) {
      const b = benches[bi];
      const dSq = (b.x - initX) * (b.x - initX) + (b.z - initZ) * (b.z - initZ);
      if (dSq < bestBenchSq) {
        bestBenchSq = dSq;
        nearestBenchIdx = bi;
      }
    }

    const walkSpeedMs =
      personality === 'athlete' ? 2.85 : personality === 'shopper' ? 1.45 : 1.75 + (i % 3) * 0.16;

    pedActors.push({
      id: `ped-${i}`,
      rig,
      x: initX,
      y: initY,
      z: initZ,
      heading: initYaw,
      vx: 0,
      vy: 0,
      vz: 0,
      hp: isFighter ? 80 : 50,
      maxHp: isFighter ? 80 : 50,
      isFighter,
      personality,
      state: 'walking',
      knockTimer: 0,
      pitch: 0,
      roll: 0,
      spinVel: 0,
      attackCooldown: 0,
      attackAnimTimer: 0,
      baseSampleIdx,
      side,
      latOffset,
      spanSamples: 14 + (i % 5) * 4,
      speed: walkSpeedMs,
      phase: i * 1.15,
      benchIndex: nearestBenchIdx >= 0 ? nearestBenchIdx : undefined,
      headLookYaw: 0,
      walkDist: 0,
      dirSign,
      partnerId: null,
      shopkeeperIdx: null,
      chatCooldown: i % 3 === 0 ? 1.5 : 4.5 + (i % 5) * 1.4,
      chatTimer: 0,
      chatRole: i % 2 === 0 ? 'speaker' : 'listener',
      witnessTimer: 0,
      phoneCooldown: 8 + (i % 6) * 3,
      curSpeed: walkSpeedMs,
    });
  }

  const seasonTintColors: Record<SeasonType, THREE.Color> = {
    spring: new THREE.Color('#FFFFFF'),
    summer: new THREE.Color('#F2FDE4'),
    autumn: new THREE.Color('#F4BE7E'),
    winter: new THREE.Color('#DCE9F8'),
  };
  const collectedSet = new Set<string>();
  let visualTick = 0;
  let prevElapsed = -1;

  const dampAngle = (cur: number, target: number, rate: number, dt: number): number => {
    let diff = target - cur;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return cur + diff * (1 - Math.exp(-rate * dt));
  };

  return {
    root,
    skyUniforms,
    waterMesh,
    buildingWindowMat,
    lampBulbMat,
    tokenMeshes,
    houseDoorPads,
    businessDoorPads,
    businessAnchors,
    busStops,
    pedestrians: pedActors,
    shopkeepers: npcRigs,
    trafficSignals,
    colliders,
    benches,
    destructibles,
    setRoadWetness: (wetness: number) => {
      const w = THREE.MathUtils.clamp(wetness, 0, 1);
      roadWetnessUniform.value = w;
      const rough = THREE.MathUtils.lerp(0.76, 0.24, w);
      const metal = THREE.MathUtils.lerp(0.08, 0.34, w);
      const envInt = THREE.MathUtils.lerp(1.0, 1.55, w);
      roadMat.roughness = rough;
      roadMat.metalness = metal;
      roadMat.envMapIntensity = envInt;
      crossStreetMat.roughness = rough;
      crossStreetMat.metalness = metal;
      crossStreetMat.envMapIntensity = envInt;
    },
    setDeliveryTarget: (target) => {
      if (!target) {
        deliveryBeacon.visible = false;
        return;
      }
      const gy = worldMap.groundHeightAt(target.x, target.z);
      deliveryBeacon.position.set(target.x, gy + 18, target.z);
      deliveryBeacon.visible = true;
    },
    setWaypointTarget: (target) => {
      if (!target) {
        wpBeacon.visible = false;
        return;
      }
      const gy = worldMap.groundHeightAt(target.x, target.z);
      wpBeacon.position.set(target.x, gy + 18, target.z);
      wpBeacon.visible = true;
    },
    updateVisuals: (elapsed, nightFactor, collectedIds, focusX, focusZ, options) => {
      skyUniforms.uTime.value = elapsed;
      waterUniforms.uWaterTime.value = elapsed;
      waterUniforms.uWaterSunDir.value.copy(skyUniforms.uSunDir.value);
      waterUniforms.uWaterHorizon.value.copy(skyUniforms.uHorizon.value);
      waterUniforms.uWaterNight.value = nightFactor;
      windTime.value = elapsed;
      windStrength.value = options?.windStrength ?? 1.0;

      if (options?.season) {
        const targetTint = seasonTintColors[options.season];
        pineFoliageMat.color.lerp(targetTint, 0.08);
        oakFoliageMat.color.lerp(targetTint, 0.08);
        palmFoliageMat.color.lerp(targetTint, 0.04);
      }

      if (options?.constructionStages) {
        for (const ctrl of constructionControllers) {
          const st = options.constructionStages[ctrl.id] ?? 1;
          ctrl.stage1Group.visible = st >= 1 && st < 3;
          ctrl.stage2Group.visible = st >= 2 && st < 3;
          ctrl.stage3Group.visible = st >= 3;
          if (ctrl.stage1Group.visible) {
            ctrl.craneGroup.rotation.y = Math.sin(elapsed * 0.14) * 0.28;
          }
        }
      }

      if (options?.openBusinessIds) {
        for (const [bid, padMesh] of businessDoorPads.entries()) {
          const isOpen = options.openBusinessIds.has(bid);
          padMesh.scale.setScalar(isOpen ? 1.0 : 0.68);
        }
      }

      waterBumpTex.offset.set(elapsed * 0.015, elapsed * 0.008);
      buildingWindowMat.emissiveIntensity = THREE.MathUtils.lerp(0.14, 1.45, nightFactor);
      warmGlassMat.emissiveIntensity = THREE.MathUtils.lerp(0.28, 1.85, nightFactor);
      lampBulbMat.emissiveIntensity = THREE.MathUtils.lerp(0.06, 2.5, nightFactor);
      lampBeamMat.opacity = quality === 'low' ? 0 : Math.max(0, (nightFactor - 0.15) * 0.095);
      waterMesh.position.y = -0.35 + Math.sin(elapsed * 1.1) * 0.05;

      // Update 3-Aspect Traffic Signal State Machine (16s cycle: 9s green, 2.2s amber, 4.8s red + walk phase)
      for (let i = 0; i < trafficSignals.length; i++) {
        const sig = trafficSignals[i];
        const lamps = signalLampGroups[i];
        const cycle = (elapsed + sig.phaseOffset) % 16.0;
        if (cycle < 9.0) {
          sig.state = 'green';
          sig.pedWalkActive = false;
          lamps.greenMat.emissiveIntensity = 2.6;
          lamps.amberMat.emissiveIntensity = 0.08;
          lamps.redMat.emissiveIntensity = 0.08;
          lamps.pedWalkMat.emissive.set('#EF4444');
          lamps.pedWalkMat.emissiveIntensity = 1.2;
        } else if (cycle < 11.2) {
          sig.state = 'amber';
          sig.pedWalkActive = false;
          lamps.greenMat.emissiveIntensity = 0.08;
          lamps.amberMat.emissiveIntensity = 2.8;
          lamps.redMat.emissiveIntensity = 0.08;
          lamps.pedWalkMat.emissive.set('#EF4444');
          lamps.pedWalkMat.emissiveIntensity = 1.2;
        } else {
          sig.state = 'red';
          sig.pedWalkActive = cycle < 15.2;
          lamps.greenMat.emissiveIntensity = 0.08;
          lamps.amberMat.emissiveIntensity = 0.08;
          lamps.redMat.emissiveIntensity = 2.8;
          lamps.pedWalkMat.emissive.set('#F8FAFC');
          lamps.pedWalkMat.emissiveIntensity = sig.pedWalkActive ? 2.2 : 0.25;
        }
      }

      if (deliveryBeacon.visible) {
        deliveryBeacon.rotation.y = elapsed * 1.5;
        deliveryMat.opacity = 0.28 + Math.sin(elapsed * 4.5) * 0.14;
      }
      if (wpBeacon.visible) {
        wpBeacon.rotation.y = -elapsed * 1.8;
        wpMat.opacity = 0.28 + Math.cos(elapsed * 4.5) * 0.14;
      }

      visualTick++;
      const pedCullDist =
        options?.pedestrianDetailRadius ??
        (quality === 'low' ? 120 : quality === 'medium' ? 170 : quality === 'high' ? 215 : 270);
      const pedCullSq = pedCullDist * pedCullDist;
      const pedUpdateStride = options?.pedestrianUpdateStride ?? (quality === 'low' ? 2 : 1);
      const hasFocus = typeof focusX === 'number' && typeof focusZ === 'number';

      const dtVis = prevElapsed < 0 ? 0.016 : THREE.MathUtils.clamp(elapsed - prevElapsed, 0.001, 0.06);
      prevElapsed = elapsed;

      const pedById = new Map<string, WorldPedestrian>();
      for (let pi = 0; pi < pedActors.length; pi++) {
        pedById.set(pedActors[pi].id, pedActors[pi]);
      }

      // Reset shopkeeper conversation flag unless a nearby shopper still claims them
      for (let ni = 0; ni < npcRigs.length; ni++) {
        const npc = npcRigs[ni];
        if (npc.startleTimer > 0) {
          npc.startleTimer = Math.max(0, npc.startleTimer - dtVis);
        }
        if (npc.talkingToPedId) {
          const shopper = pedById.get(npc.talkingToPedId);
          if (!shopper || shopper.state !== 'shopping' || shopper.shopkeeperIdx !== ni) {
            npc.talkingToPedId = null;
          }
        }
      }

      // 11a. Detect friendly NPC-to-NPC encounters (greetings & face-to-face conversations)
      for (let pi = 0; pi < pedActors.length; pi++) {
        const a = pedActors[pi];
        if (a.chatCooldown && a.chatCooldown > 0) a.chatCooldown = Math.max(0, a.chatCooldown - dtVis);
        if (a.phoneCooldown && a.phoneCooldown > 0) a.phoneCooldown = Math.max(0, a.phoneCooldown - dtVis);

        if (
          a.state !== 'walking' ||
          a.partnerId ||
          (a.chatCooldown ?? 0) > 0 ||
          a.personality === 'athlete'
        ) {
          continue;
        }

        // First check if a shopper passes close to an available shopkeeper
        if (a.personality === 'shopper') {
          let foundShop = false;
          for (let ni = 0; ni < npcRigs.length; ni++) {
            const npc = npcRigs[ni];
            if (npc.talkingToPedId || npc.startleTimer > 0) continue;
            const dShop = Math.hypot(npc.worldX - a.x, npc.worldZ - a.z);
            if (dShop < 6.8 && dShop > 0.8) {
              a.state = 'shopping';
              a.shopkeeperIdx = ni;
              a.chatTimer = 6.5 + (pi % 4) * 1.3;
              a.chatRole = 'speaker';
              npc.talkingToPedId = a.id;
              npc.talkingRole = 'listener';
              foundShop = true;
              break;
            }
          }
          if (foundShop) continue;
        }

        // Check nearby walking/idle pedestrian for greeting or face-to-face chat
        for (let pj = pi + 1; pj < pedActors.length; pj++) {
          const b = pedActors[pj];
          if (
            b.state !== 'walking' ||
            b.partnerId ||
            (b.chatCooldown ?? 0) > 0 ||
            b.personality === 'athlete'
          ) {
            continue;
          }
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 4.2 && dist > 0.4) {
            // Avoid stopping directly in the middle of a vehicle lane
            const pA = worldMap.projectPoint(a.x, a.z);
            if (Math.abs(pA.lateralOffset) < halfW + 0.6) continue;

            const startChat = (pi + pj + Math.floor(elapsed)) % 5 !== 0;
            a.partnerId = b.id;
            b.partnerId = a.id;
            if (startChat) {
              const dur = 5.5 + ((pi + pj) % 4) * 1.6;
              a.state = 'socializing';
              b.state = 'socializing';
              a.chatTimer = dur;
              b.chatTimer = dur;
              a.chatRole = 'speaker';
              b.chatRole = 'listener';
            } else {
              a.state = 'greeting';
              b.state = 'greeting';
              a.chatTimer = 2.0;
              b.chatTimer = 2.0;
            }
            break;
          }
        }
      }

      // 11b. Animate Local Shopkeeper NPCs (facing customer, player, or startled by nearby incident)
      for (let ni = 0; ni < npcRigs.length; ni++) {
        const npc = npcRigs[ni];
        if (hasFocus) {
          const dx = focusX! - npc.worldX;
          const dz = focusZ! - npc.worldZ;
          const dSq = dx * dx + dz * dz;
          if (dSq > pedCullSq) {
            npc.rig.root.visible = false;
            continue;
          }
          npc.rig.root.visible = true;
          if (dSq > 45 * 45 && (ni + visualTick) % pedUpdateStride !== 0) continue;

          let targetYaw = npc.baseRotY;
          let headYaw = Math.sin(elapsed * 0.6 + npc.phase) * 0.22;
          let shopAction: Parameters<CharacterModelRig['updateWalk']>[3] = undefined;

          if (npc.startleTimer > 0) {
            if (typeof npc.lookTargetX === 'number' && typeof npc.lookTargetZ === 'number') {
              targetYaw = Math.atan2(-(npc.lookTargetX - npc.worldX), -(npc.lookTargetZ - npc.worldZ));
            }
            shopAction = { reacting: 'startle' };
            headYaw = 0;
          } else if (npc.talkingToPedId) {
            const cust = pedById.get(npc.talkingToPedId);
            if (cust) {
              targetYaw = Math.atan2(-(cust.x - npc.worldX), -(cust.z - npc.worldZ));
              shopAction = cust.chatRole === 'speaker' ? { listening: true } : { talking: true };
              headYaw = 0;
            }
          } else if (dSq < 10 * 10) {
            const worldBearing = Math.atan2(-dx, -dz);
            let rel = worldBearing - npc.baseRotY;
            while (rel > Math.PI) rel -= Math.PI * 2;
            while (rel < -Math.PI) rel += Math.PI * 2;
            headYaw = THREE.MathUtils.clamp(rel, -0.78, 0.78);
            if (dSq < 5.5 * 5.5) {
              shopAction = { waving: Math.sin(elapsed * 1.4 + npc.phase) > 0.35 };
            }
          }

          npc.rig.root.rotation.y = dampAngle(npc.rig.root.rotation.y, targetYaw, 6, dtVis);
          npc.rig.updateWalk(0, elapsed + npc.phase, headYaw, shopAction);
        } else {
          npc.rig.root.visible = true;
          npc.rig.updateWalk(0, elapsed + npc.phase, Math.sin(elapsed * 0.6 + npc.phase) * 0.22);
        }
      }

      // 11c. Animate Living Footpath, Socializing, Shopping, Bench & Crosswalk Pedestrians
      const sampleSpacing = samples.length > 1 ? Math.max(0.5, samples[1].distance - samples[0].distance) : 4;

      for (let pi = 0; pi < pedActors.length; pi++) {
        const p = pedActors[pi];
        if (p.state === 'fleeing' || p.state === 'fighting' || p.state === 'knocked') {
          p.partnerId = null;
          p.shopkeeperIdx = null;
          p.rig.root.visible = true;
          continue;
        }

        const computeHeadLook = (baseHeadYaw: number, forceTargetX?: number, forceTargetZ?: number): number => {
          if (typeof forceTargetX === 'number' && typeof forceTargetZ === 'number') {
            const bearing = Math.atan2(-(forceTargetX - p.x), -(forceTargetZ - p.z));
            let rel = bearing - p.heading;
            while (rel > Math.PI) rel -= Math.PI * 2;
            while (rel < -Math.PI) rel += Math.PI * 2;
            return THREE.MathUtils.clamp(rel, -0.82, 0.82);
          }
          if (!hasFocus) return baseHeadYaw;
          const dx = focusX! - p.x;
          const dz = focusZ! - p.z;
          const dSq = dx * dx + dz * dz;
          if (dSq > 11 * 11) return baseHeadYaw;
          const bearing = Math.atan2(-dx, -dz);
          let rel = bearing - p.heading;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          return THREE.MathUtils.clamp(rel, -0.75, 0.75);
        };

        // Witness reaction to nearby fight or crash (startle / cheer!)
        if (p.state === 'witnessing') {
          p.witnessTimer = (p.witnessTimer ?? 0) - dtVis;
          if (typeof p.witnessX === 'number' && typeof p.witnessZ === 'number') {
            const faceYaw = Math.atan2(-(p.witnessX - p.x), -(p.witnessZ - p.z));
            p.heading = dampAngle(p.heading, faceYaw, 9, dtVis);
          }
          p.rig.root.visible = true;
          p.rig.root.position.set(p.x, p.y, p.z);
          p.rig.root.rotation.set(0, p.heading, 0);
          p.rig.updateWalk(0, elapsed + p.phase, 0, {
            reacting: p.witnessKind === 'cheer' ? 'cheer' : 'startle',
          });
          if ((p.witnessTimer ?? 0) <= 0) {
            p.state = 'walking';
            p.chatCooldown = 5.0;
          }
          continue;
        }

        // Socializing face-to-face with another pedestrian (turn-taking speaker/listener gestures)
        if (p.state === 'socializing') {
          const partner = p.partnerId ? pedById.get(p.partnerId) : null;
          p.chatTimer = (p.chatTimer ?? 0) - dtVis;
          if (
            !partner ||
            (partner.state !== 'socializing' && partner.state !== 'greeting') ||
            (p.chatTimer ?? 0) <= 0
          ) {
            p.state = 'walking';
            p.partnerId = null;
            p.chatCooldown = 8.5 + (pi % 4) * 2.0;
          } else {
            const dx = partner.x - p.x;
            const dz = partner.z - p.z;
            const dist = Math.hypot(dx, dz) || 1;
            const desiredDist = 1.38;
            const faceYaw = Math.atan2(-dx, -dz);
            p.heading = dampAngle(p.heading, faceYaw, 8, dtVis);

            // Smoothly step to ideal conversational distance instead of teleporting or overlapping
            let moveSpd = 0;
            if (Math.abs(dist - desiredDist) > 0.14) {
              const stepSign = dist > desiredDist ? 1 : -1;
              moveSpd = Math.min(1.4, Math.abs(dist - desiredDist) * 1.8);
              p.x += (dx / dist) * stepSign * moveSpd * dtVis;
              p.z += (dz / dist) * stepSign * moveSpd * dtVis;
              p.y = worldMap.groundHeightAt(p.x, p.z) + sidewalkHeight;
              const projS = worldMap.projectPoint(p.x, p.z);
              if (Math.abs(projS.lateralOffset) < halfW + 4.8) p.y = projS.roadY + sidewalkHeight;
            }

            // Alternate speaker/listener every 3.0s so conversation looks genuinely two-way
            const turnSlot = Math.floor((p.chatTimer ?? 0) / 3.0) % 2;
            const isPrimary = p.id < partner.id;
            p.chatRole = (turnSlot === 0) === isPrimary ? 'speaker' : 'listener';
            const goodbyeWave = (p.chatTimer ?? 0) < 0.9;

            p.rig.root.visible = true;
            p.rig.root.position.set(p.x, p.y, p.z);
            p.rig.root.rotation.set(0, p.heading, 0);
            p.rig.updateWalk(
              moveSpd,
              elapsed + p.phase,
              computeHeadLook(0, partner.x, partner.z),
              goodbyeWave
                ? { waving: true }
                : p.chatRole === 'speaker'
                  ? { talking: true }
                  : { listening: true },
            );
            continue;
          }
        }

        // Friendly passing wave greeting between two pedestrians
        if (p.state === 'greeting') {
          const partner = p.partnerId ? pedById.get(p.partnerId) : null;
          p.chatTimer = (p.chatTimer ?? 0) - dtVis;
          if (!partner || (p.chatTimer ?? 0) <= 0) {
            p.state = 'walking';
            p.partnerId = null;
            p.chatCooldown = 7.0 + (pi % 3) * 1.8;
          } else {
            const dx = partner.x - p.x;
            const dz = partner.z - p.z;
            const faceYaw = Math.atan2(-dx, -dz);
            p.heading = dampAngle(p.heading, faceYaw, 8, dtVis);
            p.rig.root.visible = true;
            p.rig.root.position.set(p.x, p.y, p.z);
            p.rig.root.rotation.set(0, p.heading, 0);
            p.rig.updateWalk(0, elapsed + p.phase, computeHeadLook(0, partner.x, partner.z), {
              waving: true,
            });
            continue;
          }
        }

        // Customer talking with local shopkeeper outside storefront
        if (p.state === 'shopping') {
          const npc = typeof p.shopkeeperIdx === 'number' ? npcRigs[p.shopkeeperIdx] : null;
          p.chatTimer = (p.chatTimer ?? 0) - dtVis;
          if (!npc || npc.startleTimer > 0 || (p.chatTimer ?? 0) <= 0) {
            if (npc && npc.talkingToPedId === p.id) npc.talkingToPedId = null;
            p.state = 'walking';
            p.shopkeeperIdx = null;
            p.chatCooldown = 11 + (pi % 4) * 2.0;
          } else {
            const dx = npc.worldX - p.x;
            const dz = npc.worldZ - p.z;
            const dist = Math.hypot(dx, dz) || 1;
            const faceYaw = Math.atan2(-dx, -dz);
            p.heading = dampAngle(p.heading, faceYaw, 7.5, dtVis);
            let moveSpd = 0;
            if (dist > 1.85) {
              moveSpd = 1.55;
              p.x += (dx / dist) * moveSpd * dtVis;
              p.z += (dz / dist) * moveSpd * dtVis;
              p.y = npc.worldY;
            }
            const turnSlot = Math.floor((p.chatTimer ?? 0) / 2.8) % 2;
            p.chatRole = turnSlot === 0 ? 'speaker' : 'listener';
            p.rig.root.visible = true;
            p.rig.root.position.set(p.x, p.y, p.z);
            p.rig.root.rotation.set(0, p.heading, 0);
            p.rig.updateWalk(
              moveSpd,
              elapsed + p.phase,
              computeHeadLook(0, npc.worldX, npc.worldZ),
              moveSpd > 0.3 ? undefined : p.chatRole === 'speaker' ? { talking: true } : { listening: true },
            );
            continue;
          }
        }

        // Resting on nearby bench (only stays if near bench, never teleports across street)
        if (p.state === 'sitting' && typeof p.benchIndex === 'number' && benches[p.benchIndex]) {
          const bench = benches[p.benchIndex];
          p.stateTimer = (p.stateTimer ?? 0) - dtVis;
          if ((p.stateTimer ?? 0) <= 0) {
            p.state = 'walking';
            p.chatCooldown = 4.0;
          } else {
            p.x = bench.x;
            p.z = bench.z;
            p.y = bench.y + 0.02;
            p.heading = bench.yaw;
            if (hasFocus) {
              const dSq = (p.x - focusX!) ** 2 + (p.z - focusZ!) ** 2;
              if (dSq > pedCullSq) {
                p.rig.root.visible = false;
                continue;
              }
            }
            p.rig.root.visible = true;
            p.rig.root.position.set(p.x, p.y, p.z);
            p.rig.root.rotation.set(0, p.heading, 0);
            p.rig.updateWalk(
              0,
              elapsed + p.phase,
              computeHeadLook(Math.sin(elapsed * 0.55 + p.phase) * 0.3),
              { sitting: true },
            );
            continue;
          }
        }

        // Checking phone in place for a few seconds without teleporting
        if (p.state === 'phone') {
          p.stateTimer = (p.stateTimer ?? 0) - dtVis;
          if ((p.stateTimer ?? 0) <= 0) {
            p.state = 'walking';
            p.phoneCooldown = 14 + (pi % 5) * 3;
          } else {
            if (hasFocus) {
              const dSq = (p.x - focusX!) ** 2 + (p.z - focusZ!) ** 2;
              if (dSq > pedCullSq) {
                p.rig.root.visible = false;
                continue;
              }
            }
            p.rig.root.visible = true;
            p.rig.root.position.set(p.x, p.y, p.z);
            p.rig.root.rotation.set(0, p.heading, 0);
            p.rig.updateWalk(0, elapsed + p.phase, computeHeadLook(0), { holdingPhone: true });
            continue;
          }
        }

        // Smooth continuous sidewalk walking using distance accumulator (no sine teleport jumps!)
        const maxWalkDist = p.spanSamples * sampleSpacing;
        let dirSign: 1 | -1 = p.dirSign ?? 1;
        let walkDist = p.walkDist ?? 0;
        const idx = ((p.baseSampleIdx + Math.round(walkDist / sampleSpacing)) % n + n) % n;
        const s = samples[idx];

        // Occasionally sit when genuinely walking past an empty bench
        if (
          typeof p.benchIndex === 'number' &&
          p.personality !== 'brawler' &&
          p.personality !== 'athlete' &&
          Math.hypot(p.x - benches[p.benchIndex].x, p.z - benches[p.benchIndex].z) < 2.2 &&
          (elapsed + p.phase) % 29 < 0.08
        ) {
          p.state = 'sitting';
          p.stateTimer = 6.5 + (pi % 3) * 2.0;
          continue;
        }

        // Occasionally pause in place to check phone
        if ((p.phoneCooldown ?? 0) <= 0 && p.personality !== 'athlete' && pi % 3 === 0) {
          p.state = 'phone';
          p.stateTimer = 4.5 + (pi % 3) * 1.5;
          continue;
        }

        // Check nearby traffic signal crosswalk phase
        let crossingAlpha = 0;
        let waitingAtCurb = false;
        let activeSigWalk: TrafficSignalNode | null = null;
        for (let si = 0; si < trafficSignals.length; si++) {
          const sig = trafficSignals[si];
          const dIdx = Math.abs(idx - sig.sampleIdx);
          if (dIdx <= 3 || n - dIdx <= 3) {
            if (sig.pedWalkActive) {
              activeSigWalk = sig;
            } else if (p.phase % 2 > 0.85 && p.personality !== 'athlete') {
              waitingAtCurb = true;
              activeSigWalk = sig;
            }
            break;
          }
        }

        let targetX = p.x;
        let targetY = p.y;
        let targetZ = p.z;
        let targetHeading = p.heading;
        let targetSpeedMs = p.speed;

        if (activeSigWalk && activeSigWalk.pedWalkActive && p.phase % 2 > 0.85) {
          crossingAlpha = Math.sin(((elapsed + activeSigWalk.phaseOffset - 11.2) / 4.0) * Math.PI);
          crossingAlpha = Math.max(0, Math.min(1, crossingAlpha));
          const lateralTarget = THREE.MathUtils.lerp(
            p.side * p.latOffset,
            -p.side * p.latOffset,
            crossingAlpha,
          );
          const crossSig = samples[activeSigWalk.sampleIdx % n];
          targetX = crossSig.position.x + crossSig.right.x * lateralTarget;
          targetZ = crossSig.position.z + crossSig.right.z * lateralTarget;
          targetY = crossSig.position.y + (Math.abs(lateralTarget) > halfW ? sidewalkHeight : 0.06);
          // Walking direction is -right * side -> face atan2(-(-right*side)) = atan2(right*side)
          targetHeading = Math.atan2(crossSig.right.x * p.side, crossSig.right.z * p.side);
          targetSpeedMs = 2.35;
        } else if (waitingAtCurb && activeSigWalk) {
          const crossSig = samples[activeSigWalk.sampleIdx % n];
          targetX = crossSig.position.x + crossSig.right.x * (p.side * (halfW + 1.35));
          targetZ = crossSig.position.z + crossSig.right.z * (p.side * (halfW + 1.35));
          targetY = crossSig.position.y + sidewalkHeight;
          targetHeading = Math.atan2(crossSig.right.x * p.side, crossSig.right.z * p.side);
          targetSpeedMs = 0;
        } else {
          walkDist += dirSign * p.speed * dtVis;
          if (walkDist > maxWalkDist) {
            walkDist = maxWalkDist;
            dirSign = -1;
          } else if (walkDist < -maxWalkDist) {
            walkDist = -maxWalkDist;
            dirSign = 1;
          }
          p.walkDist = walkDist;
          p.dirSign = dirSign;
          const sWalk = samples[((p.baseSampleIdx + Math.round(walkDist / sampleSpacing)) % n + n) % n];
          targetX = sWalk.position.x + sWalk.right.x * (p.side * p.latOffset);
          targetZ = sWalk.position.z + sWalk.right.z * (p.side * p.latOffset);
          targetY = sWalk.position.y + sidewalkHeight;
          targetHeading = Math.atan2(-sWalk.tangent.x * dirSign, -sWalk.tangent.z * dirSign);
        }

        // Smoothly steer toward target sidewalk point instead of snapping
        const tdx = targetX - p.x;
        const tdz = targetZ - p.z;
        const tDist = Math.hypot(tdx, tdz);
        if (tDist > 12) {
          // Far off-course (e.g. just recovered from fleeing/knockdown) -> ease smoothly onto sidewalk
          p.x = targetX;
          p.z = targetZ;
          p.y = targetY;
          p.heading = targetHeading;
        } else if (tDist > 0.04) {
          const step = Math.min(tDist, Math.max(0.4, targetSpeedMs * 1.15) * dtVis);
          p.x += (tdx / tDist) * step;
          p.z += (tdz / tDist) * step;
          p.y = THREE.MathUtils.lerp(p.y, targetY, Math.min(1, dtVis * 10));
          p.heading = dampAngle(p.heading, targetHeading, 7.5, dtVis);
        }
        p.curSpeed = targetSpeedMs;

        if (hasFocus) {
          const distSq = (p.x - focusX!) * (p.x - focusX!) + (p.z - focusZ!) * (p.z - focusZ!);
          if (distSq > pedCullSq) {
            p.rig.root.visible = false;
            continue;
          }
          if (distSq > 42 * 42 && (pi + visualTick) % pedUpdateStride !== 0) {
            p.rig.root.visible = true;
            p.rig.root.position.set(p.x, p.y, p.z);
            p.rig.root.rotation.set(0, p.heading, 0);
            continue;
          }
        }
        p.rig.root.visible = true;
        p.rig.root.position.set(p.x, p.y, p.z);
        p.rig.root.rotation.set(0, p.heading, 0);
        p.rig.updateWalk(targetSpeedMs, elapsed + p.phase, computeHeadLook(0));
      }

      // 11d. Universal Pedestrian-to-Pedestrian & Shopkeeper Personal-Space Separation (never ghost through!)
      for (let i = 0; i < pedActors.length; i++) {
        const a = pedActors[i];
        if (a.state === 'knocked' || a.state === 'sitting') continue;
        for (let j = i + 1; j < pedActors.length; j++) {
          const b = pedActors[j];
          if (b.state === 'knocked' || b.state === 'sitting') continue;
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const dSq = dx * dx + dz * dz;
          const minSep = 0.88;
          if (dSq > 0.0004 && dSq < minSep * minSep) {
            const d = Math.sqrt(dSq);
            const push = (minSep - d) * 0.5;
            const nx = dx / d;
            const nz = dz / d;
            a.x -= nx * push;
            a.z -= nz * push;
            b.x += nx * push;
            b.z += nz * push;
            a.rig.root.position.set(a.x, a.y, a.z);
            b.rig.root.position.set(b.x, b.y, b.z);
          }
        }
        for (let ni = 0; ni < npcRigs.length; ni++) {
          const npc = npcRigs[ni];
          const dx = a.x - npc.worldX;
          const dz = a.z - npc.worldZ;
          const dSq = dx * dx + dz * dz;
          const minSep = 0.96;
          if (dSq > 0.0004 && dSq < minSep * minSep) {
            const d = Math.sqrt(dSq);
            const push = minSep - d;
            a.x += (dx / d) * push;
            a.z += (dz / d) * push;
            a.rig.root.position.set(a.x, a.y, a.z);
          }
        }
      }

      collectedSet.clear();
      for (let i = 0; i < collectedIds.length; i++) {
        collectedSet.add(collectedIds[i]);
      }
      for (const tok of WORLD_TOKENS) {
        const mesh = tokenMeshes.get(tok.id);
        if (!mesh) continue;
        const isCollected = collectedSet.has(tok.id);
        mesh.visible = !isCollected;
        if (!isCollected) {
          mesh.rotation.y = elapsed * 2.2;
          const baseGy = worldMap.groundHeightAt(tok.x, tok.z);
          mesh.position.y = baseGy + 1.55 + Math.sin(elapsed * 3.0 + tok.x * 0.1) * 0.25;
        }
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
