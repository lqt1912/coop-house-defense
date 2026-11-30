import { upgradeGearWithPity } from '../../../shared/engine/simulation';
import {
  ALL_WEAPON_IDS,
  type GearItem,
  type PlayerSaveData,
  type WeaponId,
} from '../../../shared/protocol';
import { signState } from '../auth';
import { jsonResponse, parseRequiredJsonBody } from '../http/response';
import { SKIN_POOL, type Env } from '../types';
import { isValidSaveDataShape, verifyMutationAuth } from '../validation/saveGuard';

const SALVAGE_BASE_DUST: Record<GearItem['rarity'], number> = {
  COMMON: 15,
  RARE: 35,
  EPIC: 75,
  LEGENDARY: 150,
  MYTHIC: 300,
};

function cryptoRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % maxExclusive;
}

function cryptoRandomUnit(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 4294967296;
}

export async function handleGachaAction(request: Request, env: Env): Promise<Response> {
  const parsed = await parseRequiredJsonBody(request);
  if (!parsed.ok) {
    return jsonResponse(request, { ok: false, error: 'Invalid JSON payload' }, 400);
  }
  const body = parsed.data;
  const playerId = typeof body.playerId === 'string' ? body.playerId.trim() : '';
  const stateSig = typeof body.stateSig === 'string' ? body.stateSig.trim() : '';
  const saveVersion = body.saveVersion;
  const ticketsToSpendRaw = body.ticketsToSpend ?? 1;
  const ticketsAvailableRaw = body.ticketsAvailable;

  if (
    !playerId ||
    typeof body.stateSig !== 'string' ||
    typeof saveVersion !== 'number' ||
    !Number.isInteger(saveVersion) ||
    saveVersion < 1 ||
    !isValidSaveDataShape(body.saveData)
  ) {
    return jsonResponse(request, { ok: false, error: 'Invalid gacha request payload' }, 400);
  }

  if (
    typeof ticketsToSpendRaw !== 'number' ||
    !Number.isInteger(ticketsToSpendRaw) ||
    ticketsToSpendRaw < 1 ||
    ticketsToSpendRaw > 10
  ) {
    return jsonResponse(request, { ok: false, error: 'ticketsToSpend must be 1..10' }, 400);
  }

  if (
    ticketsAvailableRaw !== undefined &&
    (typeof ticketsAvailableRaw !== 'number' ||
      !Number.isInteger(ticketsAvailableRaw) ||
      ticketsAvailableRaw < ticketsToSpendRaw)
  ) {
    return jsonResponse(request, { ok: false, error: 'Insufficient tickets' }, 400);
  }

  const incomingJson = JSON.stringify(body.saveData);
  const authResult = await verifyMutationAuth(
    request,
    playerId,
    incomingJson,
    saveVersion,
    stateSig,
    body.token,
    env.STATE_SECRET,
  );
  if (!authResult.ok) {
    return jsonResponse(request, { ok: false, error: authResult.error }, authResult.status);
  }

  const nextSaveData = JSON.parse(incomingJson) as PlayerSaveData;
  const rewards: Array<{
    kind: 'WEAPON_UNLOCK' | 'SKIN' | 'SKIN_DUPLICATE';
    id: string;
    isNew: boolean;
    pityBonusXp: number;
  }> = [];

  let unlockedWeaponInBatch = false;
  for (let pull = 0; pull < ticketsToSpendRaw; pull += 1) {
    const lockedWeapons: WeaponId[] = ALL_WEAPON_IDS.filter(
      (id) => !nextSaveData.weapons[id]?.unlocked,
    );
    const roll = cryptoRandomInt(1000);
    const pityGuaranteeWeapon =
      ticketsToSpendRaw >= 5 && pull === ticketsToSpendRaw - 1 && !unlockedWeaponInBatch;

    if (lockedWeapons.length > 0 && (roll < 350 || pityGuaranteeWeapon)) {
      const picked = lockedWeapons[cryptoRandomInt(lockedWeapons.length)];
      nextSaveData.weapons[picked] = {
        unlocked: true,
        level: 1,
        masteryXp: 0,
        prestigeCount: 0,
      };
      unlockedWeaponInBatch = true;
      rewards.push({
        kind: 'WEAPON_UNLOCK',
        id: picked,
        isNew: true,
        pityBonusXp: 0,
      });
      continue;
    }

    const unownedSkins = SKIN_POOL.filter((skin) => !nextSaveData.skins.includes(skin));
    const chosenSkin =
      unownedSkins.length > 0 && roll >= 600
        ? unownedSkins[cryptoRandomInt(unownedSkins.length)]
        : SKIN_POOL[cryptoRandomInt(SKIN_POOL.length)];

    if (!nextSaveData.skins.includes(chosenSkin)) {
      nextSaveData.skins.push(chosenSkin);
      rewards.push({
        kind: 'SKIN',
        id: chosenSkin,
        isNew: true,
        pityBonusXp: 0,
      });
    } else {
      const duckProgress = nextSaveData.weapons.duck;
      if (duckProgress) {
        duckProgress.masteryXp += 15;
      }
      rewards.push({
        kind: 'SKIN_DUPLICATE',
        id: chosenSkin,
        isNew: false,
        pityBonusXp: 15,
      });
    }
  }

  const updatedJson = JSON.stringify(nextSaveData);
  const newStateSig = await signState(updatedJson, saveVersion, env.STATE_SECRET);

  const responseBody: Record<string, unknown> = {
    ok: true,
    playerId,
    saveData: nextSaveData,
    saveVersion,
    stateSig: newStateSig,
    ticketsSpent: ticketsToSpendRaw,
    reward: rewards[rewards.length - 1],
    rewards,
  };
  if (typeof ticketsAvailableRaw === 'number') {
    responseBody.ticketsRemaining = ticketsAvailableRaw - ticketsToSpendRaw;
  }

  return jsonResponse(request, responseBody);
}

