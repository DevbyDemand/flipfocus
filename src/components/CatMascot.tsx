import { useEffect, useRef } from 'react';
import lottie from 'lottie-web/build/player/lottie_light';
import catAnimation from '../assets/cat.json';

interface CatMascotProps {
  theme: 'dark' | 'light';
}

const SHADOW_LAYERS = new Set(['Ombre', 'Queue Ombre']);

function getThemedAnimation(theme: 'dark' | 'light') {
  const data = structuredClone(catAnimation) as typeof catAnimation & {
    layers: Array<{
      nm?: string;
      ks?: { o?: { a: number; k: number } };
      shapes?: Array<{
        it?: Array<{
          ty?: string;
          c?: { a: number; k: number[] };
        }>;
      }>;
    }>;
  };

  const shadowColor =
    theme === 'dark' ? [0.02, 0.02, 0.03, 1] : [0.76, 0.74, 0.7, 1];
  const shadowOpacity = theme === 'dark' ? 50 : 60;

  for (const layer of data.layers) {
    if (layer.nm && SHADOW_LAYERS.has(layer.nm)) {
      if (layer.ks?.o) {
        layer.ks.o.k = shadowOpacity;
      }
      for (const shape of layer.shapes ?? []) {
        for (const item of shape.it ?? []) {
          if ((item.ty === 'fl' || item.ty === 'st') && item.c?.k) {
            item.c.k = shadowColor;
          }
        }
      }
    }
  }

  return data;
}

export function CatMascot({ theme }: CatMascotProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const anim = lottie.loadAnimation({
      container,
      renderer: 'svg',
      loop: !prefersReducedMotion,
      autoplay: !prefersReducedMotion,
      animationData: getThemedAnimation(theme),
      rendererSettings: {
        preserveAspectRatio: 'xMidYMax meet',
      },
    });

    if (prefersReducedMotion) {
      anim.goToAndStop(0, true);
    }

    return () => {
      anim.destroy();
    };
  }, [theme]);

  return (
    <div
      ref={containerRef}
      className="cat-mascot"
      aria-hidden="true"
    />
  );
}
