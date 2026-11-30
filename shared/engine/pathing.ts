import { BOARD_COLS } from '../protocol';
import type { EnemyEntity } from '../protocol';
import { hashEnemyId } from './rng';

/** Returns normalized board coordinates for slot index [0..14]. */
export function getSlotPositionNorm(index: number): { x: number; y: number } {
  const col = index % BOARD_COLS;
  const row = Math.floor(index / BOARD_COLS);
  return {
    x: 0.22 + col * 0.16,
    y: 0.478 + row * 0.1567,
  };
}

/** Clamps normalized unit coordinate to safe playfield bounds [0.04, 0.96]. */
export function clampUnitCoord(v: number): number {
  return Math.max(0.04, Math.min(0.96, v));
}

/** Evaluates a quadratic Bezier point and unit tangent at parameter u in [0, 1]. */
export function evalQuadBezier(
  p0: { x: number; y: number },
  pc: { x: number; y: number },
  p2: { x: number; y: number },
  u: number
): { x: number; y: number; tx: number; ty: number } {
  const oneMinus = 1 - u;
  const x = oneMinus * oneMinus * p0.x + 2 * oneMinus * u * pc.x + u * u * p2.x;
  const y = oneMinus * oneMinus * p0.y + 2 * oneMinus * u * pc.y + u * u * p2.y;
  const ddx = 2 * oneMinus * (pc.x - p0.x) + 2 * u * (p2.x - pc.x);
  const ddy = 2 * oneMinus * (pc.y - p0.y) + 2 * u * (p2.y - pc.y);
  const mag = Math.hypot(ddx, ddy) || 1;
  return { x, y, tx: ddx / mag, ty: ddy / mag };
}

/** Interpolates along polyline waypoints with smooth Bezier corners and subtle per-enemy weave. */
export function interpolateWaypoints(
  waypoints: Array<{ x: number; y: number }>,
  progress: number,
  enemyId?: string,
  defId?: string
): { x: number; y: number } {
  if (waypoints.length === 0) return { x: 0.5, y: 0.5 };
  if (waypoints.length === 1 || progress <= 0) return { ...waypoints[0] };
  if (progress >= 1) return { ...waypoints[waypoints.length - 1] };

  const segLengths: number[] = [];
  let totalLength = 0;
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const dx = waypoints[i + 1].x - waypoints[i].x;
    const dy = waypoints[i + 1].y - waypoints[i].y;
    const len = Math.hypot(dx, dy);
    segLengths.push(len);
    totalLength += len;
  }

  if (totalLength <= 0) return { ...waypoints[0] };

  let targetDist = progress * totalLength;
  let segIdx = segLengths.length - 1;
  for (let i = 0; i < segLengths.length; i += 1) {
    const segLen = segLengths[i];
    if (targetDist <= segLen || i === segLengths.length - 1) {
      segIdx = i;
      break;
    }
    targetDist -= segLen;
  }

  const segLen = segLengths[segIdx];
  const segDx = waypoints[segIdx + 1].x - waypoints[segIdx].x;
  const segDy = waypoints[segIdx + 1].y - waypoints[segIdx].y;
  const t = segLen > 0 ? Math.max(0, Math.min(1, targetDist / segLen)) : 0;
  let bx = waypoints[segIdx].x + segDx * t;
  let by = waypoints[segIdx].y + segDy * t;
  let tx = segLen > 0 ? segDx / segLen : 1;
  let ty = segLen > 0 ? segDy / segLen : 0;

  if (waypoints.length >= 3 && segLen > 0) {
    const cZoneStart =
      segIdx > 0 ? Math.min(0.055, segLengths[segIdx - 1] * 0.35, segLen * 0.35) : 0;
    const cZoneEnd =
      segIdx < segLengths.length - 1
        ? Math.min(0.055, segLen * 0.35, segLengths[segIdx + 1] * 0.35)
        : 0;

    if (segIdx > 0 && targetDist < cZoneStart && segLengths[segIdx - 1] > 0) {
      const prevLen = segLengths[segIdx - 1];
      const uxPrev = (waypoints[segIdx].x - waypoints[segIdx - 1].x) / prevLen;
      const uyPrev = (waypoints[segIdx].y - waypoints[segIdx - 1].y) / prevLen;
      const p0 = {
        x: waypoints[segIdx].x - uxPrev * cZoneStart,
        y: waypoints[segIdx].y - uyPrev * cZoneStart,
      };
      const pc = waypoints[segIdx];
      const p2 = {
        x: waypoints[segIdx].x + tx * cZoneStart,
        y: waypoints[segIdx].y + ty * cZoneStart,
      };
      const u = 0.5 + 0.5 * (targetDist / cZoneStart);
      const bz = evalQuadBezier(p0, pc, p2, u);
      bx = bz.x;
      by = bz.y;
      tx = bz.tx;
      ty = bz.ty;
    } else if (
      segIdx < segLengths.length - 1 &&
      segLen - targetDist < cZoneEnd &&
      segLengths[segIdx + 1] > 0
    ) {
      const nextLen = segLengths[segIdx + 1];
      const uxNext = (waypoints[segIdx + 2].x - waypoints[segIdx + 1].x) / nextLen;
      const uyNext = (waypoints[segIdx + 2].y - waypoints[segIdx + 1].y) / nextLen;
      const p0 = {
        x: waypoints[segIdx + 1].x - tx * cZoneEnd,
        y: waypoints[segIdx + 1].y - ty * cZoneEnd,
      };
      const pc = waypoints[segIdx + 1];
      const p2 = {
        x: waypoints[segIdx + 1].x + uxNext * cZoneEnd,
        y: waypoints[segIdx + 1].y + uyNext * cZoneEnd,
      };
      const distToEnd = segLen - targetDist;
      const u = 0.5 * (1 - distToEnd / cZoneEnd);
      const bz = evalQuadBezier(p0, pc, p2, u);
      bx = bz.x;
      by = bz.y;
      tx = bz.tx;
      ty = bz.ty;
    }
  }

  if (enemyId && progress > 0 && progress < 1) {
    const nx = -ty;
    const ny = tx;
    const seed = hashEnemyId(enemyId);
    const edgeFade = Math.min(1, progress / 0.05, (1 - progress) / 0.05);
    const laneOffset = (((seed % 1000) / 1000) - 0.5) * 0.008;
    const weaveAmp =
      defId === 'flying_roach' ? 0.0035 : defId === 'roach' ? 0.0025 : 0.0018;
    const weaveFreq = defId === 'roach' ? 36 : defId === 'flying_roach' ? 22 : 26;
    const weave = Math.sin(progress * weaveFreq + (seed % 31)) * weaveAmp;
    bx = clampUnitCoord(bx + nx * (laneOffset + weave) * edgeFade);
    by = Math.max(0.076, Math.min(0.924, by + ny * (laneOffset + weave) * edgeFade));
  }

  return { x: bx, y: by };
}

