import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  g: number;
  b: number;
}

const MAX_PARTICLES = 260;
let sharedSmokeSprite: THREE.CanvasTexture | null = null;

function getSharedSmokeSprite(): THREE.CanvasTexture {
  if (sharedSmokeSprite) return sharedSmokeSprite;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  sharedSmokeSprite = new THREE.CanvasTexture(canvas);
  sharedSmokeSprite.colorSpace = THREE.SRGBColorSpace;
  return sharedSmokeSprite;
}

export class ParticleSystem {
  public readonly points: THREE.Points;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.PointsMaterial;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly slots: ParticleSlot[] = [];
  private cursor = 0;
  private activeCountCap = MAX_PARTICLES;

  constructor() {
    this.positions = new Float32Array(MAX_PARTICLES * 3);
    this.colors = new Float32Array(MAX_PARTICLES * 3);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.slots.push({
        active: false,
        life: 0,
        maxLife: 1,
        x: 0,
        y: -500,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        r: 1,
        g: 1,
        b: 1,
      });
      this.positions[i * 3 + 1] = -500;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));

    this.material = new THREE.PointsMaterial({
      size: 1.15,
      map: getSharedSmokeSprite(),
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
  }

  public setActiveCountCap(cap: number) {
    const next = Math.max(16, Math.min(MAX_PARTICLES, Math.floor(cap)));
    if (next === this.activeCountCap) return;
    this.activeCountCap = next;
    this.cursor = this.cursor % next;
    this.geometry.setDrawRange(0, next);
  }

  public emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    maxLife = 0.65,
  ) {
    const slot = this.slots[this.cursor];
    this.cursor = (this.cursor + 1) % this.activeCountCap;

    slot.active = true;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.r = r;
    slot.g = g;
    slot.b = b;
  }

  public update(dt: number) {
    let anyChanged = false;
    for (let i = 0; i < this.activeCountCap; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      anyChanged = true;

      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        this.positions[i * 3 + 1] = -500;
        continue;
      }

      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vy += 0.8 * dt; // Gentle drift rise

      const fade = s.life / s.maxLife;
      this.positions[i * 3] = s.x;
      this.positions[i * 3 + 1] = s.y;
      this.positions[i * 3 + 2] = s.z;

      this.colors[i * 3] = s.r * fade;
      this.colors[i * 3 + 1] = s.g * fade;
      this.colors[i * 3 + 2] = s.b * fade;
    }

    if (anyChanged) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.color.needsUpdate = true;
    }
  }

  public dispose() {
    this.material.dispose();
    this.geometry.dispose();
  }
}
