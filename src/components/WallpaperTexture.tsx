import { useId } from 'react';
import type { WallpaperPattern } from '../types';

interface WallpaperTextureProps {
  pattern: WallpaperPattern;
  dark: boolean;
  preview?: boolean;
}

export function WallpaperTexture({ pattern, dark, preview = false }: WallpaperTextureProps) {
  const uid = useId();
  if (pattern === 'none') return null;

  const color = dark ? '#fff' : '#000';
  const layer = 'pointer-events-none absolute inset-0 h-full w-full';
  if (pattern === 'dots' || pattern === 'grid') {
    const dots = pattern === 'dots';
    const spacing = preview ? 9 : dots ? 28 : 44;
    return (
      <span
        aria-hidden="true"
        className={layer}
        style={{
          opacity: preview ? 0.28 : dark ? 0.045 : 0.035,
          backgroundImage: dots
            ? `radial-gradient(circle at 1px 1px, ${color} 1px, transparent 0)`
            : `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px)`,
          backgroundSize: `${spacing}px ${spacing}px`,
        }}
      />
    );
  }

  if (pattern === 'stars') {
    const size = preview ? 62 : 330;
    return (
      <svg
        className={layer}
        aria-hidden="true"
        fill={color}
        opacity={preview ? 0.75 : dark ? 0.48 : 0.23}
        style={{ maskImage: preview ? undefined : 'radial-gradient(ellipse at 50% 43%, transparent 14%, black 65%)' }}
      >
        <defs>
          <path id={`${uid}-spark`} d="M0-6Q.6-.6 5 0Q.6.6 0 6Q-.6.6-5 0Q-.6-.6 0-6" />
          <pattern id={uid} width={size} height={size * 0.7} patternUnits="userSpaceOnUse" viewBox="0 0 330 231" patternTransform="rotate(-17)">
            {[[15, 76], [30, 206], [57, 114], [72, 36], [115, 143], [128, 63],
              [158, 186], [197, 12], [227, 126], [253, 81], [272, 201], [317, 42]].map(
              ([left, top], index) => (
                <circle key={left} cx={left} cy={top} r={preview ? 4 : 0.8 + (index % 3) * 0.35} opacity={0.45 + (index % 4) * 0.16} />
              ),
            )}
          </pattern>
          <pattern id={`${uid}-cluster`} width={preview ? 100 : 741} height={preview ? 64 : 475} patternUnits="userSpaceOnUse" viewBox="0 0 741 475">
            {[[73, 185, 0.7], [168, 83, 1], [244, 357, 0.6], [410, 134, 0.8],
              [529, 408, 1], [638, 264, 0.6], [691, 53, 0.55]].map(([left, top, scale]) => (
              <use key={left} href={`#${uid}-spark`} transform={`translate(${left} ${top}) scale(${scale * (preview ? 6 : 1)})`} />
            ))}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${uid})`} />
        <rect width="100%" height="100%" fill={`url(#${uid}-cluster)`} />
      </svg>
    );
  }

  return (
    <svg className={layer} viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
      {pattern === 'waves' && (
        <g fill="none" stroke={color} strokeWidth={preview ? 14 : 1.15} opacity={preview ? 0.35 : dark ? 0.13 : 0.09}>
          {Array.from({ length: preview ? 6 : 23 }, (_, index) => {
            const offset = index * (preview ? 74 : 18);
            const curve = `M-20 ${530 - offset} C230 ${560 - offset} 80 ${200 - offset / 2} 345 ${170 - offset} S675 ${140 - offset} 780 -40`;
            return (
              <g key={index}>
                <path d={curve} />
                <path d={curve} transform="rotate(180 720 450)" />
              </g>
            );
          })}
        </g>
      )}
      {pattern === 'hills' && (
        <g fill={dark ? '#030616' : '#344572'} opacity={preview ? 0.9 : dark ? 0.65 : 0.36}>
          <path opacity=".28" d="M0 624Q100 610 189 681T385 712Q505 653 625 711T897 729Q1050 670 1160 714T1440 592V900H0Z" />
          <path opacity=".42" d="M0 718Q160 653 295 739T624 777Q798 703 980 764C1176 828 1236 645 1440 673V900H0Z" />
          <path opacity=".6" d="M0 738C220 761 349 886 618 817S953 873 1160 807Q1375 736 1440 766V900H0Z" />
          <path opacity=".86" d="M0 827Q119 781 307 847T694 869C993 810 1147 945 1440 802V900H0Z" />
        </g>
      )}
    </svg>
  );
}
