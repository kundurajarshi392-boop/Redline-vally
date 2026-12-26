import { GraphicsQuality } from '../../types/game';

export type MobileHardwareTier = 'low' | 'medium' | 'high';

export interface PerformanceProfileMetrics {
  tier: MobileHardwareTier;
  effectiveQuality: GraphicsQuality;
  resolutionScale: number;
  maxPixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: 512 | 1024 | 2048;
  shadowUpdateIntervalFrames: number;
  bloomEnabled: boolean;
  pedestrianDetailRadius: number;
  pedestrianUpdateStride: number;
  particleEmitRate: number;
  weatherParticleCap: number;
  fpsAvg: number;
  frameTimeAvgMs: number;
}

interface NavigatorExtended extends Navigator {
  deviceMemory?: number;
  connection?: {
    saveData?: boolean;
    effectiveType?: string;
  };
}

interface PerformanceExtended extends Performance {
  memory?: {
    usedJSHeapSize: number;
    jsHeapSizeLimit: number;
  };
}

export function detectHardwareTier(isSoftwareGl = false): MobileHardwareTier {
  if (isSoftwareGl) return 'low';
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'high';

  const nav = navigator as NavigatorExtended;
  const memGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 6;
  const cores = typeof navigator.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 6;
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const isTouch = coarse || 'ontouchstart' in window || (nav.maxTouchPoints ?? 0) > 0;
  const saveData = Boolean(nav.connection?.saveData);
  const dpr = window.devicePixelRatio || 1;
  const minDim = Math.min(window.innerWidth || 800, window.innerHeight || 600);

  if (saveData || memGb <= 2.5 || cores <= 4 || (isTouch && minDim < 380 && dpr <= 2)) {
    return 'low';
  }
  if (isTouch) {
    // High-end phones/tablets (>=6GB RAM & >=8 cores) vs typical mid-range smartphones
    if (memGb >= 6 && cores >= 8 && dpr >= 2.2) {
      return 'high';
    }
    return 'medium';
  }
  return cores >= 6 && memGb >= 4 ? 'high' : 'medium';
}

export function recommendInitialGraphicsQuality(isSoftwareGl = false): GraphicsQuality {
  const tier = detectHardwareTier(isSoftwareGl);
  if (tier === 'low') return 'low';
  if (tier === 'medium') return 'medium';
  return 'high';
}

/**
 * Monitors frame times, memory pressure, and device tier to gradually scale rendering fidelity
 * on mobile devices without abrupt visual pop or frame-hitches.
 */
export class MobilePerformanceManager {
  public readonly hardwareTier: MobileHardwareTier;
  public readonly isTouchDevice: boolean;
  private isSoftwareGl: boolean;
  private autoMode: boolean;
  private baseQuality: GraphicsQuality;

  private avgFrameMs = 16.7;
  private resolutionScale = 1.0;
  private evalTimer = 0;
  private cooldownTimer = 0;
  private dynamicBloomSuppressed = false;
  private dynamicShadowStride = 1;
  private dynamicPedRadius = 190;
  private dynamicParticleRate = 1.0;
  private frameCounter = 0;

  constructor(initialQuality: GraphicsQuality, autoMode: boolean, isSoftwareGl: boolean) {
    this.isSoftwareGl = isSoftwareGl;
    this.hardwareTier = detectHardwareTier(isSoftwareGl);
    this.isTouchDevice =
      typeof window !== 'undefined' &&
      (('ontouchstart' in window) ||
        (navigator.maxTouchPoints ?? 0) > 0 ||
        (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches));
    this.autoMode = autoMode;
    this.baseQuality = initialQuality;
    this.resetDefaultsForQuality(this.getEffectiveBaseQuality());
  }

  public setConfig(baseQuality: GraphicsQuality, autoMode: boolean) {
    this.baseQuality = baseQuality;
    this.autoMode = autoMode;
    this.resetDefaultsForQuality(this.getEffectiveBaseQuality());
  }

  private getEffectiveBaseQuality(): GraphicsQuality {
    if (this.isSoftwareGl) return 'low';
    if (!this.autoMode) return this.baseQuality;
    if (this.hardwareTier === 'low') return 'low';
    if (this.hardwareTier === 'medium') return 'medium';
    return 'high';
  }

  private resetDefaultsForQuality(q: GraphicsQuality) {
    this.dynamicBloomSuppressed = q === 'low' || q === 'medium';
    if (q === 'low') {
      this.resolutionScale = this.isTouchDevice ? 0.78 : 0.9;
      this.dynamicShadowStride = 99;
      this.dynamicPedRadius = 95;
      this.dynamicParticleRate = 0.4;
    } else if (q === 'medium') {
      this.resolutionScale = this.isTouchDevice ? 0.9 : 1.0;
      this.dynamicShadowStride = this.isTouchDevice ? 2 : 1;
      this.dynamicPedRadius = 155;
      this.dynamicParticleRate = 0.72;
    } else {
      this.resolutionScale = 1.0;
      this.dynamicShadowStride = 1;
      this.dynamicPedRadius = q === 'high' ? 205 : 255;
      this.dynamicParticleRate = 1.0;
    }
  }

