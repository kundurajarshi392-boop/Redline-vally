import * as THREE from 'three';
import { TrackLayoutId } from '../../types/game';

export interface TrackSample {
  index: number;
  t: number;
  distance: number;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  normal: THREE.Vector3;
  curvature: number;
}

export interface TrackProjection {
  sampleIndex: number;
  distanceAlongTrack: number;
  lateralOffset: number;
  nearestPoint: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  normal: THREE.Vector3;
  roadY: number;
  curvature: number;
}

const SAMPLE_COUNT = 720;

export class TrackSpline {
  public readonly layoutId: TrackLayoutId;
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly samples: TrackSample[] = [];
  public readonly totalLength: number;
  public readonly roadWidth: number;
  public readonly outline2D: Array<{ x: number; z: number }> = [];

  constructor(roadWidth = 15, layoutId: TrackLayoutId = 'canyon') {
    this.roadWidth = roadWidth;
    this.layoutId = layoutId;

    const controlPoints =
      layoutId === 'coastal'
        ? [
            new THREE.Vector3(0, 0.3, 110),
            new THREE.Vector3(0, 0.3, -135),     // Long coastal boulevard straight
            new THREE.Vector3(38, 0.8, -245),    // Harbor sweep
            new THREE.Vector3(155, 1.4, -285),   // Breakwater arc
            new THREE.Vector3(275, 1.6, -225),   // Outer headland curve
            new THREE.Vector3(315, 0.9, -95),    // Sea-wall fast chicane
            new THREE.Vector3(295, 0.6, 55),     // Boardwalk sprint
            new THREE.Vector3(240, 1.5, 175),    // Pier hairpin entry
            new THREE.Vector3(135, 2.0, 225),    // Southern bay bend
            new THREE.Vector3(70, 1.0, 170),     // Marina chicane left
            new THREE.Vector3(20, 0.5, 250),     // Promontory turn
            new THREE.Vector3(-70, 0.8, 240),    // Lighthouse corner
            new THREE.Vector3(-85, 0.5, 155),    // Final coast exit
            new THREE.Vector3(-30, 0.35, 130),
          ]
        : layoutId === 'alpine'
          ? [
              new THREE.Vector3(0, 0.2, 110),
              new THREE.Vector3(0, 0.2, -130),     // Valley launch straight
              new THREE.Vector3(22, 4.5, -255),    // Climb into timber ridge
              new THREE.Vector3(115, 12.5, -330),  // Pinecrest switchback 1
              new THREE.Vector3(240, 17.5, -285),  // Summit overlook crest
              new THREE.Vector3(310, 14.0, -180),  // Downhill S-curve 1
              new THREE.Vector3(245, 9.8, -100),   // Downhill S-curve 2
              new THREE.Vector3(320, 7.2, 15),     // High-speed timber bend
              new THREE.Vector3(280, 3.2, 145),    // Gorge descent
              new THREE.Vector3(185, 0.8, 245),    // Bridge valley bend
              new THREE.Vector3(88, 3.2, 275),     // Alpine hairpin
              new THREE.Vector3(15, 5.5, 210),     // Forest rise
              new THREE.Vector3(-58, 3.8, 265),    // Final ridge sweep
              new THREE.Vector3(-92, 1.6, 175),    // Stadium return
              new THREE.Vector3(-34, 0.4, 145),
            ]
          : [
              // Closed canyon circuit (~1.85 km) starting at (0, 0, 0) heading -Z
              new THREE.Vector3(0, 0.2, 110),
              new THREE.Vector3(0, 0.2, -130),     // Long start/finish straight
              new THREE.Vector3(28, 3.5, -245),    // Turn 1: fast right-hand climb
              new THREE.Vector3(125, 9.0, -295),   // Suncrest ridge entry
              new THREE.Vector3(235, 11.5, -255),  // Ridge sweeper
              new THREE.Vector3(285, 8.5, -165),   // Technical chicane entry
              new THREE.Vector3(220, 5.5, -85),    // Chicane apex left
              new THREE.Vector3(275, 3.0, 20),     // Chicane exit right
              new THREE.Vector3(260, -1.5, 145),   // Canyon descent
              new THREE.Vector3(185, -3.5, 225),   // Bottom valley bend
              new THREE.Vector3(95, -2.0, 195),    // Hairpin approach
              new THREE.Vector3(55, 0.0, 265),     // Wide canyon hairpin
              new THREE.Vector3(-45, 1.5, 275),    // Hairpin exit
              new THREE.Vector3(-75, 1.0, 195),    // Final sweeper onto main straight
              new THREE.Vector3(-25, 0.3, 155),
            ];

    this.curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
    this.totalLength = this.curve.getLength();

    const up = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const t = i / SAMPLE_COUNT;
      const position = this.curve.getPointAt(t);
      const tangent = this.curve.getTangentAt(t).normalize();

      // Compute flat right vector, then bank slightly into curves
      const flatRight = new THREE.Vector3().crossVectors(tangent, up).normalize();
      const normal = new THREE.Vector3().crossVectors(flatRight, tangent).normalize();

      this.samples.push({
        index: i,
        t,
        distance: t * this.totalLength,
        position,
        tangent,
        right: flatRight,
        normal,
        curvature: 0,
      });

      if (i % 4 === 0) {
        this.outline2D.push({ x: position.x, z: position.z });
      }
    }

