import {
  RANGE_PX_TO_WU,
  ROAD_HALF_WIDTH_WU,
} from '@shared/constants';
import { CHAPTER_MAP } from '@shared/data/chapters';
import { getMapLayout } from '@shared/data/maps';
import { WEAPON_MAP } from '@shared/data/weapons';
import {
  buildChapterLuts,
  computeViewportTransform,
  getSlotPosition,
  getSlotRect,
  rectWuToScreen,
  worldToScreen,
} from '@shared/engine/simulation';
import { getChapterText, t } from '@shared/i18n';
import type { CombatEvent, ViewportTransform } from '@shared/protocol';
import { getSpriteImage } from '../assets/sprites';
import {
  appState,
  getTowerDisplay,
  isCoopOrFtue,
  vfx,
} from '../state/store';
import { CRAFT_COLORS, ELEMENT_COLOR } from '../theme/palette';
import { renderParticles, type JuiceFrameOutput } from '../vfx/juiceEngine';
import { getEnemyRecoilScale, updateTweens } from './tweenManager';

function applyCameraTransform(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  shake?: JuiceFrameOutput
): void {
  if (!shake || (shake.shakeX === 0 && shake.shakeY === 0 && shake.shakeRot === 0)) {
    return;
  }
  ctx.translate(w * 0.5 + shake.shakeX, h * 0.5 + shake.shakeY);
  if (shake.shakeRot !== 0) {
    ctx.rotate(shake.shakeRot);
  }
  ctx.translate(-w * 0.5, -h * 0.5);
}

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
      const blend = Math.min(1, dtMs / 36);
      const dx = enemy.x - anim.rx;
      const dy = enemy.y - anim.ry;
      anim.vx = dx;
      anim.vy = dy;
      anim.rx += dx * blend;
      anim.ry += dy * blend;
      if (Math.abs(dx) > 0.08) {
        anim.facingX = dx < 0 ? -1 : 1;
      }
    }
  }

  for (const id of Array.from(vfx.enemyAnim.keys())) {
    if (!seenIds.has(id)) {
      vfx.enemyAnim.delete(id);
    }
  }

  for (let i = vfx.partnerShots.length - 1; i >= 0; i -= 1) {
    vfx.partnerShots[i].ageMs += dtMs;
    if (vfx.partnerShots[i].ageMs >= vfx.partnerShots[i].durMs) {
      vfx.partnerShots.splice(i, 1);
    }
  }
  for (let i = vfx.beams.length - 1; i >= 0; i -= 1) {
    vfx.beams[i].ageMs += dtMs;
    if (vfx.beams[i].ageMs >= vfx.beams[i].durMs) {
      vfx.beams.splice(i, 1);
    }
  }
  for (let i = vfx.telegraphs.length - 1; i >= 0; i -= 1) {
    vfx.telegraphs[i].ageMs += dtMs;
    if (vfx.telegraphs[i].ageMs >= vfx.telegraphs[i].durMs) {
      vfx.telegraphs.splice(i, 1);
    }
  }
  for (let i = vfx.popups.length - 1; i >= 0; i -= 1) {
    vfx.popups[i].ageMs += dtMs;
    vfx.popups[i].y -= dtMs * 0.028;
    if (vfx.popups[i].ageMs >= vfx.popups[i].durMs) {
      vfx.popups.splice(i, 1);
    }
  }
  for (let i = vfx.rings.length - 1; i >= 0; i -= 1) {
    vfx.rings[i].ageMs += dtMs;
    if (vfx.rings[i].ageMs >= vfx.rings[i].durMs) {
      vfx.rings.splice(i, 1);
    }
  }

  if (typeof performance !== 'undefined') {
    updateTweens(performance.now());
  }
}

