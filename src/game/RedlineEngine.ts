import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { TrackSpline } from './track/TrackSpline';
import { buildTrackEnvironment, BuiltTrackEnvironment } from './track/TrackBuilder';
import { OpenWorldMap } from './world/OpenWorldMap';
import { buildOpenWorld, BuiltOpenWorld, WorldCollider, WorldPedestrian } from './world/OpenWorldBuilder';
import { buildHouseInterior, BuiltHouseInterior } from './world/HouseInteriorBuilder';
import { CinematicGradingShader } from './shaders/WorldShaders';
import { buildCarModel, CarModelRig } from './vehicles/CarModelBuilder';
import {
  buildCharacterModel,
  CharacterActionState,
  CharacterModelRig,
} from './vehicles/CharacterModelBuilder';
import {
  buildTrackGuardrailColliders,
  createVehicleState,
  shiftGearManual,
  stepVehiclePreRapier,
  VehicleState,
} from './physics/VehiclePhysics';
import {
  computeAiInputs,
  computeFreeRoamTrafficInputs,
  TrafficDriverStyle,
  TrafficObstaclePoint,
} from './ai/RivalController';
import { ParticleSystem } from './particles/ParticleSystem';
import { WeatherParticleSystem } from './particles/WeatherParticleSystem';
import { SoundEngine } from './audio/SoundEngine';
import { MobilePerformanceManager } from './performance/MobilePerformanceManager';
import { STORY_MISSIONS } from '../data/phase7MissionsContent';
import {
  FREE_ROAM_TRAFFIC_FLEET,
  PHASE1_AI_RIVALS,
  PHASE1_TRACK,
  PHASE2_CARS,
} from '../data/phase2Content';
import {
  WORLD_BUSINESSES,
  CIRCUIT_TRACKS,
  WARDROBE_SUITS,
  WEATHER_CONFIGS,
  WORLD_HOUSES,
  WORLD_TOKENS,
  WORLD_ZONES,
} from '../data/phase3WorldContent';
import { REGIONAL_CAREER_EVENTS } from '../data/phase6CareerContent';
import { VALLEY_TRANSIT_STOPS } from '../data/worldInfinityData';
import { computeWorldDirectorDirectives } from './simulation/WorldSimulationEngine';
import { getCarSavedState } from '../utils/saveStorage';
import {
  CameraMode,
  CarSpec,
  ControlInputs,
  EffectiveCarSpec,
  GarageTab,
  GraphicsQuality,
  MultiplayerRoomState,
  RacerHairStyle,
  RacerMapDot,
  RaceTelemetry,
  StandingEntry,
  TrackLayoutId,
  WeatherType,
} from '../types/game';
import { useGameStore } from '../store/useGameStore';
import { multiplayerClient } from '../network/multiplayerClient';

const _camTargetPos = new THREE.Vector3();
const _camLookAtPos = new THREE.Vector3();
const _camSmoothPos = new THREE.Vector3();
const _camSmoothLook = new THREE.Vector3();
const _camProbe = new THREE.Vector3();
const _carQuat = new THREE.Quaternion();
const _upVec = new THREE.Vector3(0, 1, 0);
const _pitchEuler = new THREE.Euler();
const _skyDayZenith = new THREE.Color('#1B68D1');
const _skySunsetZenith = new THREE.Color('#2B2654');
const _skyNightZenith = new THREE.Color('#070B19');
const _skyDayHorizon = new THREE.Color('#CFE4F7');
const _skySunsetHorizon = new THREE.Color('#F59E6C');
const _skyNightHorizon = new THREE.Color('#121B33');
const _weatherFogColor = new THREE.Color();

interface RacerEntity {
  state: VehicleState;
  rig: CarModelRig;
  spec?: CarSpec;
  name: string;
  carName: string;
  number: string;
  color: string;
  sectorProgress: number;
  hasCrossedStartLine: boolean;
}

interface ParkedStreetCar {
  id: string;
  spec: CarSpec;
  rig: CarModelRig;
  pos: THREE.Vector3;
  heading: number;
  active: boolean;
  hp: number;
  destroyed: boolean;
  respawnTimer: number;
}

