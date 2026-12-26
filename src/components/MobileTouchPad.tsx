import { useEffect, useRef, useState } from 'react';
import {
  Armchair,
  ArrowUp,
  Car,
  Crosshair,
  DoorOpen,
  Eye,
  Flame,
  Footprints,
  MessageSquare,
  Smartphone,
  Swords,
  Volume2,
  Zap,
} from 'lucide-react';
import { ControlInputs, TransmissionMode } from '../types/game';
import { requestTiltPermission, useTiltSteering } from '../hooks/useTiltSteering';

interface MobileTouchPadProps {
  mode: 'race' | 'freeroam_drive' | 'freeroam_walk' | 'house_walk';
  transmission?: TransmissionMode;
  canExitCar?: boolean;
  nearHouse?: boolean;
  nearBusiness?: boolean;
  nearStreetCar?: boolean;
  nearBench?: boolean;
  crouching?: boolean;
  sittingOnBench?: boolean;
  scale?: number;
  joystickSensitivity?: number;
  cameraSensitivity?: number;
  analogSteer?: boolean;
  tiltEnabled?: boolean;
  tiltSensitivity?: number;
  tiltInvert?: boolean;
  onToggleTilt?: (enabled: boolean) => void;
  onCameraDrag?: (dx: number, dy: number) => void;
  onTouchInput: (partial: Partial<ControlInputs>) => void;
  onManualShift?: (delta: 1 | -1) => void;
  onToggleWalkOrHouse?: () => void;
  onInteractBusiness?: () => void;
  onFight?: () => void;
  onJump?: () => void;
  onToggleCrouch?: () => void;
  onSitBench?: () => void;
}

type HeldButtonKey = 'throttle' | 'brake' | 'handbrake' | 'nitro' | 'horn';