export function ingestCombatEventsToVfx(events: CombatEvent[], elapsedMs: number): void {
  for (const ev of events) {
    switch (ev.type) {
      case 'PROJECTILE_IMPACT': {
        const anim = vfx.enemyAnim.get(ev.enemyId);
        if (anim) anim.hitUntilMs = elapsedMs + 160;
        const elColor = ELEMENT_COLOR[ev.element] ?? '#FFFFFF';
        vfx.popups.push({
          x: ev.x + ((ev.damage % 7) - 3) * 1.4,
          y: ev.y - 16,
          text: ev.isCrit ? `-${ev.damage}!` : `-${ev.damage}`,
          color: ev.isCrit ? '#FDE68A' : '#FFFFFF',
          ageMs: 0,
          durMs: 560,
        });
        if (ev.aoeRadiusWu > 0) {
          vfx.rings.push({
            x: ev.x,
            y: ev.y,
            maxR: ev.aoeRadiusWu,
            color: elColor,
            ageMs: 0,
            durMs: 280,
          });
        }
        break;
      }
      case 'BEAM_TICK': {
        vfx.beams.push({
          fromX: ev.fromX,
          fromY: ev.fromY,
          toX: ev.toX,
          toY: ev.toY,
          color: ELEMENT_COLOR[ev.element] ?? CRAFT_COLORS.tamarindGold,
          ageMs: 0,
          durMs: 140,
        });
        vfx.popups.push({
          x: ev.toX,
          y: ev.toY - 14,
          text: `-${ev.damage}`,
          color: '#FFFFFF',
          ageMs: 0,
          durMs: 440,
        });
        break;
      }
      case 'ENEMY_KILLED': {
        vfx.popups.push({
          x: ev.x,
          y: ev.y - 22,
          text: `+${ev.bountyGold}g`,
          color: CRAFT_COLORS.tamarindGold,
          ageMs: 0,
          durMs: 650,
        });
        break;
      }
      case 'BOSS_TELEGRAPH': {
        vfx.telegraphs.push({
          x: ev.x,
          y: ev.y,
          hintKey: ev.hintKey,
          ageMs: 0,
          durMs: 1400,
        });
        break;
      }
      default:
        break;
    }
  }
}

