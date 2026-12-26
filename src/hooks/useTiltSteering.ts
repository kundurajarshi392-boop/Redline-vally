import { useCallback, useEffect, useRef, useState } from 'react';

export type TiltSensorStatus =
  | 'off'
  | 'waiting'
  | 'active'
  | 'needs-permission'
  | 'denied'
  | 'unsupported';

interface DeviceOrientationStaticWithPermission {
  new (type: string, eventInitDict?: DeviceOrientationEventInit): DeviceOrientationEvent;
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

function getOrientationConstructor(): DeviceOrientationStaticWithPermission | null {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
    return null;
  }
  return window.DeviceOrientationEvent as unknown as DeviceOrientationStaticWithPermission;
}

export function isTiltPermissionRequired(): boolean {
  const ctor = getOrientationConstructor();
  return typeof ctor?.requestPermission === 'function';
}

export async function requestTiltPermission(): Promise<'granted' | 'denied' | 'unsupported'> {
  const ctor = getOrientationConstructor();
  if (!ctor) return 'unsupported';
  if (typeof ctor.requestPermission !== 'function') {
    return 'granted';
  }
  try {
    const res = await ctor.requestPermission();
    return res === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

function getScreenAngle(): number {
  if (typeof window === 'undefined') return 0;
  const screenAngle = window.screen?.orientation?.angle;
  if (typeof screenAngle === 'number' && !Number.isNaN(screenAngle)) {
    return ((screenAngle % 360) + 360) % 360;
  }
  const legacy = (window as unknown as { orientation?: number }).orientation;
  if (typeof legacy === 'number' && !Number.isNaN(legacy)) {
    return ((legacy % 360) + 360) % 360;
  }
  return 0;
}

function wrapDeltaDeg(deg: number): number {
  let d = deg;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

/**
 * Computes raw left/right steering angle in degrees from device orientation,
 * normalized for portrait (0/180) and landscape-left/right (90/270).
 * Negative = steer left, positive = steer right.
 */
function extractSteeringAngleDeg(beta: number, gamma: number, screenAngle: number): number {
  if (screenAngle >= 45 && screenAngle < 135) {
    // Landscape-left (phone top is on the left side): tilt left side down -> beta goes negative
    return beta;
  }
  if (screenAngle >= 225 && screenAngle < 315) {
    // Landscape-right (phone top is on the right side): tilt left side down -> beta goes positive
    return -beta;
  }
  if (screenAngle >= 135 && screenAngle < 225) {
    // Portrait upside down
    return -gamma;
  }
  // Standard portrait: tilt left -> gamma negative, tilt right -> gamma positive
  return gamma;
}

interface UseTiltSteeringOptions {
  enabled: boolean;
  sensitivity?: number;
  invert?: boolean;
  onSteer: (steer: number) => void;
}

export function useTiltSteering({
  enabled,
  sensitivity = 1.0,
  invert = false,
  onSteer,
}: UseTiltSteeringOptions) {
  const [status, setStatus] = useState<TiltSensorStatus>(enabled ? 'waiting' : 'off');
  const [tiltAngleDeg, setTiltAngleDeg] = useState(0);

  const onSteerRef = useRef(onSteer);
  onSteerRef.current = onSteer;

  const sensRef = useRef(sensitivity);
  sensRef.current = sensitivity;

  const invertRef = useRef(invert);
  invertRef.current = invert;

  const zeroOffsetRef = useRef<number | null>(null);
  const lastRawRef = useRef<number | null>(null);
  const smoothedRef = useRef(0);
  const lastUiPushRef = useRef(0);
  const receivedSampleRef = useRef(false);

  const calibrate = useCallback(() => {
    if (lastRawRef.current !== null) {
      zeroOffsetRef.current = lastRawRef.current;
    } else {
      zeroOffsetRef.current = null;
    }
    smoothedRef.current = 0;
    setTiltAngleDeg(0);
    onSteerRef.current(0);
  }, []);

  useEffect(() => {
    if (!enabled) {
      smoothedRef.current = 0;
      zeroOffsetRef.current = null;
      lastRawRef.current = null;
      receivedSampleRef.current = false;
      setTiltAngleDeg(0);
      setStatus('off');
      onSteerRef.current(0);
      return;
    }

    const ctor = getOrientationConstructor();
    if (!ctor) {
      setStatus('unsupported');
      return;
    }

    receivedSampleRef.current = false;
    zeroOffsetRef.current = null;
    smoothedRef.current = 0;
    setStatus('waiting');

    let cancelled = false;
    let activeListenerAttached = false;

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (cancelled) return;
      if (typeof e.beta !== 'number' || typeof e.gamma !== 'number') return;

      const angle = getScreenAngle();
      const rawDeg = extractSteeringAngleDeg(e.beta, e.gamma, angle);
      if (!Number.isFinite(rawDeg)) return;

      lastRawRef.current = rawDeg;

      if (!receivedSampleRef.current) {
        receivedSampleRef.current = true;
        // Auto-calibrate around the player's current holding tilt (clamped softly so flat/upright works naturally)
        zeroOffsetRef.current = Math.abs(rawDeg) > 12 ? rawDeg : 0;
        setStatus('active');
      }

      const zero = zeroOffsetRef.current ?? 0;
      let deltaDeg = wrapDeltaDeg(rawDeg - zero);
      if (invertRef.current) deltaDeg = -deltaDeg;

      // Deadzone to suppress natural hand tremor
      const deadzoneDeg = 2.2;
      const maxAngleDeg = Math.max(14, Math.min(42, 26 / Math.max(0.6, sensRef.current)));

      let target = 0;
      const absDeg = Math.abs(deltaDeg);
      if (absDeg > deadzoneDeg) {
        const normalized = Math.min(1, (absDeg - deadzoneDeg) / (maxAngleDeg - deadzoneDeg));
        const curved = Math.pow(normalized, 1.15);
        target = (deltaDeg < 0 ? -1 : 1) * curved;
      }

      // EMA smoothing keeps steering snappy while eliminating jitter
      const smoothed = smoothedRef.current * 0.66 + target * 0.34;
      smoothedRef.current = Math.abs(smoothed) < 0.008 && target === 0 ? 0 : smoothed;

      onSteerRef.current(smoothedRef.current);

      const now = performance.now();
      if (now - lastUiPushRef.current > 45) {
        lastUiPushRef.current = now;
        setTiltAngleDeg(deltaDeg);
      }
    };

    const handleOrientationChange = () => {
      // Reset calibration baseline when phone rotates between landscape-left / right
      zeroOffsetRef.current = null;
      receivedSampleRef.current = false;
      smoothedRef.current = 0;
      onSteerRef.current(0);
    };

    const attach = () => {
      if (cancelled || activeListenerAttached) return;
      activeListenerAttached = true;
      window.addEventListener('deviceorientation', handleOrientation, true);
      window.addEventListener('orientationchange', handleOrientationChange);
      window.screen?.orientation?.addEventListener?.('change', handleOrientationChange);
    };

    // Detect devices/desktops with no orientation events after a short grace period
    const timeoutId = window.setTimeout(() => {
      if (!cancelled && !receivedSampleRef.current && activeListenerAttached) {
        setStatus('unsupported');
      }
    }, 1500);

    // If iOS requires explicit permission and wasn't granted yet, probe gracefully via listener only if allowed
    if (isTiltPermissionRequired()) {
      // Listen first only after user taps Tilt button (which calls requestTiltPermission)
      // Still attach in case permission was already granted earlier in this session.
      attach();
      const probeTimer = window.setTimeout(() => {
        if (!cancelled && !receivedSampleRef.current) {
          setStatus('needs-permission');
        }
      }, 650);
      return () => {
        cancelled = true;
        window.clearTimeout(timeoutId);
        window.clearTimeout(probeTimer);
        window.removeEventListener('deviceorientation', handleOrientation, true);
        window.removeEventListener('orientationchange', handleOrientationChange);
        window.screen?.orientation?.removeEventListener?.('change', handleOrientationChange);
        smoothedRef.current = 0;
        onSteerRef.current(0);
      };
    }

    attach();

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      window.removeEventListener('deviceorientation', handleOrientation, true);
      window.removeEventListener('orientationchange', handleOrientationChange);
      window.screen?.orientation?.removeEventListener?.('change', handleOrientationChange);
      smoothedRef.current = 0;
      onSteerRef.current(0);
    };
  }, [enabled]);

  return {
    status,
    tiltAngleDeg,
    calibrate,
  };
}
