import * as THREE from 'three';
import { TrackSpline } from '../track/TrackSpline';
import { VehicleState } from '../physics/VehiclePhysics';
import { ControlInputs, DifficultyLevel, RacerProfile } from '../../types/game';

const DIFFICULTY_SCALE: Record<DifficultyLevel, number> = {
  club: 0.80,
  pro: 0.93,
  ace: 1.03,
};

export function computeAiInputs(
  ai: VehicleState,
  profile: RacerProfile,
  allVehicles: VehicleState[],
  spline: TrackSpline,
  difficulty: DifficultyLevel,
  playerTopSpeedKmh = 248,
): ControlInputs {
  const speed = ai.speedMs;
  const lookAheadDist = THREE.MathUtils.clamp(16 + speed * 0.55, 16, 44);
  const targetSample = spline.getSampleAtDistance(ai.projection.distanceAlongTrack + lookAheadDist);

  let avoidOffset = 0;
  for (const other of allVehicles) {
    if (other.id === ai.id) continue;
    const dx = other.position.x - ai.position.x;
    const dz = other.position.z - ai.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 13 && dist > 0.1) {
      const fwdX = -Math.sin(ai.heading);
      const fwdZ = -Math.cos(ai.heading);
      const aheadDot = (dx * fwdX + dz * fwdZ) / dist;
      if (aheadDot > 0.55) {
        const rightX = Math.cos(ai.heading);
        const rightZ = -Math.sin(ai.heading);
        const latRel = dx * rightX + dz * rightZ;
        avoidOffset = latRel >= 0 ? -3.4 : 3.4;
        break;
      }
    }
  }

  const desiredOffset = THREE.MathUtils.clamp(
    profile.lineOffset + avoidOffset,
    -spline.roadWidth * 0.38,
    spline.roadWidth * 0.38,
  );

  const targetX = targetSample.position.x + targetSample.right.x * desiredOffset;
  const targetZ = targetSample.position.z + targetSample.right.z * desiredOffset;

  const toTargetX = targetX - ai.position.x;
  const toTargetZ = targetZ - ai.position.z;
  const desiredHeading = Math.atan2(-toTargetX, -toTargetZ);

  let angleDiff = desiredHeading - ai.heading;
  while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
  while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

  const steer = THREE.MathUtils.clamp(-angleDiff * 1.85, -1, 1);

  let maxCurvatureAhead = 0;
  for (const probeDist of [25, 50, 80]) {
    const s = spline.getSampleAtDistance(ai.projection.distanceAlongTrack + probeDist);
    if (s.curvature > maxCurvatureAhead) {
      maxCurvatureAhead = s.curvature;
    }
  }

  // Scale rival target pace moderately with player's car class/upgrades
  const classSpeedMs = (playerTopSpeedKmh / 3.6) * 0.98;
  const pace = DIFFICULTY_SCALE[difficulty] * profile.skillMultiplier;
  const cornerGripAccel = 26 * pace * THREE.MathUtils.clamp(playerTopSpeedKmh / 248, 0.9, 1.25);
  const cornerMaxSpeed =
    maxCurvatureAhead > 0.0025
      ? Math.sqrt(cornerGripAccel / maxCurvatureAhead)
      : classSpeedMs * pace;

  const targetSpeed = Math.min(classSpeedMs * pace, cornerMaxSpeed);

  let throttle = 0;
  let brake = 0;

  if (speed > targetSpeed + 3.5) {
    brake = THREE.MathUtils.clamp((speed - targetSpeed) * 0.14, 0.2, 1);
  } else if (speed < targetSpeed) {
    throttle = THREE.MathUtils.clamp((targetSpeed - speed) * 0.25 + 0.45, 0.3, 1);
  } else {
    throttle = 0.55;
  }

  const useNitro =
    maxCurvatureAhead < 0.003 &&
    Math.abs(angleDiff) < 0.09 &&
    ai.nitro > 45 &&
    speed > 26;

  return {
    throttle,
    brake,
    steer,
    handbrake: false,
    nitro: useNitro,
  };
}

export interface TrafficSignalStopInfo {
  distanceAlongTrack: number;
  state: 'green' | 'amber' | 'red';
  pedWalkActive: boolean;
}

export type TrafficDriverStyle = 'cautious' | 'normal' | 'aggressive';

export interface TrafficObstaclePoint {
  x: number;
  z: number;
  radius: number;
  isPedestrian?: boolean;
}

