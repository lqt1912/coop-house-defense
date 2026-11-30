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
import { t } from '@shared/i18n';
import type { CombatEvent, ViewportTransform } from '@shared/protocol';
import {
  Application,
  Container,
  Graphics,
  Sprite,
  Text,
  Texture,
} from 'pixi.js';
import { getSpriteImage } from '../assets/sprites';
import { appState, getTowerDisplay, isCoopOrFtue, vfx } from '../state/store';
import { CRAFT_COLORS, ELEMENT_COLOR } from '../theme/palette';
import { getActiveParticles, type JuiceFrameOutput } from '../vfx/juiceEngine';
import {
  drawCanvas2dBattleframe,
  ingestCombatEventsToVfx,
} from './battleCanvas';
import type { IBattleRenderer } from './battleRenderer';
import { getEnemyRecoilScale } from './tweenManager';

function hexToNumber(hex: string): number {
  const clean = hex.replace('#', '');
  const parsed = parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed : 0x3b2010;
}

export class PixiBattleRenderer implements IBattleRenderer {
  private hostEl: HTMLElement | null = null;
  private bgCanvas: HTMLCanvasElement | null = null;
  private fxCanvas: HTMLCanvasElement | null = null;
  private pixiApp: Application | null = null;
  private pixiReady = false;
  private pixiFailed = false;
  private initStarted = false;

  private rootContainer = new Container();
  private bgLayer = new Container();
  private roadLayer = new Container();
  private hazardLayer = new Container();
  private entityLayer = new Container();
  private projLayer = new Container();
  private fxLayer = new Container();

  private bgGraphics = new Graphics();
  private roadGraphics = new Graphics();
  private hazardGraphics = new Graphics();
  private rangeGraphics = new Graphics();
  private fxGraphics = new Graphics();
  private gateLabel: Text | null = null;
  private potHpLabel: Text | null = null;
  private partnerLabel: Text | null = null;
  private reactionLabel: Text | null = null;

  private textureCache = new Map<string, Texture>();
  private enemySprites = new Map<string, Sprite>();
  private partnerMiniSprites: Sprite[] = [];
  private popupLabels: Text[] = [];
  private enemyHpGraphics = new Graphics();
  private potSprite: Sprite | null = null;
  private lastMapKey = '';

  mount(hostEl: HTMLElement): void {
    this.hostEl = hostEl;
    this.bgCanvas = hostEl.querySelector('#battle-canvas') as HTMLCanvasElement | null;
    this.fxCanvas = hostEl.querySelector('#battle-fx-canvas') as HTMLCanvasElement | null;

    if (!this.bgCanvas) return;

    if (this.pixiApp && this.pixiReady) {
      // If DOM re-rendered a fresh <canvas>, fallback cleanly or attach if same node
      if (this.pixiApp.canvas !== this.bgCanvas) {
        this.destroyPixi();
      } else {
        return;
      }
    }

    if (!this.pixiFailed && !this.initStarted) {
      this.initStarted = true;
      void this.initPixi(hostEl, this.bgCanvas);
    }
  }