export function MobileTouchPad({
  mode,
  transmission = 'auto',
  canExitCar = true,
  nearHouse = false,
  nearBusiness = false,
  nearStreetCar = false,
  nearBench = false,
  crouching = false,
  sittingOnBench = false,
  scale = 1,
  joystickSensitivity = 1,
  cameraSensitivity = 1,
  analogSteer = true,
  tiltEnabled = false,
  tiltSensitivity = 1,
  tiltInvert = false,
  onToggleTilt,
  onCameraDrag,
  onTouchInput,
  onManualShift,
  onToggleWalkOrHouse,
  onInteractBusiness,
  onFight,
  onJump,
  onToggleCrouch,
  onSitBench,
}: MobileTouchPadProps) {
  const isWalking = mode === 'freeroam_walk' || mode === 'house_walk';
  const clampedScale = Math.max(0.75, Math.min(1.35, scale));
  const onTouchInputRef = useRef(onTouchInput);
  onTouchInputRef.current = onTouchInput;

  // Multi-touch pointer tracking for action buttons
  const pointerMapRef = useRef<Map<number, HeldButtonKey>>(new Map());

  // Analog driving steering pad refs/state
  const steerPadRef = useRef<HTMLDivElement | null>(null);
  const steerPointerIdRef = useRef<number | null>(null);
  const steerValRef = useRef<number>(0);
  const tiltSteerRef = useRef<number>(0);
  const lastUiSteerSyncRef = useRef<number>(0);
  const [touchOverridingTilt, setTouchOverridingTilt] = useState(false);
  const [tiltDeniedNotice, setTiltDeniedNotice] = useState(false);

  // Analog walking 360 virtual joystick refs/state
  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const joyVecRef = useRef<{ x: number; y: number; autoSprint: boolean }>({
    x: 0,
    y: 0,
    autoSprint: false,
  });

  // Camera drag pad refs
  const camPointerIdRef = useRef<number | null>(null);
  const camLastPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [camDragging, setCamDragging] = useState(false);

  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number; autoSprint: boolean }>({
    x: 0,
    y: 0,
    autoSprint: false,
  });

  const [pressedState, setPressedState] = useState<{
    throttle: boolean;
    brake: boolean;
    handbrake: boolean;
    nitro: boolean;
    horn: boolean;
    steer: number;
  }>({
    throttle: false,
    brake: false,
    handbrake: false,
    nitro: false,
    horn: false,
    steer: 0,
  });

  const syncFromPointers = (throttleUi = false) => {
    let throttle = 0;
    let brake = 0;
    let handbrake = false;
    let nitro = false;
    let horn = false;

    for (const action of pointerMapRef.current.values()) {
      if (action === 'throttle') throttle = 1;
      else if (action === 'brake') brake = 1;
      else if (action === 'handbrake') handbrake = true;
      else if (action === 'nitro') nitro = true;
      else if (action === 'horn') horn = true;
    }

    const jx = joyVecRef.current.x;
    const jy = joyVecRef.current.y;
    const joySprint = isWalking && joyVecRef.current.autoSprint;
    const effectiveNitro = nitro || joySprint;

    if (mode === 'house_walk') {
      throttle = Math.max(throttle, Math.max(0, jy));
      brake = Math.max(brake, Math.max(0, -jy));
    }

    const isTouchingSteerPad = steerPointerIdRef.current !== null;
    const effectiveSteer =
      mode === 'house_walk'
        ? jx
        : isWalking
          ? 0
          : isTouchingSteerPad
            ? steerValRef.current
            : tiltEnabled
              ? tiltSteerRef.current
              : steerValRef.current;

    onTouchInputRef.current({
      throttle,
      brake,
      handbrake,
      nitro: effectiveNitro,
      horn,
      steer: effectiveSteer,
      moveX: isWalking ? jx : 0,
      moveY: isWalking ? jy : 0,
    });

    const now = performance.now();
    if (!throttleUi || now - lastUiSteerSyncRef.current >= 32) {
      lastUiSteerSyncRef.current = now;
      setPressedState({
        throttle: throttle > 0,
        brake: brake > 0,
        handbrake,
        nitro: effectiveNitro,
        horn,
        steer: effectiveSteer,
      });
    }
  };

  const {
    status: tiltStatus,
    tiltAngleDeg,
    calibrate: calibrateTilt,
  } = useTiltSteering({
    enabled: Boolean(tiltEnabled && !isWalking),
    sensitivity: tiltSensitivity,
    invert: tiltInvert,
    onSteer: (val) => {
      tiltSteerRef.current = val;
      if (steerPointerIdRef.current === null) {
        syncFromPointers(true);
      }
    },
  });

  const handleToggleTilt = async () => {
    if (!onToggleTilt) return;
    if (tiltEnabled) {
      setTiltDeniedNotice(false);
      onToggleTilt(false);
      return;
    }
    const perm = await requestTiltPermission();
    if (perm === 'denied') {
      setTiltDeniedNotice(true);
      return;
    }
    setTiltDeniedNotice(false);
    onToggleTilt(true);
  };

  // Release all held inputs cleanly if HUD unmounts or mode switches
  useEffect(() => {
    const map = pointerMapRef.current;
    return () => {
      map.clear();
      steerPointerIdRef.current = null;
      steerValRef.current = 0;
      tiltSteerRef.current = 0;
      joyPointerIdRef.current = null;
      joyVecRef.current = { x: 0, y: 0, autoSprint: false };
      camPointerIdRef.current = null;
      onTouchInputRef.current({
        throttle: 0,
        brake: 0,
        steer: 0,
        moveX: 0,
        moveY: 0,
        handbrake: false,
        nitro: false,
        horn: false,
      });
    };
  }, [mode]);

  const bindAction = (action: HeldButtonKey) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture unsupported
      }
      pointerMapRef.current.set(e.pointerId, action);
      syncFromPointers();
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault();
      pointerMapRef.current.delete(e.pointerId);
      syncFromPointers();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => {
      pointerMapRef.current.delete(e.pointerId);
      syncFromPointers();
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  // 360 Virtual Joystick handlers (Walking)
  const updateJoystickFromPointer = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxRadius = rect.width * 0.39;
    const rawDx = clientX - cx;
    const rawDy = clientY - cy;
    const dist = Math.hypot(rawDx, rawDy);
    const clampedDist = Math.min(dist, maxRadius);
    const angle = Math.atan2(rawDy, rawDx);

    const knobPxX = clampedDist * Math.cos(angle);
    const knobPxY = clampedDist * Math.sin(angle);
    const rawNorm = dist > 0.001 ? Math.min(1, dist / maxRadius) : 0;

    if (rawNorm < 0.12) {
      joyVecRef.current = { x: 0, y: 0, autoSprint: false };
      setJoyKnob({ x: knobPxX * 0.45, y: knobPxY * 0.45, autoSprint: false });
    } else {
      const deadAdjusted = (rawNorm - 0.12) / 0.88;
      const sensScaled = Math.min(1, deadAdjusted * Math.max(0.5, joystickSensitivity));
      const nx = Math.cos(angle) * sensScaled;
      const ny = -Math.sin(angle) * sensScaled; // Screen up -> +moveY forward
      const autoSprint = rawNorm > 0.88;
      joyVecRef.current = { x: nx, y: ny, autoSprint };
      setJoyKnob({ x: knobPxX, y: knobPxY, autoSprint });
    }
    syncFromPointers();
  };

  const joystickHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      joyPointerIdRef.current = e.pointerId;
      updateJoystickFromPointer(e.clientX, e.clientY);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (joyPointerIdRef.current !== e.pointerId) return;
      updateJoystickFromPointer(e.clientX, e.clientY);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      if (joyPointerIdRef.current !== e.pointerId) return;
      joyPointerIdRef.current = null;
      joyVecRef.current = { x: 0, y: 0, autoSprint: false };
      setJoyKnob({ x: 0, y: 0, autoSprint: false });
      syncFromPointers();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => {
      if (joyPointerIdRef.current !== e.pointerId) return;
      joyPointerIdRef.current = null;
      joyVecRef.current = { x: 0, y: 0, autoSprint: false };
      setJoyKnob({ x: 0, y: 0, autoSprint: false });
      syncFromPointers();
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };

  // Analog steering pad handlers (Driving)
  const updateSteerFromClientX = (clientX: number) => {
    const el = steerPadRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const norm = ((clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
    const clamped = Math.max(-1, Math.min(1, norm));

    if (!analogSteer) {
      steerValRef.current = clamped < 0 ? -1 : 1;
    } else if (Math.abs(clamped) < 0.08) {
      steerValRef.current = 0;
    } else {
      const sign = clamped < 0 ? -1 : 1;
      const mag = (Math.abs(clamped) - 0.08) / 0.92;
      steerValRef.current = sign * Math.min(1, mag * Math.max(0.55, joystickSensitivity));
    }
    syncFromPointers();
  };

  const steerHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      steerPointerIdRef.current = e.pointerId;
      if (tiltEnabled) setTouchOverridingTilt(true);
      updateSteerFromClientX(e.clientX);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (steerPointerIdRef.current !== e.pointerId) return;
      updateSteerFromClientX(e.clientX);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      if (steerPointerIdRef.current !== e.pointerId) return;
      steerPointerIdRef.current = null;
      steerValRef.current = 0;
      setTouchOverridingTilt(false);
      syncFromPointers();
    },
    onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => {
      if (steerPointerIdRef.current !== e.pointerId) return;
      steerPointerIdRef.current = null;
      steerValRef.current = 0;
      setTouchOverridingTilt(false);
      syncFromPointers();
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };

  // Camera touch-drag pad handlers
  const cameraPadHandlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!onCameraDrag) return;
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      camPointerIdRef.current = e.pointerId;
      camLastPosRef.current = { x: e.clientX, y: e.clientY };
      setCamDragging(true);
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!onCameraDrag || camPointerIdRef.current !== e.pointerId) return;
      const dx = (e.clientX - camLastPosRef.current.x) * cameraSensitivity;
      const dy = (e.clientY - camLastPosRef.current.y) * cameraSensitivity;
      camLastPosRef.current = { x: e.clientX, y: e.clientY };
      onCameraDrag(dx, dy);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (camPointerIdRef.current !== e.pointerId) return;
      camPointerIdRef.current = null;
      setCamDragging(false);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => {
      if (camPointerIdRef.current !== e.pointerId) return;
      camPointerIdRef.current = null;
      setCamDragging(false);
    },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };

  const joyDiameter = Math.round(118 * clampedScale);
  const knobDiameter = Math.round(48 * clampedScale);

  if (isWalking) {
    return (
      <div className="w-full flex items-end justify-between gap-2 pointer-events-none select-none">
        {/* Left Thumb: 360° Analog Virtual Joystick */}
        <div
          ref={joyRef}
          role="application"
          aria-label="360 Degree Movement Joystick"
          {...joystickHandlers}
          style={{ width: joyDiameter, height: joyDiameter }}
          className={`pointer-events-auto relative rounded-full border-2 flex items-center justify-center touch-none shrink-0 transition-colors ${
            joyKnob.autoSprint
              ? 'bg-cyan-950/50 border-cyan-400/75'
              : 'bg-[#0B0E14]/65 border-white/25'
          }`}
        >
          <div className="absolute inset-2.5 rounded-full border border-white/10 pointer-events-none" />
          <div
            style={{
              width: knobDiameter,
              height: knobDiameter,
              transform: `translate3d(${joyKnob.x}px, ${joyKnob.y}px, 0)`,
            }}
            className={`rounded-full border-2 shadow-lg pointer-events-none transition-colors flex items-center justify-center ${
              joyKnob.autoSprint
                ? 'bg-cyan-400 border-white text-black'
                : 'bg-white/25 border-white/75 text-white'
            }`}
          >
            {joyKnob.autoSprint && <Zap className="w-4 h-4" />}
          </div>
          {joyKnob.autoSprint && (
            <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-bold uppercase tracking-wider text-cyan-300 whitespace-nowrap">
              Sprint Lock
            </span>
          )}
        </div>

        {/* Right Side: Camera Drag Pad above Action Cluster */}
        <div className="flex flex-col items-end gap-2 touch-none">
          {onCameraDrag && (
            <div
              {...cameraPadHandlers}
              aria-label="Drag to look around"
              className={`pointer-events-auto w-36 h-14 rounded-xl border flex items-center justify-center gap-1.5 text-[11px] font-medium touch-none transition-colors ${
                camDragging
                  ? 'bg-[#0B0E14]/65 border-white/40 text-white'
                  : 'bg-[#0B0E14]/35 border-white/12 text-slate-300/80'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Drag Look</span>
            </div>
          )}

          {/* Compact Two-Row Touch Action Cluster */}
          <div
            className="pointer-events-auto flex flex-col items-end gap-1.5 touch-none"
            style={{
              transform: `scale(${clampedScale})`,
              transformOrigin: 'bottom right',
            }}
          >
            <div className="flex items-center justify-end gap-1.5">
              {nearBusiness && onInteractBusiness && (
                <button
                  type="button"
                  onClick={onInteractBusiness}
                  className="min-w-[48px] min-h-[44px] px-2.5 rounded-xl bg-[#FF3B30] border border-white/30 text-white font-semibold text-xs flex items-center justify-center gap-1 active:scale-95 transition-transform"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Talk</span>
                </button>
              )}

              {mode === 'freeroam_walk' && onToggleWalkOrHouse && (
                <button
                  type="button"
                  onClick={onToggleWalkOrHouse}
                  className="min-w-[48px] min-h-[44px] px-2.5 rounded-xl bg-[#0B0E14]/90 border border-emerald-400/50 text-emerald-300 font-semibold text-xs flex items-center justify-center gap-1 active:bg-emerald-500 active:text-black"
                >
                  {nearHouse ? <DoorOpen className="w-4 h-4" /> : <Car className="w-4 h-4" />}
                  <span>{nearHouse ? 'Enter' : nearStreetCar ? 'Take' : 'Car'}</span>
                </button>
              )}

              {(nearBench || sittingOnBench) && mode === 'freeroam_walk' && onSitBench && (
                <button
                  type="button"
                  onClick={onSitBench}
                  className={`min-w-[48px] min-h-[44px] px-2.5 rounded-xl border font-semibold text-xs flex items-center justify-center gap-1 active:scale-95 transition-transform ${
                    sittingOnBench
                      ? 'bg-emerald-500 border-white/40 text-black'
                      : 'bg-[#0B0E14]/90 border-emerald-400/50 text-emerald-300'
                  }`}
                >
                  <Armchair className="w-4 h-4" />
                  <span>{sittingOnBench ? 'Stand' : 'Sit'}</span>
                </button>
              )}

              {mode === 'freeroam_walk' && onToggleCrouch && (
                <button
                  type="button"
                  aria-label="Toggle Crouch"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onToggleCrouch();
                  }}
                  onContextMenu={(e) => e.preventDefault()}
                  className={`min-w-[48px] min-h-[44px] px-2.5 rounded-xl border font-semibold text-xs flex items-center justify-center gap-1 touch-none transition-colors ${
                    crouching
                      ? 'bg-amber-400 border-white/40 text-black'
                      : 'bg-[#0B0E14]/90 border-white/25 text-slate-200'
                  }`}
                >
                  <span>{crouching ? 'Stand' : 'Crouch'}</span>
                </button>
              )}

              <button
                type="button"
                aria-label="Sprint"
                {...bindAction('nitro')}
                className={`min-w-[52px] min-h-[44px] px-2.5 rounded-xl border font-semibold text-xs flex items-center justify-center gap-1 touch-none transition-colors ${
                  pressedState.nitro
                    ? 'bg-cyan-500 border-white/40 text-black'
                    : 'bg-[#0B0E14]/90 border-cyan-400/45 text-cyan-300'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Sprint</span>
              </button>
            </div>

            <div className="flex items-end justify-end gap-2">
              {mode === 'freeroam_walk' && onJump && (
                <button
                  type="button"
                  aria-label="Jump"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onJump();
                  }}
                  onContextMenu={(e) => e.preventDefault()}
                  className="min-w-[54px] h-[54px] px-3 rounded-xl bg-[#0B0E14]/90 border border-white/25 text-white font-semibold text-xs flex flex-col items-center justify-center gap-0.5 touch-none active:scale-95 transition-transform"
                >
                  <ArrowUp className="w-4 h-4" />
                  <span>Jump</span>
                </button>
              )}

              {mode === 'freeroam_walk' && onFight && (
                <button
                  type="button"
                  aria-label="Punch or Kick"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onFight();
                  }}
                  onContextMenu={(e) => e.preventDefault()}
                  className="min-w-[60px] h-[60px] px-3.5 rounded-xl bg-[#FF3B30]/92 border border-white/35 text-white font-bold text-xs flex flex-col items-center justify-center gap-0.5 touch-none active:scale-95 transition-transform"
                >
                  <Swords className="w-4 h-4" />
                  <span>Fight</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const steerPct = (pressedState.steer + 1) * 50;
  const steerLabel = touchOverridingTilt
    ? 'Touch Override'
    : tiltEnabled
      ? tiltStatus === 'active'
        ? `Tilt ${Math.round(tiltAngleDeg)}°`
        : tiltStatus === 'needs-permission'
          ? 'Allow Motion'
          : tiltStatus === 'unsupported'
            ? 'Touch Backup'
            : 'Tilt Ready'
      : analogSteer
        ? 'Analog Steer'
        : 'Steer';

  return (
    <div className="w-full flex items-end justify-between gap-2 pointer-events-none select-none">
      {/* Left Thumb: Tilt + Touch Hybrid Steering Cluster */}
      <div
        className="flex flex-col items-start gap-1.5 shrink-0 touch-none"
        style={{
          transform: `scale(${clampedScale})`,
          transformOrigin: 'bottom left',
        }}
      >
        {onToggleTilt && (
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleToggleTilt()}
              aria-label={tiltEnabled ? 'Disable tilt steering' : 'Enable phone tilt steering'}
              className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                tiltEnabled
                  ? tiltStatus === 'active'
                    ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200'
                    : tiltStatus === 'unsupported' || tiltStatus === 'denied'
                      ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                      : 'bg-[#FF3B30]/25 border-[#FF3B30]/75 text-white'
                  : 'bg-[#0B0E14]/82 border-white/18 text-slate-300 hover:border-white/35'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>{tiltEnabled ? 'Tilt On' : 'Tilt Steer'}</span>
            </button>

            {tiltEnabled && (
              <button
                type="button"
                onClick={calibrateTilt}
                aria-label="Recenter tilt steering"
                className="min-h-[34px] px-2 rounded-lg bg-[#0B0E14]/85 border border-white/20 text-slate-200 text-[11px] font-medium flex items-center gap-1 active:bg-white/20 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Zero</span>
              </button>
            )}

            {tiltDeniedNotice && (
              <span className="text-[10px] font-medium text-amber-300">Motion blocked</span>
            )}
            {tiltEnabled && !tiltDeniedNotice && tiltStatus === 'unsupported' && (
              <span className="text-[10px] font-medium text-amber-300">No gyro — drag pad</span>
            )}
            {tiltEnabled && !tiltDeniedNotice && tiltStatus === 'needs-permission' && (
              <button
                type="button"
                onClick={() => void handleToggleTilt()}
                className="text-[10px] font-semibold text-cyan-300 underline cursor-pointer"
              >
                Tap to allow
              </button>
            )}
          </div>
        )}

        <div
          ref={steerPadRef}
          role="slider"
          aria-label="Steering Pad"
          aria-valuemin={-1}
          aria-valuemax={1}
          aria-valuenow={Number(pressedState.steer.toFixed(2))}
          {...steerHandlers}
          className={`pointer-events-auto relative w-[168px] h-[74px] rounded-xl border flex flex-col justify-between p-2 touch-none shrink-0 transition-colors ${
            tiltEnabled && tiltStatus === 'active' && !touchOverridingTilt
              ? 'bg-[#0B0E14]/88 border-emerald-400/50'
              : 'bg-[#0B0E14]/88 border-white/20'
          }`}
        >
          <div className="flex items-center justify-between text-base font-bold px-2">
            <span className={pressedState.steer < -0.1 ? 'text-[#FF3B30]' : 'text-slate-300'}>
              ◀
            </span>
            <span
              className={`text-[10px] font-semibold uppercase tracking-wider ${
                tiltEnabled && tiltStatus === 'active' && !touchOverridingTilt
                  ? 'text-emerald-300'
                  : 'text-slate-400'
              }`}
            >
              {steerLabel}
            </span>
            <span className={pressedState.steer > 0.1 ? 'text-[#FF3B30]' : 'text-slate-300'}>
              ▶
            </span>
          </div>

          <div className="relative h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div className="absolute left-1/2 top-0 bottom-0 w-px bg-white/25" />
            <div
              style={{ left: `calc(${steerPct}% - 10px)` }}
              className={`absolute top-0 bottom-0 w-5 rounded-full transition-colors ${
                Math.abs(pressedState.steer) > 0.1
                  ? tiltEnabled && !touchOverridingTilt
                    ? 'bg-emerald-400'
                    : 'bg-[#FF3B30]'
                  : 'bg-white/60'
              }`}
            />
          </div>
        </div>
      </div>

      {/* Right Thumb: Camera Look Pad + Manual Gears + Pedals */}
      <div className="flex flex-col items-end gap-2 touch-none shrink-0">
        {onCameraDrag && (
          <div
            {...cameraPadHandlers}
            aria-label="Look around car"
            className={`pointer-events-auto w-32 h-11 rounded-xl border flex items-center justify-center gap-1.5 text-[10px] font-medium touch-none transition-colors ${
              camDragging
                ? 'bg-[#0B0E14]/65 border-white/40 text-white'
                : 'bg-[#0B0E14]/35 border-white/12 text-slate-300/80'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Cam Look</span>
          </div>
        )}

        <div
          className="pointer-events-auto flex items-end gap-1.5 sm:gap-2 touch-none shrink-0"
          style={{
            transform: `scale(${clampedScale})`,
            transformOrigin: 'bottom right',
          }}
        >
          {transmission === 'manual' && onManualShift && (
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => onManualShift(1)}
                className="w-11 h-11 rounded-lg bg-[#0B0E14]/90 border border-white/20 text-white font-bold text-xs active:bg-[#FF3B30]"
              >
                +G
              </button>
              <button
                type="button"
                onClick={() => onManualShift(-1)}
                className="w-11 h-11 rounded-lg bg-[#0B0E14]/90 border border-white/20 text-white font-bold text-xs active:bg-[#FF3B30]"
              >
                -G
              </button>
            </div>
          )}

          {mode === 'freeroam_drive' && onToggleWalkOrHouse && (
            <button
              type="button"
              onClick={onToggleWalkOrHouse}
              disabled={!canExitCar}
              aria-label="Exit car to walk"
              className="w-12 h-14 sm:w-14 rounded-xl bg-[#0B0E14]/88 border border-amber-400/45 text-amber-300 font-semibold text-[11px] flex flex-col items-center justify-center gap-0.5 disabled:opacity-35 active:bg-amber-500 active:text-black"
            >
              <Footprints className="w-4 h-4" />
              <span>Walk</span>
            </button>
          )}

          <div className="flex flex-col items-end gap-1.5">
            {/* Upper utility row: Horn / N2O / Drift */}
            <div className="flex items-center gap-1.5">
              {mode === 'freeroam_drive' && (
                <button
                  type="button"
                  aria-label="Car Horn"
                  {...bindAction('horn')}
                  className={`w-12 h-11 sm:w-13 sm:h-12 rounded-xl border font-semibold text-xs flex items-center justify-center touch-none transition-colors ${
                    pressedState.horn
                      ? 'bg-amber-400 border-white/50 text-black'
                      : 'bg-[#0B0E14]/88 border-white/20 text-slate-200'
                  }`}
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                aria-label="Nitro"
                {...bindAction('nitro')}
                className={`w-13 h-11 sm:w-14 sm:h-12 rounded-xl border font-semibold text-xs flex items-center justify-center gap-1 touch-none transition-colors ${
                  pressedState.nitro
                    ? 'bg-cyan-500 border-white/40 text-black'
                    : 'bg-[#0B0E14]/88 border-cyan-400/45 text-cyan-300'
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>N2O</span>
              </button>

              <button
                type="button"
                aria-label="Handbrake Drift"
                {...bindAction('handbrake')}
                className={`w-13 h-11 sm:w-14 sm:h-12 rounded-xl border font-semibold text-xs flex items-center justify-center touch-none transition-colors ${
                  pressedState.handbrake
                    ? 'bg-amber-500 border-white/40 text-black'
                    : 'bg-[#0B0E14]/88 border-amber-400/45 text-amber-300'
                }`}
              >
                Drift
              </button>
            </div>

            {/* Primary lower pedals: Brake + Gas */}
            <div className="flex items-end gap-1.5">
              <button
                type="button"
                aria-label="Brake and Reverse"
                {...bindAction('brake')}
                className={`w-14 h-14 sm:w-15 sm:h-16 rounded-xl border font-semibold text-xs flex items-center justify-center touch-none transition-colors ${
                  pressedState.brake
                    ? 'bg-red-600 border-white/40 text-white'
                    : 'bg-[#0B0E14]/90 border-red-400/45 text-red-300'
                }`}
              >
                Brake
              </button>
              <button
                type="button"
                aria-label="Throttle"
                {...bindAction('throttle')}
                className={`w-16 h-[72px] sm:w-[70px] sm:h-20 rounded-xl border font-bold text-sm flex items-center justify-center touch-none transition-colors ${
                  pressedState.throttle
                    ? 'bg-[#E02E24] border-white/60 text-white scale-[0.98]'
                    : 'bg-[#FF3B30]/92 border-white/25 text-white'
                }`}
              >
                Gas
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
