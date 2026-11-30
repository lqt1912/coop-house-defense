import type {
  CombatEvent,
  EnemyEntity,
  HazardEntity,
  HazardKind,
  MatchState,
  PathLut,
  ReactionDef,
  ReactionEvent,
} from '../protocol';
import { samplePathAtDistance } from './spline';

export function spawnHazardFromTower(params: {
  id: string;
  hazardKind: HazardKind;
  slotIndex: number;
  target: EnemyEntity;
  luts: PathLut[];
  damage: number;
  element: HazardEntity['element'];
  currentMs: number;
}): HazardEntity {
  const laneIdx = params.target.laneIndex ?? 0;
  const lut = params.luts[laneIdx] ?? params.luts[0];
  const distWu = Math.max(
    12,
    params.target.distWu ?? params.target.pathProgress * lut.totalLengthWu
  );
  const pos = samplePathAtDistance(lut, distWu);
  return {
    id: params.id,
    kind: params.hazardKind,
    ownerSlot: params.slotIndex,
    laneIndex: laneIdx,
    pathDistWu: distWu,
    x: pos.x,
    y: pos.y,
    radiusWu: params.hazardKind === 'PAPER_TUNNEL' ? 22 : 16,
    hp: params.hazardKind === 'TEDDY_BLOCKER' ? Math.max(80, Math.round(params.damage * 4)) : undefined,
    maxHp: params.hazardKind === 'TEDDY_BLOCKER' ? Math.max(80, Math.round(params.damage * 4)) : undefined,
    triggersRemaining: params.hazardKind === 'SLIP_TRAP' ? 3 : params.hazardKind === 'PAPER_TUNNEL' ? 4 : 1,
    expiresAtMs: params.currentMs + (params.hazardKind === 'RC_CAR' ? 4500 : 7500),
    element: params.element,
    damage: params.damage,
  };
}

export function stepHazards(params: {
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
    element: HazardEntity['element'],
    baseDamage: number,
    allEnemies: EnemyEntity[],
    currentMs: number,
    reactionsOut: ReactionDef[],
    reactionEventsOut?: ReactionEvent[],
    reactionDmgMult?: number
  ) => number;
}): Set<string> {
  const { state, luts, dtMs, currentMs } = params;
  const blockedEnemyIds = new Set<string>();
  const list = state.hazards ?? [];
  if (list.length === 0) return blockedEnemyIds;

  const active: HazardEntity[] = [];
  const dtSec = dtMs / 1000;

  for (const h of list) {
    if (currentMs >= h.expiresAtMs || h.triggersRemaining <= 0) continue;
    const lut = luts[h.laneIndex] ?? luts[0];

    if (h.kind === 'RC_CAR') {
      h.pathDistWu -= 155 * dtSec;
      const pos = samplePathAtDistance(lut, Math.max(0, h.pathDistWu));
      h.x = pos.x;
      h.y = pos.y;
      const hitEnemy = state.enemies.find(
        (e) => e.hp > 0 && e.pathProgress >= 0 && Math.hypot(e.x - h.x, e.y - h.y) <= h.radiusWu
      );
      if (hitEnemy) {
        hitEnemy.hp -= h.damage;
        hitEnemy.stunUntilMs = Math.max(hitEnemy.stunUntilMs, currentMs + 400);
        state.totalDamageDealt += h.damage;
        params.combatEvents.push({
          type: 'PROJECTILE_IMPACT',
          x: hitEnemy.x,
          y: hitEnemy.y,
          enemyId: hitEnemy.id,
          damage: Math.round(h.damage),
          isCrit: false,
          element: h.element,
          aoeRadiusWu: 18,
        });
        h.triggersRemaining = 0;
        continue;
      }
      if (h.pathDistWu > 0) active.push(h);
      continue;
    }

    if (h.kind === 'TEDDY_BLOCKER') {
      if ((h.hp ?? 1) <= 0) continue;
      for (const e of state.enemies) {
        if (e.hp <= 0 || e.pathProgress < 0) continue;
        if (Math.hypot(e.x - h.x, e.y - h.y) <= h.radiusWu) {
          blockedEnemyIds.add(e.id);
          const reflect = h.damage * 0.3 * dtSec;
          e.hp -= reflect;
          state.totalDamageDealt += reflect;
          h.hp = Math.max(0, (h.hp ?? 100) - (e.isBoss ? 45 : 18) * dtSec);
          if ((h.hp ?? 0) <= 0) break;
        }
      }
      if ((h.hp ?? 0) > 0) active.push(h);
      continue;
    }

    if (h.kind === 'SLIP_TRAP' || h.kind === 'PAPER_TUNNEL') {
      let triggered = false;
      for (const e of state.enemies) {
        if (e.hp <= 0 || e.pathProgress < 0) continue;
        if (Math.hypot(e.x - h.x, e.y - h.y) <= h.radiusWu && currentMs >= e.stunUntilMs) {
          e.hp -= h.damage;
          state.totalDamageDealt += h.damage;
          e.stunUntilMs = Math.max(e.stunUntilMs, currentMs + (h.kind === 'SLIP_TRAP' ? 700 : 1000));
          const rDmg = params.applyElementalHitFn(
            e,
            h.element,
            h.damage,
            state.enemies,
            currentMs,
            params.reactions,
            params.reactionEvents,
            params.reactionDmgMult
          );
          state.totalDamageDealt += rDmg;
          params.combatEvents.push({
            type: 'PROJECTILE_IMPACT',
            x: e.x,
            y: e.y,
            enemyId: e.id,
            damage: Math.round(h.damage),
            isCrit: false,
            element: h.element,
            aoeRadiusWu: 10,
          });
          h.triggersRemaining -= 1;
          triggered = true;
          if (h.triggersRemaining <= 0) break;
        }
      }
      if (h.triggersRemaining > 0 && (!triggered || h.triggersRemaining > 0)) {
        active.push(h);
      }
      continue;
    }

    active.push(h);
  }

  state.hazards = active;
  return blockedEnemyIds;
}
