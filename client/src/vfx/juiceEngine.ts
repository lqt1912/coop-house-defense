import { worldToScreen } from '@shared/engine/spline';
import type { ViewportTransform } from '@shared/protocol';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  ageMs: number;
  durMs: number;
}

export interface JuiceFrameOutput {
  shakeX: number;
  shakeY: number;
  shakeRot: number;
}

const MAX_PARTICLES = 180;

let trauma = 0;
let shakeClockMs = 0;
let hitStopId = 0;
let hitStopUntilRealMs = 0;
let hitStopScale = 1;
let particles: Particle[] = [];

export function resetJuice(): void {
  trauma = 0;
  shakeClockMs = 0;
  hitStopId += 1;
  hitStopUntilRealMs = 0;
  hitStopScale = 1;
  particles = [];
}

export function addTrauma(amount: number): void {
  trauma = Math.min(1, Math.max(0, trauma + amount));
}

export function triggerHitStop(durationMs: number, slowScale = 0.15): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  hitStopId += 1;
  const clampedDur = Math.max(0, Math.min(260, durationMs));
  hitStopUntilRealMs = Math.max(hitStopUntilRealMs, now + clampedDur);
  hitStopScale = Math.max(0.05, Math.min(1, slowScale));
}

export function clearHitStop(): void {
  hitStopId += 1;
  hitStopUntilRealMs = 0;
  hitStopScale = 1;
}

export function getSimTimeScale(reduceMotion = false): number {
  if (reduceMotion) {
    hitStopUntilRealMs = 0;
    hitStopScale = 1;
    return 1;
  }
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now >= hitStopUntilRealMs || hitStopId < 0) {
    hitStopScale = 1;
    return 1;
  }
  return hitStopScale;
}

export function spawnBurst(
  x: number,
  y: number,
  color: string,
  count: number,
  speedWuPerSec = 82,
): void {
  const safeCount = Math.max(1, Math.min(32, count));
  for (let i = 0; i < safeCount; i++) {
    if (particles.length >= MAX_PARTICLES) {
      particles.shift();
    }
    const ang = (Math.PI * 2 * i) / safeCount + (Math.random() - 0.5) * 0.45;
    const spd = speedWuPerSec * (0.55 + Math.random() * 0.85);
    particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 14,
      size: 2.4 + Math.random() * 2.8,
      color,
      ageMs: 0,
      durMs: 300 + Math.random() * 220,
    });
  }
}

export function getActiveParticles(): readonly Particle[] {
  return particles;
}

export function stepJuice(dtMs: number, reduceMotion = false): JuiceFrameOutput {
  const dtSec = Math.max(0, dtMs) / 1000;
  shakeClockMs += dtMs;

  trauma = Math.max(0, trauma - 1.6 * dtSec);

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.ageMs += dtMs;
    if (p.ageMs >= p.durMs) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dtSec;
    p.y += p.vy * dtSec;
    p.vy += 120 * dtSec;
    p.vx *= Math.max(0, 1 - 2.4 * dtSec);
  }

  if (reduceMotion || trauma <= 0.001) {
    return { shakeX: 0, shakeY: 0, shakeRot: 0 };
  }

  const intensity = trauma * trauma;
  const t = shakeClockMs * 0.055;
  return {
    shakeX: Math.sin(t * 1.37) * 7 * intensity,
    shakeY: Math.cos(t * 1.91) * 6 * intensity,
    shakeRot: Math.sin(t * 1.13) * 0.015 * intensity,
  };
}

export function renderParticles(
  ctx: CanvasRenderingContext2D,
  vt: ViewportTransform,
): void {
  if (particles.length === 0) return;
  for (const p of particles) {
    const life = Math.max(0, 1 - p.ageMs / p.durMs);
    const radius = Math.max(1.2, p.size * vt.scale * life);
    const sp = worldToScreen(vt, p.x, p.y);
    ctx.globalAlpha = life;
    ctx.fillStyle = p.color;
    ctx.strokeStyle = '#3B2010';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