  private async initPixi(hostEl: HTMLElement, canvas: HTMLCanvasElement): Promise<void> {
    try {
      const rect = hostEl.getBoundingClientRect();
      const app = new Application();
      await app.init({
        canvas,
        width: Math.max(240, Math.round(rect.width || 360)),
        height: Math.max(200, Math.round(rect.height || 480)),
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        autoDensity: true,
        backgroundAlpha: 0,
        antialias: true,
      });

      // Verify host and canvas are still mounted in document
      if (!document.contains(canvas)) {
        app.destroy(false, { children: true });
        this.initStarted = false;
        return;
      }

      this.pixiApp = app;
      this.rootContainer.removeChildren();
      this.bgLayer.removeChildren();
      this.roadLayer.removeChildren();
      this.hazardLayer.removeChildren();
      this.entityLayer.removeChildren();
      this.projLayer.removeChildren();
      this.fxLayer.removeChildren();

      this.bgLayer.addChild(this.bgGraphics);
      this.roadLayer.addChild(this.roadGraphics);
      this.hazardLayer.addChild(this.hazardGraphics);
      this.entityLayer.addChild(this.rangeGraphics);
      this.entityLayer.addChild(this.enemyHpGraphics);
      this.fxLayer.addChild(this.fxGraphics);

      this.gateLabel = new Text({
        text: t('combat:gateBadge'),
        style: { fontFamily: 'Nunito, Segoe UI, sans-serif', fontSize: 8, fontWeight: '900', fill: 0xfde68a },
      });
      this.gateLabel.anchor.set(0.5);
      this.roadLayer.addChild(this.gateLabel);

      this.potHpLabel = new Text({
        text: '20/20',
        style: { fontFamily: 'Nunito, Segoe UI, sans-serif', fontSize: 9, fontWeight: '900', fill: 0xffffff },
      });
      this.potHpLabel.anchor.set(0.5);
      this.roadLayer.addChild(this.potHpLabel);

      this.partnerLabel = new Text({
        text: '',
        style: { fontFamily: 'Nunito, Segoe UI, sans-serif', fontSize: 9, fontWeight: '900', fill: 0x78350f },
      });
      this.partnerLabel.anchor.set(0.5);
      this.roadLayer.addChild(this.partnerLabel);

      this.reactionLabel = new Text({
        text: '',
        style: { fontFamily: 'Nunito, Segoe UI, sans-serif', fontSize: 12, fontWeight: '900', fill: 0xfff8ec },
      });
      this.reactionLabel.anchor.set(0.5);
      this.reactionLabel.visible = false;
      this.fxLayer.addChild(this.reactionLabel);

      this.rootContainer.addChild(
        this.bgLayer,
        this.roadLayer,
        this.hazardLayer,
        this.entityLayer,
        this.projLayer,
        this.fxLayer
      );
      app.stage.addChild(this.rootContainer);

      if (this.fxCanvas) {
        const ctx = this.fxCanvas.getContext('2d');
        ctx?.clearRect(0, 0, this.fxCanvas.width, this.fxCanvas.height);
      }
      this.pixiReady = true;
      this.initStarted = false;
      this.lastMapKey = '';
    } catch {
      this.pixiFailed = true;
      this.pixiReady = false;
      this.initStarted = false;
    }
  }

  private getOrCreateTexture(svgPath: string, alt: string): Texture | null {
    const existing = this.textureCache.get(svgPath);
    if (existing) return existing;
    const img = getSpriteImage(svgPath, alt);
    if (!img.complete || img.naturalWidth <= 0) return null;
    try {
      const off = document.createElement('canvas');
      off.width = 96;
      off.height = 96;
      const octx = off.getContext('2d');
      if (!octx) return null;
      octx.drawImage(img, 0, 0, 96, 96);
      const tex = Texture.from(off);
      this.textureCache.set(svgPath, tex);
      return tex;
    } catch {
      return null;
    }
  }

  refreshLocalizedLabels(): void {
    if (this.gateLabel) {
      this.gateLabel.text = t('combat:gateBadge');
    }
    if (this.partnerLabel && appState.match && isCoopOrFtue(appState.match)) {
      this.partnerLabel.text = t('combat:partnerBoard', { name: appState.coopPartner.name });
    }
    this.lastMapKey = '';
  }

  handleCombatEvents(events: CombatEvent[], elapsedMs: number): void {
    ingestCombatEventsToVfx(events, elapsedMs);
  }