export function drawCanvas2dBattleframe(
  bgCanvas: HTMLCanvasElement,
  fxCanvas: HTMLCanvasElement | null,
  shake?: JuiceFrameOutput
): ViewportTransform | null {
  const m = appState.match;
  if (!m) return null;

  const wrap = bgCanvas.parentElement ?? document.querySelector('.unified-arena-wrap');
  const rect = wrap ? wrap.getBoundingClientRect() : bgCanvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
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
  const vt = computeViewportTransform(w, h);
  appState.viewportTransform = vt;

  const chapter = CHAPTER_MAP[m.chapterId] ?? CHAPTER_MAP[1];
  const chText = getChapterText(chapter.id);
  const luts = buildChapterLuts(chapter.id, m.wave);
  const layout = getMapLayout(chapter.id);

  const bgCtx = bgCanvas.getContext('2d');
  if (bgCtx) {
    bgCtx.save();
    bgCtx.scale(dpr, dpr);
    bgCtx.fillStyle = chapter.paletteBg;
    bgCtx.fillRect(0, 0, w, h);
    applyCameraTransform(bgCtx, w, h, shake);

    const tileSize = Math.max(16, 26 * vt.scale);
    bgCtx.fillStyle = chapter.paletteTile;
    bgCtx.globalAlpha = 0.35;
    for (let gx = 0; gx < w; gx += tileSize) {
      for (let gy = 0; gy < h; gy += tileSize) {
        if (((Math.floor(gx / tileSize) + Math.floor(gy / tileSize)) | 0) % 2 === 0) {
          bgCtx.fillRect(gx, gy, tileSize, tileSize);
        }
      }
    }
    bgCtx.globalAlpha = 1;

    // Board floor backing tray in unified 360x480 WU
    const firstSlot = rectWuToScreen(vt, getSlotRect(0, chapter.id));
    const lastSlot = rectWuToScreen(vt, getSlotRect(14, chapter.id));
    const trayPad = 6 * vt.scale;
    bgCtx.fillStyle = 'rgba(255, 248, 236, 0.42)';
    bgCtx.strokeStyle = 'rgba(120, 53, 15, 0.28)';
    bgCtx.lineWidth = Math.max(1.5, 2 * vt.scale);
    bgCtx.beginPath();
    bgCtx.roundRect(
      firstSlot.left - trayPad,
      firstSlot.top - trayPad,
      lastSlot.left + lastSlot.width - firstSlot.left + trayPad * 2,
      lastSlot.top + lastSlot.height - firstSlot.top + trayPad * 2,
      12 * vt.scale
    );
    bgCtx.fill();
    bgCtx.stroke();

    // Draw LUT roads with non-overlapping width in WU
    for (const lut of luts) {
      if (lut.samples.length < 2) continue;
      bgCtx.lineCap = 'round';
      bgCtx.lineJoin = 'round';
      bgCtx.beginPath();
      const s0 = worldToScreen(vt, lut.samples[0].x, lut.samples[0].y);
      bgCtx.moveTo(s0.x, s0.y);
      for (let i = 1; i < lut.samples.length; i += 2) {
        const sp = worldToScreen(vt, lut.samples[i].x, lut.samples[i].y);
        bgCtx.lineTo(sp.x, sp.y);
      }
      const sEnd = worldToScreen(
        vt,
        lut.samples[lut.samples.length - 1].x,
        lut.samples[lut.samples.length - 1].y
      );
      bgCtx.lineTo(sEnd.x, sEnd.y);
      bgCtx.strokeStyle = CRAFT_COLORS.woodOutline;
      bgCtx.lineWidth = ROAD_HALF_WIDTH_WU * 2 * vt.scale;
      bgCtx.stroke();

      bgCtx.strokeStyle = CRAFT_COLORS.tamarindLight;
      bgCtx.lineWidth = ROAD_HALF_WIDTH_WU * 1.45 * vt.scale;
      bgCtx.stroke();

      bgCtx.setLineDash([7 * vt.scale, 8 * vt.scale]);
      bgCtx.lineDashOffset = -(m.elapsedMs * 0.025 * vt.scale);
      bgCtx.strokeStyle = CRAFT_COLORS.creamSurface;
      bgCtx.lineWidth = Math.max(1.5, 2.2 * vt.scale);
      bgCtx.stroke();
      bgCtx.setLineDash([]);
    }

    // Spawn portal & House pot from primary/goal endpoints
    const primaryLut = luts[0];
    if (primaryLut && primaryLut.samples.length > 0) {
      const gatePos = worldToScreen(vt, primaryLut.samples[0].x, primaryLut.samples[0].y);
      const rGate = Math.max(9, 12 * vt.scale);
      bgCtx.beginPath();
      bgCtx.arc(gatePos.x, gatePos.y, rGate, 0, Math.PI * 2);
      bgCtx.fillStyle = CRAFT_COLORS.chiliCrimson;
      bgCtx.fill();
      bgCtx.lineWidth = Math.max(2, 2.5 * vt.scale);
      bgCtx.strokeStyle = CRAFT_COLORS.woodOutline;
      bgCtx.stroke();

      bgCtx.fillStyle = CRAFT_COLORS.woodOutline;
      bgCtx.beginPath();
      bgCtx.roundRect(gatePos.x - 16, gatePos.y + rGate * 0.8, 32, 13, 6);
      bgCtx.fill();
      bgCtx.fillStyle = CRAFT_COLORS.tamarindLight;
      bgCtx.font = '900 8px Nunito, Segoe UI, sans-serif';
      bgCtx.textAlign = 'center';
      bgCtx.fillText(t('combat:gateBadge'), gatePos.x, gatePos.y + rGate * 0.8 + 9.5);
    }

    const potPos = worldToScreen(vt, layout.potPos.x, layout.potPos.y);
    const potImg = getSpriteImage('/assets/props/prop_clay_pot.svg', t('combat:potLabel'));
    const potSize = Math.max(26, 36 * vt.scale);
    if (potImg.complete && potImg.naturalWidth > 0) {
      bgCtx.drawImage(potImg, potPos.x - potSize * 0.5, potPos.y - potSize * 0.55, potSize, potSize);
    } else {
      bgCtx.fillStyle = CRAFT_COLORS.brothOrange;
      bgCtx.beginPath();
      bgCtx.arc(potPos.x, potPos.y, potSize * 0.38, 0, Math.PI * 2);
      bgCtx.fill();
      bgCtx.stroke();
    }
    const hpBadgeX = Math.max(22, potPos.x - 28 * vt.scale);
    const hpBadgeY = Math.min(h - 9, potPos.y + 8 * vt.scale);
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

    // Co-op partner mini-board in WU
    if (isCoopOrFtue(m)) {
      const partnerTowers = appState.coopPartner.miniTowers;
      const mr = layout.partnerMiniRect;
      const miniScreen = worldToScreen(vt, mr.x + mr.w * 0.5, mr.y + mr.h * 0.5);
      const cardW = Math.min(w - 16, Math.max(132, mr.w * vt.scale));
      bgCtx.fillStyle = 'rgba(255, 248, 236, 0.9)';
      bgCtx.strokeStyle = CRAFT_COLORS.chiliCrimson;
      bgCtx.lineWidth = 2;
      bgCtx.beginPath();
      bgCtx.roundRect(miniScreen.x - cardW * 0.5, miniScreen.y - 24, cardW, 42, 12);
      bgCtx.fill();
      bgCtx.stroke();

      bgCtx.font = '900 9px Nunito, Segoe UI, sans-serif';
      bgCtx.textAlign = 'center';
      bgCtx.fillStyle = '#78350F';
      bgCtx.fillText(
        t('combat:partnerBoard', { name: appState.coopPartner.name }),
        miniScreen.x,
        miniScreen.y - 13
      );

      const stepPx = Math.max(24, 32 * vt.scale);
      const startX = miniScreen.x - ((partnerTowers.length - 1) * stepPx) * 0.5;
      for (let i = 0; i < partnerTowers.length; i += 1) {
        const pt = partnerTowers[i];
        const wDef = WEAPON_MAP[pt.weaponId] ?? WEAPON_MAP.duck;
        const sForm = wDef.starForms[pt.stars - 1];
        const px = startX + i * stepPx;
        bgCtx.fillStyle = '#FFFFFF';
        bgCtx.strokeStyle = CRAFT_COLORS.woodOutline;
        bgCtx.lineWidth = 1.6;
        bgCtx.beginPath();
        bgCtx.roundRect(px - 12, miniScreen.y - 9, 24, 21, 6);
        bgCtx.fill();
        bgCtx.stroke();
        const tImg = getSpriteImage(sForm.svgPath, wDef.name);
        if (tImg.complete && tImg.naturalWidth > 0) {
          bgCtx.drawImage(tImg, px - 9, miniScreen.y - 8, 18, 18);
        }
        bgCtx.fillStyle = CRAFT_COLORS.woodOutline;
        bgCtx.beginPath();
        bgCtx.roundRect(px + 1, miniScreen.y + 4, 14, 9, 4);
        bgCtx.fill();
        bgCtx.fillStyle = CRAFT_COLORS.tamarindLight;
        bgCtx.font = '900 8px Nunito, Segoe UI, sans-serif';
        bgCtx.fillText(`${pt.stars}★`, px + 8, miniScreen.y + 11);
      }
    }

    bgCtx.restore();
  }

  if (!fxCanvas) return vt;
  const fxCtx = fxCanvas.getContext('2d');
  if (!fxCtx) return vt;

  fxCtx.clearRect(0, 0, targetW, targetH);
  fxCtx.save();
  fxCtx.scale(dpr, dpr);
  applyCameraTransform(fxCtx, w, h, shake);

  // Strictly circular range preview in WU!
  if (appState.selectedBoardIdx !== null) {
    const selCell = m.board[appState.selectedBoardIdx];
    if (selCell?.kind === 'TOWER') {
      const disp = getTowerDisplay(selCell.towerId, selCell.stars);
      const centerWu = getSlotPosition(appState.selectedBoardIdx, chapter.id);
      const center = worldToScreen(vt, centerWu.x, centerWu.y);
      const rPx = disp.rangePx * RANGE_PX_TO_WU * vt.scale;

      fxCtx.beginPath();
      fxCtx.arc(center.x, center.y, rPx, 0, Math.PI * 2);
      fxCtx.fillStyle = 'rgba(29, 78, 216, 0.14)';
      fxCtx.fill();
      fxCtx.strokeStyle = CRAFT_COLORS.ceramicNavy;
      fxCtx.lineWidth = 2;
      fxCtx.setLineDash([5, 5]);
      fxCtx.stroke();
      fxCtx.setLineDash([]);
    }
  }

  // Ground Hazards (Soap Slip Traps, TP Tunnels, Teddy Blockers, RC Cars)
  for (const hObj of m.hazards ?? []) {
    const hpPos = worldToScreen(vt, hObj.x, hObj.y);
    const hr = Math.max(8, hObj.radiusWu * vt.scale);
    fxCtx.save();
    if (hObj.kind === 'SLIP_TRAP') {
      fxCtx.fillStyle = 'rgba(56, 189, 248, 0.55)';
      fxCtx.strokeStyle = '#0284C7';
      fxCtx.lineWidth = 2;
      fxCtx.beginPath();
      fxCtx.ellipse(hpPos.x, hpPos.y + 4, hr * 0.9, hr * 0.55, 0, 0, Math.PI * 2);
      fxCtx.fill();
      fxCtx.stroke();
    } else if (hObj.kind === 'TEDDY_BLOCKER') {
      fxCtx.fillStyle = '#F59E0B';
      fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
      fxCtx.lineWidth = 2;
      fxCtx.beginPath();
      fxCtx.arc(hpPos.x, hpPos.y, hr * 0.72, 0, Math.PI * 2);
      fxCtx.fill();
      fxCtx.stroke();
    } else if (hObj.kind === 'RC_CAR') {
      fxCtx.fillStyle = '#EF4444';
      fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
      fxCtx.lineWidth = 2;
      fxCtx.beginPath();
      fxCtx.roundRect(hpPos.x - hr * 0.7, hpPos.y - hr * 0.45, hr * 1.4, hr * 0.9, 4);
      fxCtx.fill();
      fxCtx.stroke();
    } else {
      fxCtx.strokeStyle = '#3B2010';
      fxCtx.fillStyle = '#FFF8EC';
      fxCtx.lineWidth = 2;
      fxCtx.beginPath();
      fxCtx.arc(hpPos.x, hpPos.y, hr * 0.7, 0, Math.PI * 2);
      fxCtx.fill();
      fxCtx.stroke();
    }
    fxCtx.restore();
  }

  // Expanding AOE / Reaction Rings
  for (const r of vfx.rings) {
    const prog = Math.min(1, r.ageMs / r.durMs);
    const center = worldToScreen(vt, r.x, r.y);
    fxCtx.beginPath();
    fxCtx.arc(center.x, center.y, Math.max(4, r.maxR * vt.scale * prog), 0, Math.PI * 2);
    fxCtx.strokeStyle = r.color;
    fxCtx.globalAlpha = 1 - prog;
    fxCtx.lineWidth = 3.5;
    fxCtx.stroke();
    if (r.label) {
      fxCtx.font = '900 11px Nunito, Segoe UI, sans-serif';
      fxCtx.textAlign = 'center';
      fxCtx.fillStyle = CRAFT_COLORS.woodOutline;
      fxCtx.fillText(r.label, center.x, center.y - 18 * prog);
    }
    fxCtx.globalAlpha = 1;
  }

  // Instant Beams
  for (const b of vfx.beams) {
    const p1 = worldToScreen(vt, b.fromX, b.fromY);
    const p2 = worldToScreen(vt, b.toX, b.toY);
    const alpha = Math.max(0, 1 - b.ageMs / b.durMs);
    fxCtx.save();
    fxCtx.globalAlpha = alpha;
    fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
    fxCtx.lineWidth = 6 * vt.scale;
    fxCtx.beginPath();
    fxCtx.moveTo(p1.x, p1.y);
    fxCtx.lineTo(p2.x, p2.y);
    fxCtx.stroke();
    fxCtx.strokeStyle = b.color;
    fxCtx.lineWidth = 3 * vt.scale;
    fxCtx.stroke();
    fxCtx.restore();
  }

  // Enemies
  for (const enemy of m.enemies) {
    if (enemy.pathProgress < 0) continue;
    const anim = vfx.enemyAnim.get(enemy.id);
    const wx = anim ? anim.rx : enemy.x;
    const wy = anim ? anim.ry : enemy.y;
    const sp = worldToScreen(vt, wx, wy);
    const ex = sp.x;
    const ey = sp.y;
    const size = (enemy.isBoss ? 38 : 26) * Math.max(0.7, vt.scale);
    const recoil = getEnemyRecoilScale(enemy.id);
    const facingX = anim ? anim.facingX : 1;
    const isStunned = m.elapsedMs < enemy.stunUntilMs;

    let idHash = 0;
    for (let ci = 0; ci < enemy.id.length; ci += 1) {
      idHash = (idHash * 31 + enemy.id.charCodeAt(ci)) | 0;
    }
    const phaseOffset = (Math.abs(idHash) % 628) / 100;

    let hop = 0;
    let scaleX = recoil;
    let scaleY = recoil;
    if (enemy.isFlying) {
      hop = -5 + Math.sin(m.elapsedMs * 0.011 + phaseOffset) * 2.5;
    } else if (!isStunned && enemy.speed > 0) {
      hop = -Math.abs(Math.sin(m.elapsedMs * 0.012 + phaseOffset)) * 3.5;
      const bounce = Math.sin(m.elapsedMs * 0.012 + phaseOffset);
      scaleX *= 1 + bounce * 0.06;
      scaleY *= 1 - bounce * 0.06;
    }

    const eImg = getSpriteImage(enemy.svgPath, enemy.name);
    fxCtx.fillStyle = enemy.isFlying ? 'rgba(59, 32, 16, 0.2)' : 'rgba(59, 32, 16, 0.28)';
    fxCtx.beginPath();
    fxCtx.ellipse(ex, ey + size * 0.42, size * 0.34, size * 0.14, 0, 0, Math.PI * 2);
    fxCtx.fill();

    fxCtx.save();
    fxCtx.translate(ex, ey + hop);
    fxCtx.scale(facingX * scaleX, scaleY);
    if (eImg.complete && eImg.naturalWidth > 0) {
      fxCtx.drawImage(eImg, -size * 0.5, -size * 0.5, size, size);
    } else {
      fxCtx.fillStyle = enemy.isBoss ? CRAFT_COLORS.chiliCrimson : '#EF4444';
      fxCtx.beginPath();
      fxCtx.arc(0, 0, size * 0.4, 0, Math.PI * 2);
      fxCtx.fill();
      fxCtx.stroke();
    }
    fxCtx.restore();

    const barW = (enemy.isBoss ? 44 : 26) * Math.max(0.75, vt.scale);
    const barH = 5;
    const bx = ex - barW * 0.5;
    const hpY = ey - size * 0.58 + hop;
    const pct = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));

    fxCtx.fillStyle = CRAFT_COLORS.woodOutline;
    fxCtx.fillRect(bx - 1, hpY - 1, barW + 2, barH + 2);
    fxCtx.fillStyle = enemy.isBoss ? CRAFT_COLORS.chiliCrimson : CRAFT_COLORS.pandanBright;
    fxCtx.fillRect(bx, hpY, barW * pct, barH);

    const activeEls = (Object.keys(enemy.statuses) as Array<keyof typeof enemy.statuses>).filter(
      (k) => (enemy.statuses[k] ?? 0) > m.elapsedMs
    );
    activeEls.slice(0, 3).forEach((el, idx) => {
      fxCtx.fillStyle = ELEMENT_COLOR[el] ?? '#F59E0B';
      fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
      fxCtx.lineWidth = 1.5;
      fxCtx.beginPath();
      fxCtx.arc(ex - 6 + idx * 9, Math.max(4, hpY - 6), 3.6, 0, Math.PI * 2);
      fxCtx.fill();
      fxCtx.stroke();
    });

    if (enemy.isBoss) {
      const label = chText.bossHint;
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

  // Boss Telegraph Rings
  for (const tel of vfx.telegraphs) {
    const sp = worldToScreen(vt, tel.x, tel.y);
    const prog = Math.min(1, tel.ageMs / tel.durMs);
    fxCtx.save();
    fxCtx.globalAlpha = 1 - prog;
    fxCtx.strokeStyle = '#DC2626';
    fxCtx.lineWidth = 3;
    fxCtx.setLineDash([4, 4]);
    fxCtx.beginPath();
    fxCtx.arc(sp.x, sp.y, (18 + prog * 18) * vt.scale, 0, Math.PI * 2);
    fxCtx.stroke();
    fxCtx.restore();
  }

  // REAL Authoritative Projectiles from MatchState.projectiles!
  for (const p of m.projectiles ?? []) {
    const sp = worldToScreen(vt, p.x, p.y - p.zArcWu);
    const shadowSp = worldToScreen(vt, p.x, p.y);
    const elColor = ELEMENT_COLOR[p.element] ?? '#F59E0B';
    const r = Math.max(3.5, (p.isCrit ? 6.2 : 4.6) * vt.scale);

    if (p.zArcWu > 1) {
      fxCtx.fillStyle = 'rgba(59, 32, 16, 0.25)';
      fxCtx.beginPath();
      fxCtx.ellipse(shadowSp.x, shadowSp.y, r * 0.9, r * 0.45, 0, 0, Math.PI * 2);
      fxCtx.fill();
    }

    fxCtx.save();
    fxCtx.translate(sp.x, sp.y);
    if (p.kind === 'BOOMERANG') {
      fxCtx.rotate(m.elapsedMs * 0.02);
      fxCtx.fillStyle = CRAFT_COLORS.brothOrange;
      fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
      fxCtx.lineWidth = 2;
      fxCtx.fillRect(-r, -r * 0.55, r * 2, r * 1.1);
      fxCtx.strokeRect(-r, -r * 0.55, r * 2, r * 1.1);
    } else if (p.element === 'SOUND') {
      fxCtx.strokeStyle = CRAFT_COLORS.tamarindGold;
      fxCtx.lineWidth = 2.6;
      fxCtx.beginPath();
      fxCtx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
      fxCtx.stroke();
    } else {
      fxCtx.fillStyle = elColor;
      fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
      fxCtx.lineWidth = 2;
      fxCtx.beginPath();
      fxCtx.arc(0, 0, r, 0, Math.PI * 2);
      fxCtx.fill();
      fxCtx.stroke();
    }
    fxCtx.restore();
  }

  // Co-op Partner Shots
  for (const p of vfx.partnerShots) {
    const tProg = Math.min(1, p.ageMs / p.durMs);
    const wx = p.x0 + (p.x1 - p.x0) * tProg;
    const wy = p.y0 + (p.y1 - p.y0) * tProg;
    const sp = worldToScreen(vt, wx, wy);
    fxCtx.fillStyle = p.color;
    fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
    fxCtx.lineWidth = 2;
    fxCtx.beginPath();
    fxCtx.arc(sp.x, sp.y, p.size * vt.scale, 0, Math.PI * 2);
    fxCtx.fill();
    fxCtx.stroke();
  }

  renderParticles(fxCtx, vt);

  for (const pop of vfx.popups) {
    const alpha = Math.max(0, 1 - pop.ageMs / pop.durMs);
    const sp = worldToScreen(vt, pop.x, pop.y);
    fxCtx.globalAlpha = alpha;
    fxCtx.font = '900 11px Nunito, Segoe UI, sans-serif';
    fxCtx.textAlign = 'center';
    fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
    fxCtx.lineWidth = 3;
    fxCtx.strokeText(pop.text, sp.x, sp.y);
    fxCtx.fillStyle = pop.color;
    fxCtx.fillText(pop.text, sp.x, sp.y);
    fxCtx.globalAlpha = 1;
  }

  if (appState.lastReactionBanner && m.elapsedMs < appState.lastReactionBanner.untilMs) {
    const text = appState.lastReactionBanner.text;
    const bannerPt = worldToScreen(vt, 180, 126);
    fxCtx.font = '900 12px Nunito, Segoe UI, sans-serif';
    const tw = fxCtx.measureText(text).width + 20;
    fxCtx.fillStyle = CRAFT_COLORS.chiliCrimson;
    fxCtx.strokeStyle = CRAFT_COLORS.woodOutline;
    fxCtx.lineWidth = 3;
    fxCtx.beginPath();
    fxCtx.roundRect(bannerPt.x - tw / 2, bannerPt.y - 11, tw, 22, 11);
    fxCtx.fill();
    fxCtx.stroke();
    fxCtx.fillStyle = CRAFT_COLORS.creamSurface;
    fxCtx.textAlign = 'center';
    fxCtx.fillText(text, bannerPt.x, bannerPt.y + 4);
  }

  fxCtx.restore();
  return vt;
}

export function drawUnifiedBattleframe(shake?: JuiceFrameOutput): ViewportTransform | null {
  const bgCanvas = document.getElementById('battle-canvas') as HTMLCanvasElement | null;
  const fxCanvas = document.getElementById('battle-fx-canvas') as HTMLCanvasElement | null;
  if (!bgCanvas) return null;
  return drawCanvas2dBattleframe(bgCanvas, fxCanvas, shake);
}
