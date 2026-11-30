import { WORLD_H, WORLD_W } from '../constants';
import {
  getActiveMapLanes,
  getBoardCellCenterWu,
  getBoardCellRectWu,
  getMapLayout,
} from '../data/maps';
import type { MapLayoutDef, PathLut, PathSample, PointWu, RectWu, ViewportTransform } from '../types/domain';
import { hashEnemyId } from './rng';

export function computeViewportTransform(cssW: number, cssH: number): ViewportTransform {
  const safeW = Math.max(1, cssW);
  const safeH = Math.max(1, cssH);
  const scale = Math.min(safeW / WORLD_W, safeH / WORLD_H);
  const offsetX = (safeW - WORLD_W * scale) * 0.5;
  const offsetY = (safeH - WORLD_H * scale) * 0.5;
  return { cssW: safeW, cssH: safeH, scale, offsetX, offsetY };
}

export function worldToScreen(
  vt: ViewportTransform,
  wx: number,
  wy: number
): { x: number; y: number } {
  return {
    x: vt.offsetX + wx * vt.scale,
    y: vt.offsetY + wy * vt.scale,
  };
}

export function rectWuToScreen(
  vt: ViewportTransform,
  rect: RectWu
): { left: number; top: number; width: number; height: number } {
  return {
    left: vt.offsetX + rect.x * vt.scale,
    top: vt.offsetY + rect.y * vt.scale,
    width: rect.w * vt.scale,
    height: rect.h * vt.scale,
  };
}

export function screenToWorld(
  vt: ViewportTransform,
  sx: number,
  sy: number
): { x: number; y: number } {
  return {
    x: (sx - vt.offsetX) / vt.scale,
    y: (sy - vt.offsetY) / vt.scale,
  };
}

export function getSlotPosition(index: number, chapterId = 1): PointWu {
  return getBoardCellCenterWu(getMapLayout(chapterId), index);
}

export function getSlotRect(index: number, chapterId = 1): RectWu {
  return getBoardCellRectWu(getMapLayout(chapterId), index);
}

function evalQuadratic(
  p0: PointWu,
  pc: PointWu,
  p2: PointWu,
  u: number
): { x: number; y: number; tx: number; ty: number } {
  const m = 1 - u;
  const x = m * m * p0.x + 2 * m * u * pc.x + u * u * p2.x;
  const y = m * m * p0.y + 2 * m * u * pc.y + u * u * p2.y;
  const dx = 2 * m * (pc.x - p0.x) + 2 * u * (p2.x - pc.x);
  const dy = 2 * m * (pc.y - p0.y) + 2 * u * (p2.y - pc.y);
  const len = Math.hypot(dx, dy) || 1;
  return { x, y, tx: dx / len, ty: dy / len };
}

/** Builds an arc-length parameterized PathLut with smooth rounded Bezier corners. */
export function buildPathLut(
  points: PointWu[],
  cornerRadiusWu = 18,
  stepWu = 2.5
): PathLut {
  if (points.length === 0) {
    return { samples: [{ s: 0, x: 180, y: 240, tx: 1, ty: 0 }], totalLengthWu: 0 };
  }
  if (points.length === 1) {
    return {
      samples: [{ s: 0, x: points[0].x, y: points[0].y, tx: 1, ty: 0 }],
      totalLengthWu: 0,
    };
  }

  const rawPoints: Array<{ x: number; y: number; tx: number; ty: number }> = [];
  const segCount = points.length - 1;
  const segLens: number[] = [];
  for (let i = 0; i < segCount; i += 1) {
    segLens.push(Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y));
  }

  let cursor = { ...points[0] };
  for (let i = 0; i < segCount; i += 1) {
    const a = cursor;
    const corner = points[i + 1];
    const segLen = Math.hypot(corner.x - a.x, corner.y - a.y);
    const tx = segLen > 0 ? (corner.x - a.x) / segLen : 1;
    const ty = segLen > 0 ? (corner.y - a.y) / segLen : 0;

    if (i < segCount - 1 && segLen > 0.01 && segLens[i + 1] > 0.01) {
      const nextCorner = points[i + 2];
      const nextLen = segLens[i + 1];
      const ntx = (nextCorner.x - corner.x) / nextLen;
      const nty = (nextCorner.y - corner.y) / nextLen;
      const trim = Math.min(cornerRadiusWu, segLen * 0.42, nextLen * 0.42);

      const lineEnd = { x: corner.x - tx * trim, y: corner.y - ty * trim };
      const arcEnd = { x: corner.x + ntx * trim, y: corner.y + nty * trim };

      const lineDist = Math.hypot(lineEnd.x - a.x, lineEnd.y - a.y);
      const lineSteps = Math.max(1, Math.ceil(lineDist / stepWu));
      for (let k = 0; k <= lineSteps; k += 1) {
        if (k === 0 && rawPoints.length > 0) continue;
        const t = k / lineSteps;
        rawPoints.push({
          x: a.x + (lineEnd.x - a.x) * t,
          y: a.y + (lineEnd.y - a.y) * t,
          tx,
          ty,
        });
      }

      const arcSteps = Math.max(4, Math.ceil((trim * 1.6) / stepWu));
      for (let k = 1; k <= arcSteps; k += 1) {
        const pt = evalQuadratic(lineEnd, corner, arcEnd, k / arcSteps);
        rawPoints.push(pt);
      }
      cursor = arcEnd;
    } else {
      const lineSteps = Math.max(1, Math.ceil(segLen / stepWu));
      for (let k = 0; k <= lineSteps; k += 1) {
        if (k === 0 && rawPoints.length > 0) continue;
        const t = k / lineSteps;
        rawPoints.push({
          x: a.x + (corner.x - a.x) * t,
          y: a.y + (corner.y - a.y) * t,
          tx,
          ty,
        });
      }
      cursor = { ...corner };
    }
  }

  const samples: PathSample[] = [];
  let total = 0;
  for (let i = 0; i < rawPoints.length; i += 1) {
    if (i > 0) {
      total += Math.hypot(rawPoints[i].x - rawPoints[i - 1].x, rawPoints[i].y - rawPoints[i - 1].y);
    }
    samples.push({
      s: total,
      x: rawPoints[i].x,
      y: rawPoints[i].y,
      tx: rawPoints[i].tx,
      ty: rawPoints[i].ty,
    });
  }

  return { samples, totalLengthWu: total };
}

