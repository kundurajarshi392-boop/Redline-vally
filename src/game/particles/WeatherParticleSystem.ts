import * as THREE from 'three';

const WEATHER_COUNT = 520;

export class WeatherParticleSystem {
  public readonly points: THREE.Points;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.PointsMaterial;
  private readonly positions: Float32Array;
  private readonly offsets: Float32Array;
  private activeCountCap = WEATHER_COUNT;

  constructor() {
    this.positions = new Float32Array(WEATHER_COUNT * 3);
    this.offsets = new Float32Array(WEATHER_COUNT * 3);

    for (let i = 0; i < WEATHER_COUNT; i++) {
      this.offsets[i * 3] = (Math.random() - 0.5) * 70;
      this.offsets[i * 3 + 1] = Math.random() * 26;
      this.offsets[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    this.material = new THREE.PointsMaterial({
      size: 0.28,
      color: '#CBD5E1',
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  public setActiveCountCap(cap: number) {
    const next = Math.max(0, Math.min(WEATHER_COUNT, Math.floor(cap)));
    if (next === this.activeCountCap) return;
    this.activeCountCap = next;
    this.geometry.setDrawRange(0, next);
  }

  public update(
    type: 'none' | 'rain' | 'snow' | 'dust',
    centerX: number,
    centerY: number,
    centerZ: number,
    dt: number,
  ) {
    if (type === 'none' || this.activeCountCap <= 0) {
      this.points.visible = false;
      return;
    }
    this.points.visible = true;

    if (type === 'rain') {
      this.material.color.set('#BAE6FD');
      this.material.size = 0.24;
      this.material.opacity = 0.65;
    } else if (type === 'snow') {
      this.material.color.set('#F8FAFC');
      this.material.size = 0.36;
      this.material.opacity = 0.85;
    } else {
      this.material.color.set('#D99B66');
      this.material.size = 0.44;
      this.material.opacity = 0.58;
    }

    for (let i = 0; i < this.activeCountCap; i++) {
      const ix = i * 3;
      let ox = this.offsets[ix];
      let oy = this.offsets[ix + 1];
      let oz = this.offsets[ix + 2];

      if (type === 'rain') {
        oy -= 36 * dt;
        ox -= 4 * dt;
      } else if (type === 'snow') {
        oy -= 5.2 * dt;
        ox += Math.sin(oy + i) * 1.4 * dt;
      } else {
        ox += 24 * dt;
        oy -= 2.2 * dt;
      }

      if (oy < 0) oy += 26;
      if (ox > 35) ox -= 70;
      if (ox < -35) ox += 70;
      if (oz > 35) oz -= 70;
      if (oz < -35) oz += 70;

      this.offsets[ix] = ox;
      this.offsets[ix + 1] = oy;
      this.offsets[ix + 2] = oz;

      this.positions[ix] = centerX + ox;
      this.positions[ix + 1] = centerY + oy;
      this.positions[ix + 2] = centerZ + oz;
    }

    this.geometry.attributes.position.needsUpdate = true;
  }

  public dispose() {
    this.material.dispose();
    this.geometry.dispose();
  }
}
