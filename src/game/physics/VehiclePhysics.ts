import * as THREE from 'three';
import type RAPIER_NS from '@dimforge/rapier3d-compat';
import { TrackSpline, TrackProjection } from '../track/TrackSpline';
import { CarSpec, ControlInputs, SurfaceType, TransmissionMode } from '../../types/game';

const GEAR_RATIOS = [-3.1, 0, 3.55, 2.38, 1.72, 1.30, 1.02, 0.83];

export interface PhysicsCarParams extends CarSpec {
  driftNitroMult?: number;
}

export interface VehicleState {
  id: string;
  isPlayer: boolean;
  position: THREE.Vector3;
  heading: number;
  vx: number;
  vz: number;
  yawRate: number;
  speedMs: number;
  speedKmh: number;
  steerAngle: number;
  wheelRotation: number;
  rpm: number;
  gear: number;
  nitro: number;
  isNitroActive: boolean;
  isDrifting: boolean;
  isBraking: boolean;
  isReversing: boolean;
  surface: SurfaceType;
  pitchRad: number;
  rollRad: number;
  suspensionOffset: number;
  projection: TrackProjection;
  lap: number;
  furthestSampleIdx: number;
  raceFinished: boolean;
  finishTimeMs: number | null;
  currentLapStartMs: number;
  bestLapMs: number | null;
  lastLapMs: number | null;
  topSpeedReachedKmh: number;
  driftDistanceM: number;
  wrongWay: boolean;
  rigidBody: RAPIER_NS.RigidBody;
  lastCollisionImpulse: number;
  engineTemp: number;
  brakeTemp: number;
}

export function createVehicleState(
  id: string,
  isPlayer: boolean,
  startDist: number,
  lateralOffset: number,
  spline: TrackSpline,
  rapier: typeof RAPIER_NS,
  world: RAPIER_NS.World,
  initialNitro = 100,
): VehicleState {
  const sample = spline.getSampleAtDistance(startDist);
  const pos = sample.position
    .clone()
    .addScaledVector(sample.right, lateralOffset);
  const heading = Math.atan2(-sample.tangent.x, -sample.tangent.z);

  const bodyDesc = rapier.RigidBodyDesc.dynamic()
    .setTranslation(pos.x, pos.y + 0.55, pos.z)
    .setLinearDamping(0.25)
    .setAngularDamping(4.0)
    .enabledRotations(false, true, false);
  const rigidBody = world.createRigidBody(bodyDesc);
  const halfH = heading * 0.5;
  rigidBody.setRotation({ x: 0, y: Math.sin(halfH), z: 0, w: Math.cos(halfH) }, true);

  const colliderDesc = rapier.ColliderDesc.cuboid(0.98, 0.52, 2.25)
    .setMass(1.34)
    .setRestitution(0.38)
    .setFriction(0.05);
  world.createCollider(colliderDesc, rigidBody);

  const projection = spline.projectPoint(pos.x, pos.z, sample.index);

  return {
    id,
    isPlayer,
    position: pos,
    heading,
    vx: 0,
    vz: 0,
    yawRate: 0,
    speedMs: 0,
    speedKmh: 0,
    steerAngle: 0,
    wheelRotation: 0,
    rpm: 950,
    gear: 1,
    nitro: initialNitro,
    isNitroActive: false,
    isDrifting: false,
    isBraking: false,
    isReversing: false,
    surface: 'tarmac',
    pitchRad: 0,
    rollRad: 0,
    suspensionOffset: 0,
    projection,
    lap: 1,
    furthestSampleIdx: sample.index,
    raceFinished: false,
    finishTimeMs: null,
    currentLapStartMs: 0,
    bestLapMs: null,
    lastLapMs: null,
    topSpeedReachedKmh: 0,
    driftDistanceM: 0,
    wrongWay: false,
    rigidBody,
    lastCollisionImpulse: 0,
    engineTemp: 82,
    brakeTemp: 40,
  };
}

export function buildTrackGuardrailColliders(
  spline: TrackSpline,
  rapier: typeof RAPIER_NS,
  world: RAPIER_NS.World,
): RAPIER_NS.RigidBody[] {
  const samples = spline.samples;
  const n = samples.length;
  const railDist = spline.roadWidth * 0.5 + 3.0;
  const bodies: RAPIER_NS.RigidBody[] = [];

  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i += 4) {
      const a = samples[i];
      const b = samples[(i + 4) % n];

      const ax = a.position.x + a.right.x * (side * railDist);
      const az = a.position.z + a.right.z * (side * railDist);
      const bx = b.position.x + b.right.x * (side * railDist);
      const bz = b.position.z + b.right.z * (side * railDist);

      const mx = (ax + bx) * 0.5;
      const my = (a.position.y + b.position.y) * 0.5 + 0.8;
      const mz = (az + bz) * 0.5;
      const dx = bx - ax;
      const dz = bz - az;
      const segLen = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);

      const bodyDesc = rapier.RigidBodyDesc.fixed().setTranslation(mx, my, mz);
      const body = world.createRigidBody(bodyDesc);
      const halfA = angle * 0.5;
      body.setRotation({ x: 0, y: Math.sin(halfA), z: 0, w: Math.cos(halfA) }, false);

      const colDesc = rapier.ColliderDesc.cuboid(0.45, 2.5, segLen * 0.52)
        .setRestitution(0.35)
        .setFriction(0.08);
      world.createCollider(colDesc, body);
      bodies.push(body);
    }
  }
  return bodies;
}