export function buildChapterLuts(chapterId: number, wave = 1): PathLut[] {
  const layout: MapLayoutDef = getMapLayout(chapterId);
  const lanes = getActiveMapLanes(layout, wave);
  return lanes.map((pts) => buildPathLut(pts, layout.cornerRadiusWu, 2.5));
}

export function samplePathAtDistance(
  lut: PathLut,
  distWu: number,
  enemyId?: string,
  defId?: string
): { x: number; y: number; tx: number; ty: number; progress: number } {
  const { samples, totalLengthWu } = lut;
  if (samples.length === 0) return { x: 180, y: 240, tx: 1, ty: 0, progress: 0 };
  if (totalLengthWu <= 0 || distWu <= 0) {
    const first = samples[0];
    return { x: first.x, y: first.y, tx: first.tx, ty: first.ty, progress: 0 };
  }
  if (distWu >= totalLengthWu) {
    const last = samples[samples.length - 1];
    return { x: last.x, y: last.y, tx: last.tx, ty: last.ty, progress: 1 };
  }

  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].s <= distWu) lo = mid;
    else hi = mid;
  }

  const a = samples[lo];
  const b = samples[hi];
  const span = b.s - a.s;
  const u = span > 0 ? Math.max(0, Math.min(1, (distWu - a.s) / span)) : 0;
  let x = a.x + (b.x - a.x) * u;
  let y = a.y + (b.y - a.y) * u;
  const tx = a.tx + (b.tx - a.tx) * u;
  const ty = a.ty + (b.ty - a.ty) * u;
  const tMag = Math.hypot(tx, ty) || 1;
  const ux = tx / tMag;
  const uy = ty / tMag;
  const progress = Math.max(0, Math.min(1, distWu / totalLengthWu));

  if (enemyId && progress > 0 && progress < 1) {
    const nx = -uy;
    const ny = ux;
    const seed = hashEnemyId(enemyId);
    const edgeFade = Math.min(1, progress / 0.06, (1 - progress) / 0.06);
    const laneOffset = (((seed % 1000) / 1000) - 0.5) * 3.8;
    const weaveAmp = defId === 'flying_roach' ? 1.4 : defId === 'roach' ? 1.0 : 0.7;
    const weaveFreq = defId === 'roach' ? 0.09 : 0.06;
    const offset = Math.max(-3.5, Math.min(3.5, (laneOffset + Math.sin(distWu * weaveFreq + (seed % 31)) * weaveAmp) * edgeFade));
    x = Math.max(10, Math.min(WORLD_W - 10, x + nx * offset));
    y = Math.max(10, Math.min(WORLD_H - 10, y + ny * offset));
  }

  return { x, y, tx: ux, ty: uy, progress };
}

export function distancePointToSegment(p: PointWu, a: PointWu, b: PointWu): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function distanceSegmentToRect(a: PointWu, b: PointWu, r: RectWu): number {
  // Sample along segment and check point-to-rect distance; also check corners-to-segment
  const steps = Math.max(4, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
  let best = Infinity;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const px = a.x + (b.x - a.x) * t;
    const py = a.y + (b.y - a.y) * t;
    const dx = Math.max(r.x - px, 0, px - (r.x + r.w));
    const dy = Math.max(r.y - py, 0, py - (r.y + r.h));
    best = Math.min(best, Math.hypot(dx, dy));
  }
  const corners: PointWu[] = [
    { x: r.x, y: r.y },
    { x: r.x + r.w, y: r.y },
    { x: r.x, y: r.y + r.h },
    { x: r.x + r.w, y: r.y + r.h },
  ];
  for (const c of corners) {
    best = Math.min(best, distancePointToSegment(c, a, b));
  }
  return best;
}
