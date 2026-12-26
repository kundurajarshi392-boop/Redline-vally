import * as THREE from 'three';
import { WORLD_ZONES } from '../../data/phase3WorldContent';
import { TrackProjection, TrackSample } from '../track/TrackSpline';
import { WorldZoneId } from '../../types/game';

const WORLD_SAMPLE_COUNT = 900;

export class OpenWorldMap {
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly samples: TrackSample[] = [];
  public readonly totalLength: number;
  public readonly roadWidth = 16;
  public readonly outline2D: Array<{ x: number; z: number }> = [];

  constructor() {
    // Grand 7-zone loop highway connecting every region seamlessly
    const controlPoints = [
      new THREE.Vector3(0, 0.5, -380),       // Neon City Plaza
      new THREE.Vector3(-190, 1.2, -330),    // West City Expressway
      new THREE.Vector3(-395, 1.5, -180),    // Coastal Highway North
      new THREE.Vector3(-420, 1.2, 40),      // Solstice Pier Beachfront
      new THREE.Vector3(-320, 3.0, 290),     // Village Countryside
      new THREE.Vector3(-120, 4.5, 390),     // Forest Approach
      new THREE.Vector3(80, 5.0, 385),       // Timber Forest
      new THREE.Vector3(310, 4.0, 300),      // Desert Entry
      new THREE.Vector3(415, 5.5, 155),      // Red Mesa Desert
      new THREE.Vector3(415, 15.0, -90),     // Mountain Pass Climb
      new THREE.Vector3(350, 24.0, -280),    // Alpine Approach
      new THREE.Vector3(265, 28.0, -370),    // Snow Peaks Summit
      new THREE.Vector3(135, 12.0, -400),    // Descent to Neon City
    ];

    this.curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.48);
    this.totalLength = this.curve.getLength();

    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < WORLD_SAMPLE_COUNT; i++) {
      const t = i / WORLD_SAMPLE_COUNT;
      const position = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
      const normal = new THREE.Vector3().crossVectors(right, tangent).normalize();

      this.samples.push({
        index: i,
        t,
        distance: t * this.totalLength,
        position,
        tangent,
        right,
        normal,
        curvature: 0,
      });

      if (i % 5 === 0) {
        this.outline2D.push({ x: position.x, z: position.z });
      }
    }

    const stepLen = this.totalLength / WORLD_SAMPLE_COUNT;
    for (let i = 0; i < WORLD_SAMPLE_COUNT; i++) {
      const prev = this.samples[(i - 2 + WORLD_SAMPLE_COUNT) % WORLD_SAMPLE_COUNT];
      const next = this.samples[(i + 2) % WORLD_SAMPLE_COUNT];
      const curr = this.samples[i];

      const a1 = Math.atan2(prev.tangent.x, prev.tangent.z);
      const a2 = Math.atan2(next.tangent.x, next.tangent.z);
      let dAngle = a2 - a1;
      while (dAngle > Math.PI) dAngle -= Math.PI * 2;
      while (dAngle < -Math.PI) dAngle += Math.PI * 2;

      curr.curvature = Math.abs(dAngle) / (4 * stepLen);
    }
  }

  public getSampleAtDistance(distance: number): TrackSample {
    const wrapped = ((distance % this.totalLength) + this.totalLength) % this.totalLength;
    const idx = Math.floor((wrapped / this.totalLength) * WORLD_SAMPLE_COUNT) % WORLD_SAMPLE_COUNT;
    return this.samples[idx];
  }

  public projectPoint(x: number, z: number, hintIndex?: number): TrackProjection {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIndex !== undefined && hintIndex >= 0 && hintIndex < WORLD_SAMPLE_COUNT) {
      const windowRadius = 40;
      for (let offset = -windowRadius; offset <= windowRadius; offset++) {
        const idx = (hintIndex + offset + WORLD_SAMPLE_COUNT) % WORLD_SAMPLE_COUNT;
        const p = this.samples[idx].position;
        const dx = x - p.x;
        const dz = z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
    }

    if (bestDistSq > 1600) {
      bestDistSq = Infinity;
      for (let i = 0; i < WORLD_SAMPLE_COUNT; i++) {
        const p = this.samples[i].position;
        const dx = x - p.x;
        const dz = z - p.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
    }

    const s = this.samples[bestIdx];
    const nextS = this.samples[(bestIdx + 1) % WORLD_SAMPLE_COUNT];
    const segDx = nextS.position.x - s.position.x;
    const segDz = nextS.position.z - s.position.z;
    const segLenSq = segDx * segDx + segDz * segDz || 1;
    const frac = THREE.MathUtils.clamp(
      ((x - s.position.x) * segDx + (z - s.position.z) * segDz) / segLenSq,
      0,
      1,
    );

    const nearestX = THREE.MathUtils.lerp(s.position.x, nextS.position.x, frac);
    const nearestY = THREE.MathUtils.lerp(s.position.y, nextS.position.y, frac);
    const nearestZ = THREE.MathUtils.lerp(s.position.z, nextS.position.z, frac);

    const dx = x - nearestX;
    const dz = z - nearestZ;
    const lateralOffset = dx * s.right.x + dz * s.right.z;

    const stepDist = this.totalLength / WORLD_SAMPLE_COUNT;
    const distanceAlongTrack = (s.distance + frac * stepDist) % this.totalLength;

    return {
      sampleIndex: bestIdx,
      distanceAlongTrack,
      lateralOffset,
      nearestPoint: new THREE.Vector3(nearestX, nearestY, nearestZ),
      tangent: s.tangent,
      right: s.right,
      normal: s.normal,
      roadY: nearestY,
      curvature: s.curvature,
    };
  }

  public groundHeightAt(x: number, z: number): number {
    // Ocean shelf on west coast
    if (x < -490) {
      const coastDrop = THREE.MathUtils.smoothstep(-x, 490, 560);
      return THREE.MathUtils.lerp(0.8, -4.5, coastDrop);
    }

    // Coarse highway distance check
    let minRoadDistSq = Infinity;
    let nearestRoadY = 0;
    for (let i = 0; i < WORLD_SAMPLE_COUNT; i += 5) {
      const p = this.samples[i].position;
      const dx = x - p.x;
      const dz = z - p.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minRoadDistSq) {
        minRoadDistSq = dSq;
        nearestRoadY = p.y;
      }
    }

    const roadDist = Math.sqrt(minRoadDistSq);

    // Zone-shaped terrain heightfield
    const snowBump =
      Math.max(0, 1 - Math.hypot(x - 290, z + 380) / 230) * 28;
    const mountainBump =
      Math.max(0, 1 - Math.hypot(x - 410, z + 120) / 240) * 16;
    const cityFlatness =
      1 - Math.max(0, 1 - Math.hypot(x, z + 380) / 180) * 0.85;

    const rimDist = Math.hypot(x, z);
    const outerRim = Math.max(0, (rimDist - 580) * 0.12);

    const hills =
      (Math.sin(x * 0.009) * Math.cos(z * 0.009) * 7.5 +
        Math.sin(x * 0.022 + 1.1) * Math.sin(z * 0.02) * 3.2) *
      cityFlatness;

    const naturalY = Math.max(-0.5, hills + snowBump + mountainBump + outerRim);

    const innerFlat = this.roadWidth * 0.5 + 4.0;
    const outerBlend = innerFlat + 26.0;
    if (roadDist <= innerFlat) {
      return nearestRoadY - 0.08;
    }
    if (roadDist >= outerBlend) {
      return naturalY;
    }
    const alpha = THREE.MathUtils.smoothstep(roadDist, innerFlat, outerBlend);
    return THREE.MathUtils.lerp(nearestRoadY - 0.08, naturalY, alpha);
  }

  public getZoneAt(x: number, z: number): WorldZoneId {
    let bestId: WorldZoneId = 'neon-city';
    let bestDist = Infinity;
    for (const zInfo of WORLD_ZONES) {
      const d = Math.hypot(x - zInfo.centerX, z - zInfo.centerZ);
      if (d < bestDist) {
        bestDist = d;
        bestId = zInfo.id;
      }
    }
    return bestId;
  }
}