  renderFrame(shake?: JuiceFrameOutput): ViewportTransform | null {
    const m = appState.match;
    if (!m || !this.hostEl) return null;

    if (!this.pixiReady || !this.pixiApp) {
      if (!this.bgCanvas) return null;
      return drawCanvas2dBattleframe(this.bgCanvas, this.fxCanvas, shake);
    }
    if (this.fxCanvas && (this.fxCanvas.width === 0 || this.fxCanvas.height === 0)) {
      this.fxCanvas.width = Math.max(240, Math.round(this.hostEl.getBoundingClientRect().width));
      this.fxCanvas.height = Math.max(180, Math.round(this.hostEl.getBoundingClientRect().height));
    }

    const rect = this.hostEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const w = rect.width;
    const h = rect.height;
    const vt = computeViewportTransform(w, h);
    appState.viewportTransform = vt;

    this.pixiApp.renderer.resize(w, h);

    // Camera shake
    if (shake && (shake.shakeX !== 0 || shake.shakeY !== 0 || shake.shakeRot !== 0)) {
      this.rootContainer.position.set(w * 0.5 + shake.shakeX, h * 0.5 + shake.shakeY);
      this.rootContainer.pivot.set(w * 0.5, h * 0.5);
      this.rootContainer.rotation = shake.shakeRot;
    } else {
      this.rootContainer.position.set(0, 0);
      this.rootContainer.pivot.set(0, 0);
      this.rootContainer.rotation = 0;
    }

    const chapter = CHAPTER_MAP[m.chapterId] ?? CHAPTER_MAP[1];
    const layout = getMapLayout(chapter.id);
    const luts = buildChapterLuts(chapter.id, m.wave);
    const mapKey = `${chapter.id}_${m.wave}_${Math.round(w)}_${Math.round(h)}_${isCoopOrFtue(m) ? 1 : 0}`;

    if (mapKey !== this.lastMapKey) {
      this.lastMapKey = mapKey;
      this.redrawStaticWorld(w, h, vt, chapter.paletteBg, chapter.paletteTile, chapter.id, luts, layout);
    }

    // Update dynamic HUD labels inside scene
    const potPos = worldToScreen(vt, layout.potPos.x, layout.potPos.y);
    if (this.potHpLabel) {
      this.potHpLabel.text = `${m.houseHp}/${m.maxHouseHp}`;
      this.potHpLabel.position.set(Math.max(22, potPos.x - 28 * vt.scale), Math.min(h - 9, potPos.y + 8 * vt.scale));
    }
    if (!this.potSprite) {
      const potTex = this.getOrCreateTexture('/assets/props/prop_clay_pot.svg', 'Pot');
      if (potTex) {
        this.potSprite = new Sprite(potTex);
        this.potSprite.anchor.set(0.5);
        this.roadLayer.addChild(this.potSprite);
      }
    }
    if (this.potSprite) {
      const potSize = Math.max(26, 36 * vt.scale);
      this.potSprite.position.set(potPos.x, potPos.y - 2 * vt.scale);
      this.potSprite.width = potSize;
      this.potSprite.height = potSize;
    }

    // Selected tower circular range indicator
    this.rangeGraphics.clear();
    if (appState.selectedBoardIdx !== null) {
      const selCell = m.board[appState.selectedBoardIdx];
      if (selCell?.kind === 'TOWER') {
        const disp = getTowerDisplay(selCell.towerId, selCell.stars);
        const centerWu = getSlotPosition(appState.selectedBoardIdx, chapter.id);
        const center = worldToScreen(vt, centerWu.x, centerWu.y);
        const rPx = disp.rangePx * RANGE_PX_TO_WU * vt.scale;
        this.rangeGraphics.circle(center.x, center.y, rPx);
        this.rangeGraphics.fill({ color: 0x1d4ed8, alpha: 0.14 });
        this.rangeGraphics.stroke({ color: hexToNumber(CRAFT_COLORS.ceramicNavy), width: 2 });
      }
    }

    // Hazards
    this.hazardGraphics.clear();
    for (const hObj of m.hazards ?? []) {
      const sp = worldToScreen(vt, hObj.x, hObj.y);
      const hr = Math.max(8, hObj.radiusWu * vt.scale);
      if (hObj.kind === 'SLIP_TRAP') {
        this.hazardGraphics.ellipse(sp.x, sp.y + 4, hr * 0.9, hr * 0.55);
        this.hazardGraphics.fill({ color: 0x38bdf8, alpha: 0.55 });
        this.hazardGraphics.stroke({ color: 0x0284c7, width: 2 });
      } else if (hObj.kind === 'TEDDY_BLOCKER') {
        this.hazardGraphics.circle(sp.x, sp.y, hr * 0.72);
        this.hazardGraphics.fill(0xf59e0b);
        this.hazardGraphics.stroke({ color: hexToNumber(CRAFT_COLORS.woodOutline), width: 2 });
      } else if (hObj.kind === 'RC_CAR') {
        this.hazardGraphics.roundRect(sp.x - hr * 0.7, sp.y - hr * 0.45, hr * 1.4, hr * 0.9, 4);
        this.hazardGraphics.fill(0xef4444);
        this.hazardGraphics.stroke({ color: hexToNumber(CRAFT_COLORS.woodOutline), width: 2 });
      } else {
        this.hazardGraphics.circle(sp.x, sp.y, hr * 0.7);
        this.hazardGraphics.fill(0xfff8ec);
        this.hazardGraphics.stroke({ color: hexToNumber(CRAFT_COLORS.woodOutline), width: 2 });
      }
    }

    // Enemies (sprites + crisp HP bars & status pips)
    this.enemyHpGraphics.clear();
    const aliveIds = new Set<string>();
    for (const enemy of m.enemies) {
      if (enemy.pathProgress < 0) continue;
      aliveIds.add(enemy.id);

      const anim = vfx.enemyAnim.get(enemy.id);
      const sp = worldToScreen(vt, anim ? anim.rx : enemy.x, anim ? anim.ry : enemy.y);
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
      if (enemy.isFlying) {
        hop = -5 + Math.sin(m.elapsedMs * 0.011 + phaseOffset) * 2.5;
      } else if (!isStunned && enemy.speed > 0) {
        hop = -Math.abs(Math.sin(m.elapsedMs * 0.012 + phaseOffset)) * 3.5;
      }

      // Shadow
      this.enemyHpGraphics.ellipse(sp.x, sp.y + size * 0.42, size * 0.34, size * 0.14);
      this.enemyHpGraphics.fill({ color: 0x3b2010, alpha: enemy.isFlying ? 0.2 : 0.28 });

      let sprite = this.enemySprites.get(enemy.id);
      const tex = this.getOrCreateTexture(enemy.svgPath, enemy.name);
      if (tex) {
        if (!sprite) {
          sprite = new Sprite(tex);
          sprite.anchor.set(0.5);
          this.enemySprites.set(enemy.id, sprite);
          this.entityLayer.addChild(sprite);
        } else if (sprite.texture !== tex) {
          sprite.texture = tex;
        }
        sprite.visible = true;
        sprite.position.set(sp.x, sp.y + hop);
        sprite.width = size * recoil;
        sprite.height = size * recoil;
        sprite.scale.x = Math.abs(sprite.scale.x) * (facingX < 0 ? -1 : 1);
      } else {
        this.enemyHpGraphics.circle(sp.x, sp.y + hop, size * 0.38);
        this.enemyHpGraphics.fill(enemy.isBoss ? 0xbe123c : 0xef4444);
      }

      // HP bar
      const barW = (enemy.isBoss ? 44 : 26) * Math.max(0.75, vt.scale);
      const barH = 5;
      const bx = sp.x - barW * 0.5;
      const hpY = sp.y - size * 0.58 + hop;
      const pct = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
      this.enemyHpGraphics.rect(bx - 1, hpY - 1, barW + 2, barH + 2);
      this.enemyHpGraphics.fill(hexToNumber(CRAFT_COLORS.woodOutline));
      this.enemyHpGraphics.rect(bx, hpY, barW * pct, barH);
      this.enemyHpGraphics.fill(
        hexToNumber(enemy.isBoss ? CRAFT_COLORS.chiliCrimson : CRAFT_COLORS.pandanBright)
      );

      // Status aura pips
      const activeEls = (Object.keys(enemy.statuses) as Array<keyof typeof enemy.statuses>).filter(
        (k) => (enemy.statuses[k] ?? 0) > m.elapsedMs
      );
      activeEls.slice(0, 3).forEach((el, idx) => {
        this.enemyHpGraphics.circle(sp.x - 6 + idx * 9, Math.max(4, hpY - 6), 3.6);
        this.enemyHpGraphics.fill(hexToNumber(ELEMENT_COLOR[el] ?? '#F59E0B'));
        this.enemyHpGraphics.stroke({ color: hexToNumber(CRAFT_COLORS.woodOutline), width: 1.5 });
      });
    }

    for (const [id, sprite] of this.enemySprites.entries()) {
      if (!aliveIds.has(id)) {
        sprite.destroy();
        this.enemySprites.delete(id);
      }
    }

    // Projectiles, Beams, Rings, Telegraphs, Particles
    this.fxGraphics.clear();

    for (const tel of vfx.telegraphs) {
      const sp = worldToScreen(vt, tel.x, tel.y);
      const prog = Math.min(1, tel.ageMs / tel.durMs);
      this.fxGraphics.circle(sp.x, sp.y, (18 + prog * 18) * vt.scale);
      this.fxGraphics.stroke({ color: 0xdc2626, width: 3, alpha: 1 - prog });
    }

    for (const b of vfx.beams) {
      const p1 = worldToScreen(vt, b.fromX, b.fromY);
      const p2 = worldToScreen(vt, b.toX, b.toY);
      const alpha = Math.max(0, 1 - b.ageMs / b.durMs);
      this.fxGraphics.moveTo(p1.x, p1.y);
      this.fxGraphics.lineTo(p2.x, p2.y);
      this.fxGraphics.stroke({ color: hexToNumber(CRAFT_COLORS.woodOutline), width: 6 * vt.scale, alpha });
      this.fxGraphics.moveTo(p1.x, p1.y);
      this.fxGraphics.lineTo(p2.x, p2.y);
      this.fxGraphics.stroke({ color: hexToNumber(b.color), width: 3 * vt.scale, alpha });
    }

    for (const r of vfx.rings) {
      const prog = Math.min(1, r.ageMs / r.durMs);
      const center = worldToScreen(vt, r.x, r.y);
      this.fxGraphics.circle(center.x, center.y, Math.max(4, r.maxR * vt.scale * prog));
      this.fxGraphics.stroke({ color: hexToNumber(r.color), width: 3.5, alpha: 1 - prog });
    }

    // Authoritative projectiles from MatchState.projectiles
    for (const p of m.projectiles ?? []) {
      const sp = worldToScreen(vt, p.x, p.y - p.zArcWu);
      const shadowSp = worldToScreen(vt, p.x, p.y);
      const elColor = hexToNumber(ELEMENT_COLOR[p.element] ?? '#F59E0B');
      const r = Math.max(3.5, (p.isCrit ? 6.2 : 4.6) * vt.scale);

      if (p.zArcWu > 1) {
        this.fxGraphics.ellipse(shadowSp.x, shadowSp.y, r * 0.9, r * 0.45);
        this.fxGraphics.fill({ color: 0x3b2010, alpha: 0.25 });
      }
      if (p.element === 'SOUND') {
        this.fxGraphics.circle(sp.x, sp.y, r * 1.15);
        this.fxGraphics.stroke({ color: hexToNumber(CRAFT_COLORS.tamarindGold), width: 2.6 });
      } else {
        this.fxGraphics.circle(sp.x, sp.y, r);
        this.fxGraphics.fill(elColor);
        this.fxGraphics.stroke({ color: hexToNumber(CRAFT_COLORS.woodOutline), width: 2 });
      }
    }

    for (const ps of vfx.partnerShots) {
      const tProg = Math.min(1, ps.ageMs / ps.durMs);
      const sp = worldToScreen(vt, ps.x0 + (ps.x1 - ps.x0) * tProg, ps.y0 + (ps.y1 - ps.y0) * tProg);
      this.fxGraphics.circle(sp.x, sp.y, ps.size * vt.scale);
      this.fxGraphics.fill(hexToNumber(ps.color));
      this.fxGraphics.stroke({ color: hexToNumber(CRAFT_COLORS.woodOutline), width: 2 });
    }

    for (const part of getActiveParticles()) {
      const life = Math.max(0, 1 - part.ageMs / part.durMs);
      const sp = worldToScreen(vt, part.x, part.y);
      this.fxGraphics.circle(sp.x, sp.y, Math.max(1.2, part.size * vt.scale * life));
      this.fxGraphics.fill({ color: hexToNumber(part.color), alpha: life });
    }

    // Floating damage & gold bounty popups
    for (let i = 0; i < vfx.popups.length; i += 1) {
      const pop = vfx.popups[i];
      let lbl = this.popupLabels[i];
      if (!lbl) {
        lbl = new Text({
          text: '',
          style: {
            fontFamily: 'Nunito, Segoe UI, sans-serif',
            fontSize: 11,
            fontWeight: '900',
            fill: 0xffffff,
            stroke: { color: 0x3b2010, width: 3 },
          },
        });
        lbl.anchor.set(0.5);
        this.popupLabels.push(lbl);
        this.fxLayer.addChild(lbl);
      }
      const sp = worldToScreen(vt, pop.x, pop.y);
      const alpha = Math.max(0, 1 - pop.ageMs / pop.durMs);
      lbl.text = pop.text;
      lbl.style.fill = hexToNumber(pop.color);
      lbl.alpha = alpha;
      lbl.position.set(sp.x, sp.y);
      lbl.visible = true;
    }
    for (let i = vfx.popups.length; i < this.popupLabels.length; i += 1) {
      this.popupLabels[i].visible = false;
    }

    if (this.reactionLabel) {
      if (appState.lastReactionBanner && m.elapsedMs < appState.lastReactionBanner.untilMs) {
        const bp = worldToScreen(vt, 180, 126);
        this.reactionLabel.text = appState.lastReactionBanner.text;
        this.reactionLabel.position.set(bp.x, bp.y);
        this.reactionLabel.visible = true;
        this.fxGraphics.roundRect(bp.x - 86, bp.y - 12, 172, 24, 12);
        this.fxGraphics.fill(hexToNumber(CRAFT_COLORS.chiliCrimson));
        this.fxGraphics.stroke({ color: hexToNumber(CRAFT_COLORS.woodOutline), width: 2.5 });
      } else {
        this.reactionLabel.visible = false;
      }
    }

    return vt;
  }