export function computeFreeRoamTrafficInputs(
  ai: VehicleState,
  baseLaneOffset: number,
  allVehicles: VehicleState[],
  spline: TrackSpline,
  trafficSignals: TrafficSignalStopInfo[],
  cruiseSpeedKmh: number,
  playerState?: VehicleState,
  playerHonking = false,
  driverStyle: TrafficDriverStyle = 'normal',
  extraObstacles: TrafficObstaclePoint[] = [],
  vehicleRadius = 1.95,
): ControlInputs {
  const speed = ai.speedMs;
  const lookAheadDist = THREE.MathUtils.clamp(14 + speed * 0.6, 14, 40);
  const targetSample = spline.getSampleAtDistance(ai.projection.distanceAlongTrack + lookAheadDist);

  const fwdX = -Math.sin(ai.heading);
  const fwdZ = -Math.cos(ai.heading);
  const rightX = Math.cos(ai.heading);
  const rightZ = -Math.sin(ai.heading);

  const baseStopGap = driverStyle === 'cautious' ? 13.5 : driverStyle === 'aggressive' ? 8.5 : 10.8;
  const stopGapDist = baseStopGap + Math.max(0, vehicleRadius - 1.95) * 2.1;
  const detectRange = (driverStyle === 'cautious' ? 27 : driverStyle === 'aggressive' ? 21 : 23) + Math.max(0, vehicleRadius - 1.95) * 2.5;
  const styleSpeedMult =
    driverStyle === 'cautious' ? 0.84 : driverStyle === 'aggressive' ? 1.18 : 1.0;

  // 1. Check Red/Amber Traffic Signals ahead along loop
  let signalBrake = 0;
  for (let i = 0; i < trafficSignals.length; i++) {
    const sig = trafficSignals[i];
    if (sig.state === 'green' && !sig.pedWalkActive) continue;
    // Aggressive drivers sometimes roll through early amber lights
    if (driverStyle === 'aggressive' && sig.state === 'amber' && !sig.pedWalkActive) continue;
    const distAhead =
      (sig.distanceAlongTrack - ai.projection.distanceAlongTrack + spline.totalLength) %
      spline.totalLength;
    if (distAhead > 5.5 && distAhead < 38) {
      const stopDist = distAhead - 7.5;
      if (stopDist <= 28 && (speed > 1.5 || stopDist < 10)) {
        signalBrake = Math.max(signalBrake, THREE.MathUtils.clamp(0.45 + speed * 0.08, 0.35, 1.0));
      }
    }
  }

  // 2. Check Ahead Vehicles for Braking + Lane-Change Overtake + Yielding to Player Horn
  let avoidOffset = 0;
  let vehicleAheadSlow = false;
  const latClearance = Math.max(2.65, vehicleRadius + 1.05);
  for (const other of allVehicles) {
    if (other.id === ai.id) continue;
    const dx = other.position.x - ai.position.x;
    const dz = other.position.z - ai.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < detectRange && dist > 0.1) {
      const fwdDot = (dx * fwdX + dz * fwdZ) / dist;
      const latRel = dx * rightX + dz * rightZ;
      if (fwdDot > 0.68 && Math.abs(latRel) < latClearance) {
        if (dist < stopGapDist) vehicleAheadSlow = true;
        avoidOffset = baseLaneOffset > 0 ? -3.5 : 3.5;
        break;
      }
    }
  }

  // 2b. Yield/Brake for crossing pedestrians, parked street cars, and police cruisers
  if (extraObstacles.length > 0) {
    for (let i = 0; i < extraObstacles.length; i++) {
      const obs = extraObstacles[i];
      const dx = obs.x - ai.position.x;
      const dz = obs.z - ai.position.z;
      const dist = Math.hypot(dx, dz);
      const maxCheck = obs.isPedestrian ? 17.5 : detectRange;
      if (dist >= maxCheck || dist < 0.1) continue;
      const fwdDot = (dx * fwdX + dz * fwdZ) / dist;
      const latRel = dx * rightX + dz * rightZ;
      const obsLat = obs.isPedestrian ? vehicleRadius + 1.1 : vehicleRadius + obs.radius + 0.55;
      if (fwdDot > 0.58 && Math.abs(latRel) < obsLat) {
        const stopDist = obs.isPedestrian ? 12.5 + vehicleRadius : stopGapDist - 0.5 + obs.radius;
        if (dist < stopDist) {
          vehicleAheadSlow = true;
          signalBrake = Math.max(signalBrake, obs.isPedestrian ? 0.95 : 0.8);
          break;
        } else if (!obs.isPedestrian && avoidOffset === 0) {
          avoidOffset = latRel >= 0 ? -3.5 : 3.5;
        }
      }
    }
  }

  if (playerHonking && playerState && !avoidOffset) {
    const dx = playerState.position.x - ai.position.x;
    const dz = playerState.position.z - ai.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 28) {
      avoidOffset = driverStyle === 'cautious' ? 3.2 : 2.5;
    }
  }

  const desiredOffset = THREE.MathUtils.clamp(
    baseLaneOffset + avoidOffset,
    -spline.roadWidth * 0.39,
    spline.roadWidth * 0.39,
  );

  const targetX = targetSample.position.x + targetSample.right.x * desiredOffset;
  const targetZ = targetSample.position.z + targetSample.right.z * desiredOffset;

  const desiredHeading = Math.atan2(-(targetX - ai.position.x), -(targetZ - ai.position.z));
  let angleDiff = desiredHeading - ai.heading;
  while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
  while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

  const steer = THREE.MathUtils.clamp(-angleDiff * 1.75, -1, 1);

  let maxCurvatureAhead = 0;
  for (const probeDist of [20, 42]) {
    const s = spline.getSampleAtDistance(ai.projection.distanceAlongTrack + probeDist);
    if (s.curvature > maxCurvatureAhead) maxCurvatureAhead = s.curvature;
  }

  const baseCruiseMs = (cruiseSpeedKmh * styleSpeedMult) / 3.6;
  const cornerMaxMs =
    maxCurvatureAhead > 0.003 ? Math.sqrt(20 / maxCurvatureAhead) : baseCruiseMs;
  const targetSpeed = signalBrake > 0 || vehicleAheadSlow ? 0 : Math.min(baseCruiseMs, cornerMaxMs);

  let throttle = 0;
  let brake = signalBrake;
  if (signalBrake > 0.1 || vehicleAheadSlow) {
    brake = Math.max(brake, speed > 0.8 ? 0.85 : 0.4);
  } else if (speed > targetSpeed + 2.5) {
    brake = THREE.MathUtils.clamp((speed - targetSpeed) * 0.15, 0.2, 0.85);
  } else if (speed < targetSpeed) {
    throttle = THREE.MathUtils.clamp((targetSpeed - speed) * 0.18 + 0.32, 0.25, 0.9);
  } else {
    throttle = 0.25;
  }

  return {
    throttle,
    brake,
    steer,
    handbrake: false,
    nitro: false,
  };
}