    // Compute signed/unsigned horizontal curvature and subtle banking
    const stepLen = this.totalLength / SAMPLE_COUNT;
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const prev = this.samples[(i - 2 + SAMPLE_COUNT) % SAMPLE_COUNT];
      const next = this.samples[(i + 2) % SAMPLE_COUNT];
      const curr = this.samples[i];

      const a1 = Math.atan2(prev.tangent.x, prev.tangent.z);
      const a2 = Math.atan2(next.tangent.x, next.tangent.z);
      let dAngle = a2 - a1;
      while (dAngle > Math.PI) dAngle -= Math.PI * 2;
      while (dAngle < -Math.PI) dAngle += Math.PI * 2;

      curr.curvature = Math.abs(dAngle) / (4 * stepLen);

      // Subtle road banking (up to ~4.5 degrees) in medium/high-speed turns
      const bankAngle = THREE.MathUtils.clamp(-dAngle * 0.14, -0.075, 0.075);
      if (Math.abs(bankAngle) > 0.002) {
        curr.normal.applyAxisAngle(curr.tangent, bankAngle).normalize();
        curr.right.crossVectors(curr.tangent, curr.normal).normalize();
      }
    }
  }

  public getSampleAtDistance(distance: number): TrackSample {
    const wrapped = ((distance % this.totalLength) + this.totalLength) % this.totalLength;
    const idx = Math.floor((wrapped / this.totalLength) * SAMPLE_COUNT) % SAMPLE_COUNT;
    return this.samples[idx];
  }

  public projectPoint(x: number, z: number, hintIndex?: number): TrackProjection {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (hintIndex !== undefined && hintIndex >= 0 && hintIndex < SAMPLE_COUNT) {
      // Fast local window search
      const windowRadius = 35;
      for (let offset = -windowRadius; offset <= windowRadius; offset++) {
        const idx = (hintIndex + offset + SAMPLE_COUNT) % SAMPLE_COUNT;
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

    // Fallback global search if car jumped far away
    if (bestDistSq > 900) {
      bestDistSq = Infinity;
      for (let i = 0; i < SAMPLE_COUNT; i++) {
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
    const nextS = this.samples[(bestIdx + 1) % SAMPLE_COUNT];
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

    const stepDist = this.totalLength / SAMPLE_COUNT;
    const distanceAlongTrack = (s.distance + frac * stepDist) % this.totalLength;

    return {
      sampleIndex: bestIdx,
      distanceAlongTrack,
      lateralOffset,
      nearestPoint: new THREE.Vector3(nearestX, nearestY, nearestZ),
      tangent: s.tangent,
      right: s.right,
      normal: s.normal,
      roadY: nearestY + lateralOffset * s.right.y,
      curvature: s.curvature,
    };
  }

  /**
   * Deterministic ground height anywhere in the valley, smoothly blending
   * to the track roadbed near the asphalt so terrain never pokes through.
   */
  public groundHeightAt(x: number, z: number): number {
    // Coarse track proximity check (stride 4 = 180 points, fast at setup time)
    let minTrackDistSq = Infinity;
    let nearestTrackY = 0;
    for (let i = 0; i < SAMPLE_COUNT; i += 4) {
      const p = this.samples[i].position;
      const dx = x - p.x;
      const dz = z - p.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minTrackDistSq) {
        minTrackDistSq = dSq;
        nearestTrackY = p.y;
      }
    }

    // Refine around nearest coarse point
    const distFromCenter = Math.sqrt(minTrackDistSq);

    // Biome procedural relief
    const radialDist = Math.hypot(x - 100, z);
    const rimMountain =
      this.layoutId === 'coastal'
        ? x > 360
          ? -3.5
          : Math.max(0, (radialDist - 420) * 0.06)
        : this.layoutId === 'alpine'
          ? Math.max(0, (radialDist - 320) * 0.22)
          : Math.max(0, (radialDist - 360) * 0.13);

    const hills =
      this.layoutId === 'coastal'
        ? Math.sin(x * 0.009) * Math.cos(z * 0.009) * 3.5 +
          (x > 335 ? -(x - 335) * 0.08 : 0) +
          rimMountain
        : Math.sin(x * 0.012) * Math.cos(z * 0.011) * (this.layoutId === 'alpine' ? 12.5 : 9.5) +
          Math.sin(x * 0.029 + 1.4) * Math.sin(z * 0.025) * 4.0 +
          rimMountain * (0.75 + 0.35 * Math.sin(x * 0.015 + z * 0.015));

    const naturalHeight =
      this.layoutId === 'coastal' ? Math.max(-5.5, hills - 1.4) : hills - 2.0;

    // Flat shoulder around the track (half width ~7.5m + 4.5m shoulder)
    const innerFlat = this.roadWidth * 0.5 + 4.5;
    const blendOuter = innerFlat + 24.0;

    if (distFromCenter <= innerFlat) {
      return nearestTrackY - 0.14;
    }
    if (distFromCenter >= blendOuter) {
      return naturalHeight;
    }

    const alpha = THREE.MathUtils.smoothstep(distFromCenter, innerFlat, blendOuter);
    return THREE.MathUtils.lerp(nearestTrackY - 0.14, naturalHeight, alpha);
  }
}