interface PoliceUnit {
  id: string;
  rig: CarModelRig;
  pos: THREE.Vector3;
  heading: number;
  speedMs: number;
  hp: number;
  destroyed: boolean;
  respawnTimer: number;
  active: boolean;
  officerRig: CharacterModelRig;
  officerPos: THREE.Vector3;
  officerHeading: number;
  officerActive: boolean;
  officerHp: number;
  officerKnockTimer: number;
  officerAttackCooldown: number;
  officerAttackAnimTimer: number;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class RedlineEngine {
  private container: HTMLElement;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private showroomEnvTex: THREE.Texture | null = null;
  private outdoorEnvTex: THREE.Texture | null = null;
  private isSoftwareGl = false;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradingPass: ShaderPass | null = null;

  // Environments
  private activeTrackId: TrackLayoutId = 'canyon';
  private spline!: TrackSpline;
  private trackEnv: BuiltTrackEnvironment | null = null;
  private railBodies: RAPIER.RigidBody[] = [];
  private worldMap!: OpenWorldMap;
  private openWorld: BuiltOpenWorld | null = null;
  private houseInterior: BuiltHouseInterior | null = null;
  private houseCarRig: CarModelRig | null = null;

  private showroomGroup: THREE.Group | null = null;
  private showroomCarRig: CarModelRig | null = null;
  private showroomRacerRig: CharacterModelRig | null = null;
  private showroomDisposables: Array<{ dispose: () => void }> = [];
  private previewCarId: string | null = null;
  private lastBuiltSignature = '';
  private lastRacerSignature = '';

  // Particles & Audio
  private particles!: ParticleSystem;
  private weatherParticles!: WeatherParticleSystem;
  public readonly sound = new SoundEngine();

  // Circuit Race Physics & Racers
  private rapierWorld!: RAPIER.World;
  private racers: RacerEntity[] = [];
  private currentLapSamples: number[] = [];
  private bestLapSamples: number[] = [];
  private playerSlipstreaming = false;

  // Live Multiplayer Remote Cars
  private remoteCars = new Map<
    string,
    { rig: CarModelRig; pos: THREE.Vector3; heading: number; wheelSpin: number }
  >();
  private mpLastCountdownBeep = 4;

  // Free Roam Physics, Traffic & Walking Avatar
  private freeroamRapierWorld!: RAPIER.World;
  private freeroamPlayer!: RacerEntity;
  private freeroamTraffic: RacerEntity[] = [];
  private parkedStreetCars: ParkedStreetCar[] = [];
  private policeUnits: PoliceUnit[] = [];
  private borrowedStreetCar: CarSpec | null = null;
  private freeroamDeliveryBizId: string | null = null;
  private toastTimer: number | null = null;
  private walkerRig!: CharacterModelRig;
  private walkerPos = new THREE.Vector3(0, 0, 0);
  private walkerHeading = 0;
  private walkerPitch = 0.04;
  private houseWalkerPos = new THREE.Vector3(0, 0, 2.5);
  private houseWalkerHeading = 0;

  // GTA Vehicle Damage, Melee Combat & Wanted State
  private playerCarHp = 100;
  private playerCarDestroyed = false;
  private trafficCarHps: number[] = [];
  private trafficCarDestroyed: boolean[] = [];
  private trafficRespawnTimers: number[] = [];
  private playerHealth = 100;
  private playerArmor = 100;
  private playerStamina = 100;
  private wantedLevel = 0;
  private wantedScore = 0;
  private wantedEvadeTimer = 0;
  private wastedTimer = 0;
  private playerAttackKind: 'jab' | 'hook' | 'kick' = 'jab';
  private playerAttackTimer = 0;
  private playerAttackDuration = 0.26;
  private playerAttackCooldown = 0;
  private playerAttackHitDone = false;
  private playerComboIdx = 0;

  private currentQuality: GraphicsQuality = 'high';
  private perfManager!: MobilePerformanceManager;
  private pageHidden = false;
  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private elapsedSec = 0;
  private raceClockMs = 0;
  private countdownTimer = 3.6;
  private lastBeepSec = 4;
  private autoWeatherTimer = 0;
  private lightningFlash = 0;
  private roadWetness = 0;
  private currentNightFactor = 0;
  private playerHeadlightsManual: boolean | null = null;
  private playerTurnSignal: 'left' | 'right' | 'none' = 'none';
  private walkerVy = 0;
  private walkerAirborne = false;
  private walkerSpeedMs = 0;
  private walkCamYaw = 0;
  private driveCamYawOffset = 0;
  private driveCamPitchOffset = 0;
  private driveCamIdleTimer = 0;
  private walkStepAccum = 0;
  private houseStepAccum = 0;
  private trafficLaneOffsets: number[] = [];
  private trafficDriverStyles: TrafficDriverStyle[] = [];
  private busStopWaitTimers: number[] = [];
  private busStopCooldownTimers: number[] = [];
  private truckRestockCooldown = 0;
  private simTickAccum = 0;
  private fpsEstimate = 60;
  private currentWindStrength = 1.0;
  private walkerCrouching = false;
  private sittingBenchId: string | null = null;
  private smoothFogDensity = 0.012;
  private smoothLightMult = 1.0;
  private prevNearestPoliceDist = 999;
  private orbitAngle = 0.68;
  private orbitPitch = 0.24;
  private showroomLookX = -0.65;
  private showroomLookY = 0.78;
  private isDraggingOrbit = false;
  private orbitPointerId: number | null = null;
  private lastDragX = 0;
  private lastDragY = 0;
  private orbitDownX = 0;
  private orbitDownY = 0;
  private orbitDownTimeMs = 0;
  private hudThrottleAccum = 0;
  private camInitialized = false;
  private resizeTimer: number | null = null;

  private keys = new Set<string>();
  private touchInputs: ControlInputs = {
    throttle: 0,
    brake: 0,
    steer: 0,
    moveX: 0,
    moveY: 0,
    handbrake: false,
    nitro: false,
    horn: false,
    jump: false,
  };
  private prevGamepadShiftUp = false;
  private prevGamepadShiftDown = false;
  private prevGamepadJump = false;
  private prevGamepadAttack = false;
  private prevGamepadInteract = false;

  constructor(container: HTMLElement) {
    this.container = container;
  }

  public async init(): Promise<void> {
    this.isSoftwareGl = detectSoftwareWebGL();
    const store = useGameStore.getState();
    this.currentQuality = store.graphicsQuality;
    this.perfManager = new MobilePerformanceManager(
      this.currentQuality,
      store.autoGraphics,
      this.isSoftwareGl,
    );

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl && this.perfManager.hardwareTier === 'high',
        powerPreference: 'high-performance',
      });
    } catch {
      store.setWebglError('WebGL is unavailable in this browser.');
      return;
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.applyQualityToRenderer(this.currentQuality);

    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
    this.renderer.domElement.addEventListener('pointerdown', this.handleOrbitDown);
    window.addEventListener('pointermove', this.handleOrbitMove);
    window.addEventListener('pointerup', this.handleOrbitUp);
    window.addEventListener('pointercancel', this.handleOrbitUp);
    window.addEventListener('pointerdown', this.unlockAudioOnce, { passive: true });
    window.addEventListener('touchstart', this.unlockAudioOnce, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('pagehide', this.handlePageHide);
    window.addEventListener('pageshow', this.handlePageShow);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0B0E14');
    this.scene.fog = new THREE.FogExp2('#0B0E14', 0.018);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.15, 2800);
    this.initPostProcessing(w, h);
    this.applyQualityToRenderer(this.currentQuality);

    // 1) Showroom Studio PMREM + 2) Natural Outdoor Sky/Horizon/Ground PMREM
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.showroomEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    const outdoorEnvScene = new THREE.Scene();
    const envDomeGeo = new THREE.SphereGeometry(40, 24, 16);
    const envDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          vec3 zenith = vec3(0.14, 0.42, 0.85);
          vec3 horizon = vec3(0.84, 0.90, 0.97);
          vec3 ground = vec3(0.24, 0.21, 0.17);
          vec3 col = d.y >= 0.0
            ? mix(horizon, zenith, pow(d.y, 0.55))
            : mix(horizon * 0.72, ground, clamp(-d.y * 2.2, 0.0, 1.0));
          float sunDot = max(dot(d, normalize(vec3(0.45, 0.65, -0.6))), 0.0);
          col += vec3(1.0, 0.92, 0.78) * pow(sunDot, 24.0) * 1.6;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const envDome = new THREE.Mesh(envDomeGeo, envDomeMat);
    outdoorEnvScene.add(envDome);
    this.outdoorEnvTex = pmrem.fromScene(outdoorEnvScene, 0.03).texture;
    envDomeGeo.dispose();
    envDomeMat.dispose();
    pmrem.dispose();

    this.scene.environment = this.showroomEnvTex;

    this.hemiLight = new THREE.HemisphereLight('#90C6FF', '#8A7355', 0.74);
    this.scene.add(this.hemiLight);

    const sun = new THREE.DirectionalLight('#FFF3D6', 2.2);
    sun.position.set(110, 145, -165);
    sun.castShadow = !this.isSoftwareGl && this.currentQuality !== 'low';
    sun.shadow.mapSize.width = this.currentQuality === 'high' ? 2048 : 1024;
    sun.shadow.mapSize.height = this.currentQuality === 'high' ? 2048 : 1024;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 360;
    const d = 46;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 2.4;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;

    const rim = new THREE.DirectionalLight('#BAE6FD', 0.45);
    rim.position.set(-90, 60, 120);
    this.scene.add(rim);

    // 1. Showroom
    this.buildShowroomBay();

    // 2. Circuit Track
    this.activeTrackId = 'canyon';
    this.spline = new TrackSpline(PHASE1_TRACK.roadWidth, 'canyon');
    store.setTrackOutline(this.spline.outline2D);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.trackEnv = buildTrackEnvironment(this.spline, maxAniso, this.currentQuality, 'canyon');
    this.scene.add(this.trackEnv.root);

    // 3. 7-Zone Open World & House Interior
    this.worldMap = new OpenWorldMap();
    store.setWorldRoadOutline(this.worldMap.outline2D);
    this.openWorld = buildOpenWorld(this.worldMap, maxAniso, this.currentQuality);
    this.scene.add(this.openWorld.root);

    this.houseInterior = buildHouseInterior();
    this.scene.add(this.houseInterior.root);

    // 4. Particles & Walking Character
    this.particles = new ParticleSystem();
    this.scene.add(this.particles.points);

    this.weatherParticles = new WeatherParticleSystem();
    this.scene.add(this.weatherParticles.points);

    const app = this.getWalkerAppearance(false);
    this.walkerRig = buildCharacterModel(app.jacketColor, app.helmetColor, app);
    this.walkerRig.root.visible = false;
    this.scene.add(this.walkerRig.root);

    // 5. Rapier Physics Worlds
    await RAPIER.init();
    if (this.disposed) return;

    this.rapierWorld = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.railBodies = buildTrackGuardrailColliders(this.spline, RAPIER, this.rapierWorld);
    this.spawnGridRacers(maxAniso);

    this.freeroamRapierWorld = new RAPIER.World({ x: 0, y: 0, z: 0 });
    this.spawnFreeRoamActors(maxAniso);

    this.syncPlayerCarModel();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleOrientationResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    store.setEngineReady(true);
    this.lastTimeMs = performance.now();
    this.tick();
  }

  private buildShowroomBay() {
    const group = new THREE.Group();
    const track = <T extends { dispose: () => void }>(item: T): T => {
      this.showroomDisposables.push(item);
      return item;
    };

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // 1. Procedural Polished Epoxy Concrete Garage Floor (Color + Roughness/Bump)
    const floorCanvas = document.createElement('canvas');
    floorCanvas.width = 512;
    floorCanvas.height = 512;
    const fCtx = floorCanvas.getContext('2d')!;
    fCtx.fillStyle = '#252B36';
    fCtx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 6500; i++) {
      const v = 30 + Math.floor(Math.random() * 24);
      fCtx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
      fCtx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
    // Concrete expansion slab joints
    fCtx.strokeStyle = 'rgba(12, 16, 24, 0.72)';
    fCtx.lineWidth = 3;
    for (let g = 0; g <= 512; g += 128) {
      fCtx.beginPath();
      fCtx.moveTo(g, 0);
      fCtx.lineTo(g, 512);
      fCtx.stroke();
      fCtx.beginPath();
      fCtx.moveTo(0, g);
      fCtx.lineTo(512, g);
      fCtx.stroke();
    }
    // Subtle workshop yellow/crimson safety hash border accents
    fCtx.fillStyle = 'rgba(245, 158, 11, 0.12)';
    fCtx.fillRect(4, 4, 504, 6);

    const floorTex = track(new THREE.CanvasTexture(floorCanvas));
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(9, 9);
    floorTex.anisotropy = maxAniso;

    const floorGeo = track(new THREE.PlaneGeometry(36, 36));
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = track(
      new THREE.MeshStandardMaterial({
        map: floorTex,
        bumpMap: floorTex,
        bumpScale: 0.012,
        roughness: 0.34,
        metalness: 0.18,
      }),
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.receiveShadow = true;
    group.add(floor);

    // 2. Central Inspection Turntable Plinth + Beveled Steel Edge + Hazard Ring
    const plinthGeo = track(new THREE.CylinderGeometry(3.85, 4.15, 0.14, 56));
    const plinthMat = track(
      new THREE.MeshStandardMaterial({
        color: '#1C222D',
        roughness: 0.28,
        metalness: 0.72,
      }),
    );
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = 0.07;
    plinth.receiveShadow = true;
    group.add(plinth);

    const ringGeo = track(new THREE.RingGeometry(3.78, 3.87, 64));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = track(new THREE.MeshBasicMaterial({ color: '#FF3B30', side: THREE.DoubleSide }));
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.144;
    group.add(ring);

    // 3. Enclosed Architectural Garage Bay Walls (360-degree depth, zero void!)
    const wallCanvas = document.createElement('canvas');
    wallCanvas.width = 512;
    wallCanvas.height = 256;
    const wCtx = wallCanvas.getContext('2d')!;
    wCtx.fillStyle = '#2A313D';
    wCtx.fillRect(0, 0, 512, 256);
    // Lower concrete wainscot + upper corrugated steel cladding
    wCtx.fillStyle = '#1E242E';
    wCtx.fillRect(0, 155, 512, 101);
    wCtx.fillStyle = '#FF3B30';
    wCtx.fillRect(0, 150, 512, 5);
    for (let x = 0; x < 512; x += 16) {
      wCtx.fillStyle = x % 32 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.14)';
      wCtx.fillRect(x, 0, 8, 150);
    }
    const wallTex = track(new THREE.CanvasTexture(wallCanvas));
    wallTex.colorSpace = THREE.SRGBColorSpace;
    wallTex.wrapS = THREE.RepeatWrapping;
    wallTex.wrapT = THREE.ClampToEdgeWrapping;
    wallTex.repeat.set(8, 1);
    wallTex.anisotropy = maxAniso;

    const wallMat = track(
      new THREE.MeshStandardMaterial({
        map: wallTex,
        bumpMap: wallTex,
        bumpScale: 0.025,
        roughness: 0.68,
        metalness: 0.25,
        side: THREE.BackSide,
      }),
    );
    const bayShellGeo = track(new THREE.CylinderGeometry(16.5, 16.5, 9.2, 24, 1, true));
    const bayShell = new THREE.Mesh(bayShellGeo, wallMat);
    bayShell.position.y = 4.6;
    bayShell.receiveShadow = true;
    group.add(bayShell);

    // Industrial Ceiling + Steel Roof Trusses + Overhead Softbox Light Fixtures
    const ceilingGeo = track(new THREE.CircleGeometry(16.8, 24));
    ceilingGeo.rotateX(Math.PI / 2);
    const ceilingMat = track(
      new THREE.MeshStandardMaterial({ color: '#141922', roughness: 0.85, metalness: 0.2 }),
    );
    const ceiling = new THREE.Mesh(ceilingGeo, ceilingMat);
    ceiling.position.y = 9.15;
    group.add(ceiling);

    const steelMat = track(
      new THREE.MeshStandardMaterial({ color: '#1F2633', roughness: 0.44, metalness: 0.78 }),
    );
    const redToolMat = track(
      new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.34, metalness: 0.42 }),
    );
    const chromeMat = track(
      new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.2, metalness: 0.9 }),
    );
    const tireRubberMat = track(
      new THREE.MeshStandardMaterial({ color: '#17191F', roughness: 0.86, metalness: 0.04 }),
    );
    const drumBlueMat = track(
      new THREE.MeshStandardMaterial({ color: '#1D4ED8', roughness: 0.46, metalness: 0.35 }),
    );

    // Structural I-beam columns around bay perimeter
    const colGeo = track(new THREE.BoxGeometry(0.55, 9.2, 0.55));
    const trussGeo = track(new THREE.BoxGeometry(31, 0.42, 0.32));
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const col = new THREE.Mesh(colGeo, steelMat);
      col.position.set(Math.cos(ang) * 15.8, 4.6, Math.sin(ang) * 15.8);
      col.rotation.y = -ang;
      group.add(col);
    }
    for (const zPos of [-6.5, 0, 6.5]) {
      const truss = new THREE.Mesh(trussGeo, steelMat);
      truss.position.set(0, 8.6, zPos);
      group.add(truss);
    }

    // Overhead Linear LED Softbox Light Bars
    const ledHousingGeo = track(new THREE.BoxGeometry(8.2, 0.16, 0.55));
    const ledDiffuserGeo = track(new THREE.BoxGeometry(7.9, 0.06, 0.42));
    const ledEmissiveMat = track(new THREE.MeshBasicMaterial({ color: '#F8FAFC' }));
    for (const zOff of [-3.1, 0, 3.1]) {
      const housing = new THREE.Mesh(ledHousingGeo, steelMat);
      housing.position.set(0, 6.3, zOff);
      const diffuser = new THREE.Mesh(ledDiffuserGeo, ledEmissiveMat);
      diffuser.position.set(0, 6.22, zOff);
      group.add(housing, diffuser);
    }

    // Panoramic Sunset Skyline Window Wall behind the car (gives realistic exterior city/palm depth)
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 1024;
    skyCanvas.height = 256;
    const sCtx = skyCanvas.getContext('2d')!;
    const skyGrad = sCtx.createLinearGradient(0, 0, 0, 256);
    skyGrad.addColorStop(0, '#1D3557');
    skyGrad.addColorStop(0.55, '#E07A5F');
    skyGrad.addColorStop(1, '#F2CC8F');
    sCtx.fillStyle = skyGrad;
    sCtx.fillRect(0, 0, 1024, 256);
    // Distant hills & Los Santos skyline towers silhouette
    sCtx.fillStyle = 'rgba(20, 26, 38, 0.72)';
    sCtx.beginPath();
    sCtx.moveTo(0, 256);
    for (let x = 0; x <= 1024; x += 32) {
      sCtx.lineTo(x, 185 - Math.sin(x * 0.011) * 28 - Math.cos(x * 0.027) * 14);
    }
    sCtx.lineTo(1024, 256);
    sCtx.closePath();
    sCtx.fill();
    sCtx.fillStyle = '#111622';
    for (let x = 60; x < 980; x += 48) {
      const bh = 45 + ((x * 37) % 105);
      sCtx.fillRect(x, 256 - bh, 30, bh);
      sCtx.fillStyle = 'rgba(253, 224, 71, 0.45)';
      for (let wy = 264 - bh; wy < 245; wy += 12) {
        sCtx.fillRect(x + 6, wy, 5, 6);
        sCtx.fillRect(x + 17, wy, 5, 6);
      }
      sCtx.fillStyle = '#111622';
    }
    const winSkyTex = track(new THREE.CanvasTexture(skyCanvas));
    winSkyTex.colorSpace = THREE.SRGBColorSpace;
    winSkyTex.anisotropy = maxAniso;

    const panWinGeo = track(new THREE.PlaneGeometry(14.5, 4.1));
    const panWinMat = track(
      new THREE.MeshBasicMaterial({ map: winSkyTex }),
    );
    const panWin = new THREE.Mesh(panWinGeo, panWinMat);
    panWin.position.set(0, 4.4, -15.6);
    group.add(panWin);

    // Window mullions
    const mullionGeo = track(new THREE.BoxGeometry(0.18, 4.3, 0.22));
    for (const mx of [-7.2, -3.6, 0, 3.6, 7.2]) {
      const mul = new THREE.Mesh(mullionGeo, steelMat);
      mul.position.set(mx, 4.4, -15.5);
      group.add(mul);
    }

    // Illuminated "REDLINE CUSTOMS" Workshop Sign on Side Bay Wall
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 128;
    const sgCtx = signCanvas.getContext('2d')!;
    sgCtx.fillStyle = '#0F131B';
    sgCtx.fillRect(0, 0, 512, 128);
    sgCtx.fillStyle = '#FF3B30';
    sgCtx.fillRect(0, 0, 512, 10);
    sgCtx.fillRect(0, 118, 512, 10);
    sgCtx.fillStyle = '#F8FAFC';
    sgCtx.font = '700 42px "Chakra Petch", sans-serif';
    sgCtx.textAlign = 'center';
    sgCtx.fillText('REDLINE CUSTOMS', 256, 66);
    sgCtx.fillStyle = '#94A3B8';
    sgCtx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    sgCtx.fillText('VALLEY MOTORSPORTS  ·  BAY 04', 256, 100);
    const signTex = track(new THREE.CanvasTexture(signCanvas));
    signTex.colorSpace = THREE.SRGBColorSpace;
    signTex.anisotropy = maxAniso;
    const signGeo = track(new THREE.BoxGeometry(6.4, 1.5, 0.16));
    const signMat = track(
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: new THREE.Color('#FFFFFF'),
        emissiveIntensity: 0.42,
        roughness: 0.3,
      }),
    );
    const wallSign = new THREE.Mesh(signGeo, signMat);
    wallSign.position.set(-14.6, 5.2, -3.5);
    wallSign.rotation.y = Math.PI * 0.42;
    group.add(wallSign);

    // 4. Garage Props: 2-Post Lift Pillars, Rolling Red Tool Chest, Workbench, Spare Tire Stacks, Oil Drums
    const liftColGeo = track(new THREE.BoxGeometry(0.36, 4.4, 0.44));
    const liftArmGeo = track(new THREE.BoxGeometry(1.1, 0.14, 0.22));
    for (const lx of [-5.8, 5.8]) {
      const lCol = new THREE.Mesh(liftColGeo, redToolMat);
      lCol.position.set(lx, 2.2, -6.2);
      lCol.castShadow = true;
      lCol.receiveShadow = true;
      const lArm = new THREE.Mesh(liftArmGeo, steelMat);
      lArm.position.set(lx - Math.sign(lx) * 0.65, 0.32, -6.2);
      group.add(lCol, lArm);
    }

    // Rolling Mechanic's Tool Chest
    const chestBodyGeo = track(new THREE.BoxGeometry(2.1, 1.45, 0.85));
    const chestTopGeo = track(new THREE.BoxGeometry(2.15, 0.08, 0.9));
    const drawerHandleGeo = track(new THREE.BoxGeometry(1.75, 0.045, 0.06));
    const toolChestGroup = new THREE.Group();
    toolChestGroup.position.set(6.4, 0, -3.4);
    toolChestGroup.rotation.y = -0.68;
    const chestBody = new THREE.Mesh(chestBodyGeo, redToolMat);
    chestBody.position.y = 0.78;
    chestBody.castShadow = true;
    chestBody.receiveShadow = true;
    const chestTop = new THREE.Mesh(chestTopGeo, chromeMat);
    chestTop.position.y = 1.54;
    toolChestGroup.add(chestBody, chestTop);
    for (const dy of [0.35, 0.6, 0.85, 1.1, 1.32]) {
      const handle = new THREE.Mesh(drawerHandleGeo, chromeMat);
      handle.position.set(0, dy, 0.44);
      toolChestGroup.add(handle);
    }
    group.add(toolChestGroup);

    // Workbench along rear-left wall
    const benchTopGeo = track(new THREE.BoxGeometry(4.4, 0.1, 1.05));
    const benchLegGeo = track(new THREE.BoxGeometry(0.1, 0.92, 0.95));
    const benchGroup = new THREE.Group();
    benchGroup.position.set(-6.6, 0, -7.8);
    benchGroup.rotation.y = 0.35;
    const bTop = new THREE.Mesh(benchTopGeo, steelMat);
    bTop.position.y = 0.96;
    bTop.castShadow = true;
    benchGroup.add(bTop);
    for (const bx of [-2.05, 2.05]) {
      const bLeg = new THREE.Mesh(benchLegGeo, steelMat);
      bLeg.position.set(bx, 0.46, 0);
      benchGroup.add(bLeg);
    }
    group.add(benchGroup);

    // Stacked Performance Racing Tires
    const tireGeo = track(new THREE.TorusGeometry(0.36, 0.15, 12, 22));
    tireGeo.rotateX(Math.PI / 2);
    const tireStackPositions: Array<[number, number, number]> = [
      [-6.8, 0.15, -2.5],
      [-6.8, 0.44, -2.5],
      [-6.8, 0.73, -2.5],
      [-7.7, 0.15, -3.1],
      [-7.7, 0.44, -3.1],
      [7.4, 0.15, 2.2],
      [7.4, 0.44, 2.2],
    ];
    for (const [tx, ty, tz] of tireStackPositions) {
      const tire = new THREE.Mesh(tireGeo, tireRubberMat);
      tire.position.set(tx, ty, tz);
      tire.castShadow = true;
      group.add(tire);
    }

    // Workshop Oil Drums
    const drumGeo = track(new THREE.CylinderGeometry(0.34, 0.34, 0.96, 16));
    for (const [dx, dz, mat] of [
      [-8.4, 2.5, drumBlueMat],
      [-8.9, 1.7, redToolMat],
      [8.2, -5.8, drumBlueMat],
    ] as Array<[number, number, THREE.MeshStandardMaterial]>) {
      const drum = new THREE.Mesh(drumGeo, mat);
      drum.position.set(dx, 0.48, dz);
      drum.castShadow = true;
      group.add(drum);
    }

    // Overhead Garage Fill Light + Studio Softbox RectAreaLight (when hardware WebGL enabled)
    const bayLight = new THREE.PointLight('#FFE8C8', 18, 28, 1.4);
    bayLight.position.set(0, 5.4, 1.5);
    group.add(bayLight);

    const bayWarmBack = new THREE.PointLight('#FDBA74', 12, 24, 1.4);
    bayWarmBack.position.set(0, 4.6, -10.5);
    group.add(bayWarmBack);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight('#F8FAFC', 4.5, 7.6, 2.2);
      softbox.position.set(0, 6.0, 0);
      softbox.lookAt(0, 0.5, 0);
      group.add(softbox);
    }

    // 5. Racer Character Standing beside Car
    const app = this.getWalkerAppearance(false);
    this.showroomRacerRig = buildCharacterModel(app.jacketColor, app.helmetColor, app);
    this.showroomRacerRig.root.position.set(-2.05, 0.14, 0.95);
    this.showroomRacerRig.root.rotation.y = 0.42;
    group.add(this.showroomRacerRig.root);

    this.showroomGroup = group;
    this.scene.add(group);
  }

  private getActiveSuitColors(): { jacketColor: string; helmetColor: string } {
    const store = useGameStore.getState();
    const activeRacer = store.getActiveRacer();
    const suit = WARDROBE_SUITS.find((s) => s.id === store.wardrobeSuitId);
    if (!suit || suit.id === 'team-default') {
      return { jacketColor: activeRacer.accentColor, helmetColor: activeRacer.helmetColor };
    }
    return { jacketColor: suit.jacketColor, helmetColor: suit.helmetColor };
  }

  private getWalkerAppearance(helmetOn: boolean) {
    const store = useGameStore.getState();
    const activeRacer = store.getActiveRacer();
    const suit = this.getActiveSuitColors();
    return {
      jacketColor: suit.jacketColor,
      helmetColor: suit.helmetColor,
      skinTone: activeRacer.skinTone || '#D9A788',
      hairColor: activeRacer.hairColor || '#1F1B18',
      hairStyle: (activeRacer.hairStyle || 'short-fade') as RacerHairStyle,
      helmetOn,
      pantsColor: '#1E293B',
    };
  }

  private syncRacerAppearances() {
    const app = this.getWalkerAppearance(false);
    const sig = JSON.stringify(app);
    if (sig === this.lastRacerSignature) return;
    this.lastRacerSignature = sig;
    this.walkerRig?.setAppearance(app);
    this.showroomRacerRig?.setAppearance(app);
  }

  public ensureTrackLayout(layoutId: TrackLayoutId) {
    if (this.activeTrackId === layoutId || !this.renderer || !this.rapierWorld) return;
    this.activeTrackId = layoutId;

    for (const body of this.railBodies) {
      this.rapierWorld.removeRigidBody(body);
    }
    this.railBodies = [];

    if (this.trackEnv) {
      this.scene.remove(this.trackEnv.root);
      this.trackEnv.dispose();
      this.trackEnv = null;
    }

    const trackDef = CIRCUIT_TRACKS.find((t) => t.id === layoutId) || CIRCUIT_TRACKS[0];
    this.spline = new TrackSpline(trackDef.roadWidth, layoutId);
    useGameStore.getState().setTrackOutline(this.spline.outline2D);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.trackEnv = buildTrackEnvironment(this.spline, maxAniso, this.currentQuality, layoutId);
    this.scene.add(this.trackEnv.root);
    this.railBodies = buildTrackGuardrailColliders(this.spline, RAPIER, this.rapierWorld);

    this.bestLapSamples = [];
    this.currentLapSamples = [];
    this.resetGridPositions();
  }

  public setPreviewCarId(carId: string | null) {
    this.previewCarId = carId;
    this.syncPlayerCarModel();
  }

  public syncPlayerCarModel() {
    if (!this.renderer || !this.scene) return;
    const store = useGameStore.getState();
    const targetCarId = this.previewCarId || store.save.selectedCarId;
    const car = PHASE2_CARS.find((c) => c.id === targetCarId) || PHASE2_CARS[0];
    const savedState = getCarSavedState(store.save, car.id);
    const cust = savedState.customisation;
    this.syncRacerAppearances();

    const sig = JSON.stringify({
      id: car.id,
      bodyStyle: car.bodyStyle,
      cust,
      selectedId: store.save.selectedCarId,
    });
    if (sig === this.lastBuiltSignature) return;
    this.lastBuiltSignature = sig;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // 1. Showroom Car
    if (this.showroomCarRig && this.showroomGroup) {
      this.showroomGroup.remove(this.showroomCarRig.root);
      this.showroomCarRig.dispose();
    }
    this.showroomCarRig = buildCarModel({
      primaryColor: cust.primaryColor,
      accentColor: cust.accentColor,
      caliperColor: cust.caliperColor,
      bodyStyle: car.bodyStyle,
      rimStyle: cust.rimStyle,
      rimColor: cust.rimColor,
      decal: cust.decal,
      spoiler: cust.spoiler,
      plateText: cust.plateText,
      maxAnisotropy: maxAniso,
      isSoftwareGl: this.isSoftwareGl,
    });
    this.showroomCarRig.root.position.set(0, 0.14, 0);
    this.showroomGroup?.add(this.showroomCarRig.root);

    // 2. House Garage Bay Car
    if (this.houseCarRig && this.houseInterior) {
      this.houseInterior.root.remove(this.houseCarRig.root);
      this.houseCarRig.dispose();
    }
    const activeCar = store.getActiveEffectiveCar();
    this.houseCarRig = buildCarModel({
      primaryColor: activeCar.customisation.primaryColor,
      accentColor: activeCar.customisation.accentColor,
      caliperColor: activeCar.customisation.caliperColor,
      bodyStyle: activeCar.bodyStyle,
      rimStyle: activeCar.customisation.rimStyle,
      rimColor: activeCar.customisation.rimColor,
      decal: activeCar.customisation.decal,
      spoiler: activeCar.customisation.spoiler,
      plateText: activeCar.customisation.plateText,
      maxAnisotropy: maxAniso,
      isSoftwareGl: this.isSoftwareGl,
    });
    this.houseCarRig.root.position.set(8.4, 0, 0.5);
    this.houseCarRig.root.rotation.y = Math.PI * 0.15;
    this.houseInterior?.root.add(this.houseCarRig.root);

    // 3. Circuit Race Car
    const player = this.racers.find((r) => r.state.isPlayer);
    if (player) {
      this.scene.remove(player.rig.root);
      player.rig.dispose();
      player.rig = buildCarModel({
        primaryColor: activeCar.customisation.primaryColor,
        accentColor: activeCar.customisation.accentColor,
        caliperColor: activeCar.customisation.caliperColor,
        bodyStyle: activeCar.bodyStyle,
        rimStyle: activeCar.customisation.rimStyle,
        rimColor: activeCar.customisation.rimColor,
        decal: activeCar.customisation.decal,
        spoiler: activeCar.customisation.spoiler,
        plateText: activeCar.customisation.plateText,
        maxAnisotropy: maxAniso,
        isSoftwareGl: this.isSoftwareGl,
      });
      player.carName = `${activeCar.brand} ${activeCar.name}`;
      player.color = activeCar.customisation.primaryColor;
      this.scene.add(player.rig.root);
    }

    // 4. Free Roam Car (only overwrite if player is driving their own vehicle)
    if (this.freeroamPlayer && !this.borrowedStreetCar) {
      this.scene.remove(this.freeroamPlayer.rig.root);
      this.freeroamPlayer.rig.dispose();
      this.freeroamPlayer.rig = buildCarModel({
        primaryColor: activeCar.customisation.primaryColor,
        accentColor: activeCar.customisation.accentColor,
        caliperColor: activeCar.customisation.caliperColor,
        bodyStyle: activeCar.bodyStyle,
        rimStyle: activeCar.customisation.rimStyle,
        rimColor: activeCar.customisation.rimColor,
        decal: activeCar.customisation.decal,
        spoiler: activeCar.customisation.spoiler,
        plateText: activeCar.customisation.plateText,
        maxAnisotropy: maxAniso,
        isSoftwareGl: this.isSoftwareGl,
      });
      this.freeroamPlayer.carName = `${activeCar.brand} ${activeCar.name}`;
      this.freeroamPlayer.color = activeCar.customisation.primaryColor;
      this.freeroamPlayer.rig.setDamageLevel?.(
        this.playerCarHp / 100,
        this.playerCarDestroyed,
      );
      this.scene.add(this.freeroamPlayer.rig.root);
    }
  }

  private spawnGridRacers(maxAnisotropy: number) {
    const gridSlots = [
      { distOffset: -18, lat: -3.2 },
      { distOffset: -23, lat: 3.2 },
      { distOffset: -29, lat: -3.2 },
      { distOffset: -34, lat: 3.2 },
    ];

    for (const r of this.racers) {
      this.scene.remove(r.rig.root);
      r.rig.dispose();
    }
    this.racers = [];

    PHASE1_AI_RIVALS.forEach((profile, i) => {
      const slot = gridSlots[i];
      const startDist = this.spline.totalLength + slot.distOffset;
      const state = createVehicleState(
        profile.id,
        false,
        startDist,
        slot.lat,
        this.spline,
        RAPIER,
        this.rapierWorld,
      );
      const rig = buildCarModel({
        primaryColor: profile.liveryColor,
        accentColor: profile.accentColor,
        caliperColor: '#F8FAFC',
        bodyStyle: profile.bodyStyle,
        maxAnisotropy,
        isSoftwareGl: this.isSoftwareGl,
      });
      this.scene.add(rig.root);
      this.racers.push({
        state,
        rig,
        name: profile.name,
        carName:
          profile.bodyStyle === 'super'
            ? 'Vortex K-900'
            : profile.bodyStyle === 'street'
              ? 'Shiroko Kei-Turbo S'
              : 'Valkyr RS-7',
        number: profile.number,
        color: profile.liveryColor,
        sectorProgress: 0,
        hasCrossedStartLine: false,
      });
    });

    const store = useGameStore.getState();
    const activeCar = store.getActiveEffectiveCar();
    const pSlot = gridSlots[3];
    const pStartDist = this.spline.totalLength + pSlot.distOffset;
    const playerState = createVehicleState(
      'player',
      true,
      pStartDist,
      pSlot.lat,
      this.spline,
      RAPIER,
      this.rapierWorld,
      activeCar.nitroCapacity,
    );
    const playerRig = buildCarModel({
      primaryColor: activeCar.customisation.primaryColor,
      accentColor: activeCar.customisation.accentColor,
      caliperColor: activeCar.customisation.caliperColor,
      bodyStyle: activeCar.bodyStyle,
      rimStyle: activeCar.customisation.rimStyle,
      rimColor: activeCar.customisation.rimColor,
      decal: activeCar.customisation.decal,
      spoiler: activeCar.customisation.spoiler,
      plateText: activeCar.customisation.plateText,
      maxAnisotropy,
      isSoftwareGl: this.isSoftwareGl,
    });
    this.scene.add(playerRig.root);
    this.racers.push({
      state: playerState,
      rig: playerRig,
      name: `You (${store.getActiveRacer().nickname})`,
      carName: `${activeCar.brand} ${activeCar.name}`,
      number: '01',
      color: activeCar.customisation.primaryColor,
      sectorProgress: 0,
      hasCrossedStartLine: false,
    });
  }

  private spawnFreeRoamActors(maxAnisotropy: number) {
    const store = useGameStore.getState();
    const activeCar = store.getActiveEffectiveCar();

    const pState = createVehicleState(
      'freeroam-player',
      true,
      0,
      -2.5,
      this.worldMap as unknown as TrackSpline,
      RAPIER,
      this.freeroamRapierWorld,
      activeCar.nitroCapacity,
    );
    const pRig = buildCarModel({
      primaryColor: activeCar.customisation.primaryColor,
      accentColor: activeCar.customisation.accentColor,
      caliperColor: activeCar.customisation.caliperColor,
      bodyStyle: activeCar.bodyStyle,
      maxAnisotropy,
      isSoftwareGl: this.isSoftwareGl,
    });
    this.scene.add(pRig.root);
    this.freeroamPlayer = {
      state: pState,
      rig: pRig,
      name: 'Player',
      carName: activeCar.name,
      number: '01',
      color: activeCar.customisation.primaryColor,
      sectorProgress: 0,
      hasCrossedStartLine: false,
    };

    // Roaming diverse highway traffic vehicles (Sedans, SUV, Motorcycle, Box Truck, City Bus, Ambulance, Fire Engine)
    this.freeroamTraffic = [];
    this.trafficCarHps = [];
    this.trafficCarDestroyed = [];
    this.trafficRespawnTimers = [];
    this.trafficLaneOffsets = [];
    this.trafficDriverStyles = [];
    this.busStopWaitTimers = [];
    this.busStopCooldownTimers = [];
    const trafficDists = [0.07, 0.16, 0.26, 0.36, 0.47, 0.58, 0.69, 0.79, 0.88, 0.96];
    const driverStyles: TrafficDriverStyle[] = ['normal', 'cautious', 'aggressive'];
    trafficDists.forEach((distFrac, idx) => {
      const carSpec = FREE_ROAM_TRAFFIC_FLEET[idx % FREE_ROAM_TRAFFIC_FLEET.length];
      const prof = PHASE1_AI_RIVALS[idx % PHASE1_AI_RIVALS.length];
      const laneOffset = idx % 2 === 0 ? 3.2 : -3.4;
      const st = createVehicleState(
        `traffic-${idx}`,
        false,
        this.worldMap.totalLength * distFrac,
        laneOffset,
        this.worldMap as unknown as TrackSpline,
        RAPIER,
        this.freeroamRapierWorld,
      );
      const rig = buildCarModel({
        primaryColor: carSpec.primaryColor,
        accentColor: carSpec.accentColor,
        caliperColor: carSpec.caliperColor,
        bodyStyle: carSpec.bodyStyle,
        rimStyle: carSpec.defaultRim,
        rimColor: '#CBD5E1',
        spoiler: carSpec.defaultSpoiler,
        maxAnisotropy,
        isSoftwareGl: this.isSoftwareGl,
        lightweight: true,
      });
      this.scene.add(rig.root);
      this.freeroamTraffic.push({
        state: st,
        rig,
        spec: carSpec,
        name: prof.name,
        carName: `${carSpec.brand} ${carSpec.name}`,
        number: prof.number,
        color: carSpec.primaryColor,
        sectorProgress: 0,
        hasCrossedStartLine: false,
      });
      this.trafficCarHps.push(100);
      this.trafficCarDestroyed.push(false);
      this.trafficRespawnTimers.push(0);
      this.trafficLaneOffsets.push(laneOffset);
      this.trafficDriverStyles.push(driverStyles[idx % driverStyles.length]);
      this.busStopWaitTimers.push(0);
      this.busStopCooldownTimers.push(0);
    });

    // 6 Parked street vehicles parked cleanly along locality curbs (SUV, Moto, Truck, Coupes)
    for (const p of this.parkedStreetCars) {
      this.scene.remove(p.rig.root);
      p.rig.dispose();
    }
    this.parkedStreetCars = [];
    const parkedSpecs: Array<{ x: number; z: number; carIdx: number; side: -1 | 1 }> = [
      { x: 18, z: -366, carIdx: 1, side: 1 },     // Skyline Plaza (Luxury SUV)
      { x: -172, z: -348, carIdx: 2, side: -1 },  // West Expressway (Streetbike Motorcycle)
      { x: -412, z: 20, carIdx: 3, side: 1 },     // Solstice Pier (Freight Box Truck)
      { x: -332, z: 280, carIdx: 0, side: -1 },   // Meadowbrook Village (Compact Sedan)
      { x: 405, z: 145, carIdx: 5, side: 1 },     // Red Mesa Desert (Muscle/Sport)
      { x: 256, z: -365, carIdx: 4, side: -1 },   // Snow Peaks Summit (Transit/Utility)
    ];
    parkedSpecs.forEach((slot, idx) => {
      const spec = FREE_ROAM_TRAFFIC_FLEET[slot.carIdx % FREE_ROAM_TRAFFIC_FLEET.length];
      const proj = this.worldMap.projectPoint(slot.x, slot.z);
      const curbOffset = (this.worldMap.roadWidth * 0.5 - 2.1) * slot.side;
      const px = proj.nearestPoint.x + proj.right.x * curbOffset;
      const pz = proj.nearestPoint.z + proj.right.z * curbOffset;
      const py = proj.roadY + 0.05;
      const heading = Math.atan2(-proj.tangent.x, -proj.tangent.z);
      const rig = buildCarModel({
        primaryColor: spec.primaryColor,
        accentColor: spec.accentColor,
        caliperColor: spec.caliperColor,
        bodyStyle: spec.bodyStyle,
        rimStyle: spec.defaultRim,
        rimColor: '#E2E8F0',
        spoiler: spec.defaultSpoiler,
        maxAnisotropy,
        isSoftwareGl: this.isSoftwareGl,
        lightweight: true,
      });
      rig.root.position.set(px, py, pz);
      rig.root.rotation.y = heading;
      rig.setLights?.({
        headlights: false,
        braking: false,
        reversing: false,
        leftSignal: false,
        rightSignal: false,
      });
      this.scene.add(rig.root);
      this.parkedStreetCars.push({
        id: `street-parked-${idx}`,
        spec,
        rig,
        pos: new THREE.Vector3(px, py, pz),
        heading,
        active: true,
        hp: 100,
        destroyed: false,
        respawnTimer: 0,
      });
    });

    // 3 Pooled Police Interceptor Units (cruiser + officer) for GTA Wanted Chases
    for (const u of this.policeUnits) {
      this.scene.remove(u.rig.root);
      this.scene.remove(u.officerRig.root);
      u.rig.dispose();
      u.officerRig.dispose();
    }
    this.policeUnits = [];
    for (let i = 0; i < 3; i++) {
      const polRig = buildCarModel({
        primaryColor: '#111827',
        accentColor: '#F8FAFC',
        caliperColor: '#EF4444',
        bodyStyle: 'sport',
        rimStyle: '5-spoke',
        rimColor: '#CBD5E1',
        spoiler: 'lip',
        plateText: 'LSPD',
        isPolice: true,
        maxAnisotropy,
        isSoftwareGl: this.isSoftwareGl,
        lightweight: true,
      });
      polRig.root.visible = false;
      this.scene.add(polRig.root);

      const officerRig = buildCharacterModel('#1E3A8A', '#FACC15', {
        skinTone: i % 2 === 0 ? '#E8C1A8' : '#BA815E',
        hairColor: '#14171F',
        hairStyle: 'short-fade',
        helmetOn: false,
        pantsColor: '#0F172A',
      });
      officerRig.root.visible = false;
      this.scene.add(officerRig.root);

      this.policeUnits.push({
        id: `police-${i}`,
        rig: polRig,
        pos: new THREE.Vector3(0, 0, -380),
        heading: 0,
        speedMs: 0,
        hp: 120,
        destroyed: false,
        respawnTimer: 0,
        active: false,
        officerRig,
        officerPos: new THREE.Vector3(0, 0, -380),
        officerHeading: 0,
        officerActive: false,
        officerHp: 85,
        officerKnockTimer: 0,
        officerAttackCooldown: 0,
        officerAttackAnimTimer: 0,
      });
    }
  }

  public startRace() {
    this.clearRemoteCars();
    this.previewCarId = null;
    this.syncPlayerCarModel();
    this.sound.init();
    const store = useGameStore.getState();
    this.sound.setMuted(store.muted);
    this.sound.setVolume(store.audioVolume);

    const targetTrack: TrackLayoutId =
      store.raceMode === 'career'
        ? REGIONAL_CAREER_EVENTS.find((e) => e.id === store.selectedEventId)?.trackId || 'canyon'
        : store.selectedTrackId;
    this.ensureTrackLayout(targetTrack);

    store.setPlayMode('race');
    store.setExplorationMode('driving');
    this.currentLapSamples = [];
    this.resetGridPositions();
    this.raceClockMs = 0;
    this.countdownTimer = 3.5;
    this.lastBeepSec = 4;
    this.camInitialized = false;
    store.clearLastReward();
    store.setLapNotification(null);
    store.setPhase('countdown');
  }

  public startMultiplayerRace(room: MultiplayerRoomState) {
    this.clearRemoteCars();
    this.previewCarId = null;
    this.syncPlayerCarModel();
    this.sound.init();
    const mpStore = useGameStore.getState();
    this.sound.setMuted(mpStore.muted);
    this.sound.setVolume(mpStore.audioVolume);
    this.ensureTrackLayout('canyon');

    const store = useGameStore.getState();
    store.setPlayMode('multiplayer');
    store.setExplorationMode('driving');
    store.setTotalLaps(room.totalLaps);
    store.clearLastReward();
    store.setLapNotification(null);

    this.resetGridPositions();

    const myClientId = store.mpClientId;
    const me = room.players.find((p) => p.clientId === myClientId);
    const slot = me ? me.slotIndex : 0;

    const player = this.racers.find((r) => r.state.isPlayer);
    if (player) {
      const distOffset = -14 - slot * 5.5;
      const lat = slot % 2 === 0 ? -3.2 : 3.2;
      const dist = this.spline.totalLength + distOffset;
      const sample = this.spline.getSampleAtDistance(dist);
      const pos = sample.position.clone().addScaledVector(sample.right, lat);
      const heading = Math.atan2(-sample.tangent.x, -sample.tangent.z);

      player.name = me?.displayName || store.authUser?.displayName || 'You';
      player.state.position.copy(pos);
      player.state.heading = heading;
      player.state.projection = this.spline.projectPoint(pos.x, pos.z, sample.index);
      player.state.rigidBody.setTranslation({ x: pos.x, y: pos.y + 0.55, z: pos.z }, true);
      const halfH = heading * 0.5;
      player.state.rigidBody.setRotation(
        { x: 0, y: Math.sin(halfH), z: 0, w: Math.cos(halfH) },
        true,
      );
      this.syncMeshesFromList([player]);
    }

    const maxAniso = this.renderer?.capabilities.getMaxAnisotropy() || 4;
    for (const rp of room.players) {
      if (rp.clientId === myClientId) continue;
      const distOffset = -14 - rp.slotIndex * 5.5;
      const lat = rp.slotIndex % 2 === 0 ? -3.2 : 3.2;
      const sample = this.spline.getSampleAtDistance(this.spline.totalLength + distOffset);
      const pos = sample.position.clone().addScaledVector(sample.right, lat);
      const heading = Math.atan2(-sample.tangent.x, -sample.tangent.z);

      const rig = buildCarModel({
        primaryColor: rp.primaryColor,
        accentColor: rp.accentColor,
        caliperColor: rp.caliperColor,
        bodyStyle: rp.bodyStyle,
        maxAnisotropy: maxAniso,
        isSoftwareGl: this.isSoftwareGl,
      });
      rig.root.position.copy(pos);
      rig.root.rotation.y = heading;
      this.scene.add(rig.root);
      this.remoteCars.set(rp.clientId, {
        rig,
        pos: pos.clone(),
        heading,
        wheelSpin: 0,
      });
    }

    this.raceClockMs = 0;
    this.mpLastCountdownBeep = 4;
    this.camInitialized = false;
    this.updateStartGantryLights(3, false);
    store.setPhase('countdown');
  }

  private clearRemoteCars() {
    for (const entry of this.remoteCars.values()) {
      this.scene?.remove(entry.rig.root);
      entry.rig.dispose();
    }
    this.remoteCars.clear();
  }

  public startFreeRoam() {
    this.previewCarId = null;
    this.borrowedStreetCar = null;
    this.resetFreeRoamCombatState();
    for (const p of this.parkedStreetCars) {
      p.active = true;
      p.hp = 100;
      p.destroyed = false;
      p.respawnTimer = 0;
      p.rig.setDamageLevel?.(1, false);
    }
    this.lastBuiltSignature = '';
    this.syncPlayerCarModel();
    this.sound.init();
    const store = useGameStore.getState();
    this.sound.setMuted(store.muted);
    this.sound.setVolume(store.audioVolume);
    this.playerHeadlightsManual = null;
    this.playerTurnSignal = 'none';
    this.walkerVy = 0;
    this.walkerAirborne = false;

    const racer = store.getActiveRacer();
    const home = WORLD_HOUSES.find((h) => h.racerId === racer.id) || WORLD_HOUSES[0];

    // Spawn player's car cleanly on the road near their racer's home!
    const proj = this.worldMap.projectPoint(home.x, home.z);
    const spawnPos = proj.nearestPoint.clone().addScaledVector(proj.right, -2.2);
    const heading = Math.atan2(-proj.tangent.x, -proj.tangent.z);

    this.placeFreeRoamCarAt(spawnPos.x, spawnPos.y, spawnPos.z, heading);

    store.setPlayMode('freeroam');
    store.setExplorationMode('driving');
    store.setActiveHouseId(null);
    store.setActiveBusinessId(null);
    store.setWorldMapOpen(false);
    this.walkerPitch = 0.04;
    this.camInitialized = false;
    store.setPhase('racing');
  }

  private resetFreeRoamCombatState() {
    this.playerCarHp = 100;
    this.playerCarDestroyed = false;
    this.playerHealth = 100;
    this.playerArmor = 100;
    this.playerStamina = 100;
    this.wantedLevel = 0;
    this.wantedScore = 0;
    this.wantedEvadeTimer = 0;
    this.wastedTimer = 0;
    this.playerAttackTimer = 0;
    this.playerAttackCooldown = 0;
    this.playerAttackHitDone = false;
    this.freeroamPlayer?.rig.setDamageLevel?.(1, false);

    for (let i = 0; i < this.trafficCarHps.length; i++) {
      this.trafficCarHps[i] = 100;
      this.trafficCarDestroyed[i] = false;
      this.trafficRespawnTimers[i] = 0;
      this.freeroamTraffic[i]?.rig.setDamageLevel?.(1, false);
    }
    for (const u of this.policeUnits) {
      u.active = false;
      u.destroyed = false;
      u.hp = 120;
      u.respawnTimer = 0;
      u.officerActive = false;
      u.officerHp = 85;
      u.officerKnockTimer = 0;
      u.rig.setDamageLevel?.(1, false);
      u.rig.root.visible = false;
      u.officerRig.root.visible = false;
    }
    if (this.openWorld) {
      for (const p of this.openWorld.pedestrians) {
        p.state = 'walking';
        p.hp = p.maxHp;
        p.knockTimer = 0;
        p.pitch = 0;
        p.roll = 0;
        p.vx = 0;
        p.vy = 0;
        p.vz = 0;
        p.attackCooldown = 0;
        p.attackAnimTimer = 0;
      }
    }
  }

  private placeFreeRoamCarAt(x: number, y: number, z: number, heading: number) {
    const s = this.freeroamPlayer.state;
    s.position.set(x, y, z);
    s.heading = heading;
    s.vx = 0;
    s.vz = 0;
    s.yawRate = 0;
    s.speedMs = 0;
    s.speedKmh = 0;
    s.projection = this.worldMap.projectPoint(x, z);
    s.rigidBody.setTranslation({ x, y: y + 0.55, z }, true);
    s.rigidBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    s.rigidBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    const halfH = heading * 0.5;
    s.rigidBody.setRotation({ x: 0, y: Math.sin(halfH), z: 0, w: Math.cos(halfH) }, true);
  }

  private walkerHeightAt(x: number, z: number): number {
    const proj = this.worldMap.projectPoint(x, z);
    const absLat = Math.abs(proj.lateralOffset);
    const halfW = this.worldMap.roadWidth * 0.5;
    if (absLat >= halfW + 0.15 && absLat <= halfW + 4.4) {
      return proj.roadY + 0.22;
    }
    if (absLat < halfW + 0.15) {
      return proj.roadY + 0.05;
    }
    if (this.openWorld) {
      for (const anchor of this.openWorld.businessAnchors.values()) {
        if (Math.hypot(x - anchor.x, z - anchor.z) < 8.0) {
          return anchor.y + 0.32;
        }
      }
    }
    return this.worldMap.groundHeightAt(x, z);
  }

  private showBusinessToast(message: string) {
    const store = useGameStore.getState();
    store.setBusinessToast(message);
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      useGameStore.getState().setBusinessToast(null);
    }, 2800);
  }

  private applyStreetCarToPlayer(spec: CarSpec) {
    const maxAniso = this.renderer?.capabilities.getMaxAnisotropy() || 4;
    this.scene.remove(this.freeroamPlayer.rig.root);
    this.freeroamPlayer.rig.dispose();
    this.freeroamPlayer.rig = buildCarModel({
      primaryColor: spec.primaryColor,
      accentColor: spec.accentColor,
      caliperColor: spec.caliperColor,
      bodyStyle: spec.bodyStyle,
      rimStyle: spec.defaultRim,
      rimColor: '#E2E8F0',
      spoiler: spec.defaultSpoiler,
      maxAnisotropy: maxAniso,
      isSoftwareGl: this.isSoftwareGl,
    });
    this.freeroamPlayer.carName = `${spec.brand} ${spec.name}`;
    this.freeroamPlayer.color = spec.primaryColor;
    this.freeroamPlayer.state.nitro = Math.min(spec.nitroCapacity, Math.max(40, this.freeroamPlayer.state.nitro));
    this.playerCarHp = 100;
    this.playerCarDestroyed = false;
    this.scene.add(this.freeroamPlayer.rig.root);
    this.borrowedStreetCar = spec;
  }

  public restorePersonalCar() {
    this.borrowedStreetCar = null;
    this.playerCarHp = 100;
    this.playerCarDestroyed = false;
    for (const p of this.parkedStreetCars) {
      p.active = true;
      p.hp = 100;
      p.destroyed = false;
      p.respawnTimer = 0;
      p.rig.setDamageLevel?.(1, false);
    }
    this.lastBuiltSignature = '';
    this.syncPlayerCarModel();
    this.showBusinessToast('Personal garage ride delivered');
  }

  public refuelFreeRoamNitro() {
    if (!this.freeroamPlayer) return;
    const store = useGameStore.getState();
    const maxCap = this.borrowedStreetCar?.nitroCapacity ?? store.getActiveEffectiveCar().nitroCapacity;
    this.freeroamPlayer.state.nitro = maxCap;
    this.showBusinessToast('Tank & Nitro refilled to 100%');
  }

  public repairPlayerCarService() {
    if (!this.freeroamPlayer) return;
    this.playerCarHp = 100;
    this.playerCarDestroyed = false;
    this.freeroamPlayer.state.engineTemp = 84;
    this.freeroamPlayer.state.brakeTemp = 55;
    this.freeroamPlayer.rig.setDamageLevel?.(1, false);
    this.showBusinessToast('Bodywork repaired & radiator flushed!');
  }

  public healPlayerMedical() {
    this.playerHealth = 100;
    this.playerArmor = 100;
    this.playerStamina = 100;
    this.showBusinessToast('Full medical recovery & tactical armor fitted!');
  }

  public toggleSitNearbyBench() {
    const store = useGameStore.getState();
    if (store.playMode !== 'freeroam' || store.explorationMode !== 'walking' || !this.openWorld) return;
    if (this.sittingBenchId) {
      this.sittingBenchId = null;
      return;
    }
    let bestId: string | null = null;
    let bestDist = 2.8;
    for (const b of this.openWorld.benches) {
      const d = Math.hypot(this.walkerPos.x - b.x, this.walkerPos.z - b.z);
      if (d < bestDist) {
        bestDist = d;
        bestId = b.id;
      }
    }
    if (bestId) {
      this.sittingBenchId = bestId;
      this.walkerCrouching = false;
      this.showBusinessToast('Resting on bench · HP & stamina recovering');
    }
  }

  public toggleWalkerCrouch() {
    const store = useGameStore.getState();
    if (store.playMode !== 'freeroam' || store.explorationMode !== 'walking') return;
    this.sittingBenchId = null;
    this.walkerCrouching = !this.walkerCrouching;
  }

  public interactNearbyBusiness() {
    const store = useGameStore.getState();
    if (store.playMode !== 'freeroam' || store.phase !== 'racing') return;
    const nearBizId = store.worldTelemetry.nearBusinessId;
    if (!nearBizId) return;
    if (store.explorationMode === 'driving' && this.freeroamPlayer.state.speedKmh > 35) {
      this.showBusinessToast('Slow down below 35 km/h to talk');
      return;
    }
    store.setActiveBusinessId(nearBizId);
  }

  public toggleHeadlights() {
    const store = useGameStore.getState();
    if (store.playMode !== 'freeroam' || store.phase !== 'racing') return;
    const w = store.weather;
    const autoOn =
      this.currentNightFactor > 0.32 || w === 'rain' || w === 'thunderstorm' || w === 'fog' || w === 'snow';
    const current = this.playerHeadlightsManual !== null ? this.playerHeadlightsManual : autoOn;
    const next = !current;
    this.playerHeadlightsManual = next;
    this.showBusinessToast(next ? 'Headlights On (L)' : 'Headlights Off (L)');
  }

  public setTurnSignal(dir: 'left' | 'right' | 'none') {
    this.playerTurnSignal = dir;
  }

  public triggerJump() {
    const store = useGameStore.getState();
    if (
      store.playMode !== 'freeroam' ||
      store.phase !== 'racing' ||
      store.explorationMode !== 'walking' ||
      store.worldMapOpen ||
      store.activeBusinessId !== null ||
      this.wastedTimer > 0
    ) {
      return;
    }
    if (!this.walkerAirborne && this.playerStamina >= 8) {
      this.walkerVy = 7.4;
      this.walkerAirborne = true;
      this.playerStamina = Math.max(0, this.playerStamina - 8);
    }
  }

  public toggleWalkingCameraView() {
    const store = useGameStore.getState();
    if (store.playMode !== 'freeroam' || store.explorationMode !== 'walking') return;
    store.toggleWalkingViewMode();
    this.camInitialized = false;
  }

  public fastTravelTo(x: number, z: number) {
    const store = useGameStore.getState();
    let targetX = x;
    let targetZ = z;

    if (this.openWorld) {
      for (const anchor of this.openWorld.businessAnchors.values()) {
        if (Math.hypot(x - anchor.x, z - anchor.z) < 8 || Math.hypot(x - anchor.doorX, z - anchor.doorZ) < 6) {
          const curbProj = this.worldMap.projectPoint(anchor.doorX, anchor.doorZ);
          const sign = curbProj.lateralOffset >= 0 ? 1 : -1;
          const curbLane = (this.worldMap.roadWidth * 0.5 - 2.4) * sign;
          targetX = curbProj.nearestPoint.x + curbProj.right.x * curbLane;
          targetZ = curbProj.nearestPoint.z + curbProj.right.z * curbLane;
          break;
        }
      }
    }

    const proj = this.worldMap.projectPoint(targetX, targetZ);
    const distToRoad = Math.hypot(targetX - proj.nearestPoint.x, targetZ - proj.nearestPoint.z);
    const gy = distToRoad < 18 ? proj.nearestPoint.y : this.worldMap.groundHeightAt(targetX, targetZ);
    const heading = Math.atan2(-proj.tangent.x, -proj.tangent.z);

    this.placeFreeRoamCarAt(targetX, gy, targetZ, heading);
    if (store.explorationMode === 'inside_house') {
      store.setExplorationMode('driving');
      store.setActiveHouseId(null);
    } else if (store.explorationMode === 'walking') {
      const sideX = targetX + proj.right.x * (proj.lateralOffset >= 0 ? 3.5 : -3.5);
      const sideZ = targetZ + proj.right.z * (proj.lateralOffset >= 0 ? 3.5 : -3.5);
      this.walkerPos.set(sideX, this.walkerHeightAt(sideX, sideZ), sideZ);
      this.walkerHeading = heading;
      this.walkCamYaw = heading;
      this.walkerSpeedMs = 0;
      this.walkerVy = 0;
      this.walkerAirborne = false;
    }
    this.camInitialized = false;
    store.setActiveBusinessId(null);
    store.setWorldMapOpen(false);
  }

  public boardTransitBus(toStopId: string): boolean {
    const store = useGameStore.getState();
    const targetStop = VALLEY_TRANSIT_STOPS.find((s) => s.id === toStopId);
    if (!targetStop) return false;
    const sim = store.getWorldSimulation();
    const rep = sim.zoneReputation[targetStop.zoneId] ?? 0;
    const discountMult = rep >= 40 ? 0.65 : rep >= 15 ? 0.85 : 1.0;
    const fare = Math.max(8, Math.round(targetStop.fareTokens * discountMult));
    if (!store.spendTokens(fare, `Valley Transit: ${targetStop.name}`)) {
      this.showBusinessToast(`Need ${fare} CR for Valley Transit ticket`);
      return false;
    }
    this.fastTravelTo(targetStop.x, targetStop.z);
    this.showBusinessToast(`Valley Transit arrived at ${targetStop.name} (-${fare} CR)`);
    return true;
  }

  public toggleWalkOrHouse() {
    const store = useGameStore.getState();
    if (store.playMode !== 'freeroam' || store.phase !== 'racing') return;

    if (store.explorationMode === 'inside_house') {
      this.exitHouseToWorld();
      return;
    }

    if (store.explorationMode === 'driving') {
      const s = this.freeroamPlayer.state;
      if (s.speedKmh > 25) return; // Slow down first to exit safely
      const rightX = Math.cos(s.heading);
      const rightZ = -Math.sin(s.heading);
      const wx = s.position.x - rightX * 2.2;
      const wz = s.position.z - rightZ * 2.2;
      this.walkerPos.set(wx, this.walkerHeightAt(wx, wz), wz);
      this.walkerHeading = s.heading;
      this.walkCamYaw = s.heading;
      this.walkerSpeedMs = 0;
      this.walkerPitch = 0.04;
      this.walkerVy = 0;
      this.walkerAirborne = false;
      this.camInitialized = false;
      store.setExplorationMode('walking');
      return;
    }

    // Walking: check house doorway -> personal car -> parked street car -> moving traffic car
    const nearHouseId = store.worldTelemetry.nearHouseId;
    if (nearHouseId) {
      this.enterHouse(nearHouseId);
      return;
    }

    const carPos = this.freeroamPlayer.state.position;
    if (Math.hypot(this.walkerPos.x - carPos.x, this.walkerPos.z - carPos.z) < 5.5) {
      if (this.playerCarDestroyed) {
        this.showBusinessToast('Car wrecked! Press R to repair or take a street car');
        return;
      }
      this.camInitialized = false;
      store.setExplorationMode('driving');
      return;
    }

    // Check parked street cars
    let nearestParked: ParkedStreetCar | null = null;
    let nearestParkedDist = 6.2;
    for (const p of this.parkedStreetCars) {
      if (!p.active || p.destroyed) continue;
      const d = Math.hypot(this.walkerPos.x - p.pos.x, this.walkerPos.z - p.pos.z);
      if (d < nearestParkedDist) {
        nearestParkedDist = d;
        nearestParked = p;
      }
    }
    if (nearestParked) {
      nearestParked.active = false;
      this.applyStreetCarToPlayer(nearestParked.spec);
      this.playerCarHp = nearestParked.hp;
      this.freeroamPlayer.rig.setDamageLevel?.(this.playerCarHp / 100, false);
      this.placeFreeRoamCarAt(
        nearestParked.pos.x,
        nearestParked.pos.y,
        nearestParked.pos.z,
        nearestParked.heading,
      );
      this.camInitialized = false;
      store.setExplorationMode('driving');
      this.showBusinessToast(`Took ${nearestParked.spec.brand} ${nearestParked.spec.name}`);
      return;
    }

    // Check moving highway traffic cars
    let nearestTraffic: RacerEntity | null = null;
    let nearestTrafficIdx = -1;
    let nearestTrafficDist = 7.0;
    for (let idx = 0; idx < this.freeroamTraffic.length; idx++) {
      if (this.trafficCarDestroyed[idx]) continue;
      const t = this.freeroamTraffic[idx];
      const d = Math.hypot(
        this.walkerPos.x - t.state.position.x,
        this.walkerPos.z - t.state.position.z,
      );
      if (d < nearestTrafficDist) {
        nearestTrafficDist = d;
        nearestTraffic = t;
        nearestTrafficIdx = idx;
      }
    }
    if (nearestTraffic && nearestTraffic.spec && nearestTrafficIdx >= 0) {
      const tx = nearestTraffic.state.position.x;
      const ty = nearestTraffic.state.position.y;
      const tz = nearestTraffic.state.position.z;
      const th = nearestTraffic.state.heading;
      const spec = nearestTraffic.spec;
      const stolenHp = this.trafficCarHps[nearestTrafficIdx] ?? 100;

      // Respawn traffic entity further down the loop so road stays populated
      const nextSample = this.worldMap.getSampleAtDistance(
        nearestTraffic.state.projection.distanceAlongTrack + 420,
      );
      const rPos = nextSample.position.clone().addScaledVector(nextSample.right, 3.0);
      nearestTraffic.state.position.copy(rPos);
      nearestTraffic.state.heading = Math.atan2(-nextSample.tangent.x, -nextSample.tangent.z);
      nearestTraffic.state.rigidBody.setTranslation(
        { x: rPos.x, y: rPos.y + 0.55, z: rPos.z },
        true,
      );
      this.trafficCarHps[nearestTrafficIdx] = 100;
      this.trafficCarDestroyed[nearestTrafficIdx] = false;
      nearestTraffic.rig.setDamageLevel?.(1, false);

      this.applyStreetCarToPlayer(spec);
      this.playerCarHp = stolenHp;
      this.freeroamPlayer.rig.setDamageLevel?.(this.playerCarHp / 100, false);
      this.placeFreeRoamCarAt(tx, ty, tz, th);
      this.camInitialized = false;
      store.setExplorationMode('driving');
      this.showBusinessToast(`Took ${spec.brand} ${spec.name}`);
    }
  }

  public triggerMeleeAttack(forcedKind?: 'jab' | 'hook' | 'kick') {
    const store = useGameStore.getState();
    if (
      store.playMode !== 'freeroam' ||
      store.phase !== 'racing' ||
      store.explorationMode !== 'walking' ||
      store.worldMapOpen ||
      store.activeBusinessId !== null ||
      this.wastedTimer > 0
    ) {
      return;
    }
    if (this.playerAttackCooldown > 0 || this.playerStamina < 10) return;

    const comboSeq: Array<'jab' | 'hook' | 'kick'> = ['jab', 'hook', 'kick'];
    const kind = forcedKind || comboSeq[this.playerComboIdx % comboSeq.length];
    this.playerComboIdx++;

    this.playerStamina = Math.max(0, this.playerStamina - 13);
    this.playerAttackKind = kind;
    this.playerAttackDuration = kind === 'kick' ? 0.34 : 0.26;
    this.playerAttackTimer = this.playerAttackDuration;
    this.playerAttackCooldown = kind === 'kick' ? 0.42 : 0.28;
    this.playerAttackHitDone = false;

    const fwdX = -Math.sin(this.walkerHeading);
    const fwdZ = -Math.cos(this.walkerHeading);
    this.walkerPos.x = THREE.MathUtils.clamp(this.walkerPos.x + fwdX * 0.35, -485, 580);
    this.walkerPos.z = THREE.MathUtils.clamp(this.walkerPos.z + fwdZ * 0.35, -580, 580);
  }

  private resolvePlayerMeleeStrike() {
    const dmg = this.playerAttackKind === 'kick' ? 36 : this.playerAttackKind === 'hook' ? 27 : 20;
    const carDmg = this.playerAttackKind === 'kick' ? 24 : this.playerAttackKind === 'hook' ? 18 : 14;
    const fwdX = -Math.sin(this.walkerHeading);
    const fwdZ = -Math.cos(this.walkerHeading);
    let landedHit = false;

    // 1. Hit nearby pedestrians in front arc
    if (this.openWorld) {
      for (const p of this.openWorld.pedestrians) {
        if (p.state === 'knocked') continue;
        const dx = p.x - this.walkerPos.x;
        const dz = p.z - this.walkerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 2.65) continue;
        const dirDot = dist > 0.05 ? (dx * fwdX + dz * fwdZ) / dist : 1;
        if (dirDot < -0.15) continue;

        landedHit = true;
        p.hp -= dmg;
        this.emitSparksAt(p.x, p.y + 1.1, p.z, 0.95, 0.85, 0.72, 6);
        this.sound.playPunchImpact(this.playerAttackKind !== 'jab');
        this.triggerCrowdWitnessReaction(p.x, p.z, 'fight');

        if (p.hp <= 0 || this.playerAttackKind === 'kick') {
          p.state = 'knocked';
          p.knockTimer = p.hp <= 0 ? 7.5 : 1.7;
          p.vx = fwdX * (this.playerAttackKind === 'kick' ? 7.8 : 5.4);
          p.vy = this.playerAttackKind === 'kick' ? 4.2 : 2.8;
          p.vz = fwdZ * (this.playerAttackKind === 'kick' ? 7.8 : 5.4);
          p.spinVel = (Math.random() > 0.5 ? 1 : -1) * 6.5;
          if (p.hp <= 0) {
            const reward = 28 + Math.floor(Math.random() * 38);
            useGameStore.getState().grantFreeRoamReward(reward, 'Street KO');
            this.showBusinessToast(`KO! +${reward} CR`);
            this.addWantedPoints(16);
          } else {
            this.addWantedPoints(8);
          }
        } else if (p.isFighter) {
          p.state = 'fighting';
          p.partnerId = null;
          p.shopkeeperIdx = null;
          this.addWantedPoints(6);
        } else {
          p.state = 'fleeing';
          p.partnerId = null;
          p.shopkeeperIdx = null;
          this.addWantedPoints(8);
        }
      }
    }

    // 2. Hit active police officers on foot
    for (const u of this.policeUnits) {
      if (!u.active || !u.officerActive || u.officerKnockTimer > 0) continue;
      const dx = u.officerPos.x - this.walkerPos.x;
      const dz = u.officerPos.z - this.walkerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.65) continue;
      const dirDot = dist > 0.05 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dirDot < -0.15) continue;

      landedHit = true;
      u.officerHp -= dmg;
      this.emitSparksAt(u.officerPos.x, u.officerPos.y + 1.1, u.officerPos.z, 0.95, 0.85, 0.72, 7);
      this.sound.playPunchImpact(true);
      this.triggerCrowdWitnessReaction(u.officerPos.x, u.officerPos.z, 'fight');
      this.addWantedPoints(14);
      if (u.officerHp <= 0) {
        u.officerKnockTimer = 8.0;
        const reward = 50;
        useGameStore.getState().grantFreeRoamReward(reward, 'Officer Down');
        this.showBusinessToast(`Officer downed! +${reward} CR`);
      }
    }

    // 3. Punch / Kick Cars (Player car, Parked cars, Traffic cars, Police cruisers)
    if (!this.playerCarDestroyed) {
      const ps = this.freeroamPlayer.state;
      const dx = ps.position.x - this.walkerPos.x;
      const dz = ps.position.z - this.walkerPos.z;
      const dist = Math.hypot(dx, dz);
      const dirDot = dist > 0.05 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dist < 3.05 && dirDot > -0.1) {
        landedHit = true;
        this.damagePlayerCar(carDmg, ps.position.x, ps.position.y + 0.7, ps.position.z);
        this.sound.playPunchImpact(true);
      }
    }

    for (const p of this.parkedStreetCars) {
      if (!p.active || p.destroyed) continue;
      const dx = p.pos.x - this.walkerPos.x;
      const dz = p.pos.z - this.walkerPos.z;
      const dist = Math.hypot(dx, dz);
      const dirDot = dist > 0.05 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dist < 3.05 && dirDot > -0.1) {
        landedHit = true;
        this.damageParkedCar(p, carDmg);
        this.sound.playPunchImpact(true);
        this.addWantedPoints(8);
      }
    }

    this.freeroamTraffic.forEach((t, idx) => {
      if (this.trafficCarDestroyed[idx]) return;
      const dx = t.state.position.x - this.walkerPos.x;
      const dz = t.state.position.z - this.walkerPos.z;
      const dist = Math.hypot(dx, dz);
      const dirDot = dist > 0.05 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dist < 3.1 && dirDot > -0.1) {
        landedHit = true;
        this.damageTrafficCar(idx, carDmg);
        this.sound.playPunchImpact(true);
        this.addWantedPoints(8);
      }
    });

    for (const u of this.policeUnits) {
      if (!u.active || u.destroyed) continue;
      const dx = u.pos.x - this.walkerPos.x;
      const dz = u.pos.z - this.walkerPos.z;
      const dist = Math.hypot(dx, dz);
      const dirDot = dist > 0.05 ? (dx * fwdX + dz * fwdZ) / dist : 1;
      if (dist < 3.1 && dirDot > -0.1) {
        landedHit = true;
        this.damagePoliceCar(u, carDmg);
        this.sound.playPunchImpact(true);
        this.addWantedPoints(14);
      }
    }

    if (!landedHit) {
      // Soft whiff feedback
      this.sound.playPunchImpact(false);
    }
  }

  private addWantedPoints(pts: number) {
    this.wantedScore = Math.min(100, this.wantedScore + pts);
    const nextStars =
      this.wantedScore >= 82
        ? 5
        : this.wantedScore >= 60
          ? 4
          : this.wantedScore >= 40
            ? 3
            : this.wantedScore >= 22
              ? 2
              : this.wantedScore >= 8
                ? 1
                : 0;
    if (nextStars > this.wantedLevel) {
      this.wantedLevel = nextStars;
      this.wantedEvadeTimer = 0;
      this.showBusinessToast(`Wanted Level ${nextStars} Star${nextStars > 1 ? 's' : ''}!`);
    }
  }

  private applyPlayerDamage(amount: number) {
    if (this.wastedTimer > 0) return;
    if (this.playerArmor > 0) {
      const absorbed = Math.min(this.playerArmor, amount);
      this.playerArmor -= absorbed;
      amount -= absorbed;
    }
    this.playerHealth = Math.max(0, this.playerHealth - amount);
    if (this.playerHealth <= 0) {
      this.wastedTimer = 2.6;
      this.showBusinessToast('WASTED! Recovering at clinic...');
    }
  }

  private emitSparksAt(
    x: number,
    y: number,
    z: number,
    r: number,
    g: number,
    b: number,
    count = 8,
  ) {
    for (let i = 0; i < count; i++) {
      this.particles.emit(
        x + (Math.random() - 0.5) * 0.6,
        y + (Math.random() - 0.5) * 0.4,
        z + (Math.random() - 0.5) * 0.6,
        (Math.random() - 0.5) * 7.5,
        1.5 + Math.random() * 4.5,
        (Math.random() - 0.5) * 7.5,
        r,
        g,
        b,
        0.52,
      );
    }
  }

  private explodeVehicleAt(x: number, y: number, z: number) {
    this.sound.playExplosion();
    for (let i = 0; i < 24; i++) {
      const isFire = i < 16;
      this.particles.emit(
        x + (Math.random() - 0.5) * 1.4,
        y + 0.5 + Math.random() * 0.8,
        z + (Math.random() - 0.5) * 1.4,
        (Math.random() - 0.5) * 12,
        2.5 + Math.random() * 8.5,
        (Math.random() - 0.5) * 12,
        isFire ? 1.0 : 0.18,
        isFire ? 0.35 + Math.random() * 0.45 : 0.18,
        isFire ? 0.08 : 0.2,
        isFire ? 1.15 : 1.55,
      );
    }

    // Blast shockwave knocks nearby pedestrians & chips nearby player
    if (this.openWorld) {
      for (const p of this.openWorld.pedestrians) {
        const dx = p.x - x;
        const dz = p.z - z;
        const dist = Math.hypot(dx, dz);
        if (dist < 9.5) {
          const nx = dist > 0.1 ? dx / dist : 1;
          const nz = dist > 0.1 ? dz / dist : 0;
          p.state = 'knocked';
          p.knockTimer = 7.5;
          p.hp = 0;
          p.vx = nx * 11;
          p.vy = 6.5;
          p.vz = nz * 11;
          p.spinVel = 8.5;
        }
      }
    }

    const store = useGameStore.getState();
    if (store.explorationMode === 'walking') {
      const pd = Math.hypot(this.walkerPos.x - x, this.walkerPos.z - z);
      if (pd < 8.5) {
        this.applyPlayerDamage(Math.round((1 - pd / 8.5) * 32));
      }
    }
  }

  private damagePlayerCar(amount: number, hitX?: number, hitY?: number, hitZ?: number) {
    if (this.playerCarDestroyed) return;
    this.playerCarHp = Math.max(0, this.playerCarHp - amount);
    this.freeroamPlayer.rig.setDamageLevel?.(this.playerCarHp / 100, false);
    const ps = this.freeroamPlayer.state;
    this.emitSparksAt(hitX ?? ps.position.x, hitY ?? ps.position.y + 0.7, hitZ ?? ps.position.z, 1.0, 0.72, 0.25, 7);
    if (this.playerCarHp <= 0) {
      this.playerCarDestroyed = true;
      ps.vx = 0;
      ps.vz = 0;
      ps.speedMs = 0;
      ps.speedKmh = 0;
      ps.rigidBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.freeroamPlayer.rig.setDamageLevel?.(0, true);
      this.explodeVehicleAt(ps.position.x, ps.position.y, ps.position.z);
      this.addWantedPoints(20);

      const store = useGameStore.getState();
      if (store.explorationMode === 'driving') {
        const rightX = Math.cos(ps.heading);
        const rightZ = -Math.sin(ps.heading);
        const wx = THREE.MathUtils.clamp(ps.position.x + rightX * 3.4, -485, 580);
        const wz = THREE.MathUtils.clamp(ps.position.z + rightZ * 3.4, -580, 580);
        this.walkerPos.set(wx, this.walkerHeightAt(wx, wz), wz);
        this.walkerHeading = ps.heading;
        this.camInitialized = false;
        store.setExplorationMode('walking');
        this.applyPlayerDamage(18);
      }
      this.showBusinessToast('Car Destroyed! Press R or My Car to respawn');
    }
  }

  private damageParkedCar(p: ParkedStreetCar, amount: number) {
    if (p.destroyed) return;
    p.hp = Math.max(0, p.hp - amount);
    p.rig.setDamageLevel?.(p.hp / 100, false);
    this.emitSparksAt(p.pos.x, p.pos.y + 0.7, p.pos.z, 1.0, 0.72, 0.25, 7);
    if (p.hp <= 0) {
      p.destroyed = true;
      p.respawnTimer = 15;
      p.rig.setDamageLevel?.(0, true);
      this.explodeVehicleAt(p.pos.x, p.pos.y, p.pos.z);
      const reward = 65;
      useGameStore.getState().grantFreeRoamReward(reward, 'Vehicle Wrecked');
      this.showBusinessToast(`Car Wrecked! +${reward} CR`);
      this.addWantedPoints(22);
    }
  }

  private damageTrafficCar(idx: number, amount: number) {
    if (this.trafficCarDestroyed[idx]) return;
    const t = this.freeroamTraffic[idx];
    if (!t) return;
    this.trafficCarHps[idx] = Math.max(0, (this.trafficCarHps[idx] ?? 100) - amount);
    t.rig.setDamageLevel?.(this.trafficCarHps[idx] / 100, false);
    this.emitSparksAt(t.state.position.x, t.state.position.y + 0.7, t.state.position.z, 1.0, 0.72, 0.25, 8);
    if (this.trafficCarHps[idx] <= 0) {
      this.trafficCarDestroyed[idx] = true;
      this.trafficRespawnTimers[idx] = 14;
      t.state.vx = 0;
      t.state.vz = 0;
      t.state.speedMs = 0;
      t.state.speedKmh = 0;
      t.state.rigidBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      t.rig.setDamageLevel?.(0, true);
      this.explodeVehicleAt(t.state.position.x, t.state.position.y, t.state.position.z);
      const reward = 75;
      useGameStore.getState().grantFreeRoamReward(reward, 'Traffic Wrecked');
      this.showBusinessToast(`Traffic Car Destroyed! +${reward} CR`);
      this.addWantedPoints(24);
    }
  }

  private damagePoliceCar(u: PoliceUnit, amount: number) {
    if (u.destroyed) return;
    u.hp = Math.max(0, u.hp - amount);
    u.rig.setDamageLevel?.(u.hp / 120, false);
    this.emitSparksAt(u.pos.x, u.pos.y + 0.7, u.pos.z, 1.0, 0.72, 0.25, 8);
    if (u.hp <= 0) {
      u.destroyed = true;
      u.speedMs = 0;
      u.respawnTimer = 14;
      u.rig.setDamageLevel?.(0, true);
      this.explodeVehicleAt(u.pos.x, u.pos.y, u.pos.z);
      const reward = 110;
      useGameStore.getState().grantFreeRoamReward(reward, 'Cruiser Wrecked');
      this.showBusinessToast(`Police Cruiser Wrecked! +${reward} CR`);
      this.addWantedPoints(28);
    }
  }

  private emitCarSmokeOrFire(x: number, y: number, z: number, hp: number, destroyed: boolean) {
    if (destroyed || hp < 24) {
      if (Math.random() < 0.72) {
        const isFlame = Math.random() < 0.55;
        this.particles.emit(
          x + (Math.random() - 0.5) * 0.8,
          y + 0.72,
          z + (Math.random() - 0.5) * 0.8,
          (Math.random() - 0.5) * 1.1,
          1.6 + Math.random() * 1.8,
          (Math.random() - 0.5) * 1.1,
          isFlame ? 1.0 : 0.16,
          isFlame ? 0.38 + Math.random() * 0.35 : 0.16,
          isFlame ? 0.08 : 0.18,
          isFlame ? 0.68 : 1.05,
        );
      }
    } else if (hp < 54 && Math.random() < 0.42) {
      this.particles.emit(
        x + (Math.random() - 0.5) * 0.6,
        y + 0.7,
        z + (Math.random() - 0.5) * 0.6,
        (Math.random() - 0.5) * 0.9,
        1.1 + Math.random() * 1.1,
        (Math.random() - 0.5) * 0.9,
        0.58,
        0.6,
        0.64,
        0.75,
      );
    }
  }

  public enterHouse(houseId: string) {
    const store = useGameStore.getState();
    this.houseWalkerPos.set(0, 0, 3.2);
    this.houseWalkerHeading = 0;
    this.camInitialized = false;
    store.setActiveBusinessId(null);
    store.setActiveHouseId(houseId);
    store.setExplorationMode('inside_house');
  }

  public exitHouseToWorld() {
    const store = useGameStore.getState();
    const h = WORLD_HOUSES.find((item) => item.id === store.activeHouseId);
    if (h) {
      const wx = h.x + Math.sin(h.rotationY) * 7.5;
      const wz = h.z + Math.cos(h.rotationY) * 7.5;
      this.walkerPos.set(wx, this.walkerHeightAt(wx, wz), wz);
      this.walkerHeading = h.rotationY;
    }
    this.camInitialized = false;
    store.setActiveHouseId(null);
    store.setExplorationMode('walking');
  }

  public returnToSetup(tab: GarageTab = 'garage') {
    this.clearRemoteCars();
    this.resetGridPositions();
    this.borrowedStreetCar = null;
    for (const p of this.parkedStreetCars) {
      p.active = true;
    }
    this.lastBuiltSignature = '';
    this.camInitialized = false;
    const store = useGameStore.getState();
    if (store.playMode === 'multiplayer') {
      store.setPlayMode('race');
    }
    store.setLapNotification(null);
    store.setExplorationMode('driving');
    store.setActiveHouseId(null);
    store.setActiveBusinessId(null);
    store.setWorldMapOpen(false);
    store.setGaragePanelOpen(true);
    store.setGarageTab(tab);
    store.setPhase('setup');
  }

  public resetPlayerToTrack() {
    const store = useGameStore.getState();
    if (store.playMode === 'freeroam') {
      const s = this.freeroamPlayer.state.projection;
      const heading = Math.atan2(-s.tangent.x, -s.tangent.z);
      this.placeFreeRoamCarAt(s.nearestPoint.x, s.nearestPoint.y, s.nearestPoint.z, heading);
      if (this.playerCarDestroyed || this.playerCarHp < 100) {
        this.playerCarHp = 100;
        this.playerCarDestroyed = false;
        this.freeroamPlayer.rig.setDamageLevel?.(1, false);
        this.showBusinessToast('Vehicle repaired and delivered!');
      }
      if (store.explorationMode === 'walking') {
        const wx = s.nearestPoint.x + s.right.x * (this.worldMap.roadWidth * 0.5 + 2.2);
        const wz = s.nearestPoint.z + s.right.z * (this.worldMap.roadWidth * 0.5 + 2.2);
        this.walkerPos.set(wx, this.walkerHeightAt(wx, wz), wz);
        this.walkerHeading = heading;
        this.walkCamYaw = heading;
        this.walkerSpeedMs = 0;
      }
      return;
    }
    const player = this.racers.find((r) => r.state.isPlayer);
    if (!player) return;
    const s = player.state.projection;
    player.state.position.copy(s.nearestPoint);
    player.state.heading = Math.atan2(-s.tangent.x, -s.tangent.z);
    player.state.vx = 0;
    player.state.vz = 0;
    player.state.yawRate = 0;
    player.state.speedMs = 0;
    player.state.speedKmh = 0;
    player.state.rigidBody.setTranslation(
      { x: s.nearestPoint.x, y: s.nearestPoint.y + 0.55, z: s.nearestPoint.z },
      true,
    );
    player.state.rigidBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    const halfH = player.state.heading * 0.5;
    player.state.rigidBody.setRotation(
      { x: 0, y: Math.sin(halfH), z: 0, w: Math.cos(halfH) },
      true,
    );
  }

  private getActiveCircuitConditions(): { weather: WeatherType; timeOfDay: number } {
    const store = useGameStore.getState();
    if (store.playMode === 'multiplayer') {
      return { weather: 'sunny', timeOfDay: 14.5 };
    }
    if (store.raceMode === 'career') {
      const evt =
        REGIONAL_CAREER_EVENTS.find((e) => e.id === store.selectedEventId) ||
        REGIONAL_CAREER_EVENTS[0];
      return { weather: evt.weather, timeOfDay: evt.timeOfDay };
    }
    const hour =
      store.raceTimePreset === 'night'
        ? 22.5
        : store.raceTimePreset === 'sunset'
          ? 18.2
          : 14.5;
    return { weather: store.raceWeather, timeOfDay: hour };
  }

  private resetGridPositions() {
    const store = useGameStore.getState();
    const activeCar = store.getActiveEffectiveCar();
    const activeRacer = store.getActiveRacer();
    const isTimeTrial = store.playMode === 'race' && store.raceMode === 'time_trial';

    const gridSlots = [
      { distOffset: -18, lat: -3.2 },
      { distOffset: -23, lat: 3.2 },
      { distOffset: -29, lat: -3.2 },
      { distOffset: -34, lat: 3.2 },
    ];

    this.racers.forEach((r, idx) => {
      const slot = isTimeTrial && r.state.isPlayer ? gridSlots[0] : gridSlots[idx];
      const dist = this.spline.totalLength + slot.distOffset;
      const sample = this.spline.getSampleAtDistance(dist);
      const pos = sample.position.clone().addScaledVector(sample.right, slot.lat);
      const heading = Math.atan2(-sample.tangent.x, -sample.tangent.z);

      if (r.state.isPlayer) {
        r.name = `You (${activeRacer.nickname})`;
        r.carName = `${activeCar.brand} ${activeCar.name}`;
        r.color = activeCar.customisation.primaryColor;
      }

      r.state.position.copy(pos);
      r.state.heading = heading;
      r.state.vx = 0;
      r.state.vz = 0;
      r.state.yawRate = 0;
      r.state.speedMs = 0;
      r.state.speedKmh = 0;
      r.state.rpm = 950;
      r.state.gear = 1;
      r.state.nitro = r.state.isPlayer ? activeCar.nitroCapacity : 100;
      r.state.isNitroActive = false;
      r.state.isDrifting = false;
      r.state.isBraking = false;
      r.state.lap = 1;
      r.state.raceFinished = false;
      r.state.finishTimeMs = null;
      r.state.currentLapStartMs = 0;
      r.state.bestLapMs = null;
      r.state.lastLapMs = null;
      r.state.topSpeedReachedKmh = 0;
      r.state.driftDistanceM = 0;
      r.state.wrongWay = false;
      r.sectorProgress = 0;
      r.hasCrossedStartLine = false;
      r.state.projection = this.spline.projectPoint(pos.x, pos.z, sample.index);

      r.state.rigidBody.setTranslation({ x: pos.x, y: pos.y + 0.55, z: pos.z }, true);
      r.state.rigidBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
      r.state.rigidBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      const halfH = heading * 0.5;
      r.state.rigidBody.setRotation(
        { x: 0, y: Math.sin(halfH), z: 0, w: Math.cos(halfH) },
        true,
      );
    });

    this.updateStartGantryLights(0);
    this.syncMeshesFromList(this.racers);
  }

  public setTouchInputs(partial: Partial<ControlInputs>) {
    Object.assign(this.touchInputs, partial);
  }

  public triggerManualShift(delta: 1 | -1) {
    const store = useGameStore.getState();
    if (store.transmission !== 'manual') return;
    const target =
      store.playMode === 'freeroam'
        ? this.freeroamPlayer
        : this.racers.find((r) => r.state.isPlayer);
    if (target) {
      shiftGearManual(target.state, delta);
    }
  }

  private initPostProcessing(w: number, h: number) {
    if (!this.renderer || !this.scene || !this.camera || this.isSoftwareGl) return;
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));

    const bloom = new UnrealBloomPass(new THREE.Vector2(Math.max(1, w), Math.max(1, h)), 0.18, 0.45, 0.92);
    composer.addPass(bloom);
    this.bloomPass = bloom;

    const grading = new ShaderPass(CinematicGradingShader);
    composer.addPass(grading);
    this.gradingPass = grading;

    composer.addPass(new OutputPass());
    this.composer = composer;
  }

  public setGraphicsQuality(quality: GraphicsQuality) {
    this.syncPerformanceConfig(quality, useGameStore.getState().autoGraphics);
  }

  public syncPerformanceConfig(quality: GraphicsQuality, autoGraphics: boolean) {
    this.currentQuality = quality;
    if (this.perfManager) {
      this.perfManager.setConfig(quality, autoGraphics);
    }
    this.applyQualityToRenderer(quality);
  }

  private applyQualityToRenderer(quality: GraphicsQuality) {
    if (!this.renderer) return;
    const profile = this.perfManager ? this.perfManager.getProfile() : null;
    const effectiveQuality = profile?.effectiveQuality ?? quality;
    const maxPr = profile
      ? profile.maxPixelRatio
      : quality === 'low'
        ? 1.0
        : quality === 'medium'
          ? 1.35
          : quality === 'high'
            ? Math.min(window.devicePixelRatio, 1.75)
            : Math.min(window.devicePixelRatio, 2.0);
    const shadowsEnabled = profile ? profile.shadowsEnabled : !this.isSoftwareGl && quality !== 'low';
    const targetShadowSize = profile?.shadowMapSize ?? (quality === 'medium' ? 1024 : 2048);

    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : maxPr);
    this.renderer.shadowMap.enabled = shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate =
      !profile || profile.shadowUpdateIntervalFrames <= 1 || !shadowsEnabled;

    if (this.sunLight) {
      this.sunLight.castShadow = shadowsEnabled;
      if (this.sunLight.shadow.mapSize.width !== targetShadowSize) {
        this.sunLight.shadow.mapSize.set(targetShadowSize, targetShadowSize);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    if (this.composer && !this.isSoftwareGl) {
      this.composer.setSize(w, h);
      this.composer.setPixelRatio(maxPr);
    }
    if (this.bloomPass) {
      this.bloomPass.enabled = profile ? profile.bloomEnabled : effectiveQuality !== 'low' && effectiveQuality !== 'medium';
      this.bloomPass.strength =
        effectiveQuality === 'cinematic' ? 0.30 : effectiveQuality === 'ultra' ? 0.24 : 0.16;
    }
    if (this.gradingPass) {
      this.gradingPass.uniforms.uVignette.value = effectiveQuality === 'cinematic' ? 0.32 : 0.18;
      this.gradingPass.uniforms.uSaturation.value = effectiveQuality === 'cinematic' ? 1.12 : 1.06;
    }
    if (profile) {
      this.particles?.setActiveCountCap(Math.round(260 * profile.particleEmitRate));
      this.weatherParticles?.setActiveCountCap(profile.weatherParticleCap);
    }
  }

  private updateStartGantryLights(litCount: number, isGreen = false) {
    if (!this.trackEnv) return;
    this.trackEnv.startLights.forEach((mesh, i) => {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (isGreen) {
        mat.emissive.set('#22C55E');
        mat.emissiveIntensity = 2.6;
      } else {
        mat.emissive.set('#FF2A1F');
        mat.emissiveIntensity = i < litCount ? 2.8 : 0.0;
      }
    });
  }

  private gatherPlayerInputs(): ControlInputs {
    const st = useGameStore.getState();
    if (st.worldMapOpen || st.activeBusinessId !== null) {
      return {
        throttle: 0,
        brake: 0,
        steer: 0,
        moveX: 0,
        moveY: 0,
        handbrake: false,
        nitro: false,
      };
    }
    let throttle = this.touchInputs.throttle;
    let brake = this.touchInputs.brake;
    let steer = this.touchInputs.steer;
    let moveX = this.touchInputs.moveX ?? 0;
    let moveY = this.touchInputs.moveY ?? 0;
    let handbrake = this.touchInputs.handbrake;
    let nitro = this.touchInputs.nitro;
    const horn = Boolean(this.touchInputs.horn) || this.keys.has('KeyH');
    let jump = Boolean(this.touchInputs.jump) || this.keys.has('Space');

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle = Math.max(throttle, 1);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) brake = Math.max(brake, 1);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer += 1;
    if (this.keys.has('Space')) handbrake = true;
    if (this.keys.has('ShiftLeft') || this.keys.has('KeyN') || this.keys.has('KeyB')) {
      nitro = true;
    }

    const isWalkingMode = st.playMode === 'freeroam' && st.explorationMode === 'walking';

    // Speed-sensitive steering assist when driving purely on mobile touch
    if (!isWalkingMode && st.touchSteeringAssist && Math.abs(this.touchInputs.steer) > 0.01 && this.keys.size === 0) {
      const activeSpd =
        st.playMode === 'freeroam'
          ? this.freeroamPlayer?.state.speedKmh ?? 0
          : this.racers.find((r) => r.state.isPlayer)?.state.speedKmh ?? 0;
      const dampAtSpeed = 1 - THREE.MathUtils.clamp((activeSpd - 60) / 220, 0, 0.36);
      steer *= dampAtSpeed;
    }

    const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = gamepads[0];
    if (gp) {
      const axisX = Math.abs(gp.axes[0] || 0) > 0.14 ? gp.axes[0] : 0;
      const axisY = Math.abs(gp.axes[1] || 0) > 0.14 ? -(gp.axes[1] || 0) : 0;
      steer = THREE.MathUtils.clamp(steer + axisX, -1, 1);
      if (Math.hypot(axisX, axisY) > 0.14) {
        moveX = THREE.MathUtils.clamp(moveX + axisX, -1, 1);
        moveY = THREE.MathUtils.clamp(moveY + axisY, -1, 1);
      }

      // Right analog stick -> camera orbit (walking or driving chase)
      const camX = Math.abs(gp.axes[2] || 0) > 0.15 ? gp.axes[2] : 0;
      const camY = Math.abs(gp.axes[3] || 0) > 0.15 ? gp.axes[3] : 0;
      if (camX !== 0 || camY !== 0) {
        if (isWalkingMode) {
          this.nudgeWalkLook(camX * 5.2, camY * 4.2);
        } else if (st.phase === 'racing') {
          this.nudgeDriveLook(camX * 5.2, camY * 4.2);
        }
      }

      const rt = gp.buttons[7]?.value || 0;
      const lt = gp.buttons[6]?.value || 0;
      throttle = Math.max(throttle, rt);
      brake = Math.max(brake, lt);
      if (gp.buttons[0]?.pressed || gp.buttons[2]?.pressed) handbrake = true;
      if (gp.buttons[1]?.pressed || gp.buttons[3]?.pressed) nitro = true;

      if (isWalkingMode) {
        const gpJump = Boolean(gp.buttons[0]?.pressed);
        const gpAtk = Boolean(gp.buttons[2]?.pressed);
        const gpInteract = Boolean(gp.buttons[3]?.pressed);
        if (gpJump && !this.prevGamepadJump) jump = true;
        if (gpAtk && !this.prevGamepadAttack) this.triggerMeleeAttack();
        if (gpInteract && !this.prevGamepadInteract) this.toggleWalkOrHouse();
        this.prevGamepadJump = gpJump;
        this.prevGamepadAttack = gpAtk;
        this.prevGamepadInteract = gpInteract;
      }

      const rb = !!gp.buttons[5]?.pressed;
      const lb = !!gp.buttons[4]?.pressed;
      if (rb && !this.prevGamepadShiftUp) this.triggerManualShift(1);
      if (lb && !this.prevGamepadShiftDown) this.triggerManualShift(-1);
      this.prevGamepadShiftUp = rb;
      this.prevGamepadShiftDown = lb;
    }

    return {
      throttle: THREE.MathUtils.clamp(throttle, 0, 1),
      brake: THREE.MathUtils.clamp(brake, 0, 1),
      steer: THREE.MathUtils.clamp(steer, -1, 1),
      moveX: THREE.MathUtils.clamp(moveX, -1, 1),
      moveY: THREE.MathUtils.clamp(moveY, -1, 1),
      handbrake,
      nitro,
      horn,
      jump,
    };
  }

  private updateLapProgress(racer: RacerEntity, totalLaps: number) {
    if (racer.state.raceFinished) return;

    const idx = racer.state.projection.sampleIndex;
    const n = this.spline.samples.length;
    const sector = Math.floor((idx / n) * 4);

    if (!racer.hasCrossedStartLine) {
      if (sector === 0 && idx < 60) {
        racer.hasCrossedStartLine = true;
        racer.sectorProgress = 0;
        racer.state.currentLapStartMs = this.raceClockMs;
      }
      return;
    }

    if (racer.state.isPlayer && racer.hasCrossedStartLine && sector >= 0) {
      const lapElapsed = Math.max(0, this.raceClockMs - racer.state.currentLapStartMs);
      if (this.currentLapSamples[idx] === undefined) {
        this.currentLapSamples[idx] = lapElapsed;
      }
    }

    if (sector === 1 && racer.sectorProgress === 0) racer.sectorProgress = 1;
    else if (sector === 2 && racer.sectorProgress === 1) racer.sectorProgress = 2;
    else if (sector === 3 && racer.sectorProgress === 2) racer.sectorProgress = 3;
    else if (sector === 0 && racer.sectorProgress === 3 && idx < 90) {
      const lapTime = this.raceClockMs - racer.state.currentLapStartMs;
      racer.state.lastLapMs = lapTime;
      const isNewBest = racer.state.bestLapMs === null || lapTime < racer.state.bestLapMs;
      if (isNewBest) {
        racer.state.bestLapMs = lapTime;
        if (racer.state.isPlayer) {
          this.bestLapSamples = new Array<number>(n);
          let lastTime = 0;
          for (let s = 0; s < n; s++) {
            const v = this.currentLapSamples[s];
            if (typeof v === 'number' && v >= lastTime) {
              lastTime = v;
            }
            this.bestLapSamples[s] = lastTime > 0 ? lastTime : (s / n) * lapTime;
          }
        }
      }
      if (racer.state.isPlayer) {
        this.currentLapSamples = [];
      }
      racer.state.currentLapStartMs = this.raceClockMs;
      racer.sectorProgress = 0;

      if (racer.state.lap >= totalLaps) {
        racer.state.raceFinished = true;
        racer.state.finishTimeMs = this.raceClockMs;
        if (racer.state.isPlayer) {
          this.finalizeFinishStandings(totalLaps);
          const pos = this.computePlayerPosition();
          useGameStore.getState().awardRaceFinish({
            position: pos,
            bestLapMs: racer.state.bestLapMs,
            driftDistanceM: racer.state.driftDistanceM,
          });
          useGameStore.getState().setPhase('finished');
        }
      } else {
        racer.state.lap += 1;
        if (racer.state.isPlayer) {
          this.sound.playCountdownTone(true);
          useGameStore.getState().setLapNotification({
            lap: racer.state.lap,
            timeMs: lapTime,
          });
          window.setTimeout(() => {
            useGameStore.getState().setLapNotification(null);
          }, 3200);
        }
      }
    }
  }

  private computePlayerPosition(): number {
    const store = useGameStore.getState();
    if (store.playMode === 'race' && store.raceMode === 'time_trial') {
      return 1;
    }
    if (store.playMode === 'multiplayer' && store.mpRoom) {
      const player = this.racers.find((r) => r.state.isPlayer);
      const myProgress = player ? this.computeTotalProgress(player) : 0;
      const myId = store.mpClientId;
      const entries = store.mpRoom.players.map((rp) => {
        const snap = multiplayerClient.getRemoteSnapshot(rp.clientId);
        const isMe = rp.clientId === myId;
        return {
          isMe,
          finished: isMe ? Boolean(player?.state.raceFinished) : Boolean(snap?.raceFinished ?? rp.raceFinished),
          finishTimeMs: isMe ? player?.state.finishTimeMs ?? null : snap?.finishTimeMs ?? rp.finishTimeMs,
          totalProgress: isMe ? myProgress : snap?.totalProgress ?? rp.totalProgress,
        };
      });
      entries.sort((a, b) => {
        if (a.finished && b.finished) return (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0);
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.totalProgress - a.totalProgress;
      });
      const idx = entries.findIndex((e) => e.isMe);
      return idx >= 0 ? idx + 1 : 1;
    }

    const sorted = [...this.racers].sort((a, b) => {
      if (a.state.raceFinished && b.state.raceFinished) {
        return (a.state.finishTimeMs ?? 0) - (b.state.finishTimeMs ?? 0);
      }
      if (a.state.raceFinished) return -1;
      if (b.state.raceFinished) return 1;
      return this.computeTotalProgress(b) - this.computeTotalProgress(a);
    });
    const idx = sorted.findIndex((r) => r.state.isPlayer);
    return idx >= 0 ? idx + 1 : 4;
  }

  private finalizeFinishStandings(totalLaps: number) {
    const totalRaceDist = this.spline.totalLength * totalLaps;
    for (const r of this.racers) {
      if (!r.state.raceFinished && r.state.finishTimeMs === null) {
        const prog = this.computeTotalProgress(r);
        const remaining = Math.max(5, totalRaceDist - prog);
        const estSpeed = Math.max(36, r.state.speedMs);
        r.state.finishTimeMs = this.raceClockMs + (remaining / estSpeed) * 1000;
      }
    }
  }

  private computeTotalProgress(r: RacerEntity): number {
    if (!r.hasCrossedStartLine) {
      return r.state.projection.distanceAlongTrack - this.spline.totalLength;
    }
    return (r.state.lap - 1) * this.spline.totalLength + r.state.projection.distanceAlongTrack;
  }

  private syncMeshesFromList(
    list: RacerEntity[],
    lightOpts?: {
      autoHeadlights: boolean;
      playerHeadlightsOverride?: boolean | null;
      playerSignal?: 'left' | 'right' | 'none';
    },
  ) {
    const blinkOn = Math.floor(this.elapsedSec * 2.8) % 2 === 0;
    for (const r of list) {
      const s = r.state;
      r.rig.root.position.copy(s.position);

      _carQuat.setFromAxisAngle(_upVec, s.heading);
      r.rig.root.quaternion.copy(_carQuat);

      _pitchEuler.set(s.pitchRad, 0, -s.rollRad);
      r.rig.bodyGroup.rotation.copy(_pitchEuler);
      r.rig.bodyGroup.position.y = s.suspensionOffset;

      r.rig.steeringWheel.rotation.z = s.steerAngle * 2.1;
      r.rig.wheelSteerGroups[0].rotation.y = s.steerAngle;
      r.rig.wheelSteerGroups[1].rotation.y = s.steerAngle;

      for (let w = 0; w < 4; w++) {
        r.rig.wheelSpinGroups[w].rotation.x = -s.wheelRotation;
      }

      if (r.rig.setLights && lightOpts) {
        const isTunnel = s.projection.sampleIndex >= 705 && s.projection.sampleIndex <= 735;
        const autoLights = lightOpts.autoHeadlights || isTunnel;
        const headlights =
          s.isPlayer && lightOpts.playerHeadlightsOverride !== null && lightOpts.playerHeadlightsOverride !== undefined
            ? lightOpts.playerHeadlightsOverride
            : autoLights;
        let leftSig = false;
        let rightSig = false;
        if (s.isPlayer && lightOpts.playerSignal) {
          leftSig = lightOpts.playerSignal === 'left' && blinkOn;
          rightSig = lightOpts.playerSignal === 'right' && blinkOn;
        }
        r.rig.setLights({
          headlights,
          braking: s.isBraking,
          reversing: s.gear === -1,
          leftSignal: leftSig,
          rightSignal: rightSig,
        });
      } else {
        r.rig.brakeLightMat.emissiveIntensity = s.isBraking ? 3.2 : 0.75;
      }

      if (r.rig.lightbarMats) {
        const flashA = Math.floor(this.elapsedSec * 9.5) % 2 === 0;
        r.rig.lightbarMats[0].emissiveIntensity = flashA ? 4.8 : 0.35;
        r.rig.lightbarMats[1].emissiveIntensity = flashA ? 0.35 : 4.8;
      }

      const showFlame = s.isNitroActive;
      r.rig.nitroFlames[0].visible = showFlame;
      r.rig.nitroFlames[1].visible = showFlame;
      if (showFlame) {
        const flicker = 0.85 + Math.random() * 0.45;
        r.rig.nitroFlames[0].scale.set(1, 1, flicker);
        r.rig.nitroFlames[1].scale.set(1, 1, flicker);
      }
    }
  }

  private emitParticlesForVehicle(r: RacerEntity) {
    const s = r.state;
    const rearOffset = 1.45;
    const trackHalf = 0.85;
    const fwdX = -Math.sin(s.heading);
    const fwdZ = -Math.cos(s.heading);
    const rightX = Math.cos(s.heading);
    const rightZ = -Math.sin(s.heading);

    if (s.isDrifting && s.speedKmh > 25 && Math.random() < 0.75) {
      for (const side of [-1, 1]) {
        const wx = s.position.x - fwdX * rearOffset + rightX * (side * trackHalf);
        const wz = s.position.z - fwdZ * rearOffset + rightZ * (side * trackHalf);
        this.particles.emit(
          wx,
          s.position.y + 0.16,
          wz,
          (Math.random() - 0.5) * 1.4,
          0.9 + Math.random() * 0.7,
          (Math.random() - 0.5) * 1.4,
          0.86,
          0.88,
          0.92,
          0.62,
        );
      }
    } else if (s.surface === 'offroad' && s.speedKmh > 18 && Math.random() < 0.7) {
      for (const side of [-1, 1]) {
        const wx = s.position.x - fwdX * rearOffset + rightX * (side * trackHalf);
        const wz = s.position.z - fwdZ * rearOffset + rightZ * (side * trackHalf);
        this.particles.emit(
          wx,
          s.position.y + 0.14,
          wz,
          (Math.random() - 0.5) * 1.8,
          1.1 + Math.random() * 0.9,
          (Math.random() - 0.5) * 1.8,
          0.74,
          0.59,
          0.42,
          0.55,
        );
      }
    }

    if (s.isNitroActive && Math.random() < 0.8) {
      const ex = s.position.x - fwdX * 2.35;
      const ez = s.position.z - fwdZ * 2.35;
      this.particles.emit(
        ex + (Math.random() - 0.5) * 0.7,
        s.position.y + 0.32,
        ez + (Math.random() - 0.5) * 0.7,
        -fwdX * 5 + (Math.random() - 0.5),
        0.3,
        -fwdZ * 5 + (Math.random() - 0.5),
        0.25,
        0.78,
        1.0,
        0.24,
      );
    }
  }

  private updateDayNightAndWeather(dt: number, anchorX: number, anchorY: number, anchorZ: number) {
    const store = useGameStore.getState();

    // Auto day-night progression (1 full day ~ 6 mins)
    let hour = store.timeOfDay;
    if (store.autoDayNight && store.phase === 'racing') {
      hour = (hour + dt * 0.08) % 24;
      store.setTimeOfDay(hour);
    }

    // Auto weather cycle every 45s
    if (store.autoWeather && store.phase === 'racing') {
      this.autoWeatherTimer += dt;
      if (this.autoWeatherTimer > 45) {
        this.autoWeatherTimer = 0;
        const list: WeatherType[] = ['sunny', 'cloudy', 'rain', 'thunderstorm', 'fog', 'snow', 'dust-storm'];
        const next = list[(list.indexOf(store.weather) + 1) % list.length];
        store.setWeather(next);
      }
    }

    // Sun angle & Day/Sunset/Night weights
    const sunAngle = ((hour - 6) / 24) * Math.PI * 2;
    const sunY = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle) * 0.7;
    const sunZ = -0.5;
    const sunElev = THREE.MathUtils.clamp(sunY, -0.35, 1.0);

    const dayFactor = THREE.MathUtils.smoothstep(sunElev, -0.05, 0.38);
    const nightFactor = 1 - dayFactor;
    this.currentNightFactor = nightFactor;
    const sunsetFactor = Math.max(0, 1 - Math.abs(sunElev - 0.08) / 0.22);

    const wCfg = WEATHER_CONFIGS[store.weather];
    this.smoothFogDensity = THREE.MathUtils.damp(this.smoothFogDensity, wCfg.fogDensity, 1.25, dt);
    this.smoothLightMult = THREE.MathUtils.damp(this.smoothLightMult, wCfg.lightMult, 1.4, dt);

    // Thunderstorm lightning flicker & thunder boom
    if (store.weather === 'thunderstorm') {
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.5);
      } else if (Math.random() < dt * 0.22) {
        this.lightningFlash = 1.0;
        this.sound.playThunder();
      }
    } else {
      this.lightningFlash = 0;
    }

    this.currentWindStrength =
      store.weather === 'thunderstorm'
        ? 2.65
        : store.weather === 'dust-storm'
          ? 2.35
          : store.weather === 'rain'
            ? 1.65
            : store.weather === 'snow'
              ? 1.45
              : 0.95 + Math.sin(this.elapsedSec * 0.25) * 0.16;

    if (this.openWorld) {
      const sky = this.openWorld.skyUniforms;
      sky.uSunDir.value.set(sunX, sunY, sunZ).normalize();
      sky.uZenith.value
        .copy(_skyNightZenith)
        .lerp(_skySunsetZenith, sunsetFactor * 0.85)
        .lerp(_skyDayZenith, dayFactor);
      sky.uHorizon.value
        .copy(_skyNightHorizon)
        .lerp(_skySunsetHorizon, sunsetFactor * 0.9)
        .lerp(_skyDayHorizon, dayFactor);

      // Blend weather sky tint
      _weatherFogColor.set(wCfg.skyTint);
      sky.uZenith.value.lerp(_weatherFogColor, store.weather === 'sunny' ? 0 : 0.48);
      sky.uHorizon.value.lerp(_weatherFogColor, store.weather === 'sunny' ? 0 : 0.65);
      sky.uStarAlpha.value = store.weather === 'sunny' || store.weather === 'cloudy' ? nightFactor : 0;

      (this.scene.background as THREE.Color).copy(sky.uHorizon.value);
      (this.scene.fog as THREE.FogExp2).color.copy(sky.uHorizon.value);
      (this.scene.fog as THREE.FogExp2).density = this.smoothFogDensity;

      const sim = store.getWorldSimulation();
      const constructionStages: Record<string, 0 | 1 | 2 | 3> = {};
      for (const proj of sim.constructionProjects) {
        constructionStages[proj.id] = proj.stage;
      }
      const openBusinessIds = new Set<string>();
      for (const [bid, bState] of Object.entries(sim.businesses)) {
        if (bState.isOpenNow) openBusinessIds.add(bid);
      }

      const perfProfile = this.perfManager?.getProfile();
      this.openWorld.updateVisuals(
        this.elapsedSec,
        nightFactor,
        store.save.collectedTokenIds,
        anchorX,
        anchorZ,
        {
          windStrength: this.currentWindStrength,
          season: sim.season,
          constructionStages,
          openBusinessIds,
          pedestrianDetailRadius: perfProfile?.pedestrianDetailRadius,
          pedestrianUpdateStride: perfProfile?.pedestrianUpdateStride,
        },
      );
    }

    // Lighting intensities
    const lightBase = THREE.MathUtils.lerp(0.28, 2.2, dayFactor) * this.smoothLightMult + this.lightningFlash * 2.4;
    this.sunLight.intensity = lightBase;
    this.sunLight.color.set('#FFF3D6').lerp(_skySunsetHorizon, sunsetFactor * 0.65);
    this.sunLight.position.set(
      anchorX + sunX * 140,
      anchorY + Math.max(25, Math.abs(sunY) * 140),
      anchorZ + sunZ * 140,
    );
    this.sunLight.target.position.set(anchorX, anchorY, anchorZ);
    this.sunLight.target.updateMatrixWorld();

    this.hemiLight.intensity = THREE.MathUtils.lerp(0.38, 0.78, dayFactor) * (0.65 + 0.35 * this.smoothLightMult);

    this.weatherParticles.update(wCfg.particleType, anchorX, anchorY, anchorZ, dt);
  }

  private getVehicleCollisionRadius(bodyStyle?: string): number {
    switch (bodyStyle) {
      case 'motorcycle':
        return 1.15;
      case 'bus':
        return 3.55;
      case 'truck':
        return 2.45;
      case 'ambulance':
      case 'firetruck':
        return 2.55;
      case 'suv':
        return 2.2;
      default:
        return 1.95;
    }
  }

  private resolveVehiclePairCollision(
    aPos: THREE.Vector3,
    aVel: { vx: number; vz: number },
    aRad: number,
    bPos: THREE.Vector3,
    bVel: { vx: number; vz: number } | null,
    bRad: number,
    bShare = 0.5,
  ): { hit: boolean; impactSpeed: number; nx: number; nz: number } {
    const dx = bPos.x - aPos.x;
    const dz = bPos.z - aPos.z;
    const minDist = aRad + bRad;
    const distSq = dx * dx + dz * dz;
    if (distSq >= minDist * minDist || distSq < 0.0004) {
      return { hit: false, impactSpeed: 0, nx: 0, nz: 0 };
    }
    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const nz = dz / dist;
    const overlap = minDist - dist;
    const aShare = 1 - bShare;

    aPos.x -= nx * overlap * aShare;
    aPos.z -= nz * overlap * aShare;
    bPos.x += nx * overlap * bShare;
    bPos.z += nz * overlap * bShare;

    const bvx = bVel ? bVel.vx : 0;
    const bvz = bVel ? bVel.vz : 0;
    const relVn = (aVel.vx - bvx) * nx + (aVel.vz - bvz) * nz;
    if (relVn > 0) {
      const restitution = 0.28;
      const j = (1 + restitution) * relVn;
      aVel.vx -= nx * j * aShare;
      aVel.vz -= nz * j * aShare;
      if (bVel) {
        bVel.vx += nx * j * bShare;
        bVel.vz += nz * j * bShare;
      }
    }
    return { hit: true, impactSpeed: Math.max(0, relVn), nx, nz };
  }

  private resolveWalkerAgainstVehicles(
    pos: THREE.Vector3,
    radius: number,
    excludeCarId?: string,
  ): boolean {
    let pushed = false;
    const pushOut = (vx: number, vz: number, vRad: number) => {
      const dx = pos.x - vx;
      const dz = pos.z - vz;
      const minD = radius + vRad;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const nz = dz / d;
        pos.x = vx + nx * minD;
        pos.z = vz + nz * minD;
        pushed = true;
      }
    };

    const ps = this.freeroamPlayer?.state;
    if (ps && ps.id !== excludeCarId) {
      pushOut(ps.position.x, ps.position.z, this.getVehicleCollisionRadius(this.freeroamPlayer.spec?.bodyStyle) * 0.78);
    }
    for (let i = 0; i < this.parkedStreetCars.length; i++) {
      const p = this.parkedStreetCars[i];
      if (!p.active || p.id === excludeCarId) continue;
      pushOut(p.pos.x, p.pos.z, this.getVehicleCollisionRadius(p.spec.bodyStyle) * 0.78);
    }
    for (let i = 0; i < this.freeroamTraffic.length; i++) {
      const t = this.freeroamTraffic[i];
      if (t.state.id === excludeCarId) continue;
      pushOut(t.state.position.x, t.state.position.z, this.getVehicleCollisionRadius(t.spec?.bodyStyle) * 0.78);
    }
    for (let i = 0; i < this.policeUnits.length; i++) {
      const u = this.policeUnits[i];
      if (!u.active || u.id === excludeCarId) continue;
      pushOut(u.pos.x, u.pos.z, 1.65);
    }
    return pushed;
  }

  private triggerCrowdWitnessReaction(x: number, z: number, kind: 'fight' | 'crash') {
    if (!this.openWorld) return;
    const pedRadius = kind === 'fight' ? 18 : 22;
    const peds = this.openWorld.pedestrians;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (p.state === 'knocked' || p.state === 'fighting' || p.state === 'fleeing') continue;
      const dist = Math.hypot(p.x - x, p.z - z);
      if (dist > pedRadius) continue;

      if (p.partnerId) {
        const partner = peds.find((o) => o.id === p.partnerId);
        if (partner && partner.partnerId === p.id) {
          partner.partnerId = null;
          partner.chatTimer = 0;
        }
        p.partnerId = null;
      }
      if (p.shopkeeperIdx !== null && p.shopkeeperIdx !== undefined) {
        const sk = this.openWorld.shopkeepers[p.shopkeeperIdx];
        if (sk && sk.talkingToPedId === p.id) sk.talkingToPedId = null;
        p.shopkeeperIdx = null;
      }

      if (dist < 4.5 && kind === 'crash' && p.personality !== 'brawler') {
        p.state = 'fleeing';
      } else {
        p.state = 'witnessing';
        p.witnessTimer = kind === 'fight' ? 4.8 : 4.0;
        p.witnessKind = kind === 'fight' && p.personality === 'brawler' ? 'cheer' : 'startle';
        p.witnessX = x;
        p.witnessZ = z;
      }
    }

    for (let i = 0; i < this.openWorld.shopkeepers.length; i++) {
      const sk = this.openWorld.shopkeepers[i];
      if (Math.hypot(sk.worldX - x, sk.worldZ - z) < 16) {
        sk.startleTimer = 4.2;
        sk.lookTargetX = x;
        sk.lookTargetZ = z;
        sk.talkingToPedId = null;
      }
    }
  }

  private resolveWorldColliders(
    pos: THREE.Vector3,
    radius: number,
    vel?: { vx: number; vz: number },
    options?: {
      ignoreKinds?: Array<NonNullable<WorldCollider['kind']>>;
      ignoreBenchId?: string | null;
    },
  ): boolean {
    if (!this.openWorld) return false;
    const ignoreKinds = options?.ignoreKinds;
    const sitBench =
      options?.ignoreBenchId
        ? this.openWorld.benches.find((b) => b.id === options.ignoreBenchId) || null
        : null;
    let collided = false;

    for (let i = 0; i < this.openWorld.colliders.length; i++) {
      const c = this.openWorld.colliders[i];
      if (ignoreKinds && c.kind && ignoreKinds.includes(c.kind)) continue;
      if (sitBench && c.kind === 'bench' && Math.hypot(c.x - sitBench.x, c.z - sitBench.z) < 0.8) {
        continue;
      }

      const dx = pos.x - c.x;
      const dz = pos.z - c.z;

      // Cylindrical/circular collider (poles, trunks, bins, boulders)
      if (typeof c.radius === 'number' && c.radius > 0) {
        const minDist = c.radius + radius;
        const distSq = dx * dx + dz * dz;
        if (distSq >= minDist * minDist) continue;
        collided = true;
        const dist = distSq > 0.0001 ? Math.sqrt(distSq) : 0.01;
        const nx = distSq > 0.0001 ? dx / dist : 1;
        const nz = distSq > 0.0001 ? dz / dist : 0;
        const pen = minDist - dist;
        pos.x += nx * pen;
        pos.z += nz * pen;
        if (vel) {
          const vn = vel.vx * nx + vel.vz * nz;
          if (vn < 0) {
            vel.vx -= 1.24 * vn * nx;
            vel.vz -= 1.24 * vn * nz;
          }
          vel.vx *= 0.92;
          vel.vz *= 0.92;
        }
        continue;
      }

      const maxReach = c.halfW + c.halfD + radius;
      if (Math.abs(dx) > maxReach || Math.abs(dz) > maxReach) continue;

      // Three.js rotation.y = yaw:
      //   world = (lx*cos + lz*sin, -lx*sin + lz*cos)
      //   local = (dx*cos - dz*sin,  dx*sin + dz*cos)
      const cosY = Math.cos(c.yaw);
      const sinY = Math.sin(c.yaw);
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;

      const ex = c.halfW + radius;
      const ez = c.halfD + radius;
      if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
        collided = true;
        const penX = ex - Math.abs(lx);
        const penZ = ez - Math.abs(lz);
        let pushLx = 0;
        let pushLz = 0;
        let nLx = 0;
        let nLz = 0;
        if (penX < penZ) {
          nLx = lx >= 0 ? 1 : -1;
          pushLx = nLx * penX;
        } else {
          nLz = lz >= 0 ? 1 : -1;
          pushLz = nLz * penZ;
        }
        pos.x += pushLx * cosY + pushLz * sinY;
        pos.z += -pushLx * sinY + pushLz * cosY;
        if (vel) {
          const nx = nLx * cosY + nLz * sinY;
          const nz = -nLx * sinY + nLz * cosY;
          const vn = vel.vx * nx + vel.vz * nz;
          if (vn < 0) {
            vel.vx -= 1.22 * vn * nx;
            vel.vz -= 1.22 * vn * nz;
          }
          vel.vx *= 0.93;
          vel.vz *= 0.93;
        }
      }
    }
    return collided;
  }

  private clampCameraAgainstWorld(
    camPos: THREE.Vector3,
    targetX?: number,
    targetY?: number,
    targetZ?: number,
  ) {
    if (!this.openWorld) return;
    const store = useGameStore.getState();
    if (store.playMode !== 'freeroam' || store.explorationMode === 'inside_house') return;
    const camIgnore = { ignoreKinds: ['pole', 'prop', 'bench', 'tree'] as Array<NonNullable<WorldCollider['kind']>> };

    // 4-sample sightline check from anchor -> desired camera so buildings never block the view
    if (
      typeof targetX === 'number' &&
      typeof targetY === 'number' &&
      typeof targetZ === 'number'
    ) {
      let bestScale = 1.0;
      const samples = [0.35, 0.55, 0.78, 0.96];
      for (let s = 0; s < samples.length; s++) {
        const t = samples[s];
        _camProbe.set(
          THREE.MathUtils.lerp(targetX, camPos.x, t),
          THREE.MathUtils.lerp(targetY, camPos.y, t),
          THREE.MathUtils.lerp(targetZ, camPos.z, t),
        );
        if (this.resolveWorldColliders(_camProbe, 0.52, undefined, camIgnore)) {
          bestScale = Math.max(0.28, t - 0.14);
          break;
        }
      }
      if (bestScale < 1.0) {
        camPos.set(
          THREE.MathUtils.lerp(targetX, camPos.x, bestScale),
          THREE.MathUtils.lerp(targetY, camPos.y, bestScale),
          THREE.MathUtils.lerp(targetZ, camPos.z, bestScale),
        );
      }
    }

    const gy = this.worldMap.groundHeightAt(camPos.x, camPos.z);
    if (camPos.y < gy + 0.55) {
      camPos.y = gy + 0.55;
    }
    this.resolveWorldColliders(camPos, 0.75, undefined, camIgnore);
  }

  private updateCameraForCar(state: VehicleState, mode: CameraMode, dt: number) {
    if (this.driveCamIdleTimer > 0) {
      this.driveCamIdleTimer = Math.max(0, this.driveCamIdleTimer - dt);
    } else if (Math.abs(this.driveCamYawOffset) > 0.001 || Math.abs(this.driveCamPitchOffset) > 0.001) {
      this.driveCamYawOffset = THREE.MathUtils.damp(this.driveCamYawOffset, 0, 3.2, dt);
      this.driveCamPitchOffset = THREE.MathUtils.damp(this.driveCamPitchOffset, 0, 3.2, dt);
    }

    const lookHeading = mode === 'chase' ? state.heading + this.driveCamYawOffset : state.heading;
    const fwdX = -Math.sin(lookHeading);
    const fwdZ = -Math.cos(lookHeading);
    const rightX = Math.cos(lookHeading);
    const rightZ = -Math.sin(lookHeading);
    const aspect = this.camera.aspect || 1;
    const portraitFactor = Math.max(0, 0.95 - aspect);
    const portraitFovBoost = portraitFactor * 22;
    const portraitDistBoost = portraitFactor * 2.1;

    if (mode === 'chase') {
      const speedNorm = THREE.MathUtils.clamp(state.speedKmh / 240, 0, 1);
      const trailDist = 6.2 + portraitDistBoost + speedNorm * 0.75 + (state.isNitroActive ? 0.5 : 0);
      const height = 2.35 + portraitFactor * 0.55 + speedNorm * 0.15 + this.driveCamPitchOffset * 2.4;
      const driftSwing = state.yawRate * -0.45;

      _camTargetPos.set(
        state.position.x - fwdX * trailDist + rightX * driftSwing,
        Math.max(state.position.y + 0.85, state.position.y + height),
        state.position.z - fwdZ * trailDist + rightZ * driftSwing,
      );
      this.clampCameraAgainstWorld(
        _camTargetPos,
        state.position.x,
        state.position.y + 1.25,
        state.position.z,
      );
      _camLookAtPos.set(
        state.position.x + fwdX * 7.5,
        state.position.y + 1.05 - this.driveCamPitchOffset * 1.1,
        state.position.z + fwdZ * 7.5,
      );

      if (!this.camInitialized) {
        _camSmoothPos.copy(_camTargetPos);
        _camSmoothLook.copy(_camLookAtPos);
        this.camInitialized = true;
      } else {
        _camSmoothPos.x = THREE.MathUtils.damp(_camSmoothPos.x, _camTargetPos.x, 12, dt);
        _camSmoothPos.y = THREE.MathUtils.damp(_camSmoothPos.y, _camTargetPos.y, 10, dt);
        _camSmoothPos.z = THREE.MathUtils.damp(_camSmoothPos.z, _camTargetPos.z, 12, dt);

        _camSmoothLook.x = THREE.MathUtils.damp(_camSmoothLook.x, _camLookAtPos.x, 16, dt);
        _camSmoothLook.y = THREE.MathUtils.damp(_camSmoothLook.y, _camLookAtPos.y, 14, dt);
        _camSmoothLook.z = THREE.MathUtils.damp(_camSmoothLook.z, _camLookAtPos.z, 16, dt);
      }

      this.camera.position.copy(_camSmoothPos);
      this.camera.lookAt(_camSmoothLook);
      const targetFov = 62 + portraitFovBoost + speedNorm * 12 + (state.isNitroActive ? 6 : 0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    } else if (mode === 'cinematic') {
      const speedNorm = THREE.MathUtils.clamp(state.speedKmh / 240, 0, 1);
      const orbitSway = Math.sin(this.elapsedSec * 0.48) * 3.4;
      const distBack = 5.4 + portraitDistBoost + Math.cos(this.elapsedSec * 0.35) * 1.4;
      _camTargetPos.set(
        state.position.x - fwdX * distBack + rightX * orbitSway,
        state.position.y + 1.45 + Math.sin(this.elapsedSec * 0.32) * 0.45,
        state.position.z - fwdZ * distBack + rightZ * orbitSway,
      );
      this.clampCameraAgainstWorld(
        _camTargetPos,
        state.position.x,
        state.position.y + 1.1,
        state.position.z,
      );
      _camLookAtPos.set(
        state.position.x + fwdX * 3.2,
        state.position.y + 0.85,
        state.position.z + fwdZ * 3.2,
      );
      if (!this.camInitialized) {
        _camSmoothPos.copy(_camTargetPos);
        _camSmoothLook.copy(_camLookAtPos);
        this.camInitialized = true;
      } else {
        _camSmoothPos.x = THREE.MathUtils.damp(_camSmoothPos.x, _camTargetPos.x, 4.8, dt);
        _camSmoothPos.y = THREE.MathUtils.damp(_camSmoothPos.y, _camTargetPos.y, 4.8, dt);
        _camSmoothPos.z = THREE.MathUtils.damp(_camSmoothPos.z, _camTargetPos.z, 4.8, dt);
        _camSmoothLook.x = THREE.MathUtils.damp(_camSmoothLook.x, _camLookAtPos.x, 8, dt);
        _camSmoothLook.y = THREE.MathUtils.damp(_camSmoothLook.y, _camLookAtPos.y, 8, dt);
        _camSmoothLook.z = THREE.MathUtils.damp(_camSmoothLook.z, _camLookAtPos.z, 8, dt);
      }
      this.camera.position.copy(_camSmoothPos);
      this.camera.lookAt(_camSmoothLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 48 + portraitFovBoost + speedNorm * 8, 5, dt);
      this.camera.updateProjectionMatrix();
    } else if (mode === 'bonnet') {
      this.camInitialized = false;
      this.camera.position.set(
        state.position.x + fwdX * 0.72,
        state.position.y + 1.08 + state.suspensionOffset,
        state.position.z + fwdZ * 0.72,
      );
      _camLookAtPos.set(
        state.position.x + fwdX * 18,
        state.position.y + 0.95 + state.pitchRad * 10,
        state.position.z + fwdZ * 18,
      );
      this.camera.lookAt(_camLookAtPos);
      const targetFov = 66 + portraitFovBoost * 0.7 + THREE.MathUtils.clamp(state.speedKmh / 240, 0, 1) * 10;
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 8, dt);
      this.camera.updateProjectionMatrix();
    } else {
      this.camInitialized = false;
      this.camera.position.set(
        state.position.x - rightX * 0.36 - fwdX * 0.04,
        state.position.y + 1.07 + state.suspensionOffset,
        state.position.z - rightZ * 0.36 - fwdZ * 0.04,
      );
      _camLookAtPos.set(
        state.position.x - rightX * 0.34 + fwdX * 16,
        state.position.y + 0.98 + state.pitchRad * 8,
        state.position.z - rightZ * 0.34 + fwdZ * 16,
      );
      this.camera.lookAt(_camLookAtPos);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 64 + portraitFovBoost * 0.65, 8, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private updateCameraWalking(
    pos: THREE.Vector3,
    heading: number,
    dist: number,
    height: number,
    dt: number,
    inPersonFirst = false,
  ) {
    const fwdX = -Math.sin(heading);
    const fwdZ = -Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);
    const aspect = this.camera.aspect || 1;
    const portraitFactor = Math.max(0, 0.95 - aspect);
    const portraitFovBoost = portraitFactor * 18;

    if (inPersonFirst) {
      this.camInitialized = false;
      const eyeY = pos.y + (this.walkerCrouching ? 1.12 : 1.66);
      const lookPitchOffset = Math.sin(this.walkerPitch) * 4.5;
      this.camera.position.set(pos.x, eyeY, pos.z);
      _camLookAtPos.set(pos.x + fwdX * 8, eyeY - lookPitchOffset, pos.z + fwdZ * 8);
      this.camera.lookAt(_camLookAtPos);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 68 + portraitFovBoost * 0.65, 10, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    const pitchOffset = Math.sin(this.walkerPitch) * 1.6;
    const effectiveDist = dist + portraitFactor * 1.5;
    _camTargetPos.set(
      pos.x - fwdX * effectiveDist + rightX * 0.55,
      Math.max(pos.y + 0.65, pos.y + height + pitchOffset),
      pos.z - fwdZ * effectiveDist + rightZ * 0.55,
    );
    this.clampCameraAgainstWorld(_camTargetPos, pos.x, pos.y + 1.38, pos.z);
    _camLookAtPos.set(
      pos.x + fwdX * 3.8 + rightX * 0.25,
      pos.y + (this.walkerCrouching ? 0.95 : 1.38) - pitchOffset * 0.4,
      pos.z + fwdZ * 3.8 + rightZ * 0.25,
    );

    if (!this.camInitialized) {
      _camSmoothPos.copy(_camTargetPos);
      _camSmoothLook.copy(_camLookAtPos);
      this.camInitialized = true;
    } else {
      _camSmoothPos.x = THREE.MathUtils.damp(_camSmoothPos.x, _camTargetPos.x, 10, dt);
      _camSmoothPos.y = THREE.MathUtils.damp(_camSmoothPos.y, _camTargetPos.y, 10, dt);
      _camSmoothPos.z = THREE.MathUtils.damp(_camSmoothPos.z, _camTargetPos.z, 10, dt);
      _camSmoothLook.x = THREE.MathUtils.damp(_camSmoothLook.x, _camLookAtPos.x, 14, dt);
      _camSmoothLook.y = THREE.MathUtils.damp(_camSmoothLook.y, _camLookAtPos.y, 14, dt);
      _camSmoothLook.z = THREE.MathUtils.damp(_camSmoothLook.z, _camLookAtPos.z, 14, dt);
    }

    this.camera.position.copy(_camSmoothPos);
    this.camera.lookAt(_camSmoothLook);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 58 + portraitFovBoost, 8, dt);
    this.camera.updateProjectionMatrix();
  }

  private pushTelemetrySnapshot(player: RacerEntity, activeCar: EffectiveCarSpec) {
    const store = useGameStore.getState();
    const isTimeTrial = store.playMode === 'race' && store.raceMode === 'time_trial';
    const activeList = isTimeTrial ? [player] : this.racers;

    const sorted = [...activeList].sort((a, b) => {
      if (a.state.raceFinished && b.state.raceFinished) {
        return (a.state.finishTimeMs ?? 0) - (b.state.finishTimeMs ?? 0);
      }
      if (a.state.raceFinished) return -1;
      if (b.state.raceFinished) return 1;
      return this.computeTotalProgress(b) - this.computeTotalProgress(a);
    });

    const standings: StandingEntry[] = sorted.map((r, index) => ({
      id: r.state.id,
      name: r.name,
      carName: r.carName,
      number: r.number,
      color: r.color,
      isPlayer: r.state.isPlayer,
      position: index + 1,
      lap: r.state.lap,
      totalProgress: this.computeTotalProgress(r),
      bestLapMs: r.state.bestLapMs,
      finishTimeMs: r.state.finishTimeMs,
      speedKmh: Math.round(r.state.speedKmh),
    }));

    const playerPos = standings.find((st) => st.isPlayer)?.position ?? 1;
    const mapDots: RacerMapDot[] = activeList.map((r) => ({
      id: r.state.id,
      x: r.state.position.x,
      z: r.state.position.z,
      heading: r.state.heading,
      isPlayer: r.state.isPlayer,
      color: r.color,
    }));

    const ps = player.state;
    const currentLapMs = player.hasCrossedStartLine
      ? Math.max(0, this.raceClockMs - ps.currentLapStartMs)
      : 0;
    const refSample = this.bestLapSamples[ps.projection.sampleIndex];
    const lapDeltaMs =
      player.hasCrossedStartLine &&
      ps.lap > 1 &&
      typeof refSample === 'number' &&
      refSample > 200
        ? Math.round(currentLapMs - refSample)
        : null;

    const telemetry: RaceTelemetry = {
      speedKmh: Math.round(ps.speedKmh),
      rpm: Math.round(ps.rpm),
      maxRpm: 8500,
      gear: ps.gear,
      nitro: Math.round(ps.nitro),
      maxNitro: activeCar.nitroCapacity,
      isNitroActive: ps.isNitroActive,
      isDrifting: ps.isDrifting,
      surface: ps.surface,
      position: playerPos,
      totalRacers: activeList.length,
      lap: ps.lap,
      totalLaps: store.totalLaps,
      raceTimeMs: this.raceClockMs,
      currentLapMs,
      bestLapMs: ps.bestLapMs,
      lastLapMs: ps.lastLapMs,
      wrongWay: ps.wrongWay,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer - 0.5)),
      topSpeedReachedKmh: Math.round(ps.topSpeedReachedKmh),
      driftDistanceM: Math.round(ps.driftDistanceM),
      isSlipstreaming: this.playerSlipstreaming,
      lapDeltaMs,
      engineTemp: Math.round(ps.engineTemp),
      overheated: ps.engineTemp > 116,
      mapDots,
      standings,
    };

    store.updateTelemetry(telemetry);
  }

  private pushMultiplayerTelemetrySnapshot(player: RacerEntity, activeCar: EffectiveCarSpec) {
    const store = useGameStore.getState();
    const room = store.mpRoom;
    const ps = player.state;
    const myId = store.mpClientId;
    const myProgress = this.computeTotalProgress(player);

    const combined = (room?.players || []).map((rp) => {
      const isMe = rp.clientId === myId;
      const snap = multiplayerClient.getRemoteSnapshot(rp.clientId);
      const rc = this.remoteCars.get(rp.clientId);
      return {
        id: rp.clientId,
        name: rp.displayName,
        carName: rp.carName,
        number: String(rp.slotIndex + 1).padStart(2, '0'),
        color: rp.primaryColor,
        isPlayer: isMe,
        lap: isMe ? ps.lap : snap?.lap ?? rp.lap,
        totalProgress: isMe ? myProgress : snap?.totalProgress ?? rp.totalProgress,
        bestLapMs: isMe ? ps.bestLapMs : snap?.bestLapMs ?? rp.bestLapMs,
        raceFinished: isMe ? ps.raceFinished : snap?.raceFinished ?? rp.raceFinished,
        finishTimeMs: isMe ? ps.finishTimeMs : snap?.finishTimeMs ?? rp.finishTimeMs,
        speedKmh: isMe ? Math.round(ps.speedKmh) : snap?.speedKmh ?? rp.speedKmh,
        x: isMe ? ps.position.x : rc?.pos.x ?? rp.x,
        z: isMe ? ps.position.z : rc?.pos.z ?? rp.z,
        heading: isMe ? ps.heading : rc?.heading ?? rp.heading,
      };
    });

    combined.sort((a, b) => {
      if (a.raceFinished && b.raceFinished) return (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0);
      if (a.raceFinished) return -1;
      if (b.raceFinished) return 1;
      return b.totalProgress - a.totalProgress;
    });

    const standings: StandingEntry[] = combined.map((c, idx) => ({
      id: c.id,
      name: c.name,
      carName: c.carName,
      number: c.number,
      color: c.color,
      isPlayer: c.isPlayer,
      position: idx + 1,
      lap: c.lap,
      totalProgress: c.totalProgress,
      bestLapMs: c.bestLapMs,
      finishTimeMs: c.finishTimeMs,
      speedKmh: c.speedKmh,
    }));

    const mapDots: RacerMapDot[] = combined.map((c) => ({
      id: c.id,
      x: c.x,
      z: c.z,
      heading: c.heading,
      isPlayer: c.isPlayer,
      color: c.color,
    }));

    const playerPos = standings.find((st) => st.isPlayer)?.position ?? 1;

    store.updateTelemetry({
      speedKmh: Math.round(ps.speedKmh),
      rpm: Math.round(ps.rpm),
      maxRpm: 8500,
      gear: ps.gear,
      nitro: Math.round(ps.nitro),
      maxNitro: activeCar.nitroCapacity,
      isNitroActive: ps.isNitroActive,
      isDrifting: ps.isDrifting,
      surface: ps.surface,
      position: playerPos,
      totalRacers: Math.max(1, standings.length),
      lap: ps.lap,
      totalLaps: room?.totalLaps ?? store.totalLaps,
      raceTimeMs: this.raceClockMs,
      currentLapMs: player.hasCrossedStartLine
        ? Math.max(0, this.raceClockMs - ps.currentLapStartMs)
        : 0,
      bestLapMs: ps.bestLapMs,
      lastLapMs: ps.lastLapMs,
      wrongWay: ps.wrongWay,
      countdownValue: room?.countdownValue ?? 0,
      topSpeedReachedKmh: Math.round(ps.topSpeedReachedKmh),
      driftDistanceM: Math.round(ps.driftDistanceM),
      mapDots,
      standings,
    });
  }

  private tick = () => {
    if (this.disposed) return;

    if (this.pageHidden) {
      this.frameId = requestAnimationFrame(this.tick);
      return;
    }

    const now = performance.now();
    const rawDt = (now - this.lastTimeMs) / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsedSec += dt;

    if (this.perfManager && this.perfManager.recordFrame(dt)) {
      this.applyQualityToRenderer(this.currentQuality);
    }
    const perfProfile = this.perfManager?.getProfile();
    if (perfProfile && perfProfile.shadowUpdateIntervalFrames > 1 && perfProfile.shadowsEnabled) {
      this.renderer.shadowMap.needsUpdate = this.perfManager.shouldUpdateShadowMap();
    }

    const store = useGameStore.getState();
    const phase = store.phase;
    const isShowroom = phase === 'setup' && store.garageTab !== 'race_setup';
    const isFreeRoam = !isShowroom && store.playMode === 'freeroam';
    const isInsideHouse = isFreeRoam && store.explorationMode === 'inside_house';
    const isMultiplayer = !isShowroom && store.playMode === 'multiplayer';
    const isTimeTrial = !isShowroom && store.playMode === 'race' && store.raceMode === 'time_trial';
    const isCircuitRace = !isShowroom && (store.playMode === 'race' || isMultiplayer);

    // Visibility & environment-map routing between studio & outdoor worlds
    const targetEnv = isShowroom || isInsideHouse ? this.showroomEnvTex : this.outdoorEnvTex;
    if (targetEnv && this.scene.environment !== targetEnv) {
      this.scene.environment = targetEnv;
    }
    if (this.showroomGroup) this.showroomGroup.visible = isShowroom;
    if (this.trackEnv) this.trackEnv.root.visible = isCircuitRace;
    if (this.openWorld) this.openWorld.root.visible = isFreeRoam && !isInsideHouse;
    if (this.houseInterior) this.houseInterior.root.visible = isInsideHouse;
    this.particles.points.visible = !isShowroom && !isInsideHouse;
    this.weatherParticles.points.visible = !isShowroom && !isInsideHouse;

    for (const r of this.racers) {
      r.rig.root.visible =
        isCircuitRace && (r.state.isPlayer || (!isMultiplayer && !isTimeTrial));
    }
    for (const entry of this.remoteCars.values()) {
      entry.rig.root.visible = isMultiplayer;
    }
    if (this.freeroamPlayer) {
      this.freeroamPlayer.rig.root.visible = isFreeRoam && !isInsideHouse;
    }
    for (const t of this.freeroamTraffic) {
      t.rig.root.visible = isFreeRoam && !isInsideHouse;
    }
    for (const p of this.parkedStreetCars) {
      p.rig.root.visible = isFreeRoam && !isInsideHouse && p.active;
    }
    for (const u of this.policeUnits) {
      u.rig.root.visible = isFreeRoam && !isInsideHouse && u.active;
      u.officerRig.root.visible = isFreeRoam && !isInsideHouse && u.active && u.officerActive;
    }
    if (this.walkerRig) {
      const firstPersonWalk =
        isFreeRoam && store.explorationMode === 'walking' && store.walkingViewMode === 'first';
      this.walkerRig.root.visible =
        isFreeRoam && store.explorationMode !== 'driving' && !firstPersonWalk;
    }

    this.syncRacerAppearances();
    const activeCar = store.getActiveEffectiveCar();
    const playerInputs = this.gatherPlayerInputs();

    if (isShowroom) {
      this.syncPlayerCarModel();
      this.showroomRacerRig?.updateWalk(0, this.elapsedSec, Math.sin(this.elapsedSec * 0.55) * 0.14);
      const viewportW = this.container.clientWidth || window.innerWidth;
      const isCompactMobile = viewportW < 768;
      const aspect = this.camera.aspect || 1;
      const isPortrait = aspect < 0.95;
      const portraitFactor = Math.max(0, 1 - aspect);

      const bgHex = '#141923';
      (this.scene.background as THREE.Color).set(bgHex);
      (this.scene.fog as THREE.FogExp2).color.set(bgHex);
      (this.scene.fog as THREE.FogExp2).density = 0.0042;
      this.hemiLight.intensity = 0.85;
      this.sunLight.intensity = isCompactMobile ? 2.35 : 2.2;
      this.sunLight.color.set('#FFF4E0');
      this.sunLight.position.set(6, 9.5, 5.5);
      this.sunLight.target.position.set(0, 0.6, 0);
      this.sunLight.target.updateMatrixWorld();

      if (!this.isDraggingOrbit) this.orbitAngle += dt * 0.2;
      const radius = isCompactMobile ? 6.4 + portraitFactor * 4.6 : 6.2;
      const elev = Math.sin(this.orbitPitch) * 3.4 + (isCompactMobile ? 1.45 : 1.15);
      const targetLookX = isCompactMobile ? 0 : store.garagePanelOpen ? -0.65 : 0;
      const targetLookY = isCompactMobile
        ? store.garagePanelOpen
          ? isPortrait
            ? -0.68
            : 0.22
          : 0.62
        : 0.78;
      this.showroomLookX = THREE.MathUtils.damp(this.showroomLookX, targetLookX, 7, dt);
      this.showroomLookY = THREE.MathUtils.damp(this.showroomLookY, targetLookY, 7, dt);
      this.camera.position.set(Math.sin(this.orbitAngle) * radius, elev, Math.cos(this.orbitAngle) * radius);
      this.camera.lookAt(this.showroomLookX, this.showroomLookY, 0);
      const targetFov = isCompactMobile ? 48 + portraitFactor * 18 : 46;
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    } else if (isInsideHouse && this.houseInterior) {
      // House Interior Mode
      const activeHouse =
        WORLD_HOUSES.find((h) => h.id === store.activeHouseId) || WORLD_HOUSES[0];
      const placed = store.save.placedFurnitureByHouse[activeHouse.id] || [];
      const suitColors = this.getActiveSuitColors();
      this.houseInterior.updateInterior({
        house: activeHouse,
        placedFurnitureIds: placed,
        wins: store.save.stats.wins,
        podiums: store.save.stats.podiums,
        suitColor: suitColors.jacketColor,
      });

      (this.scene.background as THREE.Color).set('#0D1118');
      (this.scene.fog as THREE.FogExp2).color.set('#0D1118');
      (this.scene.fog as THREE.FogExp2).density = 0.02;
      this.sunLight.intensity = 1.65;
      this.sunLight.position.set(2, 7, 4);
      this.sunLight.target.position.set(0, 0.5, 0);
      this.sunLight.target.updateMatrixWorld();

      // Walk inside room
      let moveFwd = playerInputs.throttle - playerInputs.brake;
      this.houseWalkerHeading -= playerInputs.steer * 2.4 * dt;
      const walkSpeed = playerInputs.nitro ? 5.2 : 3.2;
      if (Math.abs(moveFwd) > 0.05) {
        this.houseWalkerPos.x += -Math.sin(this.houseWalkerHeading) * moveFwd * walkSpeed * dt;
        this.houseWalkerPos.z += -Math.cos(this.houseWalkerHeading) * moveFwd * walkSpeed * dt;
        this.houseWalkerPos.x = THREE.MathUtils.clamp(this.houseWalkerPos.x, -5.2, 5.1);
        this.houseWalkerPos.z = THREE.MathUtils.clamp(this.houseWalkerPos.z, -4.8, 5.2);
      } else {
        moveFwd = 0;
      }
      this.walkerRig.root.position.copy(this.houseWalkerPos);
      this.walkerRig.root.rotation.y = this.houseWalkerHeading;
      this.walkerRig.updateWalk(Math.abs(moveFwd) * walkSpeed, this.elapsedSec);

      if (Math.abs(moveFwd) > 0.05) {
        this.houseStepAccum += Math.abs(moveFwd) * walkSpeed * dt;
        if (this.houseStepAccum >= 1.45) {
          this.houseStepAccum = 0;
          this.sound.playFootstep('indoor', playerInputs.nitro);
        }
      }

      this.updateCameraWalking(this.houseWalkerPos, this.houseWalkerHeading, 3.6, 2.2, dt, false);
      this.sound.update({
        rpm: 950,
        throttle: 0,
        isDrifting: false,
        isOffroad: false,
        speedKmh: 0,
        isNitro: false,
        active: true,
        weather: store.weather,
        insideHouse: true,
        cityAmbience: 0.15,
      });
    } else if (isFreeRoam) {
      // Open World Free Roam Mode
      const wCfg = WEATHER_CONFIGS[store.weather];
      const baseDriveSpec: EffectiveCarSpec = this.borrowedStreetCar
        ? {
            ...this.borrowedStreetCar,
            pi: 540,
            driftNitroMult: 1.0,
            customisation: {
              primaryColor: this.borrowedStreetCar.primaryColor,
              accentColor: this.borrowedStreetCar.accentColor,
              caliperColor: this.borrowedStreetCar.caliperColor,
              rimStyle: this.borrowedStreetCar.defaultRim,
              rimColor: '#E2E8F0',
              decal: 'none',
              spoiler: this.borrowedStreetCar.defaultSpoiler,
              plateText: 'STREET',
            },
          }
        : activeCar;

      const weatherCarSpec: EffectiveCarSpec = {
        ...baseDriveSpec,
        gripFactor: baseDriveSpec.gripFactor * wCfg.gripMult,
        brakingPower: baseDriveSpec.brakingPower * (0.62 + 0.38 * wCfg.gripMult),
      };

      const targetWet =
        store.weather === 'rain' || store.weather === 'thunderstorm'
          ? 1.0
          : store.weather === 'fog'
            ? 0.32
            : 0;
      this.roadWetness = THREE.MathUtils.damp(this.roadWetness, targetWet, 0.85, dt);
      this.openWorld?.setRoadWetness(this.roadWetness);

      const canDriveCar =
        phase === 'racing' &&
        store.explorationMode === 'driving' &&
        !this.playerCarDestroyed &&
        this.wastedTimer <= 0 &&
        store.activeBusinessId === null &&
        !store.worldMapOpen;
      const playerHonking =
        canDriveCar && Boolean(playerInputs.horn || this.keys.has('KeyH'));
      const subSteps = dt > 0.018 ? 2 : 1;
      const subDt = dt / subSteps;

      this.fpsEstimate = THREE.MathUtils.damp(
        this.fpsEstimate,
        Math.min(120, 1 / Math.max(0.008, dt)),
        2.5,
        dt,
      );
      if (this.truckRestockCooldown > 0) this.truckRestockCooldown = Math.max(0, this.truckRestockCooldown - dt);
      this.simTickAccum += dt;
      if (phase === 'racing' && this.simTickAccum >= 2.5) {
        this.simTickAccum = 0;
        const sim = store.getWorldSimulation();
        computeWorldDirectorDirectives(
          sim,
          store.timeOfDay,
          store.weather,
          this.fpsEstimate,
          this.isSoftwareGl,
        );
        let restockBizId: string | null = null;
        if (this.truckRestockCooldown <= 0 && this.openWorld) {
          for (const t of this.freeroamTraffic) {
            if (t.spec?.bodyStyle !== 'truck') continue;
            for (const anchor of this.openWorld.businessAnchors.values()) {
              if (Math.hypot(t.state.position.x - anchor.x, t.state.position.z - anchor.z) < 22) {
                restockBizId = anchor.id;
                this.truckRestockCooldown = 14;
                break;
              }
            }
            if (restockBizId) break;
          }
        }
        store.tickWorldSimulation(0.18, store.weather, restockBizId);
      }

      const trafficObstacles: TrafficObstaclePoint[] = [];
      for (let i = 0; i < this.parkedStreetCars.length; i++) {
        const pc = this.parkedStreetCars[i];
        if (!pc.active) continue;
        trafficObstacles.push({
          x: pc.pos.x,
          z: pc.pos.z,
          radius: this.getVehicleCollisionRadius(pc.spec.bodyStyle),
        });
      }
      for (let i = 0; i < this.policeUnits.length; i++) {
        const pu = this.policeUnits[i];
        if (!pu.active || pu.destroyed) continue;
        trafficObstacles.push({ x: pu.pos.x, z: pu.pos.z, radius: 1.95 });
      }
      if (this.openWorld) {
        const peds = this.openWorld.pedestrians;
        for (let i = 0; i < peds.length; i++) {
          const pd = peds[i];
          if (pd.state === 'knocked' || pd.state === 'sitting') continue;
          trafficObstacles.push({ x: pd.x, z: pd.z, radius: 0.45, isPedestrian: true });
        }
      }

      for (let step = 0; step < subSteps; step++) {
        const allStates = [this.freeroamPlayer.state, ...this.freeroamTraffic.map((t) => t.state)];
        stepVehiclePreRapier(
          this.freeroamPlayer.state,
          canDriveCar
            ? playerInputs
            : { throttle: 0, brake: 0.4, steer: 0, handbrake: true, nitro: false },
          weatherCarSpec,
          store.transmission,
          this.worldMap as unknown as TrackSpline,
          subDt,
          canDriveCar,
          store.steeringSensitivity,
        );

        this.freeroamTraffic.forEach((t, tIdx) => {
          const isWrecked = this.trafficCarDestroyed[tIdx];
          const spec = t.spec || FREE_ROAM_TRAFFIC_FLEET[0];
          let busStopping = false;
          if (!isWrecked && spec.bodyStyle === 'bus') {
            if ((this.busStopCooldownTimers[tIdx] ?? 0) > 0) {
              this.busStopCooldownTimers[tIdx] = Math.max(0, this.busStopCooldownTimers[tIdx] - subDt);
            }
            if ((this.busStopWaitTimers[tIdx] ?? 0) > 0) {
              this.busStopWaitTimers[tIdx] = Math.max(0, this.busStopWaitTimers[tIdx] - subDt);
              busStopping = true;
            } else if ((this.busStopCooldownTimers[tIdx] ?? 0) <= 0) {
              for (const bStop of VALLEY_TRANSIT_STOPS) {
                const dStop = Math.hypot(t.state.position.x - bStop.x, t.state.position.z - bStop.z);
                if (dStop < 15.5) {
                  this.busStopWaitTimers[tIdx] = 3.2;
                  this.busStopCooldownTimers[tIdx] = 16.0;
                  busStopping = true;
                  break;
                }
              }
            }
          }

          const aiIn =
            isWrecked || busStopping
              ? { throttle: 0, brake: 1, steer: 0, handbrake: true, nitro: false }
              : computeFreeRoamTrafficInputs(
                  t.state,
                  this.trafficLaneOffsets[tIdx] ?? 3.2,
                  allStates,
                  this.worldMap as unknown as TrackSpline,
                  this.openWorld?.trafficSignals || [],
                  spec.topSpeedKmh,
                  this.freeroamPlayer.state,
                  playerHonking,
                  this.trafficDriverStyles[tIdx] || 'normal',
                  trafficObstacles,
                  this.getVehicleCollisionRadius(spec.bodyStyle),
                );
          stepVehiclePreRapier(
            t.state,
            aiIn,
            {
              ...spec,
              gripFactor: spec.gripFactor * wCfg.gripMult,
              brakingPower: spec.brakingPower * (0.65 + 0.35 * wCfg.gripMult),
            },
            'auto',
            this.worldMap as unknown as TrackSpline,
            subDt,
            phase === 'racing' && !isWrecked,
            1.0,
          );
        });

        this.freeroamRapierWorld.timestep = subDt;
        this.freeroamRapierWorld.step();
      }

      // Clamp player car on all 4 world edges & resolve solid world colliders
      const ps = this.freeroamPlayer.state;
      const psRad = this.getVehicleCollisionRadius(this.freeroamPlayer.spec?.bodyStyle);
      const clampedX = THREE.MathUtils.clamp(ps.position.x, -485, 580);
      const clampedZ = THREE.MathUtils.clamp(ps.position.z, -580, 580);
      if (clampedX !== ps.position.x || clampedZ !== ps.position.z) {
        ps.position.x = clampedX;
        ps.position.z = clampedZ;
        ps.vx *= -0.25;
        ps.vz *= -0.25;
        ps.rigidBody.setTranslation({ x: ps.position.x, y: ps.position.y + 0.55, z: ps.position.z }, true);
      }
      if (this.resolveWorldColliders(ps.position, psRad * 0.85, ps)) {
        ps.rigidBody.setTranslation({ x: ps.position.x, y: ps.position.y + 0.55, z: ps.position.z }, true);
        if (ps.speedKmh > 36) {
          this.damagePlayerCar(Math.min(18, (ps.speedKmh - 28) * 0.14));
          this.sound.playCollision(Math.min(1, ps.speedKmh / 140));
          this.triggerCrowdWitnessReaction(ps.position.x, ps.position.z, 'crash');
        }
      }

      // Traffic cars vs world bounds & solid colliders
      for (let i = 0; i < this.freeroamTraffic.length; i++) {
        const ts = this.freeroamTraffic[i].state;
        const tRad = this.getVehicleCollisionRadius(this.freeroamTraffic[i].spec?.bodyStyle);
        ts.position.x = THREE.MathUtils.clamp(ts.position.x, -485, 580);
        ts.position.z = THREE.MathUtils.clamp(ts.position.z, -580, 580);
        if (this.resolveWorldColliders(ts.position, tRad * 0.85, ts)) {
          ts.rigidBody.setTranslation({ x: ts.position.x, y: ts.position.y + 0.55, z: ts.position.z }, true);
        }
      }

      // Traffic-vs-Traffic solid separation
      for (let i = 0; i < this.freeroamTraffic.length; i++) {
        const a = this.freeroamTraffic[i];
        const aRad = this.getVehicleCollisionRadius(a.spec?.bodyStyle);
        for (let j = i + 1; j < this.freeroamTraffic.length; j++) {
          const b = this.freeroamTraffic[j];
          const bRad = this.getVehicleCollisionRadius(b.spec?.bodyStyle);
          const col = this.resolveVehiclePairCollision(a.state.position, a.state, aRad * 0.9, b.state.position, b.state, bRad * 0.9, 0.5);
          if (col.hit) {
            a.state.rigidBody.setTranslation({ x: a.state.position.x, y: a.state.position.y + 0.55, z: a.state.position.z }, true);
            b.state.rigidBody.setTranslation({ x: b.state.position.x, y: b.state.position.y + 0.55, z: b.state.position.z }, true);
          }
        }
      }

      // Wall / collision impulse damage for Player Car
      if (phase === 'racing' && !this.playerCarDestroyed && ps.lastCollisionImpulse > 0.45) {
        const dmg = Math.min(28, ps.lastCollisionImpulse * 4.2);
        this.damagePlayerCar(dmg);
        ps.lastCollisionImpulse = 0;
      }

      // Player Car vs Traffic Cars & Parked Street Cars impacts
      if (phase === 'racing') {
        this.freeroamTraffic.forEach((t, idx) => {
          if (this.trafficCarDestroyed[idx]) {
            this.trafficRespawnTimers[idx] -= dt;
            this.emitCarSmokeOrFire(t.state.position.x, t.state.position.y, t.state.position.z, 0, true);
            if (this.trafficRespawnTimers[idx] <= 0) {
              const sNext = this.worldMap.getSampleAtDistance(ps.projection.distanceAlongTrack + 320 + idx * 80);
              const rPos = sNext.position.clone().addScaledVector(sNext.right, idx % 2 === 0 ? 3.2 : -3.4);
              t.state.position.copy(rPos);
              t.state.heading = Math.atan2(-sNext.tangent.x, -sNext.tangent.z);
              t.state.rigidBody.setTranslation({ x: rPos.x, y: rPos.y + 0.55, z: rPos.z }, true);
              this.trafficCarHps[idx] = 100;
              this.trafficCarDestroyed[idx] = false;
              t.rig.setDamageLevel?.(1, false);
            }
            return;
          }

          if (this.trafficCarHps[idx] < 54) {
            this.emitCarSmokeOrFire(
              t.state.position.x,
              t.state.position.y,
              t.state.position.z,
              this.trafficCarHps[idx],
              false,
            );
          }

          const tRad = this.getVehicleCollisionRadius(t.spec?.bodyStyle);
          const col = this.resolveVehiclePairCollision(
            ps.position,
            ps,
            psRad * 0.9,
            t.state.position,
            t.state,
            tRad * 0.9,
            0.5,
          );
          if (col.hit) {
            const impactPower = Math.max(18, col.impactSpeed * 3.6);
            this.resolveWorldColliders(t.state.position, tRad * 0.85, t.state);
            ps.rigidBody.setTranslation({ x: ps.position.x, y: ps.position.y + 0.55, z: ps.position.z }, true);
            t.state.rigidBody.setTranslation(
              { x: t.state.position.x, y: t.state.position.y + 0.55, z: t.state.position.z },
              true,
            );

            this.damageTrafficCar(idx, Math.min(62, impactPower * 0.42));
            this.damagePlayerCar(Math.min(34, impactPower * 0.22));
            this.sound.playPunchImpact(true);
            this.triggerCrowdWitnessReaction(t.state.position.x, t.state.position.z, 'crash');
            this.addWantedPoints(8);
          }

          // Traffic vs Parked Street Cars
          for (const pc of this.parkedStreetCars) {
            if (!pc.active) continue;
            const pcRad = this.getVehicleCollisionRadius(pc.spec.bodyStyle);
            const tc = this.resolveVehiclePairCollision(t.state.position, t.state, tRad * 0.88, pc.pos, null, pcRad * 0.88, 0.25);
            if (tc.hit) {
              this.resolveWorldColliders(pc.pos, pcRad * 0.85);
              pc.rig.root.position.copy(pc.pos);
              t.state.rigidBody.setTranslation({ x: t.state.position.x, y: t.state.position.y + 0.55, z: t.state.position.z }, true);
              if (tc.impactSpeed > 4.5 && !pc.destroyed) {
                this.damageParkedCar(pc, Math.min(40, tc.impactSpeed * 3.2));
              }
            }
          }
        });

        for (const p of this.parkedStreetCars) {
          if (!p.active) continue;
          if (p.destroyed) {
            p.respawnTimer -= dt;
            this.emitCarSmokeOrFire(p.pos.x, p.pos.y, p.pos.z, 0, true);
            if (p.respawnTimer <= 0) {
              p.destroyed = false;
              p.hp = 100;
              p.rig.setDamageLevel?.(1, false);
            }
            continue;
          }
          if (p.hp < 54) {
            this.emitCarSmokeOrFire(p.pos.x, p.pos.y, p.pos.z, p.hp, false);
          }

          const pRad = this.getVehicleCollisionRadius(p.spec.bodyStyle);
          const col = this.resolveVehiclePairCollision(ps.position, ps, psRad * 0.9, p.pos, null, pRad * 0.9, 0.35);
          if (col.hit) {
            this.resolveWorldColliders(p.pos, pRad * 0.85);
            ps.rigidBody.setTranslation({ x: ps.position.x, y: ps.position.y + 0.55, z: ps.position.z }, true);
            p.rig.root.position.copy(p.pos);
            if (col.impactSpeed > 3.0 || ps.speedKmh > 12) {
              const hitKmh = Math.max(ps.speedKmh, col.impactSpeed * 3.6);
              this.damageParkedCar(p, Math.min(68, hitKmh * 0.48));
              this.damagePlayerCar(Math.min(28, hitKmh * 0.2));
              this.sound.playPunchImpact(true);
              this.triggerCrowdWitnessReaction(p.pos.x, p.pos.z, 'crash');
              this.addWantedPoints(8);
            }
          }
        }
      }

      if (this.playerCarDestroyed || this.playerCarHp < 54) {
        this.emitCarSmokeOrFire(
          ps.position.x,
          ps.position.y,
          ps.position.z,
          this.playerCarHp,
          this.playerCarDestroyed,
        );
      } else if (ps.engineTemp > 114 && Math.random() < 0.45) {
        // Radiator overheat steam puff from hood
        const fwdX = -Math.sin(ps.heading);
        const fwdZ = -Math.cos(ps.heading);
        this.particles.emit(
          ps.position.x + fwdX * 1.45 + (Math.random() - 0.5) * 0.4,
          ps.position.y + 0.85,
          ps.position.z + fwdZ * 1.45 + (Math.random() - 0.5) * 0.4,
          (Math.random() - 0.5) * 0.8,
          1.4 + Math.random() * 0.9,
          (Math.random() - 0.5) * 0.8,
          0.92,
          0.94,
          0.98,
          0.55,
        );
      }

      // Destructible urban props (Fire hydrants w/ pressurized geyser, traffic cones, wooden crates)
      if (this.openWorld && phase === 'racing') {
        for (const d of this.openWorld.destructibles) {
          if (d.hit) {
            if (d.waterSprayTimer > 0) {
              d.waterSprayTimer -= dt;
              for (let s = 0; s < 2; s++) {
                this.particles.emit(
                  d.x + (Math.random() - 0.5) * 0.25,
                  d.y + 0.25,
                  d.z + (Math.random() - 0.5) * 0.25,
                  (Math.random() - 0.5) * 2.2,
                  7.2 + Math.random() * 3.8,
                  (Math.random() - 0.5) * 2.2,
                  0.78,
                  0.92,
                  1.0,
                  0.85,
                );
              }
            }
            d.respawnTimer -= dt;
            if (d.respawnTimer <= 0) {
              d.hit = false;
              d.mesh.visible = true;
              d.mesh.rotation.set(0, 0, 0);
              d.mesh.position.set(d.x, d.y, d.z);
            }
          } else if (ps.speedKmh > 12 && Math.hypot(ps.position.x - d.x, ps.position.z - d.z) < 2.25) {
            d.hit = true;
            d.respawnTimer = 24;
            d.mesh.rotation.set(Math.PI * 0.45, Math.random() * 2, Math.PI * 0.2);
            d.mesh.position.set(d.x - Math.sin(ps.heading) * 1.4, d.y + 0.15, d.z - Math.cos(ps.heading) * 1.4);
            this.emitSparksAt(d.x, d.y + 0.5, d.z, 0.95, 0.65, 0.25, 8);
            this.sound.playCollision(0.45);
            if (d.kind === 'hydrant') {
              d.waterSprayTimer = 5.5;
              this.showBusinessToast('Hydrant burst! Geyser erupted!');
            }
          }
        }
      }

      const autoHeadlights =
        this.currentNightFactor > 0.32 ||
        store.weather === 'rain' ||
        store.weather === 'thunderstorm' ||
        store.weather === 'fog' ||
        store.weather === 'snow';
      const playerInTunnel = ps.projection.sampleIndex >= 705 && ps.projection.sampleIndex <= 735;
      const effectiveHeadlightsOn =
        this.playerHeadlightsManual !== null
          ? this.playerHeadlightsManual
          : autoHeadlights || playerInTunnel;

      this.emitParticlesForVehicle(this.freeroamPlayer);
      this.syncMeshesFromList([this.freeroamPlayer, ...this.freeroamTraffic], {
        autoHeadlights,
        playerHeadlightsOverride: this.playerHeadlightsManual,
        playerSignal: this.playerTurnSignal,
      });

      // Sync active delivery or story mission target beacon
      const wantedBizId = store.activeDelivery?.toBusinessId || null;
      if (wantedBizId !== this.freeroamDeliveryBizId) {
        this.freeroamDeliveryBizId = wantedBizId;
        const targetAnchor = wantedBizId ? this.openWorld?.businessAnchors.get(wantedBizId) : null;
        this.openWorld?.setDeliveryTarget(
          targetAnchor ? { x: targetAnchor.doorX, z: targetAnchor.doorZ } : null,
        );
      }
      if (!store.customWaypoint && store.activeStoryMissionId) {
        const activeStory = STORY_MISSIONS.find((m) => m.id === store.activeStoryMissionId);
        if (activeStory) {
          this.openWorld?.setWaypointTarget({ x: activeStory.targetX, z: activeStory.targetZ });
        }
      } else if (store.customWaypoint) {
        this.openWorld?.setWaypointTarget({ x: store.customWaypoint.x, z: store.customWaypoint.z });
      } else {
        this.openWorld?.setWaypointTarget(null);
      }

      // Wasted Recovery Timer
      if (this.wastedTimer > 0) {
        this.wastedTimer -= dt;
        if (this.wastedTimer <= 0) {
          this.wastedTimer = 0;
          this.playerHealth = 100;
          this.playerArmor = 50;
          this.playerStamina = 100;
          this.wantedLevel = 0;
          this.wantedScore = 0;
          this.wantedEvadeTimer = 0;
          for (const u of this.policeUnits) {
            u.active = false;
            u.officerActive = false;
          }
          this.resetPlayerToTrack();
          this.showBusinessToast('Released from hospital! Stay sharp.');
        }
      }

      // Melee Attack Timing & Stamina Regen
      if (this.playerAttackCooldown > 0) this.playerAttackCooldown = Math.max(0, this.playerAttackCooldown - dt);
      if (this.playerAttackTimer > 0) {
        this.playerAttackTimer = Math.max(0, this.playerAttackTimer - dt);
        if (!this.playerAttackHitDone && this.playerAttackTimer <= this.playerAttackDuration * 0.62) {
          this.playerAttackHitDone = true;
          this.resolvePlayerMeleeStrike();
        }
      }
      if (this.playerAttackTimer <= 0 && !playerInputs.nitro) {
        this.playerStamina = Math.min(100, this.playerStamina + dt * 18);
      }

      // Walking movement if on foot (with jump gravity, footpath elevation, synced footsteps, combat, espresso boost)
      let activeX = ps.position.x;
      let activeY = ps.position.y;
      let activeZ = ps.position.z;
      let activeHeading = ps.heading;

      if (store.explorationMode === 'walking' && phase === 'racing') {
        const analogX = this.wastedTimer > 0 ? 0 : playerInputs.moveX ?? 0;
        const analogY = this.wastedTimer > 0 ? 0 : playerInputs.moveY ?? 0;
        const analogMag = Math.hypot(analogX, analogY);
        const hasAnalog = analogMag > 0.08;
        let moveMag = 0;

        if (!hasAnalog && Math.abs(playerInputs.steer) > 0.05 && this.wastedTimer <= 0) {
          const dSteer = playerInputs.steer * 2.5 * dt;
          this.walkerHeading -= dSteer;
          this.walkCamYaw -= dSteer;
        }
        let moveFwd = this.wastedTimer > 0 ? 0 : playerInputs.throttle - playerInputs.brake;
        if (this.sittingBenchId && (hasAnalog || Math.abs(moveFwd) > 0.08 || playerInputs.jump)) {
          this.sittingBenchId = null;
        }
        const sitBench =
          this.sittingBenchId && this.openWorld
            ? this.openWorld.benches.find((b) => b.id === this.sittingBenchId) || null
            : null;

        if (sitBench) {
          this.walkerPos.set(sitBench.x, sitBench.y + 0.05, sitBench.z);
          this.walkerHeading = sitBench.yaw;
          this.walkerSpeedMs = 0;
          this.playerHealth = Math.min(100, this.playerHealth + dt * 4.5);
          this.playerStamina = Math.min(100, this.playerStamina + dt * 28);
          moveFwd = 0;
        } else {
          const boostMult = Date.now() < store.walkingSpeedBoostUntil ? 1.38 : 1.0;
          const crouchMult = this.walkerCrouching ? 0.56 : 1.0;
          const inputActive = hasAnalog || Math.abs(moveFwd) > 0.08;
          const isSprinting =
            !this.walkerCrouching && playerInputs.nitro && this.playerStamina > 4 && inputActive;
          if (isSprinting) {
            this.playerStamina = Math.max(0, this.playerStamina - dt * 16);
          }
          const maxWalkSpeed = (isSprinting ? 11.4 : 5.8) * boostMult * crouchMult;

          if (hasAnalog) {
            const clampedMag = Math.min(1, analogMag);
            const camFwdX = -Math.sin(this.walkCamYaw);
            const camFwdZ = -Math.cos(this.walkCamYaw);
            const camRightX = Math.cos(this.walkCamYaw);
            const camRightZ = -Math.sin(this.walkCamYaw);
            const dirX = camFwdX * analogY + camRightX * analogX;
            const dirZ = camFwdZ * analogY + camRightZ * analogX;
            const dirLen = Math.hypot(dirX, dirZ) || 1;
            const nx = dirX / dirLen;
            const nz = dirZ / dirLen;
            const targetHeading = Math.atan2(-nx, -nz);
            let hDiff = targetHeading - this.walkerHeading;
            while (hDiff > Math.PI) hDiff -= Math.PI * 2;
            while (hDiff < -Math.PI) hDiff += Math.PI * 2;
            this.walkerHeading += hDiff * Math.min(1, dt * 12);

            const targetSpd = clampedMag * maxWalkSpeed;
            this.walkerSpeedMs = THREE.MathUtils.damp(this.walkerSpeedMs, targetSpd, 11, dt);
            this.walkerPos.x = THREE.MathUtils.clamp(
              this.walkerPos.x + nx * this.walkerSpeedMs * dt,
              -485,
              580,
            );
            this.walkerPos.z = THREE.MathUtils.clamp(
              this.walkerPos.z + nz * this.walkerSpeedMs * dt,
              -580,
              580,
            );
            moveMag = clampedMag;
          } else if (Math.abs(moveFwd) > 0.05) {
            const targetSpd = Math.abs(moveFwd) * maxWalkSpeed;
            this.walkerSpeedMs = THREE.MathUtils.damp(this.walkerSpeedMs, targetSpd, 11, dt);
            const signFwd = Math.sign(moveFwd);
            this.walkerPos.x += -Math.sin(this.walkerHeading) * signFwd * this.walkerSpeedMs * dt;
            this.walkerPos.z += -Math.cos(this.walkerHeading) * signFwd * this.walkerSpeedMs * dt;
            this.walkerPos.x = THREE.MathUtils.clamp(this.walkerPos.x, -485, 580);
            this.walkerPos.z = THREE.MathUtils.clamp(this.walkerPos.z, -580, 580);
            moveMag = Math.abs(moveFwd);
          } else {
            moveFwd = 0;
            this.walkerSpeedMs = THREE.MathUtils.damp(this.walkerSpeedMs, 0, 14, dt);
          }

          // Always resolve solid world, vehicle, and shopkeeper collisions while standing/walking
          this.resolveWorldColliders(this.walkerPos, 0.48, undefined, { ignoreBenchId: this.sittingBenchId });
          this.resolveWalkerAgainstVehicles(this.walkerPos, 0.46);
          if (this.openWorld) {
            for (let s = 0; s < this.openWorld.shopkeepers.length; s++) {
              const sk = this.openWorld.shopkeepers[s];
              const sdx = this.walkerPos.x - sk.worldX;
              const sdz = this.walkerPos.z - sk.worldZ;
              const sdSq = sdx * sdx + sdz * sdz;
              if (sdSq < 0.9 * 0.9 && sdSq > 0.0001) {
                const sd = Math.sqrt(sdSq);
                this.walkerPos.x = sk.worldX + (sdx / sd) * 0.9;
                this.walkerPos.z = sk.worldZ + (sdz / sd) * 0.9;
              }
            }
          }

          const targetGroundY = this.walkerHeightAt(this.walkerPos.x, this.walkerPos.z);
          if (playerInputs.jump && !this.walkerAirborne && this.wastedTimer <= 0 && this.playerStamina >= 8) {
            this.walkerCrouching = false;
            this.walkerVy = 7.4;
            this.walkerAirborne = true;
            this.playerStamina = Math.max(0, this.playerStamina - 8);
          }
          this.walkerVy -= 21.0 * dt;
          this.walkerPos.y += this.walkerVy * dt;
          if (this.walkerPos.y <= targetGroundY + 0.02) {
            if (this.walkerAirborne && this.walkerVy < -2.5) {
              this.sound.playFootstep('tarmac', true);
            }
            this.walkerPos.y = targetGroundY;
            this.walkerVy = 0;
            this.walkerAirborne = false;
          } else {
            this.walkerAirborne = true;
          }

          if (!this.walkerAirborne && moveMag > 0.08 && this.wastedTimer <= 0) {
            this.walkStepAccum += this.walkerSpeedMs * dt;
            if (this.walkStepAccum >= 1.48) {
              this.walkStepAccum = 0;
              const walkProj = this.worldMap.projectPoint(this.walkerPos.x, this.walkerPos.z);
              const onGrass = Math.abs(walkProj.lateralOffset) > this.worldMap.roadWidth * 0.5 + 4.4;
              this.sound.playFootstep(onGrass ? 'grass' : 'tarmac', isSprinting);
            }
          }
        }

        this.walkerRig.root.position.copy(this.walkerPos);
        this.walkerRig.root.rotation.set(this.wastedTimer > 0 ? Math.PI * 0.45 : 0, this.walkerHeading, 0);

        const walkAction: CharacterActionState | undefined =
          this.wastedTimer > 0
            ? { knockedDown: true }
            : sitBench
              ? { sitting: true }
              : this.playerAttackTimer > 0
                ? {
                    attackKind: this.playerAttackKind,
                    attackProgress: 1 - this.playerAttackTimer / Math.max(0.01, this.playerAttackDuration),
                  }
                : this.walkerAirborne
                  ? { airborne: true }
                  : this.walkerCrouching
                    ? { crouching: true }
                    : undefined;
        const animSpeed = sitBench ? 0 : this.walkerSpeedMs;
        this.walkerRig.updateWalk(animSpeed, this.elapsedSec, 0, walkAction);

        activeX = this.walkerPos.x;
        activeY = this.walkerPos.y;
        activeZ = this.walkerPos.z;
        activeHeading = this.walkerHeading;

        const camYaw = store.walkingViewMode === 'first' ? this.walkCamYaw : this.walkCamYaw;
        this.updateCameraWalking(
          this.walkerPos,
          camYaw,
          4.2,
          2.1,
          dt,
          store.walkingViewMode === 'first',
        );
      } else {
        this.sittingBenchId = null;
        this.walkerCrouching = false;
        this.walkerSpeedMs = 0;
        this.updateCameraForCar(ps, store.cameraMode, dt);
      }

      // Pedestrian Collisions (Hit by Car) + Fleeing / Street Fighter AI + Ragdoll Tumbling + Horn Startle
      if (this.openWorld && phase === 'racing') {
        this.updateFreeRoamPedestrians(
          dt,
          activeX,
          activeZ,
          store.explorationMode === 'walking',
          ps,
          playerHonking,
        );
      }

      // Police Cruiser & Officer Pursuit AI (Wanted Level 1..5)
      if (phase === 'racing') {
        this.updatePolicePursuit(dt, activeX, activeY, activeZ, store.explorationMode === 'walking', ps);
      }

      this.particles.update(dt);

      // Check Token Pickups
      for (const tok of WORLD_TOKENS) {
        if (store.save.collectedTokenIds.includes(tok.id)) continue;
        if (Math.hypot(activeX - tok.x, activeZ - tok.z) < 4.8) {
          const zInfo = WORLD_ZONES.find((z) => z.id === tok.zoneId);
          store.collectWorldToken(tok.id, tok.value, zInfo?.name || 'Valley');
          this.sound.playTokenPickup();
          window.setTimeout(() => {
            useGameStore.getState().setTokenToast(null);
          }, 2600);
        }
      }

      // Check nearby house doorway, business storefront/NPC, personal car, or street cars
      let nearHouseId: string | null = null;
      for (const h of WORLD_HOUSES) {
        const doorX = h.x + Math.sin(h.rotationY) * 6.2;
        const doorZ = h.z + Math.cos(h.rotationY) * 6.2;
        if (Math.hypot(activeX - doorX, activeZ - doorZ) < 6.5) {
          nearHouseId = h.id;
          break;
        }
      }

      let nearBusinessId: string | null = null;
      if (this.openWorld) {
        let bestBizDist = 8.2;
        for (const anchor of this.openWorld.businessAnchors.values()) {
          const d = Math.hypot(activeX - anchor.doorX, activeZ - anchor.doorZ);
          if (d < bestBizDist) {
            bestBizDist = d;
            nearBusinessId = anchor.id;
          }
        }
      }

      // Complete active courier delivery upon arriving at destination business!
      if (store.activeDelivery && nearBusinessId === store.activeDelivery.toBusinessId) {
        const job = store.activeDelivery;
        const targetBiz = WORLD_BUSINESSES.find((b) => b.id === job.toBusinessId);
        store.grantFreeRoamReward(job.rewardTokens, targetBiz?.name || 'Delivery Complete');
        store.recordWorldConsequence({
          kind: 'positive',
          zoneId: targetBiz?.zoneId ?? this.worldMap.getZoneAt(activeX, activeZ),
          businessId: job.toBusinessId,
          summary: `Completed reliable courier run for ${targetBiz?.name || 'local shop'}.`,
          repDelta: 7,
          trustDelta: 10,
        });
        store.setActiveDelivery(null);
        this.sound.playTokenPickup();
        this.showBusinessToast(
          `Delivered to ${targetBiz?.name || 'client'}! +${job.rewardTokens} CR`,
        );
        window.setTimeout(() => {
          useGameStore.getState().setTokenToast(null);
        }, 2800);
      }

      // Check active Story Mission objective completion
      if (store.activeStoryMissionId && phase === 'racing') {
        const mission = STORY_MISSIONS.find((m) => m.id === store.activeStoryMissionId);
        if (mission) {
          const dMission = Math.hypot(activeX - mission.targetX, activeZ - mission.targetZ);
          const readyToFinish =
            mission.type === 'evade_wanted'
              ? dMission < 18 && this.wantedLevel === 0
              : dMission < 18;
          if (readyToFinish) {
            store.completeStoryMission(mission.id, mission.rewardTokens, mission.title);
            store.recordWorldConsequence({
              kind: 'positive',
              zoneId: mission.zoneId,
              businessId: mission.giverBusinessId,
              summary: `Resolved story assignment: ${mission.title}.`,
              repDelta: 12,
              trustDelta: 15,
            });
            this.sound.playTokenPickup();
            this.showBusinessToast(`${mission.title} Complete! +${mission.rewardTokens} CR`);
            window.setTimeout(() => {
              useGameStore.getState().setTokenToast(null);
            }, 3200);
          }
        }
      }

      const nearCar =
        !this.playerCarDestroyed &&
        Math.hypot(activeX - ps.position.x, activeZ - ps.position.z) < 5.5;

      let nearBench = false;
      if (store.explorationMode === 'walking' && this.openWorld) {
        for (const b of this.openWorld.benches) {
          if (Math.hypot(activeX - b.x, activeZ - b.z) < 2.8) {
            nearBench = true;
            break;
          }
        }
      }

      let nearBusStopId: string | null = null;
      for (const stop of VALLEY_TRANSIT_STOPS) {
        if (Math.hypot(activeX - stop.x, activeZ - stop.z) < 8.5) {
          nearBusStopId = stop.id;
          break;
        }
      }

      let nearStreetCarName: string | null = null;
      if (store.explorationMode === 'walking' && !nearCar && !nearHouseId) {
        let bestDist = 6.5;
        for (const p of this.parkedStreetCars) {
          if (!p.active || p.destroyed) continue;
          const d = Math.hypot(activeX - p.pos.x, activeZ - p.pos.z);
          if (d < bestDist) {
            bestDist = d;
            nearStreetCarName = `${p.spec.brand} ${p.spec.name}`;
          }
        }
        if (!nearStreetCarName) {
          this.freeroamTraffic.forEach((t, idx) => {
            if (this.trafficCarDestroyed[idx]) return;
            const d = Math.hypot(activeX - t.state.position.x, activeZ - t.state.position.z);
            if (d < bestDist && t.spec) {
              bestDist = d;
              nearStreetCarName = `${t.spec.brand} ${t.spec.name}`;
            }
          });
        }
      }

      this.updateDayNightAndWeather(dt, activeX, activeY, activeZ);

      let nearestPoliceDist = 999;
      let nearestPoliceDx = 0;
      let nearestPoliceDz = 0;
      for (const u of this.policeUnits) {
        if (!u.active) continue;
        const dx = u.pos.x - activeX;
        const dz = u.pos.z - activeZ;
        const d = Math.hypot(dx, dz);
        if (d < nearestPoliceDist) {
          nearestPoliceDist = d;
          nearestPoliceDx = dx;
          nearestPoliceDz = dz;
        }
      }
      const sirenStrength =
        this.wantedLevel > 0 && phase === 'racing'
          ? THREE.MathUtils.clamp(1 - nearestPoliceDist / 135, 0.12, 0.88)
          : 0;
      const listenerRightX = Math.cos(activeHeading);
      const listenerRightZ = -Math.sin(activeHeading);
      const sirenPan =
        nearestPoliceDist > 0.1 && nearestPoliceDist < 400
          ? THREE.MathUtils.clamp(
              (nearestPoliceDx * listenerRightX + nearestPoliceDz * listenerRightZ) / nearestPoliceDist,
              -0.95,
              0.95,
            )
          : 0;
      const closingRate =
        dt > 0.001 && nearestPoliceDist < 400 && this.prevNearestPoliceDist < 400
          ? (this.prevNearestPoliceDist - nearestPoliceDist) / dt
          : 0;
      this.prevNearestPoliceDist = nearestPoliceDist;
      const sirenDoppler = THREE.MathUtils.clamp(1 + closingRate * 0.0045, 0.86, 1.16);

      const cityDist = Math.hypot(activeX - 0, activeZ + 380);
      const cityAmbience = THREE.MathUtils.clamp(1.1 - cityDist / 380, 0.14, 1.0);
      const surfAmbience = THREE.MathUtils.clamp(1 - Math.abs(activeX + 490) / 140, 0, 1);
      const heavyHorn =
        baseDriveSpec.bodyStyle === 'truck' ||
        baseDriveSpec.bodyStyle === 'bus' ||
        baseDriveSpec.bodyStyle === 'firetruck';

      this.sound.update({
        rpm: store.explorationMode === 'driving' && !this.playerCarDestroyed ? ps.rpm : 900,
        throttle: store.explorationMode === 'driving' && !this.playerCarDestroyed ? playerInputs.throttle : 0,
        isDrifting: store.explorationMode === 'driving' && ps.isDrifting,
        isOffroad: store.explorationMode === 'driving' && ps.surface === 'offroad',
        speedKmh: store.explorationMode === 'driving' ? ps.speedKmh : 0,
        isNitro: store.explorationMode === 'driving' && ps.isNitroActive,
        active: phase === 'racing',
        weather: store.weather,
        insideHouse: false,
        sirenStrength,
        sirenPan,
        sirenDoppler,
        radioActive: store.explorationMode === 'driving' && !this.playerCarDestroyed && store.radioStation !== 'off',
        hornActive: playerHonking,
        heavyHorn,
        cityAmbience,
        surfAmbience,
      });

      // Nearest upcoming Traffic Signal state for minimal HUD indicator
      let nearSignalState: 'green' | 'amber' | 'red' | null = null;
      if (this.openWorld && store.explorationMode === 'driving') {
        for (const sig of this.openWorld.trafficSignals) {
          const distAhead =
            (sig.distanceAlongTrack - ps.projection.distanceAlongTrack + this.worldMap.totalLength) %
            this.worldMap.totalLength;
          if (distAhead < 65) {
            nearSignalState = sig.state;
            break;
          }
        }
      }

      this.hudThrottleAccum += dt;
      const hudInterval = this.perfManager?.isTouchDevice ? 0.08 : 0.05;
      if (this.hudThrottleAccum >= hudInterval) {
        this.hudThrottleAccum = 0;
        const zoneId = this.worldMap.getZoneAt(activeX, activeZ);
        store.updateWorldTelemetry({
          ...store.worldTelemetry,
          playerX: activeX,
          playerZ: activeZ,
          playerHeading: activeHeading,
          cameraYaw: store.explorationMode === 'walking' ? this.walkCamYaw : activeHeading,
          carX: ps.position.x,
          carZ: ps.position.z,
          zoneId,
          nearCar,
          nearHouseId,
          nearBusinessId,
          nearStreetCarName,
          drivingStreetCarName: this.borrowedStreetCar
            ? `${this.borrowedStreetCar.brand} ${this.borrowedStreetCar.name}`
            : null,
          walkingViewMode: store.walkingViewMode,
          health: Math.round(this.playerHealth),
          armor: Math.round(this.playerArmor),
          stamina: Math.round(this.playerStamina),
          wantedLevel: this.wantedLevel,
          wantedEvading: this.wantedLevel > 0 && nearestPoliceDist > 85,
          carHp: Math.round(this.playerCarHp),
          carDestroyed: this.playerCarDestroyed,
          engineTemp: Math.round(ps.engineTemp),
          overheated: ps.engineTemp > 116,
          crouching: this.walkerCrouching,
          sittingOnBench: Boolean(this.sittingBenchId),
          nearBench,
          nearBusStopId,
          headlightsOn: effectiveHeadlightsOn,
          turnSignal: this.playerTurnSignal,
          trafficSignalState: nearSignalState,
          windStrength: Number(this.currentWindStrength.toFixed(2)),
          fpsEstimate: Math.round(this.fpsEstimate),
          policeDots: this.policeUnits
            .filter((u) => u.active && !u.destroyed)
            .map((u) => ({ id: u.id, x: u.pos.x, z: u.pos.z })),
          streetCarDots: this.parkedStreetCars
            .filter((p) => p.active && !p.destroyed)
            .map((p) => ({ id: p.id, x: p.pos.x, z: p.pos.z })),
        });
        store.updateTelemetry({
          ...store.telemetry,
          speedKmh: Math.round(ps.speedKmh),
          rpm: Math.round(ps.rpm),
          gear: ps.gear,
          nitro: Math.round(ps.nitro),
          maxNitro: baseDriveSpec.nitroCapacity,
          isNitroActive: ps.isNitroActive,
          isDrifting: ps.isDrifting,
          surface: ps.surface,
          engineTemp: Math.round(ps.engineTemp),
          overheated: ps.engineTemp > 116,
        });
      }
    } else {
      // Circuit Race Mode (Quick Race, Career Championship, Time Trial & Multiplayer)
      const { weather: raceWeather, timeOfDay: raceHour } = this.getActiveCircuitConditions();
      const wCfg = WEATHER_CONFIGS[raceWeather];

      const sunAngle = ((raceHour - 6) / 24) * Math.PI * 2;
      const sunY = Math.sin(sunAngle);
      const sunX = Math.cos(sunAngle) * 0.7;
      const sunZ = -0.5;
      const sunElev = THREE.MathUtils.clamp(sunY, -0.35, 1.0);
      const dayFactor = THREE.MathUtils.smoothstep(sunElev, -0.05, 0.38);
      const nightFactor = 1 - dayFactor;
      const sunsetFactor = Math.max(0, 1 - Math.abs(sunElev - 0.08) / 0.22);

      if (raceWeather === 'thunderstorm') {
        if (this.lightningFlash > 0) {
          this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.5);
        } else if (Math.random() < dt * 0.22) {
          this.lightningFlash = 1.0;
          this.sound.playThunder();
        }
      } else {
        this.lightningFlash = 0;
      }

      const targetRaceWet =
        raceWeather === 'rain' || raceWeather === 'thunderstorm'
          ? 1.0
          : raceWeather === 'fog'
            ? 0.3
            : 0;
      this.roadWetness = THREE.MathUtils.damp(this.roadWetness, targetRaceWet, 0.85, dt);
      this.trackEnv?.setRoadWetness?.(this.roadWetness);

      if (this.trackEnv) {
        const sky = this.trackEnv.skyUniforms;
        sky.uSunDir.value.set(sunX, sunY, sunZ).normalize();
        sky.uZenith.value
          .copy(_skyNightZenith)
          .lerp(_skySunsetZenith, sunsetFactor * 0.85)
          .lerp(_skyDayZenith, dayFactor);
        sky.uHorizon.value
          .copy(_skyNightHorizon)
          .lerp(_skySunsetHorizon, sunsetFactor * 0.9)
          .lerp(_skyDayHorizon, dayFactor);
        _weatherFogColor.set(wCfg.skyTint);
        sky.uZenith.value.lerp(_weatherFogColor, raceWeather === 'sunny' ? 0 : 0.48);
        sky.uHorizon.value.lerp(_weatherFogColor, raceWeather === 'sunny' ? 0 : 0.65);
        sky.uStarAlpha.value = raceWeather === 'sunny' || raceWeather === 'cloudy' ? nightFactor : 0;

        (this.scene.background as THREE.Color).copy(sky.uHorizon.value);
        (this.scene.fog as THREE.FogExp2).color.copy(sky.uHorizon.value);
        (this.scene.fog as THREE.FogExp2).density = wCfg.fogDensity;

        this.trackEnv.updateTrackVisuals(this.elapsedSec);
      }

      this.sunLight.intensity =
        THREE.MathUtils.lerp(0.38, 2.2, dayFactor) * wCfg.lightMult + this.lightningFlash * 2.4;
      this.sunLight.color
        .set('#FFF3D6')
        .lerp(new THREE.Color('#FF9E64'), sunsetFactor * 0.65);
      this.hemiLight.intensity =
        THREE.MathUtils.lerp(0.45, 0.78, dayFactor) * (0.65 + 0.35 * wCfg.lightMult);

      const player = this.racers.find((r) => r.state.isPlayer)!;
      if (phase === 'setup' && store.garageTab === 'race_setup') {
        const previewTrack: TrackLayoutId =
          store.raceMode === 'career'
            ? REGIONAL_CAREER_EVENTS.find((e) => e.id === store.selectedEventId)?.trackId || 'canyon'
            : store.selectedTrackId;
        this.ensureTrackLayout(previewTrack);
      }

      // Compute aerodynamic slipstream draft factor behind rivals (4m..28m ahead)
      let slipstreamFactor = 0;
      if (phase === 'racing' && !isTimeTrial && player.state.speedKmh > 65) {
        const pDist = player.state.projection.distanceAlongTrack;
        const pLat = player.state.projection.lateralOffset;
        for (const rival of this.racers) {
          if (rival.state.isPlayer) continue;
          let ahead = rival.state.projection.distanceAlongTrack - pDist;
          if (ahead < 0) ahead += this.spline.totalLength;
          if (ahead >= 4 && ahead <= 28 && Math.abs(rival.state.projection.lateralOffset - pLat) < 2.6) {
            slipstreamFactor = Math.max(slipstreamFactor, 1 - (ahead - 4) / 24);
          }
        }
      }
      this.playerSlipstreaming = slipstreamFactor > 0.15;

      this.weatherParticles.update(
        wCfg.particleType,
        player.state.position.x,
        player.state.position.y,
        player.state.position.z,
        dt,
      );

      if (phase === 'countdown') {
        if (isMultiplayer && store.mpRoom) {
          const sv = store.mpRoom.countdownValue;
          if (sv < this.mpLastCountdownBeep && sv > 0) {
            this.mpLastCountdownBeep = sv;
            this.sound.playCountdownTone(false);
            this.updateStartGantryLights(5 - sv, false);
          }
          if (store.mpRoom.status === 'racing') {
            this.sound.playCountdownTone(true);
            this.updateStartGantryLights(5, true);
            store.setPhase('racing');
          }
        } else {
          this.countdownTimer -= dt;
          const ceilSec = Math.max(0, Math.ceil(this.countdownTimer - 0.5));
          if (ceilSec < this.lastBeepSec && ceilSec >= 0) {
            this.lastBeepSec = ceilSec;
            if (ceilSec === 0) {
              this.sound.playCountdownTone(true);
              this.updateStartGantryLights(5, true);
              store.setPhase('racing');
            } else {
              this.sound.playCountdownTone(false);
              this.updateStartGantryLights(5 - ceilSec * 1, false);
            }
          }
        }
      }

      const canDrive = phase === 'racing' || phase === 'finished';
      if (phase === 'racing') {
        this.raceClockMs += dt * 1000;
      }

      if (phase === 'countdown' || phase === 'racing' || phase === 'finished') {
        const subSteps = dt > 0.018 ? 2 : 1;
        const subDt = dt / subSteps;

        for (let step = 0; step < subSteps; step++) {
          const allStates = isTimeTrial
            ? [player.state]
            : this.racers.map((r) => r.state);

          for (const r of this.racers) {
            if ((isMultiplayer || isTimeTrial) && !r.state.isPlayer) continue;

            const inputs = r.state.isPlayer
              ? r.state.raceFinished
                ? computeAiInputs(
                    r.state,
                    {
                      id: 'player-cruise',
                      name: 'Cruise',
                      number: '01',
                      liveryColor: activeCar.customisation.primaryColor,
                      accentColor: activeCar.customisation.accentColor,
                      bodyStyle: activeCar.bodyStyle,
                      skillMultiplier: 0.78,
                      lineOffset: 0,
                    },
                    allStates,
                    this.spline,
                    'club',
                    activeCar.topSpeedKmh,
                  )
                : playerInputs
              : computeAiInputs(
                  r.state,
                  PHASE1_AI_RIVALS.find((p) => p.id === r.state.id)!,
                  allStates,
                  this.spline,
                  store.difficulty,
                  activeCar.topSpeedKmh,
                );

            const baseSpec = r.state.isPlayer
              ? activeCar
              : {
                  ...PHASE2_CARS[0],
                  topSpeedKmh: Math.max(225, Math.round(activeCar.topSpeedKmh * 0.98)),
                  enginePower: Math.max(0.95, activeCar.enginePower * 0.97),
                  gripFactor: Math.max(0.98, activeCar.gripFactor * 0.98),
                };

            const weatherSpec = {
              ...baseSpec,
              gripFactor: baseSpec.gripFactor * wCfg.gripMult,
              brakingPower: baseSpec.brakingPower * (0.64 + 0.36 * wCfg.gripMult),
            };

            stepVehiclePreRapier(
              r.state,
              inputs,
              weatherSpec,
              store.transmission,
              this.spline,
              subDt,
              canDrive,
              r.state.isPlayer ? store.steeringSensitivity : 1.0,
              r.state.isPlayer ? slipstreamFactor : 0,
            );
          }

          this.rapierWorld.timestep = subDt;
          this.rapierWorld.step();
        }

        // Size-aware positional separation fallback between racing cars
        if (!isMultiplayer && !isTimeTrial) {
          for (let i = 0; i < this.racers.length; i++) {
            const a = this.racers[i];
            const aRad = this.getVehicleCollisionRadius(a.spec?.bodyStyle) * 0.85;
            for (let j = i + 1; j < this.racers.length; j++) {
              const b = this.racers[j];
              const bRad = this.getVehicleCollisionRadius(b.spec?.bodyStyle) * 0.85;
              const col = this.resolveVehiclePairCollision(a.state.position, a.state, aRad, b.state.position, b.state, bRad, 0.5);
              if (col.hit) {
                a.state.rigidBody.setTranslation({ x: a.state.position.x, y: a.state.position.y + 0.55, z: a.state.position.z }, true);
                b.state.rigidBody.setTranslation({ x: b.state.position.x, y: b.state.position.y + 0.55, z: b.state.position.z }, true);
              }
            }
          }
        }

        // Interpolate remote multiplayer cars smoothly
        if (isMultiplayer) {
          for (const [cid, rc] of this.remoteCars.entries()) {
            const snap = multiplayerClient.getRemoteSnapshot(cid);
            if (!snap) continue;
            if (snap.x !== 0 || snap.z !== 0) {
              rc.pos.x = THREE.MathUtils.damp(rc.pos.x, snap.x, 12, dt);
              rc.pos.y = THREE.MathUtils.damp(rc.pos.y, snap.y, 12, dt);
              rc.pos.z = THREE.MathUtils.damp(rc.pos.z, snap.z, 12, dt);
              let diff = snap.heading - rc.heading;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              rc.heading += diff * Math.min(1, dt * 12);
            }
            rc.rig.root.position.copy(rc.pos);
            rc.rig.root.rotation.y = rc.heading;
            rc.wheelSpin += ((snap.speedKmh / 3.6) / 0.35) * dt;
            for (let w = 0; w < 4; w++) {
              rc.rig.wheelSpinGroups[w].rotation.x = -rc.wheelSpin;
            }
            rc.rig.nitroFlames[0].visible = snap.isNitroActive;
            rc.rig.nitroFlames[1].visible = snap.isNitroActive;
          }
        }

        for (const r of this.racers) {
          if ((isMultiplayer || isTimeTrial) && !r.state.isPlayer) continue;
          if (phase === 'racing') {
            this.updateLapProgress(r, store.totalLaps);
          }
          this.emitParticlesForVehicle(r);
          if (r.state.isPlayer && r.state.lastCollisionImpulse > 0.15) {
            this.sound.playCollision(r.state.lastCollisionImpulse);
          }
        }

        this.particles.update(dt);
        this.syncMeshesFromList(
          isMultiplayer || isTimeTrial
            ? this.racers.filter((r) => r.state.isPlayer)
            : this.racers,
          {
            autoHeadlights:
              nightFactor > 0.32 ||
              raceWeather === 'rain' ||
              raceWeather === 'thunderstorm' ||
              raceWeather === 'fog',
          },
        );
      }

      this.sound.update({
        rpm: player.state.rpm,
        throttle: playerInputs.throttle,
        isDrifting: player.state.isDrifting,
        isOffroad: player.state.surface === 'offroad',
        speedKmh: player.state.speedKmh,
        isNitro: player.state.isNitroActive,
        active: phase === 'countdown' || phase === 'racing',
        weather: raceWeather,
        hornActive: Boolean(playerInputs.horn || this.keys.has('KeyH')),
      });

      this.sunLight.position.set(
        player.state.position.x + sunX * 130,
        player.state.position.y + Math.max(35, Math.abs(sunY) * 145),
        player.state.position.z + sunZ * 165,
      );
      this.sunLight.target.position.copy(player.state.position);
      this.sunLight.target.updateMatrixWorld();

      if (phase === 'setup') {
        this.orbitAngle += dt * 0.22;
        const viewportW = this.container.clientWidth || window.innerWidth;
        const isCompactMobile = viewportW < 768;
        const aspect = this.camera.aspect || 1;
        const isPortrait = aspect < 0.95;
        const portraitFactor = Math.max(0, 1 - aspect);
        const radius = isCompactMobile ? 7.6 + portraitFactor * 4.2 : 7.4;
        const lookY = isCompactMobile ? (isPortrait ? -0.55 : 0.25) : 0.75;
        this.camera.position.set(
          player.state.position.x + Math.sin(this.orbitAngle) * radius,
          player.state.position.y + (isCompactMobile ? 2.65 : 2.35),
          player.state.position.z + Math.cos(this.orbitAngle) * radius,
        );
        this.camera.lookAt(
          player.state.position.x,
          player.state.position.y + lookY,
          player.state.position.z,
        );
        const targetFov = isCompactMobile ? 54 + portraitFactor * 16 : 54;
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
        this.camera.updateProjectionMatrix();
      } else {
        this.updateCameraForCar(player.state, store.cameraMode, dt);
      }

      this.hudThrottleAccum += dt;
      if (this.hudThrottleAccum >= 0.045) {
        this.hudThrottleAccum = 0;
        if (isMultiplayer) {
          multiplayerClient.send({
            type: 'telemetry',
            x: player.state.position.x,
            y: player.state.position.y,
            z: player.state.position.z,
            heading: player.state.heading,
            speedKmh: player.state.speedKmh,
            gear: player.state.gear,
            isDrifting: player.state.isDrifting,
            isNitroActive: player.state.isNitroActive,
            lap: player.state.lap,
            totalProgress: this.computeTotalProgress(player),
            bestLapMs: player.state.bestLapMs,
            raceFinished: player.state.raceFinished,
            finishTimeMs: player.state.finishTimeMs,
          });
          this.pushMultiplayerTelemetrySnapshot(player, activeCar);
        } else {
          this.pushTelemetrySnapshot(player, activeCar);
        }
      }
    }

    const activeQuality = perfProfile?.effectiveQuality ?? this.currentQuality;
    const useComposer =
      !this.isSoftwareGl &&
      this.composer !== null &&
      (activeQuality === 'high' ||
        activeQuality === 'ultra' ||
        activeQuality === 'cinematic');

    if (useComposer && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateFreeRoamPedestrians(
    dt: number,
    activeX: number,
    activeZ: number,
    playerWalking: boolean,
    ps: VehicleState,
    playerHonking = false,
  ) {
    if (!this.openWorld) return;
    const peds: WorldPedestrian[] = this.openWorld.pedestrians;
    const playerCarFwdX = -Math.sin(ps.heading);
    const playerCarFwdZ = -Math.cos(ps.heading);

    for (const p of peds) {
      if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
      if (p.attackAnimTimer > 0) p.attackAnimTimer = Math.max(0, p.attackAnimTimer - dt);

      // Living pedestrian startled reactions to horn or fast approaching cars (player + traffic)
      if (
        p.state === 'walking' ||
        p.state === 'phone' ||
        p.state === 'socializing' ||
        p.state === 'greeting' ||
        p.state === 'shopping'
      ) {
        const dCar = Math.hypot(p.x - ps.position.x, p.z - ps.position.z);
        if ((playerHonking && dCar < 18) || (ps.speedKmh > 65 && dCar < 10.5)) {
          p.state = 'fleeing';
          p.partnerId = null;
          p.shopkeeperIdx = null;
        }
      }

      // Check car impact on walking / socializing / fleeing / fighting pedestrians
      if (p.state !== 'knocked' && p.state !== 'sitting') {
        const psRad = this.getVehicleCollisionRadius(this.freeroamPlayer.spec?.bodyStyle) * 0.88;
        const dCar = Math.hypot(p.x - ps.position.x, p.z - ps.position.z);
        if (dCar < psRad + 0.65 && ps.speedKmh > 10) {
          const hitSpeed = Math.max(6, ps.speedMs * 1.15);
          p.state = 'knocked';
          p.partnerId = null;
          p.shopkeeperIdx = null;
          p.knockTimer = 6.5;
          p.vx = playerCarFwdX * hitSpeed + (Math.random() - 0.5) * 3.5;
          p.vy = Math.min(11.5, 4.0 + ps.speedKmh * 0.085);
          p.vz = playerCarFwdZ * hitSpeed + (Math.random() - 0.5) * 3.5;
          p.spinVel = (Math.random() > 0.5 ? 1 : -1) * 7.5;
          p.hp -= Math.round(28 + ps.speedKmh * 0.65);

          this.emitSparksAt(p.x, p.y + 0.9, p.z, 0.92, 0.85, 0.72, 8);
          this.sound.playPunchImpact(true);
          this.damagePlayerCar(Math.min(5, ps.speedKmh * 0.04), p.x, p.y + 0.6, p.z);
          this.triggerCrowdWitnessReaction(p.x, p.z, 'crash');
          const cashDrop = 20 + Math.floor(Math.random() * 35);
          useGameStore.getState().grantFreeRoamReward(cashDrop, 'Street Hit');
          useGameStore.getState().recordWorldConsequence({
            kind: 'negative',
            zoneId: this.worldMap.getZoneAt(p.x, p.z),
            summary: 'Reckless street hit witnessed near the sidewalk.',
            repDelta: -8,
            trustDelta: -10,
          });
          this.showBusinessToast(`Pedestrian hit! +${cashDrop} CR`);
          this.addWantedPoints(16);
        } else {
          // Moving traffic cars hitting or startling pedestrians
          let hitByOther = false;
          for (let tIdx = 0; tIdx < this.freeroamTraffic.length; tIdx++) {
            const tr = this.freeroamTraffic[tIdx];
            if (tr.state.speedKmh < 12) continue;
            const trRad = this.getVehicleCollisionRadius(tr.spec?.bodyStyle) * 0.85;
            const dTr = Math.hypot(p.x - tr.state.position.x, p.z - tr.state.position.z);
            if (dTr < trRad + 0.55) {
              p.state = 'knocked';
              p.partnerId = null;
              p.shopkeeperIdx = null;
              p.knockTimer = 5.5;
              p.vx = -Math.sin(tr.state.heading) * Math.max(5.5, tr.state.speedMs * 0.9);
              p.vy = 4.2;
              p.vz = -Math.cos(tr.state.heading) * Math.max(5.5, tr.state.speedMs * 0.9);
              p.spinVel = 6.2;
              p.hp = Math.max(0, p.hp - 50);
              this.sound.playPunchImpact(true);
              this.triggerCrowdWitnessReaction(p.x, p.z, 'crash');
              hitByOther = true;
              break;
            } else if (dTr < trRad + 3.2 && p.state === 'walking') {
              p.state = 'fleeing';
            }
          }
          if (!hitByOther) {
            for (const u of this.policeUnits) {
              if (!u.active || u.destroyed || u.speedMs < 5) continue;
              if (Math.hypot(p.x - u.pos.x, p.z - u.pos.z) < 2.25) {
                p.state = 'knocked';
                p.partnerId = null;
                p.shopkeeperIdx = null;
                p.knockTimer = 6.0;
                p.vx = -Math.sin(u.heading) * 9;
                p.vy = 5.5;
                p.vz = -Math.cos(u.heading) * 9;
                p.spinVel = 6.5;
                p.hp = 0;
                this.sound.playPunchImpact(true);
                this.triggerCrowdWitnessReaction(p.x, p.z, 'crash');
                break;
              }
            }
          }
        }
      }

      if (p.state === 'knocked') {
        p.vy -= 19.5 * dt;
        p.x = THREE.MathUtils.clamp(p.x + p.vx * dt, -485, 580);
        p.z = THREE.MathUtils.clamp(p.z + p.vz * dt, -580, 580);
        _camProbe.set(p.x, p.y, p.z);
        this.resolveWorldColliders(_camProbe, 0.42, p);
        p.x = _camProbe.x;
        p.z = _camProbe.z;
        p.y += p.vy * dt;
        const gy = this.walkerHeightAt(p.x, p.z);
        if (p.y <= gy) {
          p.y = gy;
          p.vy = 0;
          p.vx *= 0.7;
          p.vz *= 0.7;
        }
        p.pitch = THREE.MathUtils.damp(p.pitch, Math.PI * 0.48, 8, dt);
        p.heading += p.spinVel * dt;
        p.spinVel *= 0.88;

        p.rig.root.position.set(p.x, p.y, p.z);
        p.rig.root.rotation.set(p.pitch, p.heading, p.roll);
        p.rig.updateWalk(0, this.elapsedSec, 0, { knockedDown: true });

        p.knockTimer -= dt;
        if (p.knockTimer <= 0) {
          p.state = 'walking';
          p.hp = p.maxHp;
          p.pitch = 0;
          p.roll = 0;
          p.vx = 0;
          p.vy = 0;
          p.vz = 0;
        }
      } else if (p.state === 'fleeing') {
        const dx = p.x - activeX;
        const dz = p.z - activeZ;
        const dist = Math.hypot(dx, dz) || 1;
        if (dist > 46) {
          p.state = 'walking';
        } else {
          const rx = dx / dist;
          const rz = dz / dist;
          p.x = THREE.MathUtils.clamp(p.x + rx * 6.4 * dt, -485, 580);
          p.z = THREE.MathUtils.clamp(p.z + rz * 6.4 * dt, -580, 580);
          _camProbe.set(p.x, p.y, p.z);
          this.resolveWorldColliders(_camProbe, 0.44);
          this.resolveWalkerAgainstVehicles(_camProbe, 0.42);
          p.x = _camProbe.x;
          p.z = _camProbe.z;
          p.y = this.walkerHeightAt(p.x, p.z);
          // Character faces local -Z -> atan2(-dx, -dz)
          p.heading = Math.atan2(-rx, -rz);
          p.rig.root.position.set(p.x, p.y, p.z);
          p.rig.root.rotation.set(0, p.heading, 0);
          p.rig.updateWalk(6.4, this.elapsedSec + p.phase);
        }
      } else if (p.state === 'fighting') {
        const dx = activeX - p.x;
        const dz = activeZ - p.z;
        const dist = Math.hypot(dx, dz) || 1;
        if (!playerWalking || dist > 38 || this.wastedTimer > 0) {
          p.state = 'walking';
        } else {
          const tx = dx / dist;
          const tz = dz / dist;
          // Character faces local -Z -> atan2(-dx, -dz)
          p.heading = Math.atan2(-tx, -tz);
          let moveSpeed = 0;
          if (dist > 1.65) {
            moveSpeed = 4.6;
            p.x = THREE.MathUtils.clamp(p.x + tx * moveSpeed * dt, -485, 580);
            p.z = THREE.MathUtils.clamp(p.z + tz * moveSpeed * dt, -580, 580);
            _camProbe.set(p.x, p.y, p.z);
            this.resolveWorldColliders(_camProbe, 0.44);
            this.resolveWalkerAgainstVehicles(_camProbe, 0.42);
            p.x = _camProbe.x;
            p.z = _camProbe.z;
          } else if (p.attackCooldown <= 0) {
            p.attackCooldown = 1.15;
            p.attackAnimTimer = 0.3;
            this.applyPlayerDamage(11);
            this.sound.playPunchImpact(false);
          }
          p.y = this.walkerHeightAt(p.x, p.z);
          p.rig.root.position.set(p.x, p.y, p.z);
          p.rig.root.rotation.set(0, p.heading, 0);
          const action: CharacterActionState | undefined =
            p.attackAnimTimer > 0
              ? { attackKind: 'hook', attackProgress: 1 - p.attackAnimTimer / 0.3 }
              : undefined;
          p.rig.updateWalk(moveSpeed, this.elapsedSec + p.phase, 0, action);
        }
      }

      // Personal-space separation between active fleeing/fighting crowds
      if (p.state === 'fleeing' || p.state === 'fighting') {
        for (let j = 0; j < peds.length; j++) {
          const other = peds[j];
          if (other === p || other.state === 'knocked' || other.state === 'sitting') continue;
          const odx = p.x - other.x;
          const odz = p.z - other.z;
          const odSq = odx * odx + odz * odz;
          if (odSq > 0.0004 && odSq < 0.9 * 0.9) {
            const od = Math.sqrt(odSq);
            const push = (0.9 - od) * 0.5;
            p.x += (odx / od) * push;
            p.z += (odz / od) * push;
            p.rig.root.position.set(p.x, p.y, p.z);
          }
        }
      }

      // Personal-space separation so walking/fleeing/fighting pedestrians never clip into the player
      if (playerWalking && p.state !== 'knocked' && p.state !== 'sitting') {
        const pdx = p.x - activeX;
        const pdz = p.z - activeZ;
        const pdSq = pdx * pdx + pdz * pdz;
        if (pdSq > 0.0004 && pdSq < 0.85 * 0.85) {
          const pd = Math.sqrt(pdSq);
          const push = (0.85 - pd) * 0.55;
          p.x += (pdx / pd) * push;
          p.z += (pdz / pd) * push;
          p.rig.root.position.set(p.x, p.y, p.z);
        }
      }
    }
  }

  private updatePolicePursuit(
    dt: number,
    activeX: number,
    activeY: number,
    activeZ: number,
    playerWalking: boolean,
    ps: VehicleState,
  ) {
    const desiredCount = Math.min(this.policeUnits.length, this.wantedLevel);
    let closestNonDestroyed = 999;

    this.policeUnits.forEach((u, idx) => {
      if (idx >= desiredCount) {
        u.active = false;
        u.officerActive = false;
        return;
      }

      if (!u.active) {
        u.active = true;
        u.destroyed = false;
        u.hp = 120;
        u.officerActive = false;
        u.officerHp = 85;
        u.officerKnockTimer = 0;
        u.rig.setDamageLevel?.(1, false);
        const proj = this.worldMap.projectPoint(activeX, activeZ);
        const offsetSign = idx % 2 === 0 ? 1 : -1;
        const spawnS = this.worldMap.getSampleAtDistance(
          proj.distanceAlongTrack + offsetSign * (95 + idx * 35),
        );
        u.pos.copy(spawnS.position).addScaledVector(spawnS.right, idx % 2 === 0 ? 2.6 : -2.6);
        u.heading = Math.atan2(activeX - u.pos.x, activeZ - u.pos.z) + Math.PI;
        u.speedMs = 24;
      }

      if (u.destroyed) {
        u.respawnTimer -= dt;
        this.emitCarSmokeOrFire(u.pos.x, u.pos.y, u.pos.z, 0, true);
        if (u.respawnTimer <= 0) {
          u.active = false;
        }
        return;
      }

      const distToPlayer = Math.hypot(activeX - u.pos.x, activeZ - u.pos.z);
      if (distToPlayer < closestNonDestroyed) closestNonDestroyed = distToPlayer;

      // Flash alternating red / blue police lightbar!
      if (u.rig.lightbarMats) {
        const phaseRed = Math.floor((this.elapsedSec + idx * 0.25) * 9) % 2 === 0;
        u.rig.lightbarMats[0].emissiveIntensity = phaseRed ? 5.2 : 0.25;
        u.rig.lightbarMats[1].emissiveIntensity = phaseRed ? 0.25 : 5.2;
      }

      if (u.hp < 54) {
        this.emitCarSmokeOrFire(u.pos.x, u.pos.y, u.pos.z, u.hp, false);
      }

      // Steer cruiser toward player (forward direction is (-sin(heading), -cos(heading)))
      const desiredHeading = Math.atan2(-(activeX - u.pos.x), -(activeZ - u.pos.z));
      let dAng = desiredHeading - u.heading;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      u.heading += THREE.MathUtils.clamp(dAng, -2.4 * dt, 2.4 * dt);

      const shouldStopForFootChase = playerWalking && distToPlayer < 13.5;
      const targetSpeed = shouldStopForFootChase
        ? 0
        : Math.min(44, 26 + this.wantedLevel * 3.5);
      u.speedMs = THREE.MathUtils.damp(u.speedMs, targetSpeed, shouldStopForFootChase ? 6.5 : 2.5, dt);

      const fwdX = -Math.sin(u.heading);
      const fwdZ = -Math.cos(u.heading);
      u.pos.x = THREE.MathUtils.clamp(u.pos.x + fwdX * u.speedMs * dt, -485, 580);
      u.pos.z = THREE.MathUtils.clamp(u.pos.z + fwdZ * u.speedMs * dt, -580, 580);
      const uVel = { vx: fwdX * u.speedMs, vz: fwdZ * u.speedMs };
      if (this.resolveWorldColliders(u.pos, 1.75, uVel)) {
        u.speedMs = Math.max(2, Math.hypot(uVel.vx, uVel.vz) * 0.85);
      }

      // Cruiser vs Traffic & Parked Street Cars & Other Cruisers
      for (let tIdx = 0; tIdx < this.freeroamTraffic.length; tIdx++) {
        const tr = this.freeroamTraffic[tIdx];
        const tRad = this.getVehicleCollisionRadius(tr.spec?.bodyStyle);
        const tc = this.resolveVehiclePairCollision(u.pos, uVel, 1.85, tr.state.position, tr.state, tRad * 0.9, 0.55);
        if (tc.hit) {
          u.speedMs *= 0.65;
          tr.state.rigidBody.setTranslation({ x: tr.state.position.x, y: tr.state.position.y + 0.55, z: tr.state.position.z }, true);
        }
      }
      for (let pIdx = 0; pIdx < this.parkedStreetCars.length; pIdx++) {
        const pc = this.parkedStreetCars[pIdx];
        if (!pc.active) continue;
        const pRad = this.getVehicleCollisionRadius(pc.spec.bodyStyle);
        const pcc = this.resolveVehiclePairCollision(u.pos, uVel, 1.85, pc.pos, null, pRad * 0.88, 0.25);
        if (pcc.hit) {
          this.resolveWorldColliders(pc.pos, pRad * 0.85);
          pc.rig.root.position.copy(pc.pos);
          u.speedMs *= 0.55;
        }
      }
      for (let j = 0; j < idx; j++) {
        const otherU = this.policeUnits[j];
        if (!otherU.active || otherU.destroyed) continue;
        const odx = u.pos.x - otherU.pos.x;
        const odz = u.pos.z - otherU.pos.z;
        const odSq = odx * odx + odz * odz;
        if (odSq > 0.0004 && odSq < 3.6 * 3.6) {
          const od = Math.sqrt(odSq);
          const push = (3.6 - od) * 0.5;
          u.pos.x += (odx / od) * push;
          u.pos.z += (odz / od) * push;
          otherU.pos.x -= (odx / od) * push;
          otherU.pos.z -= (odz / od) * push;
          u.speedMs *= 0.72;
        }
      }

      u.pos.y = this.worldMap.groundHeightAt(u.pos.x, u.pos.z);

      const projU = this.worldMap.projectPoint(u.pos.x, u.pos.z);
      if (Math.hypot(u.pos.x - projU.nearestPoint.x, u.pos.z - projU.nearestPoint.z) < 12) {
        u.pos.y = projU.roadY + 0.04;
      }

      u.rig.root.position.copy(u.pos);
      u.rig.root.rotation.set(0, u.heading, 0);
      for (let w = 0; w < 4; w++) {
        u.rig.wheelSpinGroups[w].rotation.x -= u.speedMs * dt * 2.4;
      }

      // Cruiser vs Player Car collision / ramming (size-aware)
      if (!this.playerCarDestroyed) {
        const psRad = this.getVehicleCollisionRadius(this.freeroamPlayer.spec?.bodyStyle);
        const pcCol = this.resolveVehiclePairCollision(ps.position, ps, psRad * 0.9, u.pos, uVel, 1.85, 0.5);
        if (pcCol.hit) {
          ps.rigidBody.setTranslation(
            { x: ps.position.x, y: ps.position.y + 0.55, z: ps.position.z },
            true,
          );
          u.speedMs *= 0.45;
          const impact = Math.max(20, ps.speedKmh * 0.75 + u.speedMs * 2.0);
          this.damagePoliceCar(u, Math.min(48, impact * 0.35));
          this.damagePlayerCar(Math.min(24, impact * 0.16));
          this.sound.playPunchImpact(true);
          this.triggerCrowdWitnessReaction(u.pos.x, u.pos.z, 'crash');
        }
      }

      // Officer chases player on foot when cruiser pulls close to walking player
      if (playerWalking && distToPlayer < 18 && this.wastedTimer <= 0) {
        if (!u.officerActive) {
          u.officerActive = true;
          u.officerPos.set(u.pos.x + 1.8, this.walkerHeightAt(u.pos.x + 1.8, u.pos.z), u.pos.z);
          u.officerHp = 85;
          u.officerKnockTimer = 0;
        }
        if (u.officerKnockTimer > 0) {
          u.officerKnockTimer -= dt;
          u.officerRig.root.position.copy(u.officerPos);
          u.officerRig.root.rotation.set(Math.PI * 0.48, u.officerHeading, 0);
          u.officerRig.updateWalk(0, this.elapsedSec, 0, { knockedDown: true });
          if (u.officerKnockTimer <= 0) u.officerHp = 85;
        } else {
          if (u.officerAttackCooldown > 0) u.officerAttackCooldown -= dt;
          if (u.officerAttackAnimTimer > 0) u.officerAttackAnimTimer -= dt;
          const odx = activeX - u.officerPos.x;
          const odz = activeZ - u.officerPos.z;
          const oDist = Math.hypot(odx, odz) || 1;
          u.officerHeading = Math.atan2(-odx, -odz);
          let oSpd = 0;
          if (oDist > 1.7) {
            oSpd = 5.4;
            u.officerPos.x = THREE.MathUtils.clamp(u.officerPos.x + (odx / oDist) * oSpd * dt, -485, 580);
            u.officerPos.z = THREE.MathUtils.clamp(u.officerPos.z + (odz / oDist) * oSpd * dt, -580, 580);
          } else if (u.officerAttackCooldown <= 0) {
            u.officerAttackCooldown = 1.05;
            u.officerAttackAnimTimer = 0.28;
            this.applyPlayerDamage(14);
            this.sound.playPunchImpact(true);
            this.triggerCrowdWitnessReaction(u.officerPos.x, u.officerPos.z, 'fight');
          }
          // Solid world, vehicle, officer-officer, and pedestrian separation
          this.resolveWorldColliders(u.officerPos, 0.45);
          this.resolveWalkerAgainstVehicles(u.officerPos, 0.44);
          for (let j = 0; j < idx; j++) {
            const otherU = this.policeUnits[j];
            if (!otherU.active || !otherU.officerActive || otherU.officerKnockTimer > 0) continue;
            const sx = u.officerPos.x - otherU.officerPos.x;
            const sz = u.officerPos.z - otherU.officerPos.z;
            const sSq = sx * sx + sz * sz;
            if (sSq > 0.0004 && sSq < 0.92 * 0.92) {
              const sD = Math.sqrt(sSq);
              const push = (0.92 - sD) * 0.5;
              u.officerPos.x += (sx / sD) * push;
              u.officerPos.z += (sz / sD) * push;
              otherU.officerPos.x -= (sx / sD) * push;
              otherU.officerPos.z -= (sz / sD) * push;
            }
          }
          if (this.openWorld) {
            for (const ped of this.openWorld.pedestrians) {
              if (ped.state === 'knocked' || ped.state === 'sitting') continue;
              const px = u.officerPos.x - ped.x;
              const pz = u.officerPos.z - ped.z;
              const pSq = px * px + pz * pz;
              if (pSq > 0.0004 && pSq < 0.85 * 0.85) {
                const pD = Math.sqrt(pSq);
                const push = (0.85 - pD) * 0.5;
                u.officerPos.x += (px / pD) * push;
                u.officerPos.z += (pz / pD) * push;
              }
            }
          }
          u.officerPos.y = this.walkerHeightAt(u.officerPos.x, u.officerPos.z);
          u.officerRig.root.position.copy(u.officerPos);
          u.officerRig.root.rotation.set(0, u.officerHeading, 0);
          const offAction: CharacterActionState | undefined =
            u.officerAttackAnimTimer > 0
              ? { attackKind: 'hook', attackProgress: 1 - u.officerAttackAnimTimer / 0.28 }
              : undefined;
          u.officerRig.updateWalk(oSpd, this.elapsedSec + idx * 0.7, 0, offAction);
        }
      } else {
        u.officerActive = false;
      }
    });

    // Escape & Wanted Cooldown
    if (this.wantedLevel > 0) {
      if (closestNonDestroyed > 85) {
        this.wantedEvadeTimer += dt;
        if (this.wantedEvadeTimer >= 10) {
          this.wantedLevel = 0;
          this.wantedScore = 0;
          this.wantedEvadeTimer = 0;
          this.showBusinessToast('Escaped the police! Wanted cleared.');
        }
      } else {
        this.wantedEvadeTimer = Math.max(0, this.wantedEvadeTimer - dt * 1.5);
      }
    }
    void activeY;
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public nudgeWalkLook(dx: number, dy: number) {
    this.walkCamYaw -= dx * 0.007;
    this.walkerPitch = THREE.MathUtils.clamp(this.walkerPitch + dy * 0.005, -0.45, 0.52);
    if (useGameStore.getState().walkingViewMode === 'first') {
      this.walkerHeading = this.walkCamYaw;
    }
  }

  public nudgeDriveLook(dx: number, dy: number) {
    this.driveCamYawOffset = THREE.MathUtils.clamp(
      this.driveCamYawOffset - dx * 0.0065,
      -2.2,
      2.2,
    );
    this.driveCamPitchOffset = THREE.MathUtils.clamp(
      this.driveCamPitchOffset + dy * 0.0045,
      -0.22,
      0.48,
    );
    this.driveCamIdleTimer = 2.4;
  }

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.pageHidden = true;
      this.sound.setMuted(true);
      this.keys.clear();
    } else {
      this.pageHidden = false;
      this.lastTimeMs = performance.now();
      this.sound.setMuted(useGameStore.getState().muted);
    }
  };

  private handlePageHide = () => {
    this.pageHidden = true;
    this.sound.setMuted(true);
    this.keys.clear();
  };

  private handlePageShow = () => {
    this.pageHidden = false;
    this.lastTimeMs = performance.now();
    this.sound.setMuted(useGameStore.getState().muted);
  };

  private unlockAudioOnce = () => {
    this.sound.init();
    this.sound.setVolume(useGameStore.getState().audioVolume);
    window.removeEventListener('pointerdown', this.unlockAudioOnce);
    window.removeEventListener('touchstart', this.unlockAudioOnce);
  };

  private handleOrbitDown = (e: PointerEvent) => {
    if (this.orbitPointerId !== null) return;
    const store = useGameStore.getState();
    const allowShowroom = store.phase === 'setup' && store.garageTab !== 'race_setup';
    const allowWalkLook =
      store.playMode === 'freeroam' &&
      store.phase === 'racing' &&
      store.explorationMode === 'walking' &&
      !store.worldMapOpen &&
      store.activeBusinessId === null;
    if (!allowShowroom && !allowWalkLook) return;
    this.orbitPointerId = e.pointerId;
    this.isDraggingOrbit = true;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;
    this.orbitDownX = e.clientX;
    this.orbitDownY = e.clientY;
    this.orbitDownTimeMs = performance.now();
  };

  private handleOrbitMove = (e: PointerEvent) => {
    if (!this.isDraggingOrbit || e.pointerId !== this.orbitPointerId) return;
    const dx = e.clientX - this.lastDragX;
    const dy = e.clientY - this.lastDragY;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;

    const store = useGameStore.getState();
    if (store.playMode === 'freeroam' && store.explorationMode === 'walking') {
      this.nudgeWalkLook(dx, dy);
    } else {
      this.orbitAngle -= dx * 0.008;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.005, 0.05, 0.65);
    }
  };

  private handleOrbitUp = (e: PointerEvent) => {
    if (e.pointerId !== this.orbitPointerId) return;
    this.orbitPointerId = null;
    this.isDraggingOrbit = false;

    const store = useGameStore.getState();
    if (
      store.playMode === 'freeroam' &&
      store.phase === 'racing' &&
      store.explorationMode === 'walking' &&
      !store.worldMapOpen &&
      store.activeBusinessId === null
    ) {
      const moved = Math.hypot(e.clientX - this.orbitDownX, e.clientY - this.orbitDownY);
      const elapsed = performance.now() - this.orbitDownTimeMs;
      if (moved < 7 && elapsed < 280) {
        this.triggerMeleeAttack();
      }
    }
  };

  private handleOrientationResize = () => {
    this.handleResize();
    if (this.resizeTimer !== null) window.clearTimeout(this.resizeTimer);
    this.resizeTimer = window.setTimeout(() => this.handleResize(), 220);
  };

  private handleResize = () => {
    if (!this.renderer || !this.camera) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    this.keys.add(e.code);
    const store = useGameStore.getState();

    if (e.code === 'KeyC' && !e.repeat) {
      if (store.playMode === 'freeroam' && store.explorationMode === 'walking') {
        this.toggleWalkingCameraView();
      } else {
        store.cycleCamera();
      }
    } else if (e.code === 'KeyM' && !e.repeat) {
      const nextMuted = !store.muted;
      store.toggleMuted();
      this.sound.setMuted(nextMuted);
    } else if (e.code === 'KeyF' && !e.repeat && store.playMode === 'freeroam') {
      this.toggleWalkOrHouse();
    } else if (e.code === 'Tab' && !e.repeat && store.playMode === 'freeroam' && store.phase === 'racing') {
      e.preventDefault();
      store.setActiveBusinessId(null);
      store.setWorldMapOpen(!store.worldMapOpen);
    } else if (e.code === 'KeyR' && !e.repeat && store.phase === 'racing') {
      this.resetPlayerToTrack();
    } else if (e.code === 'Escape' && !e.repeat) {
      if (store.activeBusinessId !== null) {
        store.setActiveBusinessId(null);
      } else if (store.worldMapOpen) {
        store.setWorldMapOpen(false);
      } else if (store.explorationMode === 'inside_house') {
        this.exitHouseToWorld();
      } else if (store.phase === 'racing') {
        store.setPhase('paused');
      } else if (store.phase === 'paused') {
        store.setPhase('racing');
      }
    } else if (e.code === 'KeyE' && !e.repeat) {
      if (store.playMode === 'freeroam' && store.phase === 'racing') {
        if (store.worldTelemetry.nearBusinessId !== null) {
          this.interactNearbyBusiness();
        } else if (store.explorationMode === 'walking' && store.worldTelemetry.nearBench) {
          this.toggleSitNearbyBench();
        } else {
          this.interactNearbyBusiness();
        }
      } else {
        this.triggerManualShift(1);
      }
    } else if (e.code === 'KeyV' && !e.repeat && store.playMode === 'freeroam' && store.explorationMode === 'walking') {
      this.toggleWalkerCrouch();
    } else if (e.code === 'ShiftRight' && !e.repeat) {
      this.triggerManualShift(1);
    } else if ((e.code === 'KeyQ' || e.code === 'ControlLeft') && !e.repeat) {
      this.triggerManualShift(-1);
    } else if (e.code === 'KeyL' && !e.repeat && store.playMode === 'freeroam') {
      this.toggleHeadlights();
    } else if (e.code === 'KeyZ' && !e.repeat && store.playMode === 'freeroam') {
      this.setTurnSignal(this.playerTurnSignal === 'left' ? 'none' : 'left');
    } else if (e.code === 'KeyX' && !e.repeat && store.playMode === 'freeroam') {
      this.setTurnSignal(this.playerTurnSignal === 'right' ? 'none' : 'right');
    } else if (
      e.code === 'Space' &&
      !e.repeat &&
      store.playMode === 'freeroam' &&
      store.explorationMode === 'walking' &&
      store.phase === 'racing'
    ) {
      e.preventDefault();
      this.triggerJump();
    } else if (
      (e.code === 'KeyK' || e.code === 'KeyJ') &&
      !e.repeat &&
      store.playMode === 'freeroam' &&
      store.explorationMode === 'walking' &&
      store.phase === 'racing'
    ) {
      this.triggerMeleeAttack(e.code === 'KeyK' ? 'kick' : undefined);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    useGameStore.getState().setWebglError('Graphics context lost. Restoring...');
  };

  private handleContextRestored = () => {
    useGameStore.getState().setWebglError(null);
    this.lastTimeMs = performance.now();
    this.tick();
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    if (this.resizeTimer !== null) window.clearTimeout(this.resizeTimer);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleOrientationResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointermove', this.handleOrbitMove);
    window.removeEventListener('pointerup', this.handleOrbitUp);
    window.removeEventListener('pointercancel', this.handleOrbitUp);
    window.removeEventListener('pointerdown', this.unlockAudioOnce);
    window.removeEventListener('touchstart', this.unlockAudioOnce);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pagehide', this.handlePageHide);
    window.removeEventListener('pageshow', this.handlePageShow);

    if (this.renderer) {
      this.renderer.domElement.removeEventListener('pointerdown', this.handleOrbitDown);
      this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
      this.renderer.dispose();
      if (this.renderer.domElement.parentElement === this.container) {
        this.container.removeChild(this.renderer.domElement);
      }
    }

    this.composer?.dispose();
    this.showroomEnvTex?.dispose();
    this.outdoorEnvTex?.dispose();
    this.trackEnv?.dispose();
    this.openWorld?.dispose();
    this.houseInterior?.dispose();
    this.houseCarRig?.dispose();
    this.particles?.dispose();
    this.weatherParticles?.dispose();
    this.walkerRig?.dispose();
    this.showroomRacerRig?.dispose();
    this.showroomCarRig?.dispose();
    this.showroomDisposables.forEach((d) => d.dispose());
    this.racers.forEach((r) => r.rig.dispose());
    this.clearRemoteCars();
    this.freeroamPlayer?.rig.dispose();
    this.freeroamTraffic.forEach((t) => t.rig.dispose());
    this.parkedStreetCars.forEach((p) => p.rig.dispose());
    this.policeUnits.forEach((u) => {
      u.rig.dispose();
      u.officerRig.dispose();
    });
    this.sound.dispose();
  }
}
