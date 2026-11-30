import { getChapterText } from '../i18n';
import type {
  CombatEvent,
  EnemyEntity,
  MatchState,
  PathLut,
  ProjectileEntity,
  ReactionDef,
  ReactionEvent,
} from '../protocol';
import { samplePathAtDistance } from './spline';

export interface ProjectileStepContext {
  state: MatchState;
  luts: PathLut[];
  dtMs: number;
  currentMs: number;
  reactionDmgMult: number;
  reactions: ReactionDef[];
  reactionEvents: ReactionEvent[];
  combatEvents: CombatEvent[];
  applyElementalHitFn: (
    target: EnemyEntity,
    element: ProjectileEntity['element'],
    baseDamage: number,
    allEnemies: EnemyEntity[],
    currentMs: number,
    reactionsOut: ReactionDef[],
    reactionEventsOut?: ReactionEvent[],
    reactionDmgMult?: number
  ) => number;
}

function applyCcToEnemy(
  enemy: EnemyEntity,
  cc: ProjectileEntity['ccPayload'],
  centerEnemy: EnemyEntity,
  allEnemies: EnemyEntity[],
  luts: PathLut[],
  currentMs: number
): void {
  if (!cc) return;
  if (cc.stunMs) {
    enemy.stunUntilMs = Math.max(enemy.stunUntilMs, currentMs + cc.stunMs);
  }
  if (cc.slowPct && cc.slowMs) {
    enemy.slowUntilMs = Math.max(enemy.slowUntilMs ?? 0, currentMs + cc.slowMs);
    enemy.slowFactor = Math.min(enemy.slowFactor ?? 1, Math.max(0.25, 1 - cc.slowPct));
  }
  if (cc.knockbackWu && cc.knockbackWu > 0) {
    const lut = luts[enemy.laneIndex ?? 0] ?? luts[0];
    const nextDist = Math.max(0, (enemy.distWu ?? enemy.pathProgress * lut.totalLengthWu) - cc.knockbackWu);
    enemy.distWu = nextDist;
    enemy.pathProgress = lut.totalLengthWu > 0 ? nextDist / lut.totalLengthWu : enemy.pathProgress;
  }
  if (cc.armorBreakPct) {
    enemy.armor = Math.max(0, enemy.armor - cc.armorBreakPct);
  }
  if (cc.debtMark) {
    enemy.bossDebtMarked = true;
  }
  if (cc.dotBurnMs && cc.dotBurnDps) {
    enemy.dotBurnMs = Math.max(enemy.dotBurnMs ?? 0, cc.dotBurnMs);
    enemy.dotBurnDps = Math.max(enemy.dotBurnDps ?? 0, cc.dotBurnDps);
  }
  if (cc.pullToCenterDistWu && cc.pullToCenterDistWu > 0) {
    const lut = luts[centerEnemy.laneIndex ?? 0] ?? luts[0];
    const centerDist = centerEnemy.distWu ?? centerEnemy.pathProgress * lut.totalLengthWu;
    for (const other of allEnemies) {
      if (other.id === centerEnemy.id || other.hp <= 0 || other.pathProgress < 0) continue;
      if (Math.hypot(other.x - centerEnemy.x, other.y - centerEnemy.y) <= 68) {
        const cur = other.distWu ?? other.pathProgress * lut.totalLengthWu;
        const nextDist = cur + (centerDist - cur) * 0.32;
        other.distWu = nextDist;
        other.pathProgress = lut.totalLengthWu > 0 ? nextDist / lut.totalLengthWu : other.pathProgress;
      }
    }
  }
}

function findNearestLivingEnemy(
  enemies: EnemyEntity[],
  x: number,
  y: number,
  maxDistWu: number,
  excludeIds?: Set<string>
): EnemyEntity | null {
  let best: EnemyEntity | null = null;
  let bestDist = maxDistWu;
  for (const e of enemies) {
    if (e.hp <= 0 || e.pathProgress < 0) continue;
    if (excludeIds?.has(e.id)) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d <= bestDist) {
      bestDist = d;
      best = e;
    }
  }
  return best;
}