/** Computes rhythmic gait oscillation and corner slowdown multiplier for an enemy. */
export function getEnemyGaitAndCornerMult(
  waypoints: Array<{ x: number; y: number }>,
  enemy: EnemyEntity,
  currentMs: number
): number {
  if (enemy.speed <= 0) return 1;
  const seed = hashEnemyId(enemy.id);
  const phase = (seed % 628) / 100;
  const tSec = currentMs / 1000;

  let gait = 1;
  switch (enemy.defId) {
    case 'roach':
      gait = 1 + 0.34 * Math.sin(tSec * 8.2 + phase);
      break;
    case 'rat':
      gait = 1 + 0.24 * Math.sin(tSec * 5.8 + phase);
      break;
    case 'flying_roach':
      gait = 1 + 0.14 * Math.sin(tSec * 4.0 + phase);
      break;
    case 'carton':
      gait = 0.85 + 0.3 * Math.abs(Math.sin(tSec * 3.8 + phase));
      break;
    case 'boss_cat':
    case 'boss_capy':
      gait = 0.86 + 0.28 * Math.pow(Math.sin(tSec * 2.8 + phase), 2);
      break;
    default:
      gait = 1 + 0.2 * Math.sin(tSec * 5.2 + phase);
      break;
  }

  let cornerMult = 1;
  if (enemy.pathProgress > 0 && enemy.pathProgress < 1 && waypoints.length >= 3) {
    for (let k = 1; k < waypoints.length - 1; k += 1) {
      const wp = waypoints[k];
      if (Math.hypot(enemy.x - wp.x, enemy.y - wp.y) <= 0.045) {
        cornerMult = 0.82;
        break;
      }
    }
  }

  return Math.max(0.45, gait * cornerMult);
}