  private redrawStaticWorld(
    w: number,
    h: number,
    vt: ViewportTransform,
    paletteBg: string,
    paletteTile: string,
    chapterId: number,
    luts: ReturnType<typeof buildChapterLuts>,
    layout: ReturnType<typeof getMapLayout>
  ): void {
    this.bgGraphics.clear();
    this.bgGraphics.rect(0, 0, w, h);
    this.bgGraphics.fill(hexToNumber(paletteBg));

    const tileSize = Math.max(16, 26 * vt.scale);
    const tileHex = hexToNumber(paletteTile);
    for (let gx = 0; gx < w; gx += tileSize) {
      for (let gy = 0; gy < h; gy += tileSize) {
        if (((Math.floor(gx / tileSize) + Math.floor(gy / tileSize)) | 0) % 2 === 0) {
          this.bgGraphics.rect(gx, gy, tileSize, tileSize);
          this.bgGraphics.fill({ color: tileHex, alpha: 0.35 });
        }
      }
    }

    const firstSlot = rectWuToScreen(vt, getSlotRect(0, chapterId));
    const lastSlot = rectWuToScreen(vt, getSlotRect(14, chapterId));
    const trayPad = 6 * vt.scale;
    this.bgGraphics.roundRect(
      firstSlot.left - trayPad,
      firstSlot.top - trayPad,
      lastSlot.left + lastSlot.width - firstSlot.left + trayPad * 2,
      lastSlot.top + lastSlot.height - firstSlot.top + trayPad * 2,
      12 * vt.scale
    );
    this.bgGraphics.fill({ color: 0xfff8ec, alpha: 0.42 });
    this.bgGraphics.stroke({ color: 0x78350f, alpha: 0.28, width: 2 });

    this.roadGraphics.clear();
    for (const lut of luts) {
      if (lut.samples.length < 2) continue;
      this.roadGraphics.moveTo(
        worldToScreen(vt, lut.samples[0].x, lut.samples[0].y).x,
        worldToScreen(vt, lut.samples[0].x, lut.samples[0].y).y
      );
      for (let i = 2; i < lut.samples.length; i += 2) {
        const sp = worldToScreen(vt, lut.samples[i].x, lut.samples[i].y);
        this.roadGraphics.lineTo(sp.x, sp.y);
      }
      const last = lut.samples[lut.samples.length - 1];
      const spLast = worldToScreen(vt, last.x, last.y);
      this.roadGraphics.lineTo(spLast.x, spLast.y);
      this.roadGraphics.stroke({
        color: hexToNumber(CRAFT_COLORS.woodOutline),
        width: ROAD_HALF_WIDTH_WU * 2 * vt.scale,
        cap: 'round',
        join: 'round',
      });

      this.roadGraphics.moveTo(
        worldToScreen(vt, lut.samples[0].x, lut.samples[0].y).x,
        worldToScreen(vt, lut.samples[0].x, lut.samples[0].y).y
      );
      for (let i = 2; i < lut.samples.length; i += 2) {
        const sp = worldToScreen(vt, lut.samples[i].x, lut.samples[i].y);
        this.roadGraphics.lineTo(sp.x, sp.y);
      }
      this.roadGraphics.lineTo(spLast.x, spLast.y);
      this.roadGraphics.stroke({
        color: hexToNumber(CRAFT_COLORS.tamarindLight),
        width: ROAD_HALF_WIDTH_WU * 1.45 * vt.scale,
        cap: 'round',
        join: 'round',
      });
    }

    const gateSample = luts[0]?.samples[0];
    if (gateSample && this.gateLabel) {
      const gp = worldToScreen(vt, gateSample.x, gateSample.y);
      const rGate = Math.max(9, 12 * vt.scale);
      this.roadGraphics.circle(gp.x, gp.y, rGate);
      this.roadGraphics.fill(hexToNumber(CRAFT_COLORS.chiliCrimson));
      this.roadGraphics.stroke({ color: hexToNumber(CRAFT_COLORS.woodOutline), width: 2.5 });
      this.roadGraphics.roundRect(gp.x - 16, gp.y + rGate * 0.8, 32, 13, 6);
      this.roadGraphics.fill(hexToNumber(CRAFT_COLORS.woodOutline));
      this.gateLabel.text = t('combat:gateBadge');
      this.gateLabel.position.set(gp.x, gp.y + rGate * 0.8 + 6.5);
    }

    if (this.partnerLabel && appState.match) {
      for (const s of this.partnerMiniSprites) s.destroy();
      this.partnerMiniSprites = [];

      if (isCoopOrFtue(appState.match)) {
        const partnerTowers = appState.coopPartner.miniTowers;
        const mr = layout.partnerMiniRect;
        const ms = worldToScreen(vt, mr.x + mr.w * 0.5, mr.y + mr.h * 0.5);
        const cardW = Math.min(w - 16, Math.max(132, mr.w * vt.scale));
        this.roadGraphics.roundRect(ms.x - cardW * 0.5, ms.y - 24, cardW, 42, 12);
        this.roadGraphics.fill({ color: 0xfff8ec, alpha: 0.92 });
        this.roadGraphics.stroke({ color: hexToNumber(CRAFT_COLORS.chiliCrimson), width: 2 });
        this.partnerLabel.visible = true;
        this.partnerLabel.text = t('combat:partnerBoard', { name: appState.coopPartner.name });
        this.partnerLabel.position.set(ms.x, ms.y - 13);

        const stepPx = Math.max(24, 32 * vt.scale);
        const startX = ms.x - ((partnerTowers.length - 1) * stepPx) * 0.5;
        for (let i = 0; i < partnerTowers.length; i += 1) {
          const pt = partnerTowers[i];
          const wDef = WEAPON_MAP[pt.weaponId] ?? WEAPON_MAP.duck;
          const sForm = wDef.starForms[pt.stars - 1];
          const px = startX + i * stepPx;
          this.roadGraphics.roundRect(px - 12, ms.y - 9, 24, 21, 6);
          this.roadGraphics.fill(0xffffff);
          this.roadGraphics.stroke({ color: hexToNumber(CRAFT_COLORS.woodOutline), width: 1.6 });
          const tex = this.getOrCreateTexture(sForm.svgPath, wDef.name);
          if (tex) {
            const sp = new Sprite(tex);
            sp.anchor.set(0.5);
            sp.position.set(px, ms.y + 1);
            sp.width = 18;
            sp.height = 18;
            this.roadLayer.addChild(sp);
            this.partnerMiniSprites.push(sp);
          }
        }
      } else {
        this.partnerLabel.visible = false;
      }
    }
  }

  private destroyPixi(): void {
    for (const s of this.enemySprites.values()) s.destroy();
    this.enemySprites.clear();
    for (const s of this.partnerMiniSprites) s.destroy();
    this.partnerMiniSprites = [];
    for (const lbl of this.popupLabels) lbl.destroy();
    this.popupLabels = [];
    if (this.potSprite) {
      this.potSprite.destroy();
      this.potSprite = null;
    }
    if (this.pixiApp) {
      try {
        this.pixiApp.destroy(false, { children: true });
      } catch {
        // Ignore teardown issues on detached nodes.
      }
      this.pixiApp = null;
    }
    this.pixiReady = false;
    this.initStarted = false;
  }

  destroy(): void {
    this.destroyPixi();
    for (const tex of this.textureCache.values()) {
      tex.destroy(true);
    }
    this.textureCache.clear();
    this.hostEl = null;
    this.bgCanvas = null;
    this.fxCanvas = null;
  }
}
