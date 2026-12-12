import { useEffect, useRef } from 'react';
import { describeWeather } from '../lib/weather';

interface WeatherAmbientLayerProps {
  weatherCode?: number;
  enabled: boolean;
  isDark: boolean;
  onPhotoBg: boolean;
}

interface RainStreak {
  x: number;
  y: number;
  depth: number; // 0 (far) .. 1 (near)
  len: number;
  speed: number;
  alpha: number;
  width: number;
}

interface RainRipple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
}

interface BokehOrb {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  phase: number;
  alpha: number;
}

interface SnowParticle {
  x: number;
  y: number;
  depth: number;
  r: number;
  speedY: number;
  phase1: number;
  phase2: number;
  sway: number;
  alpha: number;
}

interface LightMote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  alpha: number;
}

interface MistVeil {
  x: number;
  y: number;
  rx: number;
  ry: number;
  speed: number;
  phase: number;
  alpha: number;
}

export function WeatherAmbientLayer({
  weatherCode,
  enabled,
  isDark,
  onPhotoBg,
}: WeatherAmbientLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!enabled || weatherCode === undefined) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { kind } = describeWeather(weatherCode);
    const brightSurface = !isDark && !onPhotoBg;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    // --- Rain & Storm: 3-depth silk streaks + window bokeh + delicate ripples ---
    const isRainy = kind === 'rain' || kind === 'storm';
    const streakCount = kind === 'storm' ? 92 : 64;
    const streaks: RainStreak[] = isRainy
      ? Array.from({ length: streakCount }, () => {
          const depth = Math.pow(Math.random(), 1.35); // More fine background streaks
          return {
            x: Math.random() * (width + 260) - 100,
            y: Math.random() * height,
            depth,
            len: 22 + depth * (kind === 'storm' ? 56 : 46),
            speed: (kind === 'storm' ? 6.5 : 4.2) + depth * (kind === 'storm' ? 9.5 : 7.2),
            alpha: (brightSurface ? 0.08 : 0.06) + depth * (brightSurface ? 0.24 : 0.22),
            width: 0.45 + depth * 0.95,
          };
        })
      : [];

    const ripples: RainRipple[] = [];

    const bokehOrbs: BokehOrb[] = isRainy
      ? Array.from({ length: 14 }, (_, i) => {
          // Keep bokeh softly framing the outer perimeter so center text stays crystal clear
          const side = i % 2 === 0 ? Math.random() * 0.24 : 0.76 + Math.random() * 0.24;
          return {
            x: width * side,
            y: Math.random() * height,
            r: 18 + Math.random() * 44,
            vy: 0.08 + Math.random() * 0.16,
            vx: -0.04 + Math.random() * 0.08,
            phase: Math.random() * Math.PI * 2,
            alpha: (brightSurface ? 0.05 : 0.035) + Math.random() * 0.045,
          };
        })
      : [];

    // --- Snow: multi-depth soft bokeh flakes with dual-frequency organic drift ---
    const flakes: SnowParticle[] =
      kind === 'snow'
        ? Array.from({ length: 72 }, () => {
            const depth = Math.random();
            return {
              x: Math.random() * width,
              y: Math.random() * height,
              depth,
              r: 1.5 + depth * 4.2,
              speedY: 0.35 + depth * 0.95,
              phase1: Math.random() * Math.PI * 2,
              phase2: Math.random() * Math.PI * 2,
              sway: 0.22 + depth * 0.55,
              alpha: (brightSurface ? 0.18 : 0.14) + depth * 0.38,
            };
          })
        : [];

    // --- Sun: subtle volumetric light shafts + floating crystalline motes ---
    const motes: LightMote[] =
      kind === 'sun'
        ? Array.from({ length: 26 }, () => ({
            x: width * (0.35 + Math.random() * 0.65),
            y: Math.random() * height * 0.72,
            r: 1.2 + Math.random() * 2.8,
            vx: -0.14 - Math.random() * 0.12,
            vy: 0.06 + Math.random() * 0.14,
            phase: Math.random() * Math.PI * 2,
            alpha: (brightSurface ? 0.18 : 0.15) + Math.random() * 0.22,
          }))
        : [];

    // --- Cloud & Fog: silk-like atmospheric mist ribbons ---
    const veils: MistVeil[] =
      kind === 'cloud' || kind === 'fog'
        ? Array.from({ length: kind === 'fog' ? 7 : 5 }, (_, idx) => ({
            x: (width / 4) * idx - 120,
            y:
              kind === 'fog'
                ? height * (0.22 + (idx % 4) * 0.19)
                : height * (0.08 + (idx % 3) * 0.14),
            rx: 320 + Math.random() * 260,
            ry: (kind === 'fog' ? 110 : 85) + Math.random() * 70,
            speed: (kind === 'fog' ? 0.12 : 0.18) + Math.random() * 0.14,
            phase: Math.random() * Math.PI * 2,
            alpha: (kind === 'fog' ? 0.065 : 0.045) + Math.random() * 0.035,
          }))
        : [];

    // Distant storm sheet-lightning state
    let stormGlow = 0;
    let stormOriginX = width * 0.7;
    let nextStormAt = performance.now() + 4500 + Math.random() * 6000;

    let rafId = 0;
    let lastTime = performance.now();
    let paused = document.hidden;

    const onVisibility = () => {
      paused = document.hidden;
      if (!paused) lastTime = performance.now();
    };
    document.addEventListener('visibilitychange', onVisibility);

    const frame = (now: number) => {
      rafId = window.requestAnimationFrame(frame);
      if (paused) return;

      const dt = Math.min((now - lastTime) / 16.667, 2.5);
      lastTime = now;
      ctx.clearRect(0, 0, width, height);

      if (isRainy) {
        const slope = kind === 'storm' ? -0.22 : -0.13;
        const streakColor = brightSurface ? '71, 118, 210' : '186, 226, 255';
        const tipColor = brightSurface ? '99, 145, 235' : '224, 242, 254';

        // 1. Subtle cool top atmospheric veil
        const skyGrad = ctx.createLinearGradient(0, 0, 0, height * 0.42);
        skyGrad.addColorStop(
          0,
          brightSurface
            ? 'rgba(148, 178, 224, 0.07)'
            : 'rgba(56, 102, 168, 0.08)',
        );
        skyGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, width, height * 0.42);

        // 2. Soft window-edge moisture bokeh
        for (const orb of bokehOrbs) {
          orb.phase += 0.008 * dt;
          orb.y += orb.vy * dt;
          orb.x += orb.vx * dt;
          if (orb.y - orb.r > height) {
            orb.y = -orb.r;
          }
          const a = orb.alpha * (0.7 + 0.3 * Math.sin(orb.phase));
          const g = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.r);
          g.addColorStop(0, `rgba(${tipColor}, ${a})`);
          g.addColorStop(0.65, `rgba(${streakColor}, ${a * 0.35})`);
          g.addColorStop(1, `rgba(${streakColor}, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // 3. Tapered optical-blur rain streaks (gradient tail -> luminous droplet tip)
        ctx.lineCap = 'round';
        for (const s of streaks) {
          const dx = slope * s.speed * dt;
          const dy = s.speed * dt;
          s.x += dx;
          s.y += dy;

          if (s.y - s.len > height) {
            if (s.depth > 0.42 && Math.random() < 0.32 && ripples.length < 18) {
              ripples.push({
                x: s.x,
                y: height - 6 - Math.random() * 24,
                r: 1.5,
                maxR: 12 + s.depth * 14,
                alpha: s.alpha * 0.65,
              });
            }
            s.y = -Math.random() * 90;
            s.x = Math.random() * (width + 260) - 80;
          }

          const tailX = s.x - slope * s.len;
          const tailY = s.y - s.len;

          const grad = ctx.createLinearGradient(tailX, tailY, s.x, s.y);
          grad.addColorStop(0, `rgba(${streakColor}, 0)`);
          grad.addColorStop(0.75, `rgba(${streakColor}, ${s.alpha * 0.72})`);
          grad.addColorStop(1, `rgba(${tipColor}, ${s.alpha})`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = s.width;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(s.x, s.y);
          ctx.stroke();
        }

        // 4. Poetic concentric horizon ripples
        for (let i = ripples.length - 1; i >= 0; i--) {
          const rp = ripples[i];
          const progress = rp.r / rp.maxR;
          rp.r += (0.52 - progress * 0.28) * dt;
          rp.alpha *= Math.pow(0.945, dt);
          if (rp.r >= rp.maxR || rp.alpha < 0.008) {
            ripples.splice(i, 1);
            continue;
          }
          ctx.strokeStyle = `rgba(${tipColor}, ${rp.alpha})`;
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.26, 0, 0, Math.PI * 2);
          ctx.stroke();

          if (rp.r > 5) {
            ctx.strokeStyle = `rgba(${streakColor}, ${rp.alpha * 0.45})`;
            ctx.beginPath();
            ctx.ellipse(rp.x, rp.y, rp.r * 0.56, rp.r * 0.14, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        // 5. Distant localized cloud-sheet glow for storms
        if (kind === 'storm') {
          if (now >= nextStormAt) {
            stormGlow = 0.22;
            stormOriginX = width * (0.2 + Math.random() * 0.6);
            nextStormAt = now + 5500 + Math.random() * 7500;
          }
          if (stormGlow > 0.004) {
            const lg = ctx.createRadialGradient(
              stormOriginX,
              -40,
              20,
              stormOriginX,
              height * 0.15,
              Math.max(width, height) * 0.55,
            );
            lg.addColorStop(0, `rgba(216, 228, 255, ${stormGlow})`);
            lg.addColorStop(0.5, `rgba(165, 180, 252, ${stormGlow * 0.3})`);
            lg.addColorStop(1, 'rgba(165, 180, 252, 0)');
            ctx.fillStyle = lg;
            ctx.fillRect(0, 0, width, height);
            stormGlow *= Math.pow(0.9, dt);
          }
        }
      } else if (kind === 'snow') {
        const snowRgb = brightSurface ? '148, 163, 184' : '248, 250, 252';
        for (const f of flakes) {
          f.phase1 += 0.012 * dt;
          f.phase2 += 0.021 * dt;
          f.y += f.speedY * dt;
          f.x += (Math.sin(f.phase1) * f.sway + Math.cos(f.phase2) * 0.16) * dt;

          if (f.y - f.r > height) {
            f.y = -f.r * 2;
            f.x = Math.random() * width;
          }
          if (f.x < -12) f.x = width + 12;
          if (f.x > width + 12) f.x = -12;

          // Soft luminous bokeh snowflake
          const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
          g.addColorStop(0, `rgba(${snowRgb}, ${f.alpha})`);
          g.addColorStop(0.55, `rgba(${snowRgb}, ${f.alpha * 0.45})`);
          g.addColorStop(1, `rgba(${snowRgb}, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (kind === 'sun') {
        // Gentle diagonal crepuscular sunbeams from upper-right
        const breath = 0.5 + 0.5 * Math.sin(now * 0.0006);
        const originX = width * 0.92;
        const originY = -height * 0.08;

        const ambient = ctx.createRadialGradient(
          originX,
          originY,
          10,
          originX,
          originY,
          Math.max(width, height) * 0.58,
        );
        const baseA = (brightSurface ? 0.12 : 0.09) + breath * 0.03;
        ambient.addColorStop(0, `rgba(253, 224, 71, ${baseA})`);
        ambient.addColorStop(0.45, `rgba(251, 191, 36, ${baseA * 0.32})`);
        ambient.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = ambient;
        ctx.fillRect(0, 0, width, height);

        // Three gossamer light shafts
        ctx.save();
        for (let i = 0; i < 3; i++) {
          const sway = Math.sin(now * 0.0004 + i * 1.9) * 0.03;
          const angle = 2.15 + i * 0.22 + sway;
          const beamLen = Math.max(width, height) * 0.85;
          const spread = 0.07 + i * 0.015;
          const beamAlpha =
            (brightSurface ? 0.05 : 0.038) *
            (0.65 + 0.35 * Math.sin(now * 0.0007 + i * 2.2));

          const gx = originX + Math.cos(angle) * beamLen;
          const gy = originY + Math.sin(angle) * beamLen;
          const beamGrad = ctx.createLinearGradient(originX, originY, gx, gy);
          beamGrad.addColorStop(0, `rgba(254, 240, 138, ${beamAlpha})`);
          beamGrad.addColorStop(0.65, `rgba(253, 224, 71, ${beamAlpha * 0.28})`);
          beamGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');

          ctx.fillStyle = beamGrad;
          ctx.beginPath();
          ctx.moveTo(originX, originY);
          ctx.lineTo(
            originX + Math.cos(angle - spread) * beamLen,
            originY + Math.sin(angle - spread) * beamLen,
          );
          ctx.lineTo(
            originX + Math.cos(angle + spread) * beamLen,
            originY + Math.sin(angle + spread) * beamLen,
          );
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();

        // Floating golden dust motes
        for (const m of motes) {
          m.phase += 0.015 * dt;
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.y > height * 0.78 || m.x < width * 0.2) {
            m.x = width * (0.55 + Math.random() * 0.45);
            m.y = -10 + Math.random() * height * 0.35;
          }
          const a = m.alpha * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(m.phase), 2));
          const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 1.8);
          g.addColorStop(0, `rgba(254, 243, 199, ${a})`);
          g.addColorStop(0.5, `rgba(251, 191, 36, ${a * 0.4})`);
          g.addColorStop(1, 'rgba(251, 191, 36, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (kind === 'cloud' || kind === 'fog') {
        const mistRgb = brightSurface ? '148, 163, 184' : '226, 232, 240';
        for (const v of veils) {
          v.phase += 0.005 * dt;
          v.x += v.speed * dt;
          if (v.x - v.rx > width + 80) {
            v.x = -v.rx - 80;
          }
          const yOffset = Math.sin(v.phase) * 14;
          const a = v.alpha * (0.8 + 0.2 * Math.cos(v.phase * 0.8));

          const grad = ctx.createRadialGradient(v.x, v.y + yOffset, 0, v.x, v.y + yOffset, v.rx);
          grad.addColorStop(0, `rgba(${mistRgb}, ${a})`);
          grad.addColorStop(0.55, `rgba(${mistRgb}, ${a * 0.35})`);
          grad.addColorStop(1, `rgba(${mistRgb}, 0)`);

          ctx.save();
          ctx.translate(v.x, v.y + yOffset);
          ctx.scale(1, v.ry / v.rx);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, v.rx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [weatherCode, enabled, isDark, onPhotoBg]);

  if (!enabled || weatherCode === undefined) return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-0"
      aria-hidden="true"
    />
  );
}