export async function handleGearAction(request: Request, env: Env): Promise<Response> {
  const parsed = await parseRequiredJsonBody(request);
  if (!parsed.ok) {
    return jsonResponse(request, { ok: false, error: 'Invalid JSON payload' }, 400);
  }
  const body = parsed.data;
  const playerId = typeof body.playerId === 'string' ? body.playerId.trim() : '';
  const gearId = typeof body.gearId === 'string' ? body.gearId.trim() : '';
  const actionRaw = body.action === undefined ? 'upgrade' : body.action;
  const action =
    actionRaw === 'upgrade' || actionRaw === 'salvage' || actionRaw === 'equip'
      ? actionRaw
      : null;
  const dustAvailable = body.dustAvailable ?? (action === 'equip' ? 0 : undefined);
  const saveVersion = body.saveVersion;
  const stateSig = typeof body.stateSig === 'string' ? body.stateSig.trim() : '';

  if (
    !action ||
    !playerId ||
    !gearId ||
    typeof body.stateSig !== 'string' ||
    typeof dustAvailable !== 'number' ||
    !Number.isFinite(dustAvailable) ||
    dustAvailable < 0 ||
    typeof saveVersion !== 'number' ||
    !Number.isInteger(saveVersion) ||
    saveVersion < 1 ||
    !isValidSaveDataShape(body.saveData)
  ) {
    return jsonResponse(request, { ok: false, error: 'Invalid gear action payload' }, 400);
  }

  const incomingJson = JSON.stringify(body.saveData);
  const authResult = await verifyMutationAuth(
    request,
    playerId,
    incomingJson,
    saveVersion,
    stateSig,
    body.token,
    env.STATE_SECRET,
  );
  if (!authResult.ok) {
    return jsonResponse(request, { ok: false, error: authResult.error }, authResult.status);
  }

  const nextSaveData = JSON.parse(incomingJson) as PlayerSaveData;
  const gearIndex = nextSaveData.gear.findIndex((item) => item.id === gearId);
  if (gearIndex === -1) {
    return jsonResponse(request, { ok: false, error: 'Gear item not found' }, 404);
  }

  const targetGear = nextSaveData.gear[gearIndex];

  if (action === 'salvage') {
    if (nextSaveData.gear.length <= 1 && Boolean(targetGear.equippedTo)) {
      return jsonResponse(
        request,
        { ok: false, error: 'Cannot salvage the only equipped gear item' },
        400,
      );
    }
    const dustGained =
      (SALVAGE_BASE_DUST[targetGear.rarity] ?? 15) + Math.max(0, targetGear.level - 1) * 12;
    nextSaveData.gear.splice(gearIndex, 1);
    const updatedJson = JSON.stringify(nextSaveData);
    const newStateSig = await signState(updatedJson, saveVersion, env.STATE_SECRET);
    const nextDustAvailable = Math.floor(dustAvailable) + dustGained;

    return jsonResponse(request, {
      ok: true,
      playerId,
      action: 'salvage',
      salvagedGearId: gearId,
      dustGained,
      dustAvailable: nextDustAvailable,
      saveData: nextSaveData,
      saveVersion,
      stateSig: newStateSig,
    });
  }

  if (action === 'equip') {
    const rawWeaponId = body.weaponId;
    if (
      rawWeaponId !== null &&
      (typeof rawWeaponId !== 'string' || !ALL_WEAPON_IDS.includes(rawWeaponId as WeaponId))
    ) {
      return jsonResponse(request, { ok: false, error: 'Invalid weaponId for gear equip' }, 400);
    }
    const weaponId = rawWeaponId === null ? undefined : (rawWeaponId as WeaponId);
    if (weaponId) {
      for (let i = 0; i < nextSaveData.gear.length; i += 1) {
        if (
          i !== gearIndex &&
          nextSaveData.gear[i].slot === targetGear.slot &&
          nextSaveData.gear[i].equippedTo === weaponId
        ) {
          delete nextSaveData.gear[i].equippedTo;
        }
      }
      targetGear.equippedTo = weaponId;
    } else {
      delete targetGear.equippedTo;
    }

    const updatedJson = JSON.stringify(nextSaveData);
    const newStateSig = await signState(updatedJson, saveVersion, env.STATE_SECRET);

    return jsonResponse(request, {
      ok: true,
      playerId,
      action: 'equip',
      gear: targetGear,
      saveData: nextSaveData,
      saveVersion,
      stateSig: newStateSig,
    });
  }

  const outcome = upgradeGearWithPity(
    targetGear,
    Math.floor(dustAvailable),
    cryptoRandomUnit,
  );
  if (outcome.error) {
    return jsonResponse(
      request,
      {
        ok: false,
        error: outcome.error,
        ...(outcome.dustCost > 0 ? { requiredDust: outcome.dustCost } : {}),
      },
      400,
    );
  }

  nextSaveData.gear[gearIndex] = outcome.item;
  const updatedJson = JSON.stringify(nextSaveData);
  const newStateSig = await signState(updatedJson, saveVersion, env.STATE_SECRET);

  return jsonResponse(request, {
    ok: true,
    playerId,
    saveData: nextSaveData,
    saveVersion,
    dustAvailable: outcome.remainingDust,
    dustSpent: outcome.dustCost,
    upgraded: outcome.upgraded,
    pityTriggered: outcome.pityTriggered,
    gear: outcome.item,
    stateSig: newStateSig,
  });
}
