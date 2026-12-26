import { useGameStore } from '../store/useGameStore';

export function LoadingOverlay() {
  const engineReady = useGameStore((s) => s.engineReady);
  const webglError = useGameStore((s) => s.webglError);

  if (engineReady || webglError) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#090B0F] flex flex-col items-center justify-center p-6 select-none">
      <div className="w-full max-w-sm space-y-5 text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-[#11151C] border border-white/15">
          <span className="font-display text-2xl font-bold text-[#FF3B30]">RV</span>
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Redline Valley
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Initializing 3D physics, open world, and showroom audio...
          </p>
        </div>
        <div className="h-1.5 w-full bg-white/10 rounded-sm overflow-hidden">
          <div className="h-full w-2/3 bg-[#FF3B30]" />
        </div>
      </div>
    </div>
  );
}
