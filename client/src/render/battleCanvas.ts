import { BOARD_TOTAL_SLOTS, type ElementType } from '@shared/protocol';
import { CHAPTER_MAP } from '@shared/data/chapters';
import { WEAPON_MAP } from '@shared/data/weapons';
import { getSlotPosition } from '@shared/engine/simulation';
import { getSpriteImage } from '../assets/sprites';
import {
  appState,
  getSlotCenterNorm,
  getTowerDisplay,
  isCoopOrFtue,
  vfx,
} from '../state/store';
import { CRAFT_COLORS, ELEMENT_COLOR } from '../theme/palette';
import { renderParticles, type JuiceFrameOutput } from '../vfx/juiceEngine';

const RANGE_PX_NORM_DIVISOR = 255;

export function updateVfx(dtMs: number): void {
  const m = appState.match;
  if (!m) return;

  const seenIds = new Set<string>();
  for (const enemy of m.enemies) {
    seenIds.add(enemy.id);
    let anim = vfx.enemyAnim.get(enemy.id);
    if (!anim) {
      anim = { rx: enemy.x, ry: enemy.y, vx: 0, vy: 0, facingX: 1, hitUntilMs: 0 };
      vfx.enemyAnim.set(enemy.id, anim);
    } else {
      const blend = Math.min(1, dtMs / 38);
      const dx = enemy.x - anim.rx;
      const dy = enemy.y - anim.ry;
      anim.vx = dx;
      anim.vy = dy;
      anim.rx += dx * blend;
      anim.ry += dy * blend;
      if (Math.abs(dx) > 0.00025) {
        anim.facingX = dx < 0 ? -1 : 1;
      }
    }

    const prevHp = vfx.prevEnemyHp.get(enemy.id);
    if (prevHp !== undefined && enemy.hp < prevHp - 1) {
      anim.hitUntilMs = m.elapsedMs + 150;
      const dmg = Math.round(prevHp - enemy.hp);
      vfx.popups.push({
        x: enemy.x + (Math.random() - 0.5) * 0.04,
        y: enemy.y - 0.09,
        text: `-${dmg}`,
        color: enemy.isBoss ? '#FDE68A' : '#FFFFFF',
        ageMs: 0,
        durMs: 560,
      });

      if (vfx.projectiles.length < 22) {
        let nearestIdx = -1;
        let nearestDist = 999;
        let boltColor = '#F59E0B';
        let boltEl: ElementType = 'PHYS';
        for (let i = 0; i < BOARD_TOTAL_SLOTS; i++) {
          const cell = m.board[i];
          if (cell?.kind !== 'TOWER') continue;
          const origin = getSlotCenterNorm(i);
          const d = Math.hypot(enemy.x - origin.x, enemy.y - origin.y);
          if (d < nearestDist) {
            nearestDist = d;
            nearestIdx = i;
            const disp = getTowerDisplay(cell.towerId, cell.stars);
            boltColor = ELEMENT_COLOR[disp.element];
            boltEl = disp.element;
          }
        }
        if (nearestIdx >= 0) {
          const origin = getSlotCenterNorm(nearestIdx);
          vfx.projectiles.push({
            x0: origin.x,
            y0: origin.y,
            x1: enemy.x,
            y1: enemy.y,
            ageMs: 0,
            durMs: 175,
            color: boltColor,
            element: boltEl,
            size: 5,
          });
        }
      }
    }
    vfx.prevEnemyHp.set(enemy.id, enemy.hp);
  }

  for (const id of Array.from(vfx.prevEnemyHp.keys())) {
    if (!seenIds.has(id)) {
      vfx.prevEnemyHp.delete(id);
    }
  }
  for (const id of Array.from(vfx.enemyAnim.keys())) {
    if (!seenIds.has(id)) {
      vfx.enemyAnim.delete(id);
    }
  }

  vfx.projectiles = vfx.projectiles.filter((p) => {
    p.ageMs += dtMs;
    return p.ageMs < p.durMs;
  });
  vfx.popups = vfx.popups.filter((p) => {
    p.ageMs += dtMs;
    p.y -= (dtMs / 1000) * 0.06;
    return p.ageMs < p.durMs;
  });
  vfx.rings = vfx.rings.filter((r) => {
    r.ageMs += dtMs;
    return r.ageMs < r.durMs;
  });
}