export function shiftGearManual(state: VehicleState, delta: 1 | -1) {
  if (delta > 0) {
    if (state.gear < 6) {
      state.gear = state.gear === -1 ? 0 : state.gear + 1;
    }
  } else {
    if (state.gear > -1) {
      state.gear = state.gear === 1 ? 0 : state.gear - 1;
    }
  }
}

export function stepVehiclePreRapier(
  v: VehicleState,
  inputs: ControlInputs,
  spec: PhysicsCarParams,
  transmission: TransmissionMode,
  spline: TrackSpline,
  dt: number,
  canDrive: boolean,
  steeringSensitivity = 0.65,
  slipstreamFactor = 0,
) {
  const rbPos = v.rigidBody.translation();
  const rbVel = v.rigidBody.linvel();

  const prevSpeed = Math.hypot(v.vx, v.vz);
  const newSpeed = Math.hypot(rbVel.x, rbVel.z);
  const speedDrop = Math.max(0, prevSpeed - newSpeed);
  v.lastCollisionImpulse = speedDrop > 4.5 ? Math.min(1, speedDrop / 25) : 0;

  v.vx = rbVel.x;
  v.vz = rbVel.z;
  v.position.set(rbPos.x, v.position.y, rbPos.z);

  v.projection = spline.projectPoint(v.position.x, v.position.z, v.projection.sampleIndex);

  const halfW = spline.roadWidth * 0.5;
  const absLat = Math.abs(v.projection.lateralOffset);
  if (absLat <= halfW) {
    v.surface = 'tarmac';
  } else if (absLat <= halfW + 1.55) {
    v.surface = 'kerb';
  } else {
    v.surface = 'offroad';
  }

  const targetY =
    absLat <= halfW + 3.2
      ? v.projection.roadY
      : spline.groundHeightAt(v.position.x, v.position.z);
  v.position.y = THREE.MathUtils.damp(v.position.y, targetY, 18, dt);

  const fwdX = -Math.sin(v.heading);
  const fwdZ = -Math.cos(v.heading);
  const rightX = Math.cos(v.heading);
  const rightZ = -Math.sin(v.heading);

  let vForward = v.vx * fwdX + v.vz * fwdZ;
  let vLateral = v.vx * rightX + v.vz * rightZ;
  const absFwd = Math.abs(vForward);

  const dotTrack = fwdX * v.projection.tangent.x + fwdZ * v.projection.tangent.z;
  v.wrongWay = canDrive && vForward > 3.5 && dotTrack < -0.35;

  if (!canDrive) {
    const targetRpm = 950 + inputs.throttle * 6100;
    v.rpm = THREE.MathUtils.damp(v.rpm, targetRpm, 9, dt);
    v.rigidBody.setTranslation({ x: v.position.x, y: v.position.y + 0.55, z: v.position.z }, true);
    v.rigidBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    v.rigidBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    return;
  }

  const speedRatio = THREE.MathUtils.clamp(absFwd / 65, 0, 1);
  const sens = THREE.MathUtils.clamp(steeringSensitivity, 0.3, 1.5);
  const baseMaxSteer = THREE.MathUtils.lerp(0.42, 0.14, speedRatio);
  const maxSteer = baseMaxSteer * (0.55 + 0.45 * sens);
  const targetSteerAngle = -inputs.steer * maxSteer;
  const steerDampRate = 5.5 + 4.5 * sens;
  v.steerAngle = THREE.MathUtils.damp(v.steerAngle, targetSteerAngle, steerDampRate, dt);

  // Nitro logic incorporating upgrade capacity & racer drift regen perk
  const usingNitro = inputs.nitro && v.nitro > 1.5 && inputs.throttle > 0.1 && v.gear >= 1;
  v.isNitroActive = usingNitro;
  if (usingNitro) {
    v.nitro = Math.max(0, v.nitro - 22 * dt);
  } else {
    const driftRegen = 15 * (spec.driftNitroMult ?? 1);
    const regenRate = v.isDrifting ? driftRegen : 3.2;
    v.nitro = Math.min(spec.nitroCapacity, v.nitro + regenRate * dt);
  }

  // Surface grip incorporating Off-Road car/perk bonus
  const offroadBase = Math.min(0.95, 0.62 * spec.offroadGrip);
  const surfaceGrip = v.surface === 'tarmac' ? 1.0 : v.surface === 'kerb' ? 0.94 : offroadBase;
  const surfaceDrag = v.surface === 'offroad' ? Math.max(0.28, 0.68 / spec.offroadGrip) : 0.14;

  const wheelCircumference = 2.2;
  const gearIdx = v.gear === -1 ? 0 : v.gear === 0 ? 1 : v.gear + 1;
  const ratio = GEAR_RATIOS[gearIdx];

  if (transmission === 'auto') {
    if (inputs.brake > 0.25 && vForward < 1.2) {
      v.gear = -1;
    } else if (v.gear === -1 && inputs.throttle > 0.2 && vForward > -0.8) {
      v.gear = 1;
    } else if (v.gear <= 0 && inputs.throttle > 0.05) {
      v.gear = 1;
    }
  }

  const speedRpm =
    v.gear === 0
      ? 950 + inputs.throttle * 6800
      : 950 + (Math.abs(vForward) / wheelCircumference) * Math.abs(ratio) * 285;

  if (transmission === 'auto' && v.gear >= 1) {
    if (speedRpm > 7650 && v.gear < 6 && inputs.throttle > 0.2) {
      v.gear += 1;
    } else if (speedRpm < 3100 && v.gear > 1) {
      v.gear -= 1;
    }
  }

  const effectiveRatio =
    v.gear === -1 ? GEAR_RATIOS[0] : v.gear === 0 ? 0 : GEAR_RATIOS[v.gear + 1];
  const wheelDrivenRpm =
    v.gear === 0
      ? 950 + inputs.throttle * 6900
      : 950 + (Math.abs(vForward) / wheelCircumference) * Math.abs(effectiveRatio) * 285;
  const slipFlare = v.isDrifting ? 650 : 0;
  v.rpm = THREE.MathUtils.damp(
    v.rpm,
    THREE.MathUtils.clamp(wheelDrivenRpm + slipFlare, 900, 8500),
    14,
    dt,
  );

  const draftBonus = Math.min(1, Math.max(0, slipstreamFactor));
  const maxSpeedMs = (spec.topSpeedKmh / 3.6) * (usingNitro ? 1.15 : 1.0) * (1 + draftBonus * 0.08);
  const torqueCurve = 0.65 + 0.45 * Math.sin(THREE.MathUtils.clamp((v.rpm - 1000) / 7200, 0, 1) * Math.PI);
  const gearBoost = v.gear >= 1 ? 1.0 + (6 - v.gear) * 0.22 : 0.85;
  const revLimiterCut = v.rpm > 8380 ? 0.15 : 1.0;
  // Heavy trucks/buses pull slower; lightweight motorcycles snap off the line cleanly
  const massInertiaScale = THREE.MathUtils.clamp(Math.sqrt(1340 / Math.max(200, spec.massKg || 1340)), 0.56, 1.24);

  // Engine & Brake Thermal Simulation (heats at redline / sustained nitro; mild power derate >116C)
  const rpmLoad = THREE.MathUtils.clamp((v.rpm - 4800) / 3700, 0, 1);
  const heatRate = (inputs.throttle * rpmLoad * 4.8 + (usingNitro ? 7.2 : 0));
  const coolRate = 1.4 + Math.min(absFwd, 55) * 0.095;
  v.engineTemp = THREE.MathUtils.clamp(v.engineTemp + (heatRate - coolRate) * dt, 72, 125);
  const thermalDerate = v.engineTemp > 116 ? 0.84 : 1.0;

  if (inputs.brake > 0.2 && absFwd > 4) {
    v.brakeTemp = Math.min(650, v.brakeTemp + inputs.brake * absFwd * 1.4 * dt);
  } else {
    v.brakeTemp = THREE.MathUtils.damp(v.brakeTemp, 45, 0.35 + absFwd * 0.02, dt);
  }

  let accelFwd = 0;
  if (v.gear === -1) {
    const revInput = Math.max(inputs.brake, inputs.throttle);
    if (vForward > -18) {
      accelFwd -= revInput * 18.0 * massInertiaScale;
    }
  } else if (v.gear > 0) {
    if (inputs.throttle > 0.02 && vForward < maxSpeedMs) {
      const nitroMult = usingNitro ? 1.48 : 1.0;
      const draftAccelMult = 1 + draftBonus * 0.14;
      accelFwd +=
        inputs.throttle *
        18.5 *
        spec.enginePower *
        massInertiaScale *
        torqueCurve *
        gearBoost *
        nitroMult *
        draftAccelMult *
        thermalDerate *
        revLimiterCut;
    }
    if (inputs.brake > 0.02) {
      if (vForward > 0.5) {
        accelFwd -= inputs.brake * 33.0 * spec.brakingPower;
      } else if (transmission === 'manual') {
        accelFwd -= inputs.brake * 2.0;
      }
    }
  } else {
    if (inputs.brake > 0.02 && absFwd > 0.2) {
      accelFwd -= Math.sign(vForward) * inputs.brake * 30.0 * spec.brakingPower;
    }
  }

  v.isBraking = inputs.brake > 0.15 && vForward > 0.8;
  v.isReversing = v.gear === -1 || vForward < -0.6;

  if (inputs.handbrake) {
    accelFwd -= Math.sign(vForward) * Math.min(absFwd * 6, 16.0);
  }

  const aeroDrag = 0.0021 * vForward * absFwd + surfaceDrag * vForward;
  vForward += (accelFwd - aeroDrag) * dt;

  const isHandbraking = inputs.handbrake && absFwd > 5;
  const lateralSpeedRatio = Math.abs(vLateral) / Math.max(absFwd, 4);
  const driftingNow = (isHandbraking || (lateralSpeedRatio > 0.24 && absFwd > 11)) && v.surface !== 'offroad';
  v.isDrifting = driftingNow;

  if (driftingNow) {
    v.driftDistanceM += Math.hypot(v.vx, v.vz) * dt;
  }

  const lateralGripStrength = (driftingNow ? 3.4 : 8.8) * surfaceGrip * spec.gripFactor;
  vLateral = THREE.MathUtils.damp(vLateral, 0, lateralGripStrength, dt);

  const wheelbase =
    spec.bodyStyle === 'bus' || spec.bodyStyle === 'firetruck'
      ? 4.3
      : spec.bodyStyle === 'truck' || spec.bodyStyle === 'ambulance'
        ? 3.45
        : spec.bodyStyle === 'motorcycle'
          ? 1.52
          : 2.72;
  const steerDirection = vForward >= -0.4 ? 1 : -1;
  const targetYawRate =
    absFwd > 0.4
      ? (Math.tan(v.steerAngle) * Math.min(absFwd, 44) / wheelbase) *
        steerDirection *
        (driftingNow ? 1.32 : 1.0) *
        (0.75 + 0.25 * surfaceGrip)
      : 0;
  v.yawRate = THREE.MathUtils.damp(v.yawRate, targetYawRate, driftingNow ? 7.5 : 13, dt);
  v.heading += v.yawRate * dt;

  const newFwdX = -Math.sin(v.heading);
  const newFwdZ = -Math.cos(v.heading);
  const newRightX = Math.cos(v.heading);
  const newRightZ = -Math.sin(v.heading);

  v.vx = newFwdX * vForward + newRightX * vLateral;
  v.vz = newFwdZ * vForward + newRightZ * vLateral;
  v.speedMs = Math.hypot(v.vx, v.vz);
  v.speedKmh = v.speedMs * 3.6;
  if (v.speedKmh > v.topSpeedReachedKmh) {
    v.topSpeedReachedKmh = v.speedKmh;
  }

  const rollStiffness = spec.suspensionStiffness;
  const targetPitch = THREE.MathUtils.clamp((accelFwd - aeroDrag) * -0.0022 / rollStiffness, -0.055, 0.065);
  // Motorcycles lean inward into corners (-yawRate) while 4-wheel vehicles roll outward
  const leanDir = spec.bodyStyle === 'motorcycle' ? -2.8 : 1.0;
  const targetRoll = THREE.MathUtils.clamp(
    (v.yawRate * Math.min(absFwd, 38) * 0.0024 * leanDir) / rollStiffness,
    spec.bodyStyle === 'motorcycle' ? -0.36 : -0.095,
    spec.bodyStyle === 'motorcycle' ? 0.36 : 0.095,
  );
  v.pitchRad = THREE.MathUtils.damp(v.pitchRad, targetPitch, 10, dt);
  v.rollRad = THREE.MathUtils.damp(v.rollRad, targetRoll, 10, dt);

  v.suspensionOffset =
    v.surface === 'kerb'
      ? Math.sin(v.wheelRotation * 3.2) * (0.018 / rollStiffness)
      : v.surface === 'offroad'
        ? Math.sin(v.wheelRotation * 2.1) * (0.025 / rollStiffness)
        : 0;

  v.wheelRotation += (vForward / 0.35) * dt;

  v.rigidBody.setTranslation({ x: v.position.x, y: v.position.y + 0.55, z: v.position.z }, true);
  v.rigidBody.setLinvel({ x: v.vx, y: 0, z: v.vz }, true);
  const halfH = v.heading * 0.5;
  v.rigidBody.setRotation({ x: 0, y: Math.sin(halfH), z: 0, w: Math.cos(halfH) }, true);
  v.rigidBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
}
