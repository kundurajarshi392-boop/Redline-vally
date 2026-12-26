import { useEffect, useState } from 'react';

export interface ViewportInfo {
  width: number;
  height: number;
  isMobile: boolean;
  isPortrait: boolean;
  isTouchDevice: boolean;
}

function readViewport(): ViewportInfo {
  if (typeof window === 'undefined') {
    return {
      width: 1280,
      height: 720,
      isMobile: false,
      isPortrait: false,
      isTouchDevice: false,
    };
  }
  const width = window.visualViewport?.width ?? window.innerWidth;
  const height = window.visualViewport?.height ?? window.innerHeight;
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasTouch =
    coarsePointer ||
    'ontouchstart' in window ||
    (navigator.maxTouchPoints ?? 0) > 0;

  return {
    width,
    height,
    isMobile: width < 768 || (hasTouch && width < 1024),
    isPortrait: height > width,
    isTouchDevice: hasTouch,
  };
}

export function useViewport(): ViewportInfo {
  const [vp, setVp] = useState<ViewportInfo>(readViewport);

  useEffect(() => {
    const update = () => setVp(readViewport());
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);

  return vp;
}