/** Advances all flying projectiles and resolves damage/reactions/events ONLY on impact. */
export function advanceProjectiles(ctx: ProjectileStepContext): void {
  const { state, luts, dtMs, currentMs } = ctx;
  const list = state.projectiles ?? [];
  if (list.length === 0) return;

  const dtSec = dtMs / 1000;
  const survivors: ProjectileEntity[] = [];
  const spawnedChains: ProjectileEntity[] = [];

  for (const p of list) {
    if (state.elapsedMs - p.spawnedAtMs > p.maxLifetimeMs) {
      continue;
    }
    if (p.spawnedAtMs === state.elapsedMs && dtMs < 250) {
      survivors.push(p);
      continue;
    }

    if (p.kind === 'PIERCE_PATH') {
      const lut = luts[p.laneIndex] ?? luts[0];
      p.pathDistWu = (p.pathDistWu ?? 0) + p.speedWuPerSec * 0.65 * dtSec;
      const sample = samplePathAtDistance(lut, p.pathDistWu);
      p.x = sample.x;
      p.y = sample.y;

      for (const e of state.enemies) {
        if (e.hp <= 0 || e.pathProgress < 0 || p.visitedEnemyIds.includes(e.id)) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= p.hitRadiusWu + 5) {
          p.visitedEnemyIds.push(e.id);
          e.hp -= p.damage;
          state.totalDamageDealt += p.damage;
          applyCcToEnemy(e, p.ccPayload, e, state.enemies, luts, currentMs);
          const beforeLen = ctx.reactions.length;
          const rDmg = ctx.applyElementalHitFn(
            e,
            p.element,
            p.damage,
            state.enemies,
            currentMs,
            ctx.reactions,
            ctx.reactionEvents,
            ctx.reactionDmgMult
          );
          state.totalDamageDealt += rDmg;
          for (let ri = beforeLen; ri < ctx.reactions.length; ri += 1) {
            ctx.combatEvents.push({
              type: 'REACTION_TRIGGERED',
              reactionId: ctx.reactions[ri].id,
              reaction: ctx.reactions[ri],
              x: e.x,
              y: e.y,
            });
          }
          ctx.combatEvents.push({
            type: 'PROJECTILE_IMPACT',
            x: e.x,
            y: e.y,
            enemyId: e.id,
            damage: Math.round(p.damage),
            isCrit: p.isCrit,
            element: p.element,
            aoeRadiusWu: p.aoeRadiusWu,
          });
        }
      }
      if ((p.pathDistWu ?? 0) < lut.totalLengthWu && p.visitedEnemyIds.length < 6) {
        survivors.push(p);
      }
      continue;
    }

    // Track target dynamically if still alive
    let target: EnemyEntity | undefined = p.targetEnemyId
      ? state.enemies.find((e) => e.id === p.targetEnemyId && e.hp > 0)
      : undefined;

    if (!target && p.kind !== 'MORTAR_AOE') {
      const visited = new Set(p.visitedEnemyIds);
      const fallback = findNearestLivingEnemy(state.enemies, p.targetX, p.targetY, 36, visited);
      if (fallback) {
        target = fallback;
        p.targetEnemyId = fallback.id;
      }
    }

    if (target) {
      p.targetX = target.x;
      p.targetY = target.y;
    }

    const dx = p.targetX - p.x;
    const dy = p.targetY - p.y;
    const dist = Math.hypot(dx, dy);
    const stepDist = p.speedWuPerSec * dtSec;

    if (p.kind === 'MORTAR_AOE') {
      const totalSpan = Math.max(1, Math.hypot(p.targetX - p.startX, p.targetY - p.startY));
      const remainingRatio = Math.max(0, Math.min(1, (dist - stepDist) / totalSpan));
      const t = 1 - remainingRatio;
      p.zArcWu = Math.max(0, 4 * 26 * t * (1 - t));
    }

    const hitNow =
      dist <= p.hitRadiusWu ||
      dist <= stepDist ||
      (p.kind === 'MORTAR_AOE' && dist <= stepDist + 4);

    if (!hitNow) {
      const inv = dist > 0 ? 1 / dist : 0;
      p.x += dx * inv * stepDist;
      p.y += dy * inv * stepDist;
      survivors.push(p);
      continue;
    }

    // IMPACT TICK! Snap to impact point
    const ix = target ? target.x : p.targetX;
    const iy = target ? target.y : p.targetY;
    p.x = ix;
    p.y = iy;
    p.zArcWu = 0;

    if (target && target.hp > 0) {
      p.visitedEnemyIds.push(target.id);
      target.hp -= p.damage;
      state.totalDamageDealt += p.damage;
      applyCcToEnemy(target, p.ccPayload, target, state.enemies, luts, currentMs);

      const beforeLen = ctx.reactions.length;
      const rDmg = ctx.applyElementalHitFn(
        target,
        p.element,
        p.damage,
        state.enemies,
        currentMs,
        ctx.reactions,
        ctx.reactionEvents,
        ctx.reactionDmgMult
      );
      state.totalDamageDealt += rDmg;
      for (let ri = beforeLen; ri < ctx.reactions.length; ri += 1) {
        ctx.combatEvents.push({
          type: 'REACTION_TRIGGERED',
          reactionId: ctx.reactions[ri].id,
          reaction: ctx.reactions[ri],
          x: ix,
          y: iy,
        });
      }

      // Boss Auntie speech bubble flavor hint when Pan hits boss
      if (p.towerId === 'pan' && target.isBoss) {
        state.lastEvent = getChapterText(state.chapterId).bossHint;
      }

      ctx.combatEvents.push({
        type: 'PROJECTILE_IMPACT',
        x: ix,
        y: iy,
        enemyId: target.id,
        damage: Math.round(p.damage),
        isCrit: p.isCrit,
        element: p.element,
        aoeRadiusWu: p.aoeRadiusWu,
      });
    } else if (p.aoeRadiusWu > 0) {
      ctx.combatEvents.push({
        type: 'PROJECTILE_IMPACT',
        x: ix,
        y: iy,
        enemyId: p.targetEnemyId ?? 'ground',
        damage: Math.round(p.damage),
        isCrit: p.isCrit,
        element: p.element,
        aoeRadiusWu: p.aoeRadiusWu,
      });
    }

    if (p.aoeRadiusWu > 0) {
      const splashRatio = p.towerId === 'blackhole_pot' ? 0.9 : 0.55;
      for (const other of state.enemies) {
        if (other.id === target?.id || other.hp <= 0 || other.pathProgress < 0) continue;
        if (Math.hypot(other.x - ix, other.y - iy) <= p.aoeRadiusWu) {
          const splashDmg = p.damage * splashRatio;
          other.hp -= splashDmg;
          state.totalDamageDealt += splashDmg;
          if (p.towerId === 'thunder_bath') {
            other.statuses.WET = currentMs + 4000;
          }
        }
      }
    }

    if (p.kind === 'CHAIN' && p.chainRemaining > 0) {
      const visited = new Set(p.visitedEnemyIds);
      const nextTarget = findNearestLivingEnemy(state.enemies, ix, iy, 82, visited);
      if (nextTarget) {
        spawnedChains.push({
          ...p,
          id: `${p.id}_c${p.chainRemaining}`,
          x: ix,
          y: iy,
          startX: ix,
          startY: iy,
          targetEnemyId: nextTarget.id,
          targetX: nextTarget.x,
          targetY: nextTarget.y,
          damage: p.towerId === 'pan' ? p.damage * 1.05 : p.damage * 0.85,
          chainRemaining: p.chainRemaining - 1,
          visitedEnemyIds: [...p.visitedEnemyIds],
          spawnedAtMs: state.elapsedMs,
        });
      }
    }
  }

  state.projectiles = [...survivors, ...spawnedChains];
}