  /**
   * Call once per rendered frame. Returns true if renderer pixelRatio/settings should be synced.
   */
  public recordFrame(dtSec: number): boolean {
    this.frameCounter++;
    const clampedMs = Math.min(120, Math.max(4, dtSec * 1000));
    this.avgFrameMs = this.avgFrameMs * 0.92 + clampedMs * 0.08;

    if (!this.autoMode || this.isSoftwareGl) return false;

    if (this.cooldownTimer > 0) {
      this.cooldownTimer = Math.max(0, this.cooldownTimer - dtSec);
    }
    this.evalTimer += dtSec;
    if (this.evalTimer < 1.6 || this.cooldownTimer > 0) return false;
    this.evalTimer = 0;

    let changed = false;
    const perfExt = typeof performance !== 'undefined' ? (performance as PerformanceExtended) : null;
    const heapPressure =
      perfExt?.memory && perfExt.memory.jsHeapSizeLimit > 0
        ? perfExt.memory.usedJSHeapSize / perfExt.memory.jsHeapSizeLimit > 0.82
        : false;

    // Gradual downscale when FPS drops below ~34 fps (> 29.5ms/frame) or memory pressure detected
    if (this.avgFrameMs > 29.5 || heapPressure) {
      if (!this.dynamicBloomSuppressed) {
        this.dynamicBloomSuppressed = true;
        changed = true;
      }
      if (this.resolutionScale > 0.72) {
        this.resolutionScale = Math.max(0.7, Number((this.resolutionScale - 0.08).toFixed(2)));
        changed = true;
      }
      this.dynamicShadowStride = Math.min(3, this.dynamicShadowStride + 1);
      this.dynamicPedRadius = Math.max(75, this.dynamicPedRadius - 25);
      this.dynamicParticleRate = Math.max(0.35, Number((this.dynamicParticleRate - 0.15).toFixed(2)));
      this.cooldownTimer = 2.8;
    } else if (this.avgFrameMs < 18.2 && !heapPressure) {
      // Gradual upscale headroom when consistently >55 FPS
      const targetScale = this.hardwareTier === 'low' ? 0.86 : 1.0;
      if (this.resolutionScale < targetScale) {
        this.resolutionScale = Math.min(targetScale, Number((this.resolutionScale + 0.05).toFixed(2)));
        changed = true;
      }
      this.dynamicShadowStride = Math.max(this.isTouchDevice && this.hardwareTier === 'medium' ? 2 : 1, this.dynamicShadowStride - 1);
      this.dynamicPedRadius = Math.min(210, this.dynamicPedRadius + 15);
      this.dynamicParticleRate = Math.min(1.0, Number((this.dynamicParticleRate + 0.1).toFixed(2)));
      this.cooldownTimer = 3.5;
    }
    return changed;
  }

  public shouldUpdateShadowMap(): boolean {
    if (this.dynamicShadowStride >= 99) return false;
    return this.frameCounter % this.dynamicShadowStride === 0;
  }

  public getProfile(): PerformanceProfileMetrics {
    const q = this.getEffectiveBaseQuality();
    const nativeDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const dprCap =
      q === 'low' ? 1.0 : q === 'medium' ? 1.35 : q === 'high' ? 1.75 : 2.0;
    const maxPixelRatio = this.isSoftwareGl
      ? 1
      : Math.max(0.68, Math.min(nativeDpr, dprCap) * this.resolutionScale);

    const shadowsEnabled = !this.isSoftwareGl && q !== 'low';
    const shadowMapSize: 512 | 1024 | 2048 =
      q === 'low' ? 512 : q === 'medium' ? 1024 : this.isTouchDevice ? 1024 : 2048;

    const bloomEnabled =
      !this.isSoftwareGl &&
      !this.dynamicBloomSuppressed &&
      (q === 'high' || q === 'ultra' || q === 'cinematic') &&
      (!this.isTouchDevice || this.hardwareTier === 'high');

    const weatherParticleCap =
      q === 'low' ? 160 : q === 'medium' ? 300 : this.isTouchDevice ? 380 : 520;

    return {
      tier: this.hardwareTier,
      effectiveQuality: q,
      resolutionScale: this.resolutionScale,
      maxPixelRatio,
      shadowsEnabled,
      shadowMapSize,
      shadowUpdateIntervalFrames: this.dynamicShadowStride,
      bloomEnabled,
      pedestrianDetailRadius: this.dynamicPedRadius,
      pedestrianUpdateStride: q === 'low' ? 2 : 1,
      particleEmitRate: this.dynamicParticleRate,
      weatherParticleCap,
      fpsAvg: Math.round(1000 / Math.max(4, this.avgFrameMs)),
      frameTimeAvgMs: Number(this.avgFrameMs.toFixed(1)),
    };
  }
}
