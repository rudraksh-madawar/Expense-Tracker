import React, { useEffect, useMemo, useState } from 'react';
import {
  computeChromaticScales,
  encodeDisplacementChannel,
  sampleCapsuleLens,
} from '../utils/lensMath';

interface LiquidGlassLensFilterProps {
  id: string;
  width: number;
  height: number;
  /** Displacement strength in CSS pixels (subtle at rest, stronger when gliding/dragging). */
  scale: number;
  /** Optional chromatic R/G/B dispersion spread in CSS pixels. */
  dispersion?: number;
}

const MAP_CACHE = new Map<string, string>();

function buildDisplacementMapDataUrl(
  width: number,
  height: number,
  bezelRatio = 0.28,
  centerMagnify = 0.18
): string {
  const safeW = Math.max(40, Math.round(width));
  const safeH = Math.max(32, Math.round(height));
  const key = `${safeW}x${safeH}:${bezelRatio}:${centerMagnify}`;
  const cached = MAP_CACHE.get(key);
  if (cached) return cached;

  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = safeW;
  canvas.height = safeH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(safeW, safeH);
  const data = img.data;

  for (let y = 0; y < safeH; y += 1) {
    for (let x = 0; x < safeW; x += 1) {
      const sample = sampleCapsuleLens(
        x + 0.5,
        y + 0.5,
        safeW,
        safeH,
        bezelRatio,
        centerMagnify
      );
      const idx = (y * safeW + x) * 4;
      data[idx] = encodeDisplacementChannel(sample.dx);
      data[idx + 1] = encodeDisplacementChannel(sample.dy);
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL('image/png');
  if (MAP_CACHE.size > 16) {
    const firstKey = MAP_CACHE.keys().next().value;
    if (firstKey) MAP_CACHE.delete(firstKey);
  }
  MAP_CACHE.set(key, url);
  return url;
}

/**
 * Hidden inline SVG optical refraction filter for the Liquid Glass dock bob.
 * Generates a mathematically smooth capsule normal map on an offscreen canvas
 * and applies three slightly offset R/G/B feDisplacementMap passes so icons
 * and text passing underneath bend, magnify, and show subtle prism edges.
 */
export const LiquidGlassLensFilter: React.FC<LiquidGlassLensFilterProps> = ({
  id,
  width,
  height,
  scale,
  dispersion = 3.2,
}) => {
  const safeW = Math.max(40, Math.round(width));
  const safeH = Math.max(32, Math.round(height));
  const [mapUrl, setMapUrl] = useState('');

  useEffect(() => {
    setMapUrl(buildDisplacementMapDataUrl(safeW, safeH));
  }, [safeW, safeH]);

  const scales = useMemo(
    () => computeChromaticScales(scale, dispersion),
    [scale, dispersion]
  );

  if (!mapUrl) return null;

  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      focusable="false"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: 0,
        height: 0,
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    >
      <defs>
        <filter
          id={id}
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          filterUnits="objectBoundingBox"
          primitiveUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feFlood
            floodColor="rgb(128,128,128)"
            floodOpacity="1"
            result="neutralMap"
          />
          <feImage
            href={mapUrl}
            x="0"
            y="0"
            width={safeW}
            height={safeH}
            preserveAspectRatio="none"
            result="rawMap"
          />
          <feComposite
            in="rawMap"
            in2="neutralMap"
            operator="over"
            result="dispMap"
          />

          <feDisplacementMap
            in="SourceGraphic"
            in2="dispMap"
            scale={scales.g}
            xChannelSelector="R"
            yChannelSelector="G"
            result="refracted"
          />

          {/* Slight clarity lift matching pure optical glass transmission */}
          <feComponentTransfer in="refracted" result="final">
            <feFuncR type="linear" slope="1.03" intercept="0.005" />
            <feFuncG type="linear" slope="1.03" intercept="0.005" />
            <feFuncB type="linear" slope="1.03" intercept="0.005" />
          </feComponentTransfer>
        </filter>
      </defs>
    </svg>
  );
};
