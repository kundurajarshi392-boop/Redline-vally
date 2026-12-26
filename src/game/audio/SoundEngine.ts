import { GtaRadioStationId, WeatherType } from '../../types/game';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private screechGain: GainNode | null = null;
  private gravelGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;
  private weatherFilter: BiquadFilterNode | null = null;
  private weatherGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private sirenOsc: OscillatorNode | null = null;
  private sirenPanner: StereoPannerNode | null = null;
  private sirenGain: GainNode | null = null;
  private hornOsc1: OscillatorNode | null = null;
  private hornOsc2: OscillatorNode | null = null;
  private hornGain: GainNode | null = null;
  private cityGain: GainNode | null = null;
  private surfGain: GainNode | null = null;
  private outdoorFilter: BiquadFilterNode | null = null;
  private radioStation: GtaRadioStationId = 'synthwave';
  private radioNextBeatTime = 0;
  private radioStep = 0;

  private muted = false;
  private volumeScale = 1.0;
  private initialized = false;

  public init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.42 * this.volumeScale;
      master.connect(ctx.destination);
      this.masterGain = master;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 55;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 110;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 280;
      filter.Q.value = 2.4;

      const eGain = ctx.createGain();
      eGain.gain.value = 0.0;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(eGain);
      eGain.connect(master);

      osc1.start();
      osc2.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineFilter = filter;
      this.engineGain = eGain;

      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const screechSrc = ctx.createBufferSource();
      screechSrc.buffer = noiseBuf;
      screechSrc.loop = true;
      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1180;
      screechFilter.Q.value = 4.2;
      const sGain = ctx.createGain();
      sGain.gain.value = 0;
      screechSrc.connect(screechFilter);
      screechFilter.connect(sGain);
      sGain.connect(master);
      screechSrc.start();
      this.screechGain = sGain;

      const gravelSrc = ctx.createBufferSource();
      gravelSrc.buffer = noiseBuf;
      gravelSrc.loop = true;
      const gravelFilter = ctx.createBiquadFilter();
      gravelFilter.type = 'lowpass';
      gravelFilter.frequency.value = 260;
      const gGain = ctx.createGain();
      gGain.gain.value = 0;
      gravelSrc.connect(gravelFilter);
      gravelFilter.connect(gGain);
      gGain.connect(master);
      gravelSrc.start();
      this.gravelGain = gGain;

      const nitroSrc = ctx.createBufferSource();
      nitroSrc.buffer = noiseBuf;
      nitroSrc.loop = true;
      const nitroFilter = ctx.createBiquadFilter();
      nitroFilter.type = 'bandpass';
      nitroFilter.frequency.value = 640;
      nitroFilter.Q.value = 1.2;
      const nGain = ctx.createGain();
      nGain.gain.value = 0;
      nitroSrc.connect(nitroFilter);
      nitroFilter.connect(nGain);
      nGain.connect(master);
      nitroSrc.start();
      this.nitroGain = nGain;

      // Ambient weather noise layer
      const weatherSrc = ctx.createBufferSource();
      weatherSrc.buffer = noiseBuf;
      weatherSrc.loop = true;
      const wFilter = ctx.createBiquadFilter();
      wFilter.type = 'bandpass';
      wFilter.frequency.value = 700;
      wFilter.Q.value = 0.7;
      const wGain = ctx.createGain();
      wGain.gain.value = 0;
      weatherSrc.connect(wFilter);
      wFilter.connect(wGain);
      wGain.connect(master);
      weatherSrc.start();
      this.weatherFilter = wFilter;
      this.weatherGain = wGain;

      // Aerodynamic wind rush & outdoor breeze layer
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 0.85;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // Police wail siren oscillator with spatial stereo panner
      const sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'triangle';
      sirenOsc.frequency.value = 660;
      const sirenGain = ctx.createGain();
      sirenGain.gain.value = 0;
      const sirenPanner = ctx.createStereoPanner();
      sirenPanner.pan.value = 0;
      sirenOsc.connect(sirenGain);
      sirenGain.connect(sirenPanner);
      sirenPanner.connect(master);
      sirenOsc.start();
      this.sirenOsc = sirenOsc;
      this.sirenGain = sirenGain;
      this.sirenPanner = sirenPanner;

      // Dual-tone Vehicle Horn
      const hornOsc1 = ctx.createOscillator();
      hornOsc1.type = 'sawtooth';
      hornOsc1.frequency.value = 349;
      const hornOsc2 = ctx.createOscillator();
      hornOsc2.type = 'sawtooth';
      hornOsc2.frequency.value = 440;
      const hornFilter = ctx.createBiquadFilter();
      hornFilter.type = 'lowpass';
      hornFilter.frequency.value = 1450;
      const hornGain = ctx.createGain();
      hornGain.gain.value = 0;
      hornOsc1.connect(hornFilter);
      hornOsc2.connect(hornFilter);
      hornFilter.connect(hornGain);
      hornGain.connect(master);
      hornOsc1.start();
      hornOsc2.start();
      this.hornOsc1 = hornOsc1;
      this.hornOsc2 = hornOsc2;
      this.hornGain = hornGain;

      // Shared indoor/outdoor ambient filter for Urban Traffic + Coastal Surf beds
      const outdoorFilter = ctx.createBiquadFilter();
      outdoorFilter.type = 'lowpass';
      outdoorFilter.frequency.value = 1800;
      outdoorFilter.connect(master);
      this.outdoorFilter = outdoorFilter;

      // Urban City & Traffic Ambience Bed
      const citySrc = ctx.createBufferSource();
      citySrc.buffer = noiseBuf;
      citySrc.loop = true;
      const cityFilter = ctx.createBiquadFilter();
      cityFilter.type = 'lowpass';
      cityFilter.frequency.value = 210;
      const cityGain = ctx.createGain();
      cityGain.gain.value = 0;
      citySrc.connect(cityFilter);
      cityFilter.connect(cityGain);
      cityGain.connect(outdoorFilter);
      citySrc.start();
      this.cityGain = cityGain;

      // Coastal Surf Wave Bed
      const surfSrc = ctx.createBufferSource();
      surfSrc.buffer = noiseBuf;
      surfSrc.loop = true;
      const surfFilter = ctx.createBiquadFilter();
      surfFilter.type = 'bandpass';
      surfFilter.frequency.value = 460;
      surfFilter.Q.value = 0.65;
      const surfGain = ctx.createGain();
      surfGain.gain.value = 0;
      surfSrc.connect(surfFilter);
      surfFilter.connect(surfGain);
      surfGain.connect(outdoorFilter);
      surfSrc.start();
      this.surfGain = surfGain;

      this.radioNextBeatTime = ctx.currentTime + 0.05;
      this.initialized = true;
    } catch {
      // Ignore audio restriction errors
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 0.42 * this.volumeScale,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  public setVolume(volume: number) {
    this.volumeScale = Math.max(0, Math.min(1.2, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : 0.42 * this.volumeScale,
        this.ctx.currentTime,
        0.04,
      );
    }
  }

  public setRadioStation(station: GtaRadioStationId) {
    this.radioStation = station;
  }

  private stepRadioAudio(active: boolean) {
    if (!this.ctx || !this.masterGain || this.muted || !active || this.radioStation === 'off') {
      return;
    }
    const now = this.ctx.currentTime;
    if (this.radioNextBeatTime < now - 0.35) {
      this.radioNextBeatTime = now;
    }
    while (this.radioNextBeatTime < now + 0.14) {
      const t = this.radioNextBeatTime;
      const step = this.radioStep % 8;
      this.radioStep++;

      if (this.radioStation === 'synthwave') {
        const notes = [110, 110, 130.8, 146.8, 164.8, 146.8, 130.8, 98];
        this.scheduleTone(notes[step], 'sawtooth', t, 0.13, 0.042, 720);
        if (step % 2 === 0) this.scheduleTone(55, 'sine', t, 0.11, 0.068, 220);
      } else if (this.radioStation === 'rock') {
        const notes = [82.4, 82.4, 110, 98, 123.5, 110, 98, 82.4];
        this.scheduleTone(notes[step], 'square', t, 0.11, 0.032, 980);
        if (step % 4 === 0) this.scheduleTone(65, 'triangle', t, 0.14, 0.072, 300);
      } else if (this.radioStation === 'westcoast') {
        const notes = [73.4, 73.4, 146.8, 110, 73.4, 130.8, 110, 98];
        this.scheduleTone(notes[step], 'sine', t, 0.18, 0.072, 520);
        if (step % 2 === 1) this.scheduleTone(440, 'triangle', t, 0.06, 0.018, 1600);
      }
      this.radioNextBeatTime += this.radioStation === 'westcoast' ? 0.24 : 0.18;
    }
  }

  private scheduleTone(
    freq: number,
    type: OscillatorType,
    startTime: number,
    duration: number,
    gainVal: number,
    cutoff: number,
  ) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(cutoff, startTime);
    g.gain.setValueAtTime(0.001, startTime);
    g.gain.linearRampToValueAtTime(gainVal, startTime + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  public update(params: {
    rpm: number;
    throttle: number;
    isDrifting: boolean;
    isOffroad: boolean;
    speedKmh: number;
    isNitro: boolean;
    active: boolean;
    weather?: WeatherType;
    insideHouse?: boolean;
    sirenStrength?: number;
    sirenPan?: number;
    sirenDoppler?: number;
    radioActive?: boolean;
    hornActive?: boolean;
    heavyHorn?: boolean;
    cityAmbience?: number;
    surfAmbience?: number;
  }) {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.engineOsc1 ||
      !this.engineOsc2 ||
      !this.engineFilter ||
      !this.engineGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;

    if (!params.active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.05);
      this.gravelGain?.gain.setTargetAtTime(0, now, 0.05);
      this.nitroGain?.gain.setTargetAtTime(0, now, 0.05);
      this.weatherGain?.gain.setTargetAtTime(0, now, 0.1);
      this.windGain?.gain.setTargetAtTime(0, now, 0.1);
      this.sirenGain?.gain.setTargetAtTime(0, now, 0.08);
      this.hornGain?.gain.setTargetAtTime(0, now, 0.03);
      this.cityGain?.gain.setTargetAtTime(0, now, 0.15);
      this.surfGain?.gain.setTargetAtTime(0, now, 0.15);
      return;
    }

    const rpmNorm = Math.max(0, Math.min(1, (params.rpm - 900) / 7600));
    const baseFreq = 44 + rpmNorm * 145;
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.03);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.99, now, 0.03);
    this.engineFilter.frequency.setTargetAtTime(
      240 + rpmNorm * 1400 + params.throttle * 450,
      now,
      0.04,
    );
    this.engineGain.gain.setTargetAtTime(
      params.insideHouse ? 0 : 0.14 + params.throttle * 0.14,
      now,
      0.05,
    );

    const screechVol =
      params.isDrifting && params.speedKmh > 25 ? Math.min(0.22, params.speedKmh / 480) : 0;
    this.screechGain?.gain.setTargetAtTime(screechVol, now, 0.04);

    const gravelVol =
      params.isOffroad && params.speedKmh > 12 ? Math.min(0.28, params.speedKmh / 240) : 0;
    this.gravelGain?.gain.setTargetAtTime(gravelVol, now, 0.05);

    const nitroVol = params.isNitro ? 0.25 : 0;
    this.nitroGain?.gain.setTargetAtTime(nitroVol, now, 0.06);

    // Speed-responsive aerodynamic wind rush above 95 km/h
    if (this.windGain && this.windFilter) {
      const speedNorm = Math.max(0, Math.min(1, (params.speedKmh - 95) / 180));
      const windVol = params.insideHouse ? 0 : speedNorm * 0.14 + 0.012;
      this.windFilter.frequency.setTargetAtTime(280 + speedNorm * 720, now, 0.08);
      this.windGain.gain.setTargetAtTime(windVol, now, 0.08);
    }

    // Weather ambient loop
    if (this.weatherGain && this.weatherFilter) {
      const w = params.weather || 'sunny';
      const indoorMute = params.insideHouse ? 0.25 : 1.0;
      if (w === 'rain' || w === 'thunderstorm') {
        this.weatherFilter.frequency.setTargetAtTime(w === 'thunderstorm' ? 950 : 1250, now, 0.2);
        this.weatherGain.gain.setTargetAtTime((w === 'thunderstorm' ? 0.16 : 0.1) * indoorMute, now, 0.2);
      } else if (w === 'dust-storm' || w === 'snow') {
        this.weatherFilter.frequency.setTargetAtTime(360, now, 0.2);
        this.weatherGain.gain.setTargetAtTime(0.08 * indoorMute, now, 0.2);
      } else {
        this.weatherGain.gain.setTargetAtTime(0, now, 0.2);
      }
    }

    // Police pursuit siren (wail sweep 540Hz <-> 920Hz + stereo pan + Doppler pitch factor)
    if (this.sirenOsc && this.sirenGain) {
      const sStr = params.sirenStrength || 0;
      if (sStr > 0.02 && !params.insideHouse) {
        const doppler = Math.max(0.84, Math.min(1.18, params.sirenDoppler ?? 1.0));
        const wail = (730 + Math.sin(now * 4.4) * 190) * doppler;
        this.sirenOsc.frequency.setTargetAtTime(wail, now, 0.04);
        this.sirenGain.gain.setTargetAtTime(Math.min(0.11, sStr * 0.11), now, 0.06);
        if (this.sirenPanner) {
          this.sirenPanner.pan.setTargetAtTime(
            Math.max(-0.95, Math.min(0.95, params.sirenPan ?? 0)),
            now,
            0.06,
          );
        }
      } else {
        this.sirenGain.gain.setTargetAtTime(0, now, 0.08);
      }
    }

    this.stepRadioAudio(Boolean(params.radioActive && !params.insideHouse));

    // Dual-tone Car / Truck Air Horn
    if (this.hornOsc1 && this.hornOsc2 && this.hornGain) {
      if (params.hornActive && !params.insideHouse) {
        this.hornOsc1.frequency.setTargetAtTime(params.heavyHorn ? 185 : 349, now, 0.02);
        this.hornOsc2.frequency.setTargetAtTime(params.heavyHorn ? 233 : 440, now, 0.02);
        this.hornGain.gain.setTargetAtTime(0.18, now, 0.015);
      } else {
        this.hornGain.gain.setTargetAtTime(0, now, 0.03);
      }
    }

    // Muffled indoor low-pass cutoff when walking inside safehouses
    if (this.outdoorFilter) {
      this.outdoorFilter.frequency.setTargetAtTime(params.insideHouse ? 320 : 2100, now, 0.18);
    }

    // Subtle Urban City / Traffic Ambience
    if (this.cityGain) {
      const cityVol = params.insideHouse ? 0.012 : Math.max(0, Math.min(0.055, (params.cityAmbience || 0) * 0.055));
      this.cityGain.gain.setTargetAtTime(cityVol, now, 0.25);
    }

    // Ocean Coastal Surf Roll
    if (this.surfGain) {
      const wavePulse = 0.72 + Math.sin(now * 0.65) * 0.28;
      const surfVol = params.insideHouse
        ? 0.004
        : Math.max(0, Math.min(0.075, (params.surfAmbience || 0) * 0.075 * wavePulse));
      this.surfGain.gain.setTargetAtTime(surfVol, now, 0.25);
    }
  }

  public playCountdownTone(isGo: boolean) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = isGo ? 880 : 440;
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.42 : 0.18));
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.45 : 0.2));
  }

  public playTokenPickup() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.14);
    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playCollision(intensity: number) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.16);
    g.gain.setValueAtTime(Math.min(0.5, 0.15 + intensity * 0.35), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playPunchImpact(heavy = false) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 185 : 150, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + (heavy ? 0.14 : 0.1));
    g.gain.setValueAtTime(heavy ? 0.42 : 0.3, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.16 : 0.12));
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playExplosion() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Sub-bass boom
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 0.72);
    oGain.gain.setValueAtTime(0.55, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.8);

    // Noise blast roar
    const bufSize = Math.floor(this.ctx.sampleRate * 0.85);
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) ch[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(950, now);
    flt.frequency.exponentialRampToValueAtTime(140, now + 0.75);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.52, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.82);
    src.connect(flt);
    flt.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
  }

  public playFootstep(surface: 'tarmac' | 'grass' | 'indoor', sprint = false) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const baseFreq = surface === 'grass' ? 92 : surface === 'indoor' ? 125 : 148;
    osc.frequency.setValueAtTime(baseFreq * (0.94 + Math.random() * 0.12), now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.065);
    g.gain.setValueAtTime(sprint ? 0.14 : 0.085, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  public playThunder() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const bufSize = Math.floor(this.ctx.sampleRate * 1.9);
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      const env = Math.pow(1 - i / bufSize, 1.35);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(640, now);
    flt.frequency.exponentialRampToValueAtTime(75, now + 1.8);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.9);
    src.connect(flt);
    flt.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
  }

  public dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
  }
}