function applyCameraTransform(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shake?: JuiceFrameOutput,
): void {
  if (!shake || (shake.shakeX === 0 && shake.shakeY === 0 && shake.shakeRot === 0)) {
    return;
  }
  ctx.translate(w / 2 + shake.shakeX, h / 2 + shake.shakeY);
  ctx.rotate(shake.shakeRot);
  ctx.translate(-w / 2, -h / 2);
}

export function drawUnifiedBattleframe(shake?: JuiceFrameOutput): void {
  const bgCanvas = document.getElementById('battle-canvas') as HTMLCanvasElement | null;
  const fxCanvas = document.getElementById('battle-fx-canvas') as HTMLCanvasElement | null;
  const m = appState.match;
  if (!bgCanvas || !m) return;

  const rect = bgCanvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);
  if (bgCanvas.width !== targetW || bgCanvas.height !== targetH) {
    bgCanvas.width = targetW;
    bgCanvas.height = targetH;
  }
  if (fxCanvas && (fxCanvas.width !== targetW || fxCanvas.height !== targetH)) {
    fxCanvas.width = targetW;
    fxCanvas.height = targetH;
  }

  const w = rect.width;
  const h = rect.height;
  const chapter = CHAPTER_MAP[m.chapterId] ?? CHAPTER_MAP[1];
  const pts = chapter.waypoints.map((p) => ({ x: p.x * w, y: p.y * h }));

  /* LAYER 1: BACKGROUND, ROAD, PORTALS, PARTNER MINI-BOARD */
  const bgCtx = bgCanvas.getContext('2d');
  if (bgCtx) {
    bgCtx.save();
    bgCtx.scale(dpr, dpr);
    bgCtx.fillStyle = chapter.paletteBg;
    bgCtx.fillRect(0, 0, w, h);
    applyCameraTransform(bgCtx, w, h, shake);

    const tileSize = 26;
    bgCtx.fillStyle = chapter.paletteTile;
    bgCtx.globalAlpha = 0.35;
    for (let gx = 0; gx < w; gx += tileSize) {
      for (let gy = 0; gy < h; gy += tileSize) {
        if (((gx / tileSize + gy / tileSize) | 0) % 2 === 0) {
          bgCtx.fillRect(gx, gy, tileSize, tileSize);
        }
      }
    }
    bgCtx.globalAlpha = 1;

    if (pts.length >= 2) {
      bgCtx.lineCap = 'round';
      bgCtx.lineJoin = 'round';

      bgCtx.beginPath();
      bgCtx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) bgCtx.lineTo(pts[i].x, pts[i].y);
      bgCtx.strokeStyle = CRAFT_COLORS.woodOutline;
      bgCtx.lineWidth = 28;
      bgCtx.stroke();

      bgCtx.strokeStyle = CRAFT_COLORS.tamarindLight;
      bgCtx.lineWidth = 20;
      bgCtx.stroke();

      bgCtx.setLineDash([7, 9]);
      bgCtx.lineDashOffset = -(m.elapsedMs * 0.025);
      bgCtx.strokeStyle = CRAFT_COLORS.creamSurface;
      bgCtx.lineWidth = 2.4;
      bgCtx.stroke();
      bgCtx.setLineDash([]);

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const segLen = Math.hypot(b.x - a.x, b.y - a.y);
        if (segLen < 35) continue;
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        for (const t of [0.35, 0.7]) {
          const cx = a.x + (b.x - a.x) * t;
          const cy = a.y + (b.y - a.y) * t;
          bgCtx.save();
          bgCtx.translate(cx, cy);
          bgCtx.rotate(ang);
          bgCtx.strokeStyle = '#B45309';
          bgCtx.lineWidth = 2;
          bgCtx.beginPath();
          bgCtx.moveTo(-4, -4);
          bgCtx.lineTo(2, 0);
          bgCtx.lineTo(-4, 4);
          bgCtx.stroke();
          bgCtx.restore();
        }
      }
    }

    if (pts.length > 0) {
      const sp = pts[0];
      bgCtx.beginPath();
      bgCtx.arc(sp.x, sp.y, 14, 0, Math.PI * 2);
      bgCtx.fillStyle = CRAFT_COLORS.chiliCrimson;
      bgCtx.fill();
      bgCtx.lineWidth = 3;
      bgCtx.strokeStyle = CRAFT_COLORS.woodOutline;
      bgCtx.stroke();

      bgCtx.fillStyle = CRAFT_COLORS.woodOutline;
      bgCtx.beginPath();
      bgCtx.roundRect(sp.x - 16, sp.y + 13, 32, 13, 6);
      bgCtx.fill();
      bgCtx.fillStyle = CRAFT_COLORS.tamarindLight;
      bgCtx.font = '900 8px Nunito, Segoe UI, sans-serif';
      bgCtx.textAlign = 'center';
      bgCtx.fillText('CỔNG', sp.x, sp.y + 22);

      const potPos = pts[pts.length - 1];
      const potImg = getSpriteImage('/assets/props/prop_clay_pot.svg', 'Nồi');
      if (potImg.complete && potImg.naturalWidth > 0) {
        bgCtx.drawImage(potImg, potPos.x - 19, potPos.y - 21, 38, 38);
      } else {
        bgCtx.fillStyle = CRAFT_COLORS.brothOrange;
        bgCtx.beginPath();
        bgCtx.arc(potPos.x, potPos.y, 13, 0, Math.PI * 2);
        bgCtx.fill();
        bgCtx.stroke();
      }
      const hpBadgeX = Math.max(24, potPos.x - 36);
      const hpBadgeY = Math.min(h - 9, potPos.y + 8);
      bgCtx.fillStyle = CRAFT_COLORS.chiliCrimson;
      bgCtx.strokeStyle = CRAFT_COLORS.woodOutline;
      bgCtx.lineWidth = 2;
      bgCtx.beginPath();
      bgCtx.roundRect(hpBadgeX - 19, hpBadgeY - 7, 38, 14, 6);
      bgCtx.fill();
      bgCtx.stroke();
      bgCtx.fillStyle = '#FFFFFF';
      bgCtx.font = '900 9px Nunito, Segoe UI, sans-serif';
      bgCtx.textAlign = 'center';
      bgCtx.fillText(`${m.houseHp}/${m.maxHouseHp}`, hpBadgeX, hpBadgeY + 3);
    }

    if (isCoopOrFtue(m)) {
      const partnerTowers = appState.coopPartner.miniTowers;
      const miniY = h * 0.21;
      const miniStartX = w * 0.5 - ((partnerTowers.length - 1) * 34) / 2;

      bgCtx.fillStyle = 'rgba(255, 248, 236, 0.9)';
      bgCtx.strokeStyle = CRAFT_COLORS.chiliCrimson;
      bgCtx.lineWidth = 2;
      bgCtx.beginPath();
      bgCtx.roundRect(w * 0.5 - 78, miniY - 26, 156, 44, 12);
      bgCtx.fill();
      bgCtx.stroke();

      bgCtx.font = '900 9px Nunito, Segoe UI, sans-serif';
      bgCtx.textAlign = 'center';
      bgCtx.fillStyle = '#78350F';
      bgCtx.fillText(`Bàn Đồng Đội · ${appState.coopPartner.name}`, w * 0.5, miniY - 15);

      for (let i = 0; i < partnerTowers.length; i++) {
        const pt = partnerTowers[i];
        const wDef = WEAPON_MAP[pt.weaponId] ?? WEAPON_MAP.duck;
        const sForm = wDef.starForms[pt.stars - 1];
        const px = miniStartX + i * 34;
        bgCtx.fillStyle = '#FFFFFF';
        bgCtx.strokeStyle = CRAFT_COLORS.woodOutline;
        bgCtx.lineWidth = 1.8;
        bgCtx.beginPath();
        bgCtx.roundRect(px - 13, miniY - 10, 26, 23, 6);
        bgCtx.fill();
        bgCtx.stroke();
        const tImg = getSpriteImage(sForm.svgPath, wDef.name);
        if (tImg.complete && tImg.naturalWidth > 0) {
          bgCtx.drawImage(tImg, px - 10, miniY - 9, 20, 20);
        }
        bgCtx.fillStyle = CRAFT_COLORS.woodOutline;
        bgCtx.beginPath();
        bgCtx.roundRect(px + 2, miniY + 4, 14, 9, 4);
        bgCtx.fill();
        bgCtx.fillStyle = CRAFT_COLORS.tamarindLight;
        bgCtx.font = '900 8px Nunito, Segoe UI, sans-serif';
        bgCtx.fillText(`${pt.stars}★`, px + 9, miniY + 11);
      }
    }

    bgCtx.restore();
  }

  /* LAYER 2: RANGE, RINGS, ENEMIES, PROJECTILES, PARTICLES, POPUPS, BANNER */
  if (!fxCanvas) return;
  const fxCtx = fxCanvas.getContext('2d');
  if (!fxCtx) return;

  fxCtx.clearRect(0, 0, targetW, targetH);
  fxCtx.save();
  fxCtx.scale(dpr, dpr);
  applyCameraTransform(fxCtx, w, h, shake);

  if (appState.selectedBoardIdx !== null) {
    const selCell = m.board[appState.selectedBoardIdx];
    if (selCell?.kind === 'TOWER') {
      const disp = getTowerDisplay(selCell.towerId, selCell.stars);
      const center = getSlotPosition(appState.selectedBoardIdx);
      const rangeNorm = disp.rangePx / RANGE_PX_NORM_DIVISOR;

      fxCtx.beginPath();
      fxCtx.ellipse(center.x * w, center.y * h, rangeNorm * w, rangeNorm * h, 0, 0, Math.PI * 2);
      fxCtx.fillStyle = 'rgba(29, 78, 216, 0.14)';
      fxCtx.fill();
      fxCtx.strokeStyle = CRAFT_COLORS.ceramicNavy;
      fxCtx.lineWidth = 2;
      fxCtx.setLineDash([5, 5]);
      fxCtx.stroke();
      fxCtx.setLineDash([]);
    }
  }

  for (const r of vfx.rings) {
    const t = r.ageMs / r.durMs;
    fxCtx.beginPath();
    fxCtx.arc(r.x * w, r.y * h, Math.max(4, r.maxR * Math.min(w, h) * t), 0, Math.PI * 2);
    fxCtx.strokeStyle = r.color;
    fxCtx.globalAlpha = 1 - t;
    fxCtx.lineWidth = 4;
    fxCtx.stroke();
    if (r.label) {
      fxCtx.font = '900 11px Nunito, Segoe UI, sans-serif';
      fxCtx.textAlign = 'center';
      fxCtx.fillStyle = CRAFT_COLORS.woodOutline;
      fxCtx.fillText(r.label, r.x * w, r.y * h - 18 * t);
    }
    fxCtx.globalAlpha = 1;
  }

  for (const enemy of m.enemies) {
    if (enemy.pathProgress < 0) continue;
    const anim = vfx.enemyAnim.get(enemy.id);
    const ex = (anim ? anim.rx : enemy.x) * w;
    const ey = (anim ? anim.ry : enemy.y) * h;
    const size = enemy.isBoss ? 40 : 28;
    const facingX = anim ? anim.facingX : 1;
    const isStunned = m.elapsedMs < enemy.stunUntilMs;

    let idHash = 0;
    for (let ci = 0; ci < enemy.id.length; ci += 1) {
      idHash = (idHash * 31 + enemy.id.charCodeAt(ci)) | 0;
    }
    const phaseOffset = (Math.abs(idHash) % 628) / 100;

    let hop = 0;
    let scaleX = 1;
    let scaleY = 1;
    let tiltRad = 0;

    if (enemy.isFlying) {
      const hoverPhase = m.elapsedMs * 0.0085 + phaseOffset;
      hop = -2.2 - Math.sin(hoverPhase) * 1.5;
      scaleX = 1 + Math.sin(hoverPhase * 2) * 0.05;
      scaleY = 1 - Math.sin(hoverPhase * 2) * 0.04;
      tiltRad = Math.sin(hoverPhase * 0.7) * 0.14 + (facingX < 0 ? -0.06 : 0.06);
    } else {
      const walkRate = enemy.isBoss ? 0.008 : enemy.defId === 'roach' ? 0.017 : 0.012;
      const stepPhase = isStunned ? phaseOffset : m.elapsedMs * walkRate + phaseOffset;
      hop = isStunned ? 0 : -Math.abs(Math.sin(stepPhase)) * (enemy.isBoss ? 1.8 : 2.4);
      const stride = isStunned ? 0 : Math.cos(stepPhase * 2);
      scaleX = 1 + stride * (enemy.isBoss ? 0.045 : 0.065);
      scaleY = 1 - stride * (enemy.isBoss ? 0.045 : 0.065);
      tiltRad = isStunned
        ? Math.sin(m.elapsedMs * 0.04) * 0.08
        : Math.sin(stepPhase) * (enemy.isBoss ? 0.05 : 0.11);
    }

    if (m.elapsedMs < (anim?.hitUntilMs ?? 0)) {
      scaleX *= 1.16;
      scaleY *= 0.84;
    }

    const liftFactor = Math.max(0.62, 1 + hop * 0.04);
    fxCtx.fillStyle = enemy.isFlying ? 'rgba(59, 32, 16, 0.16)' : 'rgba(59, 32, 16, 0.24)';
    fxCtx.beginPath();
    fxCtx.ellipse(ex, ey + size * 0.42, size * 0.36 * liftFactor, 4.2 * liftFactor, 0, 0, Math.PI * 2);
    fxCtx.fill();

    const eImg = getSpriteImage(enemy.svgPath, enemy.name, enemy.isBoss ? '#BE123C' : '#B45309');
    fxCtx.save();
    fxCtx.translate(ex, ey + hop);
    fxCtx.rotate(tiltRad);
    fxCtx.scale(facingX * scaleX, scaleY);
    if (eImg.complete && eImg.naturalWidth > 0) {
      fxCtx.drawImage(eImg, -size / 2, -size / 2, size, size);
    } else {
      fxCtx.fillStyle = enemy.isBoss ? '#BE123C' : '#78350F';
      fxCtx.beginPath();
      fxCtx.arc(0, 0, size * 0.38, 0, Math.PI * 2);
      fxCtx.fill();
    }
    fxCtx.restore();

    const barOffsetY = hop * 0.45;
    if (isStunned) {
      fxCtx.strokeStyle = CRAFT_COLORS.tamarindGold;
      fxCtx.lineWidth = 2.5;
      fxCtx.beginPath();
      fxCtx.ellipse(ex, Math.max(6, ey + barOffsetY - size * 0.45), 11, 4, 0, 0, Math.PI * 2);
      fxCtx.stroke();
    }

    const barW = enemy.isBoss ? 40 : 28;
    const hpRatio = Math.max(0, Math.min(1, enemy.hp / Math.max(1, enemy.maxHp)));
    const hpY = Math.max(4, ey + barOffsetY - size * 0.52);
    fxCtx.fillStyle = CRAFT_COLORS.woodOutline;
    fxCtx.fillRect(ex - barW / 2 - 1, hpY - 1, barW + 2, 6);
    fxCtx.fillStyle = enemy.isBoss ? CRAFT_COLORS.chiliCrimson : CRAFT_COLORS.pandanBright;
    fxCtx.fillRect(ex - barW / 2, hpY, barW * hpRatio, 4);

    const activeStatuses = (Object.keys(enemy.statuses) as ElementType[]).filter(
      (k) => (enemy.statuses[k] ?? 0) > m.elapsedMs,
    );
    activeStatuses.forEach((st, idx) => {
      fxCtx.fillStyle = ELEMENT_COLOR[st];
      fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
      fxCtx.lineWidth = 1.5;
      fxCtx.beginPath();
      fxCtx.arc(ex - 6 + idx * 9, Math.max(4, hpY - 6), 3.6, 0, Math.PI * 2);
      fxCtx.fill();
      fxCtx.stroke();
    });

    if (enemy.isBoss) {
      const label = chapter.bossHint;
      fxCtx.font = '900 10px Nunito, Segoe UI, sans-serif';
      const tw = fxCtx.measureText(label).width + 12;
      const pillY = Math.max(2, hpY - 22);
      fxCtx.fillStyle = CRAFT_COLORS.chiliCrimson;
      fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
      fxCtx.lineWidth = 2;
      fxCtx.beginPath();
      fxCtx.roundRect(ex - tw / 2, pillY, tw, 16, 7);
      fxCtx.fill();
      fxCtx.stroke();
      fxCtx.fillStyle = '#FFFFFF';
      fxCtx.textAlign = 'center';
      fxCtx.fillText(label, ex, pillY + 11);
    }
  }

  for (const p of vfx.projectiles) {
    const t = Math.min(1, p.ageMs / p.durMs);
    const px = (p.x0 + (p.x1 - p.x0) * t) * w;
    const py = (p.y0 + (p.y1 - p.y0) * t) * h;

    fxCtx.save();
    fxCtx.translate(px, py);
    if (p.element === 'SOUND') {
      fxCtx.strokeStyle = CRAFT_COLORS.tamarindGold;
      fxCtx.lineWidth = 3;
      fxCtx.beginPath();
      fxCtx.arc(0, 0, p.size + 3 * t, 0, Math.PI * 2);
      fxCtx.stroke();
    } else if (p.element === 'COLD') {
      fxCtx.rotate(t * 4);
      fxCtx.fillStyle = CRAFT_COLORS.ceramicNavy;
      fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
      fxCtx.lineWidth = 1.8;
      fxCtx.beginPath();
      fxCtx.moveTo(0, -p.size * 1.3);
      fxCtx.lineTo(p.size, 0);
      fxCtx.lineTo(0, p.size * 1.3);
      fxCtx.lineTo(-p.size, 0);
      fxCtx.closePath();
      fxCtx.fill();
      fxCtx.stroke();
    } else if (p.element === 'PHYS') {
      fxCtx.rotate(t * 10);
      fxCtx.fillStyle = CRAFT_COLORS.brothOrange;
      fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
      fxCtx.lineWidth = 1.8;
      fxCtx.fillRect(-p.size, -p.size * 0.6, p.size * 2, p.size * 1.2);
      fxCtx.strokeRect(-p.size, -p.size * 0.6, p.size * 2, p.size * 1.2);
    } else {
      fxCtx.fillStyle = p.color;
      fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
      fxCtx.lineWidth = 2;
      fxCtx.beginPath();
      fxCtx.arc(0, 0, p.size, 0, Math.PI * 2);
      fxCtx.fill();
      fxCtx.stroke();
    }
    fxCtx.restore();
  }

  renderParticles(fxCtx, w, h);

  for (const pop of vfx.popups) {
    const alpha = Math.max(0, 1 - pop.ageMs / pop.durMs);
    fxCtx.globalAlpha = alpha;
    fxCtx.font = '900 11px Nunito, Segoe UI, sans-serif';
    fxCtx.textAlign = 'center';
    fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
    fxCtx.lineWidth = 3;
    fxCtx.strokeText(pop.text, pop.x * w, pop.y * h);
    fxCtx.fillStyle = pop.color;
    fxCtx.fillText(pop.text, pop.x * w, pop.y * h);
    fxCtx.globalAlpha = 1;
  }

  if (appState.lastReactionBanner && m.elapsedMs < appState.lastReactionBanner.untilMs) {
    const text = appState.lastReactionBanner.text;
    const bannerY = Math.max(40, Math.round(h * 0.265));
    fxCtx.font = '900 12px Nunito, Segoe UI, sans-serif';
    const tw = fxCtx.measureText(text).width + 20;
    fxCtx.fillStyle = CRAFT_COLORS.chiliCrimson;
    fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
    fxCtx.lineWidth = 3;
    fxCtx.beginPath();
    fxCtx.roundRect(w / 2 - tw / 2, bannerY - 11, tw, 22, 11);
    fxCtx.fill();
    fxCtx.stroke();
    fxCtx.fillStyle = CRAFT_COLORS.creamSurface;
    fxCtx.textAlign = 'center';
    fxCtx.fillText(text, w / 2, bannerY + 4);
  }

  fxCtx.restore();
}
