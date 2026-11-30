import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

let tmpOutDir = '';
let protocol;
let weaponsData;
let chaptersData;
let sim;
let auth;
let matchmakerMod;
let matchRoomMod;
let workerMod;
let mapsData;
let saveSchemaMod;
let actionSchemaMod;
let i18nMod;
let valibotMod;

const cloudflareWorkersMockPlugin = {
  name: 'cloudflare-workers-mock',
  setup(build) {
    build.onResolve({ filter: /^cloudflare:workers$/ }, () => ({
      path: 'cloudflare:workers',
      namespace: 'cf-workers-mock',
    }));
    build.onLoad({ filter: /.*/, namespace: 'cf-workers-mock' }, () => ({
      contents: `
        export class DurableObject {
          constructor(ctx, env) {
            this.ctx = ctx;
            this.env = env;
          }
        }
      `,
      loader: 'js',
    }));
  },
};

before(async () => {
  tmpOutDir = await fs.mkdtemp(path.join(os.tmpdir(), 'coop-hd-tests-'));

  await esbuild.build({
    entryPoints: [
      path.join(ROOT_DIR, 'shared', 'protocol.ts'),
      path.join(ROOT_DIR, 'shared', 'data', 'weapons.ts'),
      path.join(ROOT_DIR, 'shared', 'data', 'chapters.ts'),
      path.join(ROOT_DIR, 'shared', 'data', 'maps.ts'),
      path.join(ROOT_DIR, 'shared', 'schemas', 'saveSchema.ts'),
      path.join(ROOT_DIR, 'shared', 'schemas', 'actionSchema.ts'),
      path.join(ROOT_DIR, 'shared', 'i18n', 'index.ts'),
      path.join(ROOT_DIR, 'shared', 'engine', 'simulation.ts'),
      path.join(ROOT_DIR, 'worker', 'src', 'auth.ts'),
      path.join(ROOT_DIR, 'worker', 'src', 'do', 'MatchmakerDO.ts'),
      path.join(ROOT_DIR, 'worker', 'src', 'do', 'MatchRoomDO.ts'),
      path.join(ROOT_DIR, 'worker', 'src', 'index.ts'),
    ],
    outdir: tmpOutDir,
    outbase: ROOT_DIR,
    bundle: true,
    splitting: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    outExtension: { '.js': '.mjs' },
    plugins: [cloudflareWorkersMockPlugin],
  });

  const loadMod = (relPath) =>
    import(pathToFileURL(path.join(tmpOutDir, relPath)).href);

  [
    protocol,
    weaponsData,
    chaptersData,
    mapsData,
    saveSchemaMod,
    actionSchemaMod,
    i18nMod,
    sim,
    auth,
    matchmakerMod,
    matchRoomMod,
    workerMod,
    valibotMod,
  ] = await Promise.all([
    loadMod('shared/protocol.mjs'),
    loadMod('shared/data/weapons.mjs'),
    loadMod('shared/data/chapters.mjs'),
    loadMod('shared/data/maps.mjs'),
    loadMod('shared/schemas/saveSchema.mjs'),
    loadMod('shared/schemas/actionSchema.mjs'),
    loadMod('shared/i18n/index.mjs'),
    loadMod('shared/engine/simulation.mjs'),
    loadMod('worker/src/auth.mjs'),
    loadMod('worker/src/do/MatchmakerDO.mjs'),
    loadMod('worker/src/do/MatchRoomDO.mjs'),
    loadMod('worker/src/index.mjs'),
    import('valibot'),
  ]);
});

after(async () => {
  if (tmpOutDir) {
    await fs.rm(tmpOutDir, { recursive: true, force: true });
  }
});

describe('1. Shared Catalog & Protocol Integrity', () => {
  it('defines all 24 WEAPONS matching ALL_WEAPON_IDS with 3 starForms each', () => {
    assert.equal(protocol.ALL_WEAPON_IDS.length, 24);
    assert.equal(weaponsData.WEAPONS.length, 24);

    const weaponIds = new Set(weaponsData.WEAPONS.map((w) => w.id));
    assert.equal(weaponIds.size, 24, 'Weapon IDs must be unique');
    for (const id of protocol.ALL_WEAPON_IDS) {
      assert.ok(weaponIds.has(id), `Missing weapon definition for ${id}`);
    }

    for (const w of weaponsData.WEAPONS) {
      assert.equal(w.starForms.length, 3, `${w.id} must have 3 star forms`);
      assert.deepEqual(
        w.starForms.map((f) => f.star),
        [1, 2, 3],
        `${w.id} starForms must cover 1, 2, 3`,
      );
      assert.ok(w.baseAtk > 0, `${w.id} baseAtk must be > 0`);
      assert.ok(w.attackSpeed > 0, `${w.id} attackSpeed must be > 0`);
      assert.ok(w.rangePx > 0, `${w.id} rangePx must be > 0`);
      assert.ok(w.passives.lv5 && w.passives.lv10 && w.passives.lv15);
    }
  });

  it('defines 10 4-star FUSIONS with valid distinct ingredients and commutative lookup', () => {
    assert.equal(weaponsData.FUSIONS.length, 10);
    const fusionIds = new Set(weaponsData.FUSIONS.map((f) => f.id));
    assert.equal(fusionIds.size, 10);

    for (const f of weaponsData.FUSIONS) {
      assert.equal(f.requiredStars, 3);
      assert.notEqual(f.ingredientA, f.ingredientB);
      assert.ok(weaponsData.WEAPON_MAP[f.ingredientA], `Invalid ingredientA: ${f.ingredientA}`);
      assert.ok(weaponsData.WEAPON_MAP[f.ingredientB], `Invalid ingredientB: ${f.ingredientB}`);
      assert.equal(weaponsData.findFusionRecipe(f.ingredientA, f.ingredientB)?.id, f.id);
      assert.equal(weaponsData.findFusionRecipe(f.ingredientB, f.ingredientA)?.id, f.id);
    }

    assert.equal(weaponsData.findFusionRecipe('duck', 'fan')?.id, 'storm_duck');
    assert.equal(weaponsData.findFusionRecipe('duck', 'duck'), undefined);
  });

  it('defines 5 elemental REACTIONS with commutative lookup', () => {
    assert.equal(weaponsData.REACTIONS.length, 5);
    const ids = new Set(weaponsData.REACTIONS.map((r) => r.id));
    assert.deepEqual(
      ids,
      new Set([
        'BOIL_EXPLOSION',
        'THERMAL_CRACK',
        'SPICY_BOMB',
        'SONIC_SPLASH',
        'AROMA_SHOCK',
      ]),
    );

    assert.equal(weaponsData.findReaction('WET', 'SOUND')?.id, 'SONIC_SPLASH');
    assert.equal(weaponsData.findReaction('SOUND', 'WET')?.id, 'SONIC_SPLASH');
    assert.equal(weaponsData.findReaction('HEAT', 'COLD')?.id, 'BOIL_EXPLOSION');
    assert.equal(weaponsData.findReaction('HEAT', 'HEAT'), undefined);
  });

  it('defines 8 CHAPTERS covering all 6 MapTypes and >= 25 VOTE_CARDS', () => {
    assert.equal(chaptersData.CHAPTERS.length, 8);
    assert.deepEqual(
      chaptersData.CHAPTERS.map((c) => c.id),
      [1, 2, 3, 4, 5, 6, 7, 8],
    );

    const mapTypes = new Set(chaptersData.CHAPTERS.map((c) => c.mapType));
    const expectedMapTypes = [
      'S_CURVE',
      'ZIGZAG',
      'TRIPLE_FORK',
      'SPIRAL',
      'DUAL_GATE',
      'SHIFTING_CONVEYOR',
    ];
    for (const mt of expectedMapTypes) {
      assert.ok(mapTypes.has(mt), `Missing MapType ${mt} across CHAPTERS`);
    }

    for (const ch of chaptersData.CHAPTERS) {
      assert.ok(ch.waypoints.length >= 4, `Chapter ${ch.id} needs >= 4 waypoints`);
    }

    assert.ok(
      chaptersData.VOTE_CARDS.length >= 25,
      `Expected >= 25 VOTE_CARDS, got ${chaptersData.VOTE_CARDS.length}`,
    );
    const cardIds = new Set(chaptersData.VOTE_CARDS.map((c) => c.id));
    assert.equal(cardIds.size, chaptersData.VOTE_CARDS.length, 'Vote card IDs must be unique');
  });
});

describe('2. Flat Linear Damage Formula & Board Simulation', () => {
  it('calculateTowerDamage scales linearly and caps meta+mastery+gear around 2.99x-3.0x', () => {
    const lv1 = sim.calculateTowerDamage({
      baseAtk: 100,
      stars: 1,
      metaLevel: 1,
      masteryLevel: 0,
      gearBonusPct: 0,
      inMatchBuffMult: 1,
    });
    const lv8 = sim.calculateTowerDamage({
      baseAtk: 100,
      stars: 1,
      metaLevel: 8,
      masteryLevel: 0,
      gearBonusPct: 0,
      inMatchBuffMult: 1,
    });
    const lv15 = sim.calculateTowerDamage({
      baseAtk: 100,
      stars: 1,
      metaLevel: 15,
      masteryLevel: 0,
      gearBonusPct: 0,
      inMatchBuffMult: 1,
    });

    assert.equal(lv1, 100);
    assert.equal(lv8, 142);
    assert.equal(lv15, 184);
    assert.equal(lv15 - lv8, lv8 - lv1, 'Meta level scaling must be strictly linear');

    const maxMeta = sim.calculateTowerDamage({
      baseAtk: 100,
      stars: 1,
      metaLevel: 15,
      masteryLevel: 100,
      gearBonusPct: 80,
      inMatchBuffMult: 1,
    });
    assert.ok(
      maxMeta >= 298 && maxMeta <= 300,
      `Expected Lv15+mastery+gear multiplier ~2.99x, got ${maxMeta / 100}x`,
    );

    const clampedOver = sim.calculateTowerDamage({
      baseAtk: 100,
      stars: 1,
      metaLevel: 99,
      masteryLevel: 999,
      gearBonusPct: 999,
      inMatchBuffMult: 1,
    });
    assert.equal(clampedOver, maxMeta);

    const twoStar = sim.calculateTowerDamage({
      baseAtk: 100,
      stars: 2,
      metaLevel: 1,
      masteryLevel: 0,
      gearBonusPct: 0,
      inMatchBuffMult: 1,
    });
    const fourStar = sim.calculateTowerDamage({
      baseAtk: 100,
      stars: 4,
      metaLevel: 1,
      masteryLevel: 0,
      gearBonusPct: 0,
      inMatchBuffMult: 1,
    });
    assert.equal(twoStar, 230);
    assert.equal(fourStar, 1400);
  });

  it('createInitialMatchState initializes 15 slots (9 null + 6 CLUTTER 50..120g) and 2 empty reinforcements', () => {
    const state = sim.createInitialMatchState({ matchSeed: 4242, chapterId: 1, mode: 'COOP' });
    assert.equal(state.board.length, 15);
    assert.ok(state.board.slice(0, 9).every((c) => c === null));

    const clutterCells = state.board.slice(9);
    assert.equal(clutterCells.length, 6);
    assert.ok(clutterCells.every((c) => c?.kind === 'CLUTTER'));
    assert.deepEqual(
      clutterCells.map((c) => c.cleanCostGold),
      [50, 60, 75, 90, 105, 120],
    );

    assert.equal(state.reinforcements.length, 2);
    assert.equal(state.reinforcements[0].slotIndex, 0);
    assert.equal(state.reinforcements[0].tower, null);
    assert.equal(state.reinforcements[1].slotIndex, 1);
    assert.equal(state.reinforcements[1].tower, null);
  });

  it('CLEAN_CLUTTER, SUMMON, MERGE (1*->2*->3*), and 4* fusion (duck+fan->storm_duck) including from reinforcements with +8% perm +20% temp buff', () => {
    const save = protocol.createDefaultSaveData(1_000_000);
    let state = sim.createInitialMatchState({ matchSeed: 777, chapterId: 1, mode: 'COOP' });
    state.gold = 500;

    // 1. CLEAN_CLUTTER
    const cleanFail = sim.applyMatchAction(
      { ...state, gold: 40 },
      { type: 'CLEAN_CLUTTER', index: 9 },
      save,
      1000,
    );
    assert.equal(cleanFail.ok, false);

    const cleanOk = sim.applyMatchAction(state, { type: 'CLEAN_CLUTTER', index: 9 }, save, 1000);
    assert.equal(cleanOk.ok, true);
    state = cleanOk.state;
    assert.equal(state.board[9], null);
    assert.equal(state.gold, 450);

    // 2. SUMMON two 1* ducks
    const s1 = sim.applyMatchAction(state, { type: 'SUMMON', preferredWeaponId: 'duck' }, save, 1100);
    assert.equal(s1.ok, true);
    state = s1.state;
    assert.equal(state.board[0]?.towerId, 'duck');
    assert.equal(state.board[0]?.stars, 1);
    assert.equal(state.summonCost, 40);

    const s2 = sim.applyMatchAction(state, { type: 'SUMMON', preferredWeaponId: 'duck' }, save, 1200);
    assert.equal(s2.ok, true);
    state = s2.state;
    assert.equal(state.board[1]?.towerId, 'duck');
    assert.equal(state.board[1]?.stars, 1);
    assert.equal(state.summonCost, 50);

    // 3. MERGE 1* + 1* -> 2*
    const m12 = sim.applyMatchAction(state, { type: 'MERGE', fromIndex: 0, toIndex: 1 }, save, 1300);
    assert.equal(m12.ok, true);
    state = m12.state;
    assert.equal(state.board[0], null);
    assert.equal(state.board[1]?.towerId, 'duck');
    assert.equal(state.board[1]?.stars, 2);

    // Summon two more 1* ducks and merge -> another 2*, then 2* + 2* -> 3*
    state = sim.applyMatchAction(state, { type: 'SUMMON', preferredWeaponId: 'duck' }, save, 1400).state;
    state = sim.applyMatchAction(state, { type: 'SUMMON', preferredWeaponId: 'duck' }, save, 1500).state;
    state = sim.applyMatchAction(state, { type: 'MERGE', fromIndex: 0, toIndex: 2 }, save, 1600).state;
    assert.equal(state.board[2]?.stars, 2);

    const m23 = sim.applyMatchAction(state, { type: 'MERGE', fromIndex: 2, toIndex: 1 }, save, 1700);
    assert.equal(m23.ok, true);
    state = m23.state;
    assert.equal(state.board[2], null);
    assert.equal(state.board[1]?.towerId, 'duck');
    assert.equal(state.board[1]?.stars, 3);

    // 4a. All 10 4-star fusion recipes succeed via MERGE
    for (const recipe of weaponsData.FUSIONS) {
      const fState = sim.createInitialMatchState({ matchSeed: 123, chapterId: 1, mode: 'COOP' });
      fState.board[0] = {
        kind: 'TOWER',
        towerId: recipe.ingredientA,
        stars: 3,
        level: 2,
        targetPriority: 'FIRST',
      };
      fState.board[1] = {
        kind: 'TOWER',
        towerId: recipe.ingredientB,
        stars: 3,
        level: 3,
        targetPriority: 'FIRST',
      };
      const merged = sim.applyMatchAction(fState, { type: 'MERGE', fromIndex: 0, toIndex: 1 }, save, 2000);
      assert.equal(merged.ok, true, `Failed 4* fusion for ${recipe.id}`);
      assert.equal(merged.fusionCreated?.id, recipe.id);
      assert.equal(merged.state.board[1]?.towerId, recipe.id);
      assert.equal(merged.state.board[1]?.stars, 4);
      assert.equal(merged.state.board[0], null);
    }

    // 4b. Merge from reinforcements slot -> 4* storm_duck preserving +8% perm & +20% temp (20s)
    const recvRes = sim.applyMatchAction(
      state,
      {
        type: 'RECEIVE_REINFORCEMENT',
        slotIndex: 0,
        senderName: 'Gối Ôm',
        tower: {
          kind: 'TOWER',
          towerId: 'fan',
          stars: 3,
          level: 4,
          targetPriority: 'FIRST',
        },
      },
      save,
      5_000,
    );
    assert.equal(recvRes.ok, true);
    assert.equal(recvRes.state.reinforcements[0].tower?.gifted, true);
    assert.equal(recvRes.state.reinforcements[0].tower?.giftedPermBuff, true);
    assert.equal(recvRes.state.reinforcements[0].tower?.giftedBuffUntilMs, 25_000);

    const fuseFromReinf = sim.applyMatchAction(
      recvRes.state,
      { type: 'MERGE', fromIndex: -1, toIndex: 1, fromReinforcementSlot: 0 },
      save,
      6_000,
    );
    assert.equal(fuseFromReinf.ok, true);
    assert.equal(fuseFromReinf.fusionCreated?.id, 'storm_duck');
    const stormCell = fuseFromReinf.state.board[1];
    assert.equal(stormCell?.towerId, 'storm_duck');
    assert.equal(stormCell?.stars, 4);
    assert.equal(stormCell?.level, 4);
    assert.equal(stormCell?.gifted, true);
    assert.equal(stormCell?.giftedPermBuff, true);
    assert.equal(stormCell?.giftedBuffUntilMs, 26_000);
    assert.equal(fuseFromReinf.state.reinforcements[0].tower, null);

    // Verify +8% perm & +20% temp buff actually boost combat damage inside stepSimulation
    const makeCombatProbe = (cell, nowMs) => {
      const probe = sim.createInitialMatchState({ matchSeed: 99, chapterId: 1, mode: 'COOP' });
      probe.board[7] = cell;
      probe.elapsedMs = 1000;
      probe.enemies = [
        {
          id: 'dummy',
          defId: 'carton',
          name: 'Dummy',
          svgPath: '/assets/enemies/enemy_carton.svg',
          hp: 100_000,
          maxHp: 100_000,
          speed: 0,
          armor: 0,
          isBoss: false,
          pathProgress: 0.5,
          x: 180,
          y: 310,
          statuses: {},
          stunUntilMs: nowMs + 10_000,
        },
      ];
      return sim.stepSimulation(probe, 1000, save, nowMs);
    };

    const plainDamage = makeCombatProbe(
      { kind: 'TOWER', towerId: 'storm_duck', stars: 4, level: 4, targetPriority: 'FIRST' },
      6_500,
    ).state.totalDamageDealt;
    const giftedActiveDamage = makeCombatProbe(stormCell, 6_500).state.totalDamageDealt;
    const giftedExpiredTempDamage = makeCombatProbe(stormCell, 30_000).state.totalDamageDealt;

    assert.ok(plainDamage > 0);
    const activeRatio = giftedActiveDamage / plainDamage;
    const permRatio = giftedExpiredTempDamage / plainDamage;
    assert.ok(
      Math.abs(activeRatio - 1.08 * 1.2) < 0.01,
      `Expected ~1.296x damage with +8% perm & +20% temp, got ${activeRatio}`,
    );
    assert.ok(
      Math.abs(permRatio - 1.08) < 0.01,
      `Expected ~1.08x damage after 20s temp buff expires, got ${permRatio}`,
    );

    // 4c. Un-deployed reinforcement tower in staging bench does NOT fire until deployed onto empty slot
    const emptyProbe = sim.createInitialMatchState({ matchSeed: 77, chapterId: 1, mode: 'COOP' });
    emptyProbe.elapsedMs = 1000;
    emptyProbe.enemies = [
      {
        id: 'bench_dummy',
        defId: 'carton',
        name: 'BenchDummy',
        svgPath: '/assets/enemies/enemy_carton.svg',
        hp: 10_000,
        maxHp: 10_000,
        speed: 0,
        armor: 0,
        isBoss: false,
        pathProgress: 0.5,
        x: 248,
        y: 230,
        statuses: {},
        stunUntilMs: 20_000,
      },
    ];
    const reinfRec = sim.applyMatchAction(
      emptyProbe,
      {
        type: 'RECEIVE_REINFORCEMENT',
        slotIndex: 0,
        senderName: 'Gối Ôm',
        tower: { kind: 'TOWER', towerId: 'cooker', stars: 3, level: 3, targetPriority: 'FIRST' },
      },
      save,
      1_000,
    ).state;
    const waitFire = sim.stepSimulation(reinfRec, 2500, save, 3_500);
    assert.equal(
      waitFire.state.totalDamageDealt,
      0,
      'Un-deployed reinforcement tower in staging bench must NOT fire',
    );
    assert.equal(waitFire.shotEvents.length, 0);

    const deployToEmpty = sim.applyMatchAction(
      reinfRec,
      { type: 'MERGE', fromIndex: -1, toIndex: 2, fromReinforcementSlot: 0 },
      save,
      4_000,
    );
    assert.equal(deployToEmpty.ok, true);
    assert.equal(deployToEmpty.state.board[2]?.towerId, 'cooker');
    assert.equal(deployToEmpty.state.board[2]?.stars, 3);
    assert.equal(deployToEmpty.state.board[2]?.gifted, true);
    assert.equal(deployToEmpty.state.board[2]?.giftedPermBuff, true);
    assert.equal(deployToEmpty.state.board[2]?.giftedBuffUntilMs, 24_000);
    assert.equal(deployToEmpty.state.reinforcements[0].tower, null);

    const deployedFire = sim.stepSimulation(deployToEmpty.state, 2500, save, 6_500);
    assert.ok(
      deployedFire.state.totalDamageDealt > 0 && deployedFire.shotEvents.length > 0,
      'Deployed reinforcement tower on empty slot must fire immediately',
    );
  });

  it('enforces MOVE 10,000ms cooldown and allows 15g bypass override', () => {
    const save = protocol.createDefaultSaveData(1_000_000);
    let state = sim.createInitialMatchState({ matchSeed: 55, chapterId: 1, mode: 'COOP' });
    state = sim.applyMatchAction(state, { type: 'SUMMON', preferredWeaponId: 'duck' }, save, 1000).state;

    const clutterMove = sim.applyMatchAction(state, { type: 'MOVE', fromIndex: 0, toIndex: 9 }, save, 1000);
    assert.equal(clutterMove.ok, false);

    const move1 = sim.applyMatchAction(state, { type: 'MOVE', fromIndex: 0, toIndex: 3 }, save, 2_000);
    assert.equal(move1.ok, true);
    state = move1.state;
    assert.equal(state.moveCooldownUntilMs, 12_000);
    assert.equal(state.board[3]?.towerId, 'duck');
    assert.equal(state.board[0], null);

    const blocked = sim.applyMatchAction(state, { type: 'MOVE', fromIndex: 3, toIndex: 4 }, save, 5_000);
    assert.equal(blocked.ok, false);

    const lowGold = sim.applyMatchAction(
      { ...state, gold: 14 },
      { type: 'MOVE', fromIndex: 3, toIndex: 4, payGoldOverride: true },
      save,
      5_000,
    );
    assert.equal(lowGold.ok, false);

    const goldBefore = state.gold;
    const paidMove = sim.applyMatchAction(
      state,
      { type: 'MOVE', fromIndex: 3, toIndex: 4, payGoldOverride: true },
      save,
      5_000,
    );
    assert.equal(paidMove.ok, true);
    state = paidMove.state;
    assert.equal(state.gold, goldBefore - 15);
    assert.equal(state.board[4]?.towerId, 'duck');

    const afterCd = sim.applyMatchAction(state, { type: 'MOVE', fromIndex: 4, toIndex: 5 }, save, 12_000);
    assert.equal(afterCd.ok, true);
    assert.equal(afterCd.state.gold, goldBefore - 15);
  });

  it('enforces SEND_TOWER 25,000ms cooldown', () => {
    const save = protocol.createDefaultSaveData(1_000_000);
    let state = sim.createInitialMatchState({ matchSeed: 66, chapterId: 1, mode: 'COOP' });
    state = sim.applyMatchAction(state, { type: 'SUMMON', preferredWeaponId: 'duck' }, save, 500).state;
    state = sim.applyMatchAction(state, { type: 'SUMMON', preferredWeaponId: 'fan' }, save, 600).state;

    const send1 = sim.applyMatchAction(state, { type: 'SEND_TOWER', fromIndex: 0 }, save, 1_000);
    assert.equal(send1.ok, true);
    state = send1.state;
    assert.equal(state.board[0], null);
    assert.equal(state.reinforcementCooldownUntilMs, 26_000);

    const sendBlocked = sim.applyMatchAction(state, { type: 'SEND_TOWER', fromIndex: 1 }, save, 25_999);
    assert.equal(sendBlocked.ok, false);

    const sendAfterCd = sim.applyMatchAction(state, { type: 'SEND_TOWER', fromIndex: 1 }, save, 26_000);
    assert.equal(sendAfterCd.ok, true);
    assert.equal(sendAfterCd.state.board[1], null);
    assert.equal(sendAfterCd.state.reinforcementCooldownUntilMs, 51_000);
  });

  it('triggers all 5 elemental reactions inside stepSimulation', () => {
    const save = protocol.createDefaultSaveData(1_000_000);
    const cases = [
      { initial: 'WET', towerId: 'duck', expected: 'SONIC_SPLASH' },     // WET + SOUND
      { initial: 'WET', towerId: 'ac', expected: 'THERMAL_CRACK' },      // WET + COLD
      { initial: 'COLD', towerId: 'cooker', expected: 'BOIL_EXPLOSION' },// COLD + HEAT
      { initial: 'SPICE', towerId: 'cooker', expected: 'SPICY_BOMB' },   // SPICE + HEAT
      { initial: 'SPICE', towerId: 'duck', expected: 'AROMA_SHOCK' },    // SPICE + SOUND
    ];

    for (const tc of cases) {
      const state = sim.createInitialMatchState({ matchSeed: 101, chapterId: 1, mode: 'COOP' });
      state.elapsedMs = 1000;
      state.board[7] = {
        kind: 'TOWER',
        towerId: tc.towerId,
        stars: 1,
        level: 1,
        targetPriority: 'FIRST',
      };
      state.enemies = [
        {
          id: 'target',
          defId: 'carton',
          name: 'Carton',
          svgPath: '/assets/enemies/enemy_carton.svg',
          hp: 5000,
          maxHp: 5000,
          speed: 0,
          armor: 20,
          isBoss: false,
          pathProgress: 0.5,
          x: 180,
          y: 310,
          statuses: { [tc.initial]: 20_000 },
          stunUntilMs: 20_000,
        },
      ];
      const stepped = sim.stepSimulation(state, 3000, save, 4000);
      assert.ok(
        stepped.reactions.some((r) => r.id === tc.expected),
        `Expected ${tc.expected} reaction for ${tc.initial} + ${tc.towerId}`,
      );
    }
  });

  it('SELL_TOWER refunds 55% of summonCost * stars (min 15g) and CALL_WAVE_EARLY gives +15g & spawns next wave', () => {
    const save = protocol.createDefaultSaveData(1_000_000);
    const state = sim.createInitialMatchState({ matchSeed: 404, chapterId: 1, mode: 'CAMPAIGN' });
    state.summonCost = 60;
    state.gold = 100;
    state.wave = 1;
    state.enemies = [];
    state.board[1] = {
      kind: 'TOWER',
      towerId: 'duck',
      stars: 2,
      level: 1,
      targetPriority: 'FIRST',
    };

    const badSell = sim.applyMatchAction(state, { type: 'SELL_TOWER', index: 0 }, save, 2000);
    assert.equal(badSell.ok, false, 'Selling empty slot should fail');

    const clutterIdx = state.board.findIndex((c) => c?.kind === 'CLUTTER');
    const clutterSell = sim.applyMatchAction(state, { type: 'SELL_TOWER', index: clutterIdx }, save, 2000);
    assert.equal(clutterSell.ok, false, 'Selling clutter slot should fail');

    const sellRes = sim.applyMatchAction(state, { type: 'SELL_TOWER', index: 1 }, save, 2000);
    assert.equal(sellRes.ok, true);
    assert.equal(sellRes.state.board[1], null);
    assert.equal(sellRes.state.gold, 100 + Math.max(15, Math.round(60 * 0.55 * 2)));

    // Minimum floor refund 15g when summonCost is tiny
    sellRes.state.summonCost = 20;
    sellRes.state.board[2] = {
      kind: 'TOWER',
      towerId: 'fan',
      stars: 1,
      level: 1,
      targetPriority: 'FIRST',
    };
    const minSell = sim.applyMatchAction(sellRes.state, { type: 'SELL_TOWER', index: 2 }, save, 2500);
    assert.equal(minSell.ok, true);
    assert.equal(minSell.state.gold, sellRes.state.gold + 15);

    const earlyRes = sim.applyMatchAction(minSell.state, { type: 'CALL_WAVE_EARLY' }, save, 3000);
    assert.equal(earlyRes.ok, true);
    assert.equal(earlyRes.state.wave, 2);
    assert.equal(earlyRes.state.gold, minSell.state.gold + 15);
    assert.ok(earlyRes.state.enemies.length > 0, 'CALL_WAVE_EARLY must spawn wave enemies immediately');
  });

  it('enforces isFlying anti-air rules (melee <3* skips flying_roach while air-capable towers hit)', () => {
    const save = protocol.createDefaultSaveData(1_000_000);
    const makeFlyingEnemy = () => ({
      id: 'fly1',
      defId: 'flying_roach',
      name: 'Gián Cánh',
      svgPath: '/assets/enemies/enemy_roach.svg',
      hp: 2000,
      maxHp: 2000,
      speed: 0,
      armor: 0,
      isBoss: false,
      isFlying: true,
      pathProgress: 0.5,
      x: 180,
      y: 310,
      statuses: {},
      stunUntilMs: 0,
    });

    // Pure melee 1* duster skips flying enemies
    const meleeState = sim.createInitialMatchState({ matchSeed: 505, chapterId: 3, mode: 'CAMPAIGN' });
    meleeState.elapsedMs = 1000;
    meleeState.board[7] = {
      kind: 'TOWER',
      towerId: 'duster',
      stars: 1,
      level: 1,
      targetPriority: 'FIRST',
    };
    meleeState.enemies = [makeFlyingEnemy()];

    const meleeStep = sim.stepSimulation(meleeState, 2000, save, 3000);
    assert.equal(meleeStep.state.enemies[0].hp, 2000, '<3* duster melee must NOT hit isFlying enemy');
    assert.equal(meleeStep.shotEvents.length, 0);

    // 3* duster unlocks ranged shockwave & hits flying enemies, as does 1* duck/spray
    for (const unit of [
      { towerId: 'duster', stars: 3 },
      { towerId: 'duck', stars: 1 },
      { towerId: 'spray', stars: 1 },
    ]) {
      const airState = sim.createInitialMatchState({ matchSeed: 506, chapterId: 3, mode: 'CAMPAIGN' });
      airState.elapsedMs = 1000;
      airState.board[7] = {
        kind: 'TOWER',
        towerId: unit.towerId,
        stars: unit.stars,
        level: 1,
        targetPriority: 'FIRST',
      };
      airState.enemies = [makeFlyingEnemy()];

      const airStep = sim.stepSimulation(airState, 2000, save, 3000);
      assert.ok(
        airStep.state.enemies[0].hp < 2000 && airStep.shotEvents.length > 0,
        `${unit.stars}* ${unit.towerId} must hit isFlying enemy`,
      );
    }
  });

  it('applies Lv.5/Lv.10 passive scaling on duck and skinCount * 3% collection bonus', () => {
    const baseDmg = sim.calculateTowerDamage({
      baseAtk: 100,
      stars: 1,
      metaLevel: 5,
      masteryLevel: 0,
      gearBonusPct: 0,
      inMatchBuffMult: 1,
      skinCount: 0,
    });
    const skinnedDmg = sim.calculateTowerDamage({
      baseAtk: 100,
      stars: 1,
      metaLevel: 5,
      masteryLevel: 0,
      gearBonusPct: 0,
      inMatchBuffMult: 1,
      skinCount: 4,
    });
    assert.equal(Math.round((skinnedDmg / baseDmg) * 100), 112, '4 skins should grant exact +12% damage');

    // Compare duck Lv.1 vs Lv.5 stun duration (550ms vs 750ms) and Lv.10 3* multi-target (>= 4 enemies)
    const runDuckShot = (level, stars, enemyCount) => {
      const save = protocol.createDefaultSaveData(1_000_000);
      save.weapons.duck.level = level;
      const st = sim.createInitialMatchState({ matchSeed: 606, chapterId: 1, mode: 'CAMPAIGN' });
      st.elapsedMs = 1000;
      st.board[7] = {
        kind: 'TOWER',
        towerId: 'duck',
        stars,
        level,
        targetPriority: 'FIRST',
      };
      st.enemies = Array.from({ length: enemyCount }, (_, i) => ({
        id: `e${i}`,
        defId: 'roach',
        name: 'Gián',
        svgPath: '/assets/enemies/enemy_roach.svg',
        hp: 5000,
        maxHp: 5000,
        speed: 0,
        armor: 0,
        isBoss: false,
        pathProgress: 0.5 - i * 0.01,
        x: 180,
        y: 310,
        statuses: {},
        stunUntilMs: 0,
      }));
      return sim.stepSimulation(st, 2000, save, 3000);
    };

    const lv1Res = runDuckShot(1, 1, 1);
    const lv5Res = runDuckShot(5, 1, 1);
    assert.equal(lv1Res.state.enemies[0].stunUntilMs, 3000 + 550);
    assert.equal(lv5Res.state.enemies[0].stunUntilMs, 3000 + 750);

    const lv10Star3Res = runDuckShot(10, 3, 5);
    const hitCount = lv10Star3Res.state.enemies.filter((e) => e.hp < 5000).length;
    assert.ok(hitCount >= 4, `Expected Lv.10 3* duck to hit >= 4 targets, hit ${hitCount}`);
  });

  it('triggers Ch.1 Boss skill every 6_000ms when unstunned and blocks it while stunned', () => {
    const save = protocol.createDefaultSaveData(1_000_000);
    const makeBoss = (stunUntilMs, bossSkillCooldownMs) => ({
      id: 'boss_1',
      defId: 'boss_cat',
      name: 'Mèo Mướp',
      svgPath: '/assets/enemies/boss_cat.svg',
      hp: 8000,
      maxHp: 8000,
      speed: 0,
      armor: 0,
      isBoss: true,
      pathProgress: 0.4,
      x: 160,
      y: 310,
      statuses: {},
      stunUntilMs,
      bossSkillCooldownMs,
    });

    // Stunned boss does not spawn minions even with expired skill cooldown
    const stunnedState = sim.createInitialMatchState({ matchSeed: 707, chapterId: 1, mode: 'CAMPAIGN' });
    stunnedState.enemies = [makeBoss(5000, 100)];
    const stunnedStep = sim.stepSimulation(stunnedState, 1000, save, 2000);
    assert.equal(
      stunnedStep.state.enemies.some((e) => e.isMiniSpawn),
      false,
      'Stunned boss must not trigger summon skill',
    );

    // Unstunned Ch.1 boss triggers after 6000ms and spawns Mèo Con Ăn Vạ
    let activeState = sim.createInitialMatchState({ matchSeed: 708, chapterId: 1, mode: 'CAMPAIGN' });
    activeState.enemies = [makeBoss(0, 6000)];
    let now = 1000;
    for (let tick = 0; tick < 6; tick += 1) {
      now += 1000;
      activeState = sim.stepSimulation(activeState, 1000, save, now).state;
    }
    assert.ok(
      activeState.enemies.some((e) => e.isMiniSpawn && e.name === 'Mèo Con Ăn Vạ'),
      'Expected Ch.1 Boss Mèo Mướp to spawn Mèo Con Ăn Vạ after 6000ms unstunned',
    );
  });

  it('DEFAULT_INITIAL_WEAPONS starter deck triggers SPICY_BOMB and SONIC_SPLASH reactions without pre-seeded statuses', () => {
    assert.deepEqual(
      [...protocol.DEFAULT_INITIAL_WEAPONS],
      ['duck', 'sandal', 'fan', 'cooker', 'boba', 'soap'],
    );
    const save = protocol.createDefaultSaveData(1_000_000);

    const runStarterPair = (towerA, towerB) => {
      let state = sim.createInitialMatchState({ matchSeed: 808, chapterId: 1, mode: 'CAMPAIGN' });
      state.elapsedMs = 1000;
      state.board[6] = {
        kind: 'TOWER',
        towerId: towerA,
        stars: 1,
        level: 1,
        targetPriority: 'FIRST',
      };
      state.board[7] = {
        kind: 'TOWER',
        towerId: towerB,
        stars: 1,
        level: 1,
        targetPriority: 'FIRST',
      };
      state.enemies = [
        {
          id: 'target',
          defId: 'carton',
          name: 'Thùng Carton',
          svgPath: '/assets/enemies/enemy_carton.svg',
          hp: 20_000,
          maxHp: 20_000,
          speed: 0,
          armor: 0,
          isBoss: false,
          pathProgress: 0.5,
          x: 155,
          y: 315,
          statuses: {},
          stunUntilMs: 0,
        },
      ];
      const triggered = [];
      let now = 1000;
      for (let i = 0; i < 6; i += 1) {
        now += 1000;
        const step = sim.stepSimulation(state, 1000, save, now);
        state = step.state;
        triggered.push(...step.reactions.map((r) => r.id));
      }
      return triggered;
    };

    const spicyTriggered = runStarterPair('cooker', 'boba');
    assert.ok(
      spicyTriggered.includes('SPICY_BOMB'),
      `Expected cooker + boba starter pair to trigger SPICY_BOMB, got ${JSON.stringify(spicyTriggered)}`,
    );

    const sonicTriggered = runStarterPair('soap', 'duck');
    assert.ok(
      sonicTriggered.includes('SONIC_SPLASH'),
      `Expected soap + duck starter pair to trigger SONIC_SPLASH, got ${JSON.stringify(sonicTriggered)}`,
    );
  });
});

describe('3. Gear Pity 5/5 & Tower Daily Cap Economy', () => {
  it('upgradeGearWithPity increments pityCounter on 5 failures and forces guaranteed upgrade on 6th attempt', () => {
    let gear = {
      id: 'g_test',
      name: 'Tay Cầm Bạc',
      slot: 'HANDLE',
      rarity: 'EPIC',
      level: 1,
      pityCounter: 0,
      atkBonusPct: 10,
      speedBonusPct: 4,
    };
    let dust = 500;
    const alwaysFailRng = () => 0.9999;

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const res = sim.upgradeGearWithPity(gear, dust, alwaysFailRng);
      assert.equal(res.upgraded, false, `Attempt ${attempt} should fail with alwaysFailRng`);
      assert.equal(res.pityTriggered, false);
      assert.equal(res.item.level, 1);
      assert.equal(res.item.pityCounter, attempt);
      gear = res.item;
      dust = res.remainingDust;
    }

    assert.equal(gear.pityCounter, 5);

    const sixth = sim.upgradeGearWithPity(gear, dust, alwaysFailRng);
    assert.equal(sixth.upgraded, true, '6th attempt at pityCounter === 5 must guarantee upgrade');
    assert.equal(sixth.pityTriggered, true);
    assert.equal(sixth.item.level, 2);
    assert.equal(sixth.item.pityCounter, 0, 'pityCounter must reset to 0 after guaranteed upgrade');
    assert.ok(sixth.item.atkBonusPct > gear.atkBonusPct);
  });

  it('computeTowerDailyRewards returns 100% before cap, 25% on repeat past cap, and 100% on new floors', () => {
    const beforeCap = sim.computeTowerDailyRewards({
      floor: 10,
      isNewFloor: false,
      earnedCoinsToday: 5_000,
      earnedDustToday: 100,
    });
    assert.equal(beforeCap.ratePct, 100);
    assert.equal(beforeCap.coins, 300);
    assert.equal(beforeCap.dust, 16);

    const pastCoinCap = sim.computeTowerDailyRewards({
      floor: 10,
      isNewFloor: false,
      earnedCoinsToday: 20_000,
      earnedDustToday: 100,
    });
    assert.equal(pastCoinCap.ratePct, 25);
    assert.equal(pastCoinCap.coins, Math.round(beforeCap.coins * 0.25));
    assert.equal(pastCoinCap.dust, beforeCap.dust);

    const pastBothCaps = sim.computeTowerDailyRewards({
      floor: 10,
      isNewFloor: false,
      earnedCoinsToday: 25_000,
      earnedDustToday: 600,
    });
    assert.equal(pastBothCaps.ratePct, 25);
    assert.equal(pastBothCaps.coins, Math.round(beforeCap.coins * 0.25));
    assert.equal(pastBothCaps.dust, Math.max(1, Math.round(beforeCap.dust * 0.25)));

    const newFloorPastCap = sim.computeTowerDailyRewards({
      floor: 11,
      isNewFloor: true,
      earnedCoinsToday: 25_000,
      earnedDustToday: 900,
    });
    assert.equal(newFloorPastCap.ratePct, 100);
    assert.equal(newFloorPastCap.coins, 120 + 11 * 18);
    assert.equal(newFloorPastCap.dust, 8 + Math.floor(11 * 0.8));
  });
});

describe('4. Worker Auth, HMAC State Signing, D1 Optimistic Lock & Durable Objects', () => {
  it('signState & verifyStateSig accept valid payload and reject tampered saveJson or bumped saveVersion', async () => {
    const secret = 'test-hmac-secret-key';
    const saveJson = JSON.stringify(protocol.createDefaultSaveData(1_700_000_000_000));
    const sig = await auth.signState(saveJson, 1, secret);

    assert.equal(await auth.verifyStateSig(saveJson, 1, sig, secret), true);

    const tampered = saveJson.replace('"questStep":1', '"questStep":99');
    assert.notEqual(tampered, saveJson);
    assert.equal(await auth.verifyStateSig(tampered, 1, sig, secret), false);
    assert.equal(await auth.verifyStateSig(saveJson, 2, sig, secret), false);
    assert.equal(await auth.verifyStateSig(saveJson, 1, sig, 'wrong-secret'), false);
  });

  it('generateRecoveryCode matches VIT-XXXX-XX and hashPin/verifyPin validate 4-digit PINs', async () => {
    for (let i = 0; i < 40; i += 1) {
      const code = auth.generateRecoveryCode();
      assert.match(code, /^VIT-[A-Z0-9]{4}-[A-Z0-9]{2}$/);
      assert.equal(/[O0I1]/.test(code.slice(4)), false, `Ambiguous char in ${code}`);
    }

    const salt = 'player-uuid-123';
    const hash = await auth.hashPin('1912', salt);
    assert.equal(await auth.verifyPin('1912', salt, hash), true);
    assert.equal(await auth.verifyPin('0000', salt, hash), false);
    assert.equal(await auth.verifyPin('1912', 'other-salt', hash), false);
    await assert.rejects(() => auth.hashPin('123', salt));

    const jwt = await auth.issueSessionToken('player-uuid-123', 'jwt-secret');
    assert.equal(await auth.verifySessionToken(jwt, 'jwt-secret'), 'player-uuid-123');
    assert.equal(await auth.verifySessionToken(`${jwt}x`, 'jwt-secret'), null);
  });

  it('Worker /api/auth/*, /api/sync (403 tamper + 409 lock), /api/action/gacha, /api/action/gear, /api/couple, and /api/leaderboard', async () => {
    const players = new Map();
    const leaderboards = new Map();
    const relationships = new Map();

    const makeD1Mock = () => {
      const makeStmt = (sql) => {
        let args = [];
        const stmt = {
          bind(...vals) {
            args = vals;
            return stmt;
          },
          async first() {
            if (sql.includes('SELECT * FROM players WHERE id = ? AND recovery_code = ? AND pin_hash IS NULL')) {
              const row = players.get(args[0]);
              return row && row.recovery_code === args[1] && row.pin_hash === null ? row : null;
            }
            if (sql.includes('SELECT * FROM players WHERE id = ?')) {
              return players.get(args[0]) ?? null;
            }
            if (sql.includes('SELECT id, nickname, highest_chapter, highest_tower_floor FROM players WHERE id = ?')) {
              const row = players.get(args[0]);
              return row
                ? {
                    id: row.id,
                    nickname: row.nickname,
                    highest_chapter: row.highest_chapter,
                    highest_tower_floor: row.highest_tower_floor,
                  }
                : null;
            }
            if (sql.includes('SELECT * FROM players WHERE recovery_code = ?')) {
              return [...players.values()].find((p) => p.recovery_code === args[0]) ?? null;
            }
            if (sql.includes('SELECT save_version FROM players WHERE id = ?')) {
              const row = players.get(args[0]);
              return row ? { save_version: row.save_version } : null;
            }
            if (sql.includes('SELECT id, pin_hash FROM players WHERE id = ?')) {
              const row = players.get(args[0]);
              return row ? { id: row.id, pin_hash: row.pin_hash } : null;
            }
            if (sql.includes('SELECT * FROM relationships WHERE user_a = ? OR user_b = ? LIMIT 1')) {
              return [...relationships.values()].find((r) => r.user_a === args[0] || r.user_b === args[1]) ?? null;
            }
            if (sql.includes('SELECT * FROM relationships WHERE couple_code = ? AND (user_a = ? OR user_b = ?) LIMIT 1')) {
              const rel = relationships.get(args[0]);
              if (!rel || (rel.user_a !== args[1] && rel.user_b !== args[2])) return null;
              return rel;
            }
            if (sql.includes('SELECT * FROM relationships WHERE couple_code = ?')) {
              return relationships.get(args[0]) ?? null;
            }
            return null;
          },
          async all() {
            if (sql.includes('FROM leaderboards WHERE mode = ?')) {
              const rows = [...leaderboards.values()]
                .filter((r) => r.mode === args[0])
                .sort((a, b) => b.score - a.score)
                .slice(0, 50);
              return { results: rows };
            }
            return { results: [] };
          },
          async run() {
            if (sql.startsWith('INSERT INTO players')) {
              const [id, nickname, recovery_code, save_json, updated_at] = args;
              players.set(id, {
                id,
                nickname,
                recovery_code,
                pin_hash: null,
                google_sub: null,
                coins: 500,
                gems: 50,
                dust: 0,
                tickets: 3,
                highest_chapter: 1,
                highest_tower_floor: 1,
                save_json,
                save_version: 1,
                updated_at,
              });
              return { meta: { changes: 1 } };
            }
            if (sql.includes('UPDATE players SET pin_hash = ?, updated_at = ? WHERE id = ?')) {
              const [pin_hash, updated_at, id] = args;
              const row = players.get(id);
              if (row) {
                row.pin_hash = pin_hash;
                row.updated_at = updated_at;
              }
              return { meta: { changes: row ? 1 : 0 } };
            }
            if (sql.includes('UPDATE players SET coins=?') && sql.includes('WHERE id=? AND save_version=?')) {
              const [
                coins,
                gems,
                dust,
                tickets,
                highest_chapter,
                highest_tower_floor,
                save_json,
                nextVersion,
                updated_at,
                id,
                expectedVersion,
              ] = args;
              const row = players.get(id);
              if (!row || row.save_version !== expectedVersion) {
                return { meta: { changes: 0 } };
              }
              Object.assign(row, {
                coins,
                gems,
                dust,
                tickets,
                highest_chapter,
                highest_tower_floor,
                save_json,
                save_version: nextVersion,
                updated_at,
              });
              return { meta: { changes: 1 } };
            }
            if (sql.startsWith('INSERT INTO relationships')) {
              const [couple_code, user_a, family_skill_tree] = args;
              if (relationships.has(couple_code)) {
                throw new Error('UNIQUE constraint failed');
              }
              relationships.set(couple_code, {
                couple_code,
                user_a,
                user_b: null,
                family_skill_tree,
                daily_meal_bonus_at: 0,
              });
              return { meta: { changes: 1 } };
            }
            if (sql.includes('UPDATE relationships SET user_b = ? WHERE couple_code = ? AND user_b IS NULL')) {
              const [user_b, couple_code] = args;
              const rel = relationships.get(couple_code);
              if (!rel || rel.user_b !== null) return { meta: { changes: 0 } };
              rel.user_b = user_b;
              return { meta: { changes: 1 } };
            }
            if (sql.includes('UPDATE relationships SET daily_meal_bonus_at = ? WHERE couple_code = ? AND daily_meal_bonus_at < ?')) {
              const [daily_meal_bonus_at, couple_code, vnDayStartMs] = args;
              const rel = relationships.get(couple_code);
              if (!rel || rel.daily_meal_bonus_at >= vnDayStartMs) return { meta: { changes: 0 } };
              rel.daily_meal_bonus_at = daily_meal_bonus_at;
              return { meta: { changes: 1 } };
            }
            if (sql.includes('UPDATE players SET coins = coins + 250, updated_at = ? WHERE id = ?')) {
              const [updated_at, id] = args;
              const row = players.get(id);
              if (!row) return { meta: { changes: 0 } };
              row.coins += 250;
              row.updated_at = updated_at;
              return { meta: { changes: 1 } };
            }
            if (sql.includes('INSERT INTO leaderboards')) {
              const [user_id, mode, score, nickInput, , partner_nickname, updated_at] = args;
              const key = `${user_id}:${mode}`;
              const prev = leaderboards.get(key);
              if (!prev || score > prev.score) {
                leaderboards.set(key, {
                  user_id,
                  mode,
                  score,
                  nickname: nickInput || players.get(user_id)?.nickname || 'Bếp Trưởng',
                  partner_nickname,
                  updated_at,
                });
              }
              return { meta: { changes: 1 } };
            }
            return { meta: { changes: 1 } };
          },
        };
        return stmt;
      };

      return {
        prepare: (sql) => makeStmt(sql),
        async batch(stmts) {
          return Promise.all(stmts.map((s) => s.run()));
        },
      };
    };

    const env = {
      DB: makeD1Mock(),
      STATE_SECRET: 'qa-worker-secret',
      ASSETS: { fetch: async () => new Response('ok') },
      MATCHMAKER: { idFromName: () => ({}), get: () => ({ fetch: async () => new Response('{}') }) },
      MATCH_ROOM: { idFromName: () => ({}), get: () => ({ fetch: async () => new Response('{}') }) },
    };
    const ctx = { waitUntil() {}, passThroughOnException() {} };

    // 1. Boot guest player
    const bootRes = await workerMod.default.fetch(
      new Request('https://test.local/api/auth/boot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: 'Vịt QA' }),
      }),
      env,
      ctx,
    );
    assert.equal(bootRes.status, 200);
    const bootData = await bootRes.json();
    assert.equal(bootData.saveVersion, 1);
    assert.match(bootData.recoveryCode, /^VIT-[A-Z0-9]{4}-[A-Z0-9]{2}$/);

    // 2. Set PIN and recover via recoveryCode + PIN
    const pinRes = await workerMod.default.fetch(
      new Request('https://test.local/api/auth/pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: bootData.playerId, pin: '2468' }),
      }),
      env,
      ctx,
    );
    assert.equal(pinRes.status, 200);

    const badRecover = await workerMod.default.fetch(
      new Request('https://test.local/api/auth/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recoveryCode: bootData.recoveryCode, pin: '9999' }),
      }),
      env,
      ctx,
    );
    assert.equal(badRecover.status, 401);

    const okRecover = await workerMod.default.fetch(
      new Request('https://test.local/api/auth/recover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recoveryCode: bootData.recoveryCode, pin: '2468' }),
      }),
      env,
      ctx,
    );
    assert.equal(okRecover.status, 200);
    const recoveredData = await okRecover.json();
    assert.equal(recoveredData.playerId, bootData.playerId);
    assert.equal(recoveredData.hasPin, true);

    // 3. /api/action/gacha accepts valid stateSig and rejects tampered saveData
    const tamperedGacha = await workerMod.default.fetch(
      new Request('https://test.local/api/action/gacha', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: bootData.playerId,
          ticketsToSpend: 1,
          ticketsAvailable: 3,
          saveData: { ...bootData.saveData, questStep: 99 },
          saveVersion: 1,
          stateSig: bootData.stateSig,
        }),
      }),
      env,
      ctx,
    );
    assert.equal(tamperedGacha.status, 403);

    const okGacha = await workerMod.default.fetch(
      new Request('https://test.local/api/action/gacha', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: bootData.playerId,
          ticketsToSpend: 5,
          ticketsAvailable: 5,
          saveData: bootData.saveData,
          saveVersion: 1,
          stateSig: bootData.stateSig,
        }),
      }),
      env,
      ctx,
    );
    assert.equal(okGacha.status, 200);
    const gachaJson = await okGacha.json();
    assert.equal(gachaJson.rewards.length, 5);
    assert.equal(
      await auth.verifyStateSig(
        JSON.stringify(gachaJson.saveData),
        gachaJson.saveVersion,
        gachaJson.stateSig,
        env.STATE_SECRET,
      ),
      true,
    );

    // 4. /api/action/gear triggers guaranteed pity when pityCounter === 5
    const pitySave = {
      ...gachaJson.saveData,
      gear: [
        {
          ...gachaJson.saveData.gear[0],
          level: 14,
          pityCounter: 5,
        },
      ],
    };
    const pitySig = await auth.signState(JSON.stringify(pitySave), 1, env.STATE_SECRET);
    const gearRes = await workerMod.default.fetch(
      new Request('https://test.local/api/action/gear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: bootData.playerId,
          gearId: pitySave.gear[0].id,
          dustAvailable: 500,
          saveData: pitySave,
          saveVersion: 1,
          stateSig: pitySig,
        }),
      }),
      env,
      ctx,
    );
    assert.equal(gearRes.status, 200);
    const gearJson = await gearRes.json();
    assert.equal(gearJson.upgraded, true);
    assert.equal(gearJson.pityTriggered, true);
    assert.equal(gearJson.gear.level, 15);
    assert.equal(gearJson.gear.pityCounter, 0);

    // 5. Reject tampered sync with 403
    const tamperedSync = await workerMod.default.fetch(
      new Request('https://test.local/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: bootData.playerId,
          coins: 999999,
          gems: bootData.gems,
          dust: bootData.dust,
          tickets: bootData.tickets,
          highestChapter: 1,
          highestTowerFloor: 1,
          saveData: { ...bootData.saveData, questStep: 99 },
          saveVersion: 1,
          stateSig: bootData.stateSig,
        }),
      }),
      env,
      ctx,
    );
    assert.equal(tamperedSync.status, 403);

    // 6. Valid sync increments saveVersion 1 -> 2
    const okSync = await workerMod.default.fetch(
      new Request('https://test.local/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: bootData.playerId,
          coins: 800,
          gems: bootData.gems,
          dust: bootData.dust,
          tickets: bootData.tickets,
          highestChapter: 2,
          highestTowerFloor: 12,
          saveData: gearJson.saveData,
          saveVersion: 1,
          stateSig: gearJson.stateSig,
        }),
      }),
      env,
      ctx,
    );
    assert.equal(okSync.status, 200);
    const syncJson = await okSync.json();
    assert.equal(syncJson.saveVersion, 2);

    // 7. Stale saveVersion=1 now fails with 409 optimistic lock conflict
    const staleSync = await workerMod.default.fetch(
      new Request('https://test.local/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: bootData.playerId,
          coins: 800,
          gems: bootData.gems,
          dust: bootData.dust,
          tickets: bootData.tickets,
          highestChapter: 2,
          highestTowerFloor: 12,
          saveData: gearJson.saveData,
          saveVersion: 1,
          stateSig: gearJson.stateSig,
        }),
      }),
      env,
      ctx,
    );
    assert.equal(staleSync.status, 409);

    // 8. Leaderboard query reflects updated tower floor score
    const lbRes = await workerMod.default.fetch(
      new Request('https://test.local/api/leaderboard?mode=tower'),
      env,
      ctx,
    );
    assert.equal(lbRes.status, 200);
    const lbData = await lbRes.json();
    assert.equal(lbData.entries[0]?.userId, bootData.playerId);
    assert.equal(lbData.entries[0]?.score, 12);

    // 9. Session-cookie mutation path: extract vit_session JWT from Set-Cookie
    const setCookieHeader = bootRes.headers.get('set-cookie') || '';
    const sessionMatch = setCookieHeader.match(/vit_session=([^;]+)/);
    assert.ok(sessionMatch, `Expected vit_session Set-Cookie on boot, got: ${setCookieHeader}`);
    const sessionCookie = `vit_session=${sessionMatch[1]}`;

    // Locally mutated saveData (ftueCompleted: true, questStep: 2) with stale stateSig succeeds with valid Cookie
    const mutatedSave = {
      ...gearJson.saveData,
      ftueCompleted: true,
      questStep: 2,
    };
    const cookieSyncRes = await workerMod.default.fetch(
      new Request('https://test.local/api/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: sessionCookie,
        },
        body: JSON.stringify({
          playerId: bootData.playerId,
          coins: 950,
          gems: bootData.gems,
          dust: bootData.dust,
          tickets: bootData.tickets,
          highestChapter: 2,
          highestTowerFloor: 12,
          saveData: mutatedSave,
          saveVersion: 2,
          stateSig: 'stale-or-client-mutated-sig',
        }),
      }),
      env,
      ctx,
    );
    assert.equal(cookieSyncRes.status, 200);
    const cookieSyncJson = await cookieSyncRes.json();
    assert.equal(cookieSyncJson.saveVersion, 3);
    assert.equal(
      await auth.verifyStateSig(
        JSON.stringify(mutatedSave),
        cookieSyncJson.saveVersion,
        cookieSyncJson.stateSig,
        env.STATE_SECRET,
      ),
      true,
    );

    // Mismatched player cookie -> 403
    const otherBootRes = await workerMod.default.fetch(
      new Request('https://test.local/api/auth/boot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: 'Other Player' }),
      }),
      env,
      ctx,
    );
    const otherCookieMatch = (otherBootRes.headers.get('set-cookie') || '').match(/vit_session=([^;]+)/);
    assert.ok(otherCookieMatch);
    const mismatchRes = await workerMod.default.fetch(
      new Request('https://test.local/api/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `vit_session=${otherCookieMatch[1]}`,
        },
        body: JSON.stringify({
          playerId: bootData.playerId,
          coins: 950,
          gems: bootData.gems,
          dust: bootData.dust,
          tickets: bootData.tickets,
          highestChapter: 2,
          highestTowerFloor: 12,
          saveData: mutatedSave,
          saveVersion: 3,
          stateSig: cookieSyncJson.stateSig,
        }),
      }),
      env,
      ctx,
    );
    assert.equal(mismatchRes.status, 403);

    // Out-of-bounds coins (> 10_000_000) with valid cookie -> 400
    const boundsRes = await workerMod.default.fetch(
      new Request('https://test.local/api/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: sessionCookie,
        },
        body: JSON.stringify({
          playerId: bootData.playerId,
          coins: 10_000_001,
          gems: bootData.gems,
          dust: bootData.dust,
          tickets: bootData.tickets,
          highestChapter: 2,
          highestTowerFloor: 12,
          saveData: mutatedSave,
          saveVersion: 3,
          stateSig: cookieSyncJson.stateSig,
        }),
      }),
      env,
      ctx,
    );
    assert.equal(boundsRes.status, 400);

    // Unauthenticated tampered saveData without cookie STILL returns 403
    const noCookieTamperRes = await workerMod.default.fetch(
      new Request('https://test.local/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: bootData.playerId,
          coins: 950,
          gems: bootData.gems,
          dust: bootData.dust,
          tickets: bootData.tickets,
          highestChapter: 2,
          highestTowerFloor: 12,
          saveData: { ...mutatedSave, questStep: 7 },
          saveVersion: 3,
          stateSig: cookieSyncJson.stateSig,
        }),
      }),
      env,
      ctx,
    );
    assert.equal(noCookieTamperRes.status, 403);

    // 10. /api/action/gear equip & salvage + sole equipped guard
    const twoGearSave = {
      ...mutatedSave,
      gear: [
        mutatedSave.gear[0],
        {
          id: 'g_extra_salvage',
          name: 'Nắp Vung Dự Phòng',
          slot: 'LID',
          rarity: 'RARE',
          level: 2,
          pityCounter: 0,
          atkBonusPct: 12,
          speedBonusPct: 5,
        },
      ],
    };
    const equipSig = await auth.signState(JSON.stringify(twoGearSave), 3, env.STATE_SECRET);
    const equipRes = await workerMod.default.fetch(
      new Request('https://test.local/api/action/gear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: bootData.playerId,
          gearId: twoGearSave.gear[0].id,
          action: 'equip',
          weaponId: 'cooker',
          saveData: twoGearSave,
          saveVersion: 3,
          stateSig: equipSig,
        }),
      }),
      env,
      ctx,
    );
    assert.equal(equipRes.status, 200);
    const equipJson = await equipRes.json();
    assert.equal(equipJson.gear.equippedTo, 'cooker');
    assert.equal(
      await auth.verifyStateSig(
        JSON.stringify(equipJson.saveData),
        equipJson.saveVersion,
        equipJson.stateSig,
        env.STATE_SECRET,
      ),
      true,
    );

    const salvageRes = await workerMod.default.fetch(
      new Request('https://test.local/api/action/gear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: bootData.playerId,
          gearId: 'g_extra_salvage',
          action: 'salvage',
          dustAvailable: 100,
          saveData: equipJson.saveData,
          saveVersion: equipJson.saveVersion,
          stateSig: equipJson.stateSig,
        }),
      }),
      env,
      ctx,
    );
    assert.equal(salvageRes.status, 200);
    const salvageJson = await salvageRes.json();
    assert.equal(salvageJson.dustGained, 35 + 12);
    assert.equal(salvageJson.dustAvailable, 147);
    assert.equal(salvageJson.saveData.gear.length, 1);

    // Salvaging sole equipped gear item is rejected with 400
    const soleSalvageRes = await workerMod.default.fetch(
      new Request('https://test.local/api/action/gear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: bootData.playerId,
          gearId: salvageJson.saveData.gear[0].id,
          action: 'salvage',
          dustAvailable: 147,
          saveData: salvageJson.saveData,
          saveVersion: salvageJson.saveVersion,
          stateSig: salvageJson.stateSig,
        }),
      }),
      env,
      ctx,
    );
    assert.equal(soleSalvageRes.status, 400);

    // 11. /api/couple create -> join -> claim_meal (+250 coins) -> same-day repeat returns 429
    const otherPlayerBoot = await otherBootRes.json();
    const coupleCreateRes = await workerMod.default.fetch(
      new Request('https://test.local/api/couple', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
        body: JSON.stringify({ action: 'create', playerId: bootData.playerId }),
      }),
      env,
      ctx,
    );
    assert.equal(coupleCreateRes.status, 200);
    const coupleCreateJson = await coupleCreateRes.json();
    assert.match(coupleCreateJson.coupleCode, /^[A-Z0-9]{6}$/);

    const coupleJoinRes = await workerMod.default.fetch(
      new Request('https://test.local/api/couple', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: `vit_session=${otherCookieMatch[1]}` },
        body: JSON.stringify({ playerId: otherPlayerBoot.playerId, coupleCode: coupleCreateJson.coupleCode }),
      }),
      env,
      ctx,
    );
    assert.equal(coupleJoinRes.status, 200);
    const coupleJoinJson = await coupleJoinRes.json();
    assert.equal(coupleJoinJson.role, 'B');
    assert.equal(coupleJoinJson.partner?.playerId, bootData.playerId);

    const coinsBeforeMeal = players.get(bootData.playerId).coins;
    const mealRes1 = await workerMod.default.fetch(
      new Request('https://test.local/api/couple', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
        body: JSON.stringify({ action: 'claim_meal', playerId: bootData.playerId }),
      }),
      env,
      ctx,
    );
    assert.equal(mealRes1.status, 200);
    const mealJson1 = await mealRes1.json();
    assert.equal(mealJson1.mealBonusCoins, 250);
    assert.equal(mealJson1.dailyMealClaimedToday, true);
    assert.equal(players.get(bootData.playerId).coins, coinsBeforeMeal + 250);

    const mealRes2 = await workerMod.default.fetch(
      new Request('https://test.local/api/couple', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
        body: JSON.stringify({ action: 'claim_meal', playerId: bootData.playerId }),
      }),
      env,
      ctx,
    );
    assert.equal(mealRes2.status, 429);

    // 10. Anti-duplicate identity & leaderboard-spam checks
    // 10a. Booting with token only (no cookie) resumes the same user
    const tokenResumeRes = await workerMod.default.fetch(
      new Request('https://test.local/api/auth/boot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: otherPlayerBoot.sessionToken }),
      }),
      env,
      ctx,
    );
    assert.equal(tokenResumeRes.status, 200);
    const tokenResumeJson = await tokenResumeRes.json();
    assert.equal(tokenResumeJson.playerId, otherPlayerBoot.playerId);

    // 10b. Booting with PIN-less { playerId, recoveryCode } (no cookie/token) resumes same user
    const recResumeRes = await workerMod.default.fetch(
      new Request('https://test.local/api/auth/boot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: otherPlayerBoot.playerId,
          recoveryCode: otherPlayerBoot.recoveryCode,
        }),
      }),
      env,
      ctx,
    );
    assert.equal(recResumeRes.status, 200);
    const recResumeJson = await recResumeRes.json();
    assert.equal(recResumeJson.playerId, otherPlayerBoot.playerId);

    // 10c. Syncing an untouched floor-1/ch-1 account does NOT pollute tower leaderboard
    const freshSyncRes = await workerMod.default.fetch(
      new Request('https://test.local/api/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Session-Token': otherPlayerBoot.sessionToken,
        },
        body: JSON.stringify({
          playerId: otherPlayerBoot.playerId,
          coins: 500,
          gems: 50,
          dust: 0,
          tickets: 3,
          highestChapter: 1,
          highestTowerFloor: 1,
          saveData: otherPlayerBoot.saveData,
          saveVersion: 1,
          stateSig: otherPlayerBoot.stateSig,
        }),
      }),
      env,
      ctx,
    );
    assert.equal(freshSyncRes.status, 200);
    assert.equal(leaderboards.has(`${otherPlayerBoot.playerId}:tower`), false);
    assert.equal(leaderboards.has(`${otherPlayerBoot.playerId}:coop`), false);

    // 10d. PIN-protected user CANNOT be resumed solely via { playerId, recoveryCode } without token
    const protectedBootRes = await workerMod.default.fetch(
      new Request('https://test.local/api/auth/boot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: bootData.playerId,
          recoveryCode: bootData.recoveryCode,
        }),
      }),
      env,
      ctx,
    );
    assert.equal(protectedBootRes.status, 200);
    const protectedBootJson = await protectedBootRes.json();
    assert.notEqual(protectedBootJson.playerId, bootData.playerId);
  });

  it('MatchmakerDO matches 2 players into a 4-char room and supports friend room lookup', async () => {
    const queue = new Map();
    const rooms = new Map();

    const makeResult = (rows) => ({ toArray: () => rows });
    const mockCtx = {
      blockConcurrencyWhile: (fn) => fn(),
      storage: {
        sql: {
          exec(sql, ...args) {
            if (sql.includes('CREATE TABLE')) return makeResult([]);
            if (sql.includes('DELETE FROM queue WHERE created_at < ?')) {
              for (const [k, v] of queue.entries()) {
                if (v.created_at < args[0]) queue.delete(k);
              }
              return makeResult([]);
            }
            if (sql.includes('DELETE FROM rooms WHERE created_at < ?')) {
              for (const [k, v] of rooms.entries()) {
                if (v.created_at < args[0]) rooms.delete(k);
              }
              return makeResult([]);
            }
            if (sql.includes('DELETE FROM queue WHERE player_id = ?')) {
              queue.delete(args[0]);
              return makeResult([]);
            }
            if (sql.includes('FROM queue WHERE chapter = ? AND player_id != ?')) {
              const matches = [...queue.values()]
                .filter((r) => r.chapter === args[0] && r.player_id !== args[1])
                .sort((a, b) => a.created_at - b.created_at)
                .slice(0, 1);
              return makeResult(matches);
            }
            if (sql.includes('FROM queue WHERE player_id = ? AND chapter = ?')) {
              const row = queue.get(args[0]);
              return makeResult(row && row.chapter === args[1] ? [row] : []);
            }
            if (sql.includes('SELECT room_code FROM rooms WHERE room_code = ?')) {
              const row = rooms.get(args[0]);
              return makeResult(row ? [{ room_code: row.room_code }] : []);
            }
            if (sql.includes('SELECT room_code, host_id, chapter, mode, created_at FROM rooms WHERE room_code = ?')) {
              const row = rooms.get(args[0]);
              return makeResult(row ? [row] : []);
            }
            if (sql.includes('INSERT OR REPLACE INTO rooms')) {
              const [room_code, host_id, chapter, mode, created_at] = args;
              rooms.set(room_code, { room_code, host_id, chapter, mode, created_at });
              return makeResult([]);
            }
            if (sql.includes('INSERT OR REPLACE INTO queue')) {
              const [player_id, chapter, room_code, created_at] = args;
              queue.set(player_id, { player_id, chapter, room_code, created_at });
              return makeResult([]);
            }
            return makeResult([]);
          },
        },
      },
    };

    const mm = new matchmakerMod.MatchmakerDO(mockCtx, {});

    const hostRes = await mm.fetch(new Request('https://do.local/quick?playerId=p1&chapter=2'));
    const hostData = await hostRes.json();
    assert.equal(hostData.ok, true);
    assert.match(hostData.roomCode, /^[A-Z0-9]{4}$/);
    assert.equal(hostData.matched, false);

    const guestRes = await mm.fetch(new Request('https://do.local/quick?playerId=p2&chapter=2'));
    const guestData = await guestRes.json();
    assert.equal(guestData.ok, true);
    assert.equal(guestData.matched, true);
    assert.equal(guestData.roomCode, hostData.roomCode);

    const friendCreate = await mm.fetch(
      new Request('https://do.local/room', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: 'p3', chapter: 4, mode: 'COOP' }),
      }),
    );
    const friendData = await friendCreate.json();
    assert.match(friendData.roomCode, /^[A-Z0-9]{4}$/);

    const lookup = await mm.fetch(new Request(`https://do.local/room?code=${friendData.roomCode}`));
    assert.equal(lookup.status, 200);
    const lookupJson = await lookup.json();
    assert.equal(lookupJson.hostId, 'p3');
    assert.equal(lookupJson.chapter, 4);
  });

  it('MatchRoomDO enforces 25s SEND_TOWER cooldown, relays actions, and tracks cannonProgress', async () => {
    const storeMap = new Map();
    const sockets = [];
    const tagsBySocket = new Map();

    const makeMockSocket = (playerId, nickname) => {
      const sent = [];
      let attachment = { playerId, nickname };
      return {
        sent,
        send(txt) {
          sent.push(JSON.parse(txt));
        },
        close() {},
        serializeAttachment(obj) {
          attachment = obj;
        },
        deserializeAttachment() {
          return attachment;
        },
      };
    };

    const mockCtx = {
      storage: {
        async get(k) {
          return storeMap.get(k);
        },
        async put(k, v) {
          storeMap.set(k, v);
        },
        async setAlarm() {},
      },
      acceptWebSocket(ws, tags) {
        sockets.push(ws);
        tagsBySocket.set(ws, tags);
      },
      getTags(ws) {
        return tagsBySocket.get(ws) ?? [];
      },
      getWebSockets(tag) {
        if (!tag) return sockets;
        return sockets.filter((s) => (tagsBySocket.get(s) ?? []).includes(tag));
      },
    };

    const room = new matchRoomMod.MatchRoomDO(mockCtx, {});
    const wsA = makeMockSocket('p1', 'Vợ');
    const wsB = makeMockSocket('p2', 'Chồng');
    mockCtx.acceptWebSocket(wsA, ['p1', 'Vợ']);
    mockCtx.acceptWebSocket(wsB, ['p2', 'Chồng']);

    await storeMap.set('room', {
      roomCode: 'K84P',
      peers: {
        p1: { playerId: 'p1', nickname: 'Vợ', joinedAtMs: 1 },
        p2: { playerId: 'p2', nickname: 'Chồng', joinedAtMs: 2 },
      },
      lastCooldownByPlayer: {},
      cannonProgress: 0,
      activeVote: null,
      disconnectedPeers: {},
      hasBotPartner: false,
      actionLog: [],
    });

    await room.webSocketMessage(
      wsA,
      JSON.stringify({ action: { type: 'SEND_TOWER', fromIndex: 0 } }),
    );
    assert.equal(wsB.sent.length, 1);
    assert.equal(wsB.sent[0].kind, 'PLAYER_ACTION');
    assert.equal(wsB.sent[0].action.type, 'SEND_TOWER');

    await room.webSocketMessage(
      wsA,
      JSON.stringify({ action: { type: 'SEND_TOWER', fromIndex: 1 } }),
    );
    assert.equal(wsA.sent.length, 1);
    assert.equal(wsA.sent[0].kind, 'ERROR');
    assert.match(wsA.sent[0].message, /cooldown/i);

    await room.webSocketMessage(
      wsB,
      JSON.stringify({ action: { type: 'FUND_CANNON', amount: 25 } }),
    );
    assert.equal(wsA.sent[1]?.action?.type, 'FUND_CANNON');

    // SEND_TOWER with occupied tower payload transforms relay action to RECEIVE_REINFORCEMENT for peer
    await room.webSocketMessage(
      wsB,
      JSON.stringify({
        action: {
          type: 'SEND_TOWER',
          fromIndex: 2,
          tower: {
            kind: 'TOWER',
            towerId: 'fan',
            stars: 3,
            level: 4,
            targetPriority: 'FIRST',
          },
        },
      }),
    );
    const relayedReinforcement = wsA.sent[2];
    assert.equal(relayedReinforcement?.kind, 'PLAYER_ACTION');
    assert.equal(relayedReinforcement?.action?.type, 'RECEIVE_REINFORCEMENT');
    assert.equal(relayedReinforcement?.action?.tower?.towerId, 'fan');
    assert.equal(relayedReinforcement?.action?.tower?.stars, 3);
    assert.equal(relayedReinforcement?.action?.senderName, 'Chồng');

    const stateRes = await room.fetch(new Request('https://do.local/state?room=K84P'));
    const stateJson = await stateRes.json();
    assert.equal(stateJson.cannonProgress, 25);

    // REROLL_VOTE relays cleanly between peers
    await room.webSocketMessage(wsA, JSON.stringify({ action: { type: 'REROLL_VOTE' } }));
    const relayedReroll = wsB.sent.find((m) => m?.action?.type === 'REROLL_VOTE');
    assert.ok(relayedReroll, 'Expected MatchRoomDO to relay REROLL_VOTE action');
  });

  it('Suite 5: Daily Challenge, Wave Preview, Kill Bounties, REROLL_VOTE, and DO alarm() cleanup', async () => {
    const save = protocol.createDefaultSaveData(1_700_000_000_000);
    const fixedNow = Date.UTC(2026, 4, 15, 5, 0, 0);
    const dailyA = sim.computeDailyMenuConfig(fixedNow);
    const dailyB = sim.computeDailyMenuConfig(fixedNow + 3600 * 1000);
    assert.equal(dailyA.dayKey, dailyB.dayKey);
    assert.equal(dailyA.seed, dailyB.seed);
    assert.equal(dailyA.modifierCardId, dailyB.modifierCardId);

    const dailyMatch = sim.createInitialMatchState({
      matchSeed: dailyA.seed,
      chapterId: dailyA.chapterId,
      mode: 'DAILY',
      nowMs: fixedNow,
    });
    assert.equal(dailyMatch.mode, 'DAILY');
    assert.equal(dailyMatch.maxWaves, 12);
    assert.ok(dailyMatch.activeVoteCards.includes(dailyA.modifierCardId));

    // Wave preview & progressive kill bounty
    const preview1 = sim.buildWavePreview(dailyMatch);
    assert.equal(preview1.wave, 2);
    assert.ok(preview1.totalCount >= 5 && preview1.summary.includes('Đợt 2'));
    assert.ok(
      sim.getEnemyKillBounty({ isBoss: false, isMiniSpawn: false }, 1, 1) <
        sim.getEnemyKillBounty({ isBoss: false, isMiniSpawn: false }, 10, 1),
    );
    assert.ok(
      sim.getEnemyKillBounty({ isBoss: true, isMiniSpawn: false }, 5, 1) >=
        sim.getEnemyKillBounty({ isBoss: false, isMiniSpawn: false }, 5, 1) * 4,
    );

    // REROLL_VOTE: 25g, once per vote window, clears after VOTE_CARD
    const opts = sim.pickVoteOptions(dailyMatch, 0, new Set([dailyA.modifierCardId]));
    let voteState = { ...dailyMatch, gold: 100, pendingVoteOptions: opts };
    const reroll1 = sim.applyMatchAction(voteState, { type: 'REROLL_VOTE' }, save, fixedNow + 1000);
    assert.equal(reroll1.ok, true);
    assert.equal(reroll1.state.gold, 75);
    assert.equal(reroll1.state.voteRerolled, true);
    assert.equal(reroll1.state.pendingVoteOptions.length, 3);
    assert.notDeepEqual(
      reroll1.state.pendingVoteOptions.map((c) => c.id),
      opts.map((c) => c.id),
    );

    const reroll2 = sim.applyMatchAction(reroll1.state, { type: 'REROLL_VOTE' }, save, fixedNow + 2000);
    assert.equal(reroll2.ok, false, 'Second REROLL_VOTE in same wave should be rejected');

    const picked = reroll1.state.pendingVoteOptions[0];
    const voted = sim.applyMatchAction(reroll1.state, { type: 'VOTE_CARD', cardId: picked.id }, save, fixedNow + 3000);
    assert.equal(voted.ok, true);
    assert.equal(voted.state.pendingVoteOptions, undefined);
    assert.equal(voted.state.voteRerolled, false);

    // Worker GET /api/daily + mode=daily leaderboard + DO alarm() cleanup
    const env = {
      DB: {
        prepare(sql) {
          let bound = [];
          const stmt = {
            bind(...v) {
              bound = v;
              return stmt;
            },
            async all() {
              if (sql.includes('FROM leaderboards')) {
                return {
                  results: [
                    {
                      user_id: 'u_daily',
                      nickname: 'Bếp Trưởng Ngày',
                      partner_nickname: '',
                      mode: bound[0] || 'daily',
                      score: 4321,
                      updated_at: Date.now(),
                    },
                  ],
                };
              }
              return { results: [] };
            },
          };
          return stmt;
        },
      },
      STATE_SECRET: 'test-daily-secret',
      GOOGLE_CLIENT_ID: '',
      ALLOWED_ORIGIN: '*',
    };
    const ctx = { waitUntil() {} };
    const dailyHttpRes = await workerMod.default.fetch(new Request('https://test.local/api/daily'), env, ctx);
    assert.equal(dailyHttpRes.status, 200);
    const dailyHttpJson = await dailyHttpRes.json();
    assert.equal(dailyHttpJson.ok, true);
    assert.equal(dailyHttpJson.daily?.dayKey, sim.getVnDayKeyShared(Date.now()));
    assert.ok(dailyHttpJson.daily?.chapterId >= 1 && dailyHttpJson.daily?.modifierCardId);

    const lbDailyRes = await workerMod.default.fetch(
      new Request('https://test.local/api/leaderboard?mode=daily'),
      env,
      ctx,
    );
    assert.equal(lbDailyRes.status, 200);
    const lbInvalidRes = await workerMod.default.fetch(
      new Request('https://test.local/api/leaderboard?mode=invalid'),
      env,
      ctx,
    );
    assert.equal(lbInvalidRes.status, 400);

    // MatchRoomDO alarm() deletes room state after reconnect window expires and 0 sockets remain
    const alarmStore = new Map([
      [
        'room',
        {
          roomCode: 'Z99Q',
          peers: { p1: { playerId: 'p1', nickname: 'Tí', joinedAtMs: 1 } },
          lastCooldownByPlayer: {},
          cannonProgress: 0,
          activeVote: null,
          disconnectedPeers: {
            p1: {
              playerId: 'p1',
              nickname: 'Tí',
              disconnectedAtMs: Date.now() - 200_000,
              reconnectDeadlineMs: Date.now() - 80_000,
            },
          },
          hasBotPartner: false,
          actionLog: [],
        },
      ],
    ]);
    let deletedKeys = [];
    let scheduledAlarms = [];
    const alarmRoom = new matchRoomMod.MatchRoomDO(
      {
        storage: {
          async get(k) {
            return alarmStore.get(k);
          },
          async put(k, v) {
            alarmStore.set(k, v);
          },
          async delete(k) {
            deletedKeys.push(k);
            alarmStore.delete(k);
          },
          async setAlarm(ts) {
            scheduledAlarms.push(ts);
          },
        },
        getWebSockets() {
          return [];
        },
        getTags() {
          return [];
        },
      },
      {},
    );
    await alarmRoom.alarm();
    assert.ok(deletedKeys.includes('room'), 'Expired disconnected MatchRoomDO state must be deleted by alarm()');
    assert.equal(scheduledAlarms.length, 0);
  });
});

describe('6. v2.2 Unified 360x480 WU Geometry, Projectile Timing, Valibot & Vi/En i18n', () => {
  it('enforces zero road-to-board overlap and monotonic LUTs across all 8 chapters (including Ch.7 wave shift)', () => {
    for (const ch of chaptersData.CHAPTERS) {
      const wavesToCheck = ch.id === 7 ? [1, 4] : [1];
      for (const w of wavesToCheck) {
        const luts = sim.buildChapterLuts(ch.id, w);
        assert.ok(luts.length >= 1, `Chapter ${ch.id} wave ${w} missing PathLut`);
        for (const lut of luts) {
          assert.ok(lut.totalLengthWu > 200, `Chapter ${ch.id} LUT too short: ${lut.totalLengthWu}`);
          for (let i = 1; i < lut.samples.length; i += 1) {
            assert.ok(
              lut.samples[i].s >= lut.samples[i - 1].s,
              `Non-monotonic path samples in Ch.${ch.id}`,
            );
          }
        }

        const slotRects = [];
        for (let slotIdx = 0; slotIdx < protocol.BOARD_TOTAL_SLOTS; slotIdx += 1) {
          const r = sim.getSlotRect(slotIdx, ch.id);
          assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 360 && r.y + r.h <= 480, `Ch.${ch.id} slot ${slotIdx} out of 360x480 WU`);
          slotRects.push(r);
        }

        // Verify zero slot-to-slot overlaps
        for (let i = 0; i < slotRects.length; i += 1) {
          for (let j = i + 1; j < slotRects.length; j += 1) {
            const a = slotRects[i];
            const b = slotRects[j];
            const overlap =
              a.x < b.x + b.w &&
              a.x + a.w > b.x &&
              a.y < b.y + b.h &&
              a.y + a.h > b.y;
            assert.equal(overlap, false, `Ch.${ch.id} slot ${i} overlaps slot ${j}`);
          }
        }

        // Verify every board cell clears every active road segment by >= ROAD_HALF_WIDTH_WU (13 wu)
        for (const lut of luts) {
          for (let k = 0; k < lut.samples.length - 1; k += 1) {
            const p0 = lut.samples[k];
            const p1 = lut.samples[k + 1];
            for (let slotIdx = 0; slotIdx < slotRects.length; slotIdx += 1) {
              const dist = sim.distanceSegmentToRect(p0, p1, slotRects[slotIdx]);
              assert.ok(
                dist >= 13,
                `Ch.${ch.id} wave ${w} slot ${slotIdx} too close to road (${dist.toFixed(1)} wu < 13 wu)`,
              );
            }
          }
        }
      }
    }
    assert.ok(mapsData.getMapLayout(8).chapterId === 8);
  });

  it('spawns projectile without premature HP loss, damages ONLY on impact, and emits ENEMY_KILLED at exact coords', () => {
    const save = protocol.createDefaultSaveData(10_000_000);
    let state = sim.createInitialMatchState({ matchSeed: 901, chapterId: 1, mode: 'CAMPAIGN' });
    state.elapsedMs = 1000;
    const slotCenter = sim.getSlotPosition(2, 1);
    const luts = sim.buildChapterLuts(1, 1);
    const sample = luts[0].samples.find(
      (pt) => Math.hypot(pt.x - slotCenter.x, pt.y - slotCenter.y) <= 75,
    );
    assert.ok(sample, 'Expected road sample within 75 wu of slot 2 in Chapter 1');

    state.board[2] = {
      kind: 'TOWER',
      towerId: 'duck',
      stars: 1,
      level: 1,
      targetPriority: 'FIRST',
      cooldownRemainingMs: 0,
      windupRemainingMs: 0,
    };
    state.enemies = [
      {
        id: 'proj_target',
        defId: 'carton',
        name: 'Carton',
        svgPath: '/assets/enemies/enemy_carton.svg',
        hp: 5000,
        maxHp: 5000,
        speed: 0,
        armor: 0,
        isBoss: false,
        laneIndex: 0,
        distWu: sample.s,
        pathProgress: sample.s / luts[0].totalLengthWu,
        x: sample.x,
        y: sample.y,
        statuses: {},
        stunUntilMs: 20_000,
      },
    ];

    // Step 100ms: clears 80ms windup & fires projectile, birth-frame guard preserves full HP before impact
    const firedStep = sim.stepSimulation(state, 100, save, 1100);
    assert.ok(
      firedStep.combatEvents.some((e) => e.type === 'PROJECTILE_FIRED'),
      'Expected PROJECTILE_FIRED event on launch step',
    );
    assert.equal(firedStep.state.projectiles.length, 1, 'Expected 1 flying projectile in state');
    assert.equal(
      firedStep.state.enemies[0].hp,
      5000,
      'Enemy HP must remain untouched while projectile is still in flight!',
    );

    // Step 50ms frames until impact arrives
    state = firedStep.state;
    let impacted = false;
    let t = 1100;
    for (let i = 0; i < 12; i += 1) {
      t += 50;
      const s = sim.stepSimulation(state, 50, save, t);
      state = s.state;
      if (s.combatEvents.some((e) => e.type === 'PROJECTILE_IMPACT')) {
        impacted = true;
        break;
      }
    }
    assert.equal(impacted, true, 'Expected PROJECTILE_IMPACT after projectile flight duration');
    assert.ok(state.enemies[0].hp < 5000, 'Expected HP reduction strictly on PROJECTILE_IMPACT tick');

    // Now test exact ENEMY_KILLED coords on lethal impact
    state.enemies[0].hp = 1;
    state.board[2].cooldownRemainingMs = 0;
    state.board[2].windupRemainingMs = 0;
    let killedEv = null;
    for (let i = 0; i < 16; i += 1) {
      t += 50;
      const s = sim.stepSimulation(state, 50, save, t);
      state = s.state;
      const found = s.combatEvents.find((e) => e.type === 'ENEMY_KILLED');
      if (found) {
        killedEv = found;
        break;
      }
    }
    assert.ok(killedEv, 'Expected ENEMY_KILLED event upon lethal projectile impact');
    assert.ok(
      Math.hypot(killedEv.x - sample.x, killedEv.y - sample.y) < 1,
      `Expected ENEMY_KILLED at exact enemy coords (${sample.x}, ${sample.y}), got (${killedEv.x}, ${killedEv.y})`,
    );
  });

  it('enforces Valibot schemas for MatchActionSchema and SaveDataSchema', () => {
    assert.equal(
      valibotMod.safeParse(actionSchemaMod.MatchActionSchema, {
        type: 'SUMMON',
        preferredWeaponId: 'duck',
      }).success,
      true,
    );
    assert.equal(
      valibotMod.safeParse(actionSchemaMod.MatchActionSchema, {
        type: 'SELL_TOWER',
        index: 99,
      }).success,
      false,
    );
    assert.equal(
      valibotMod.safeParse(actionSchemaMod.MatchActionSchema, {
        type: 'SEND_GOLD',
        amount: -5,
      }).success,
      false,
    );
    assert.equal(
      valibotMod.safeParse(actionSchemaMod.MatchActionSchema, {
        type: 'UNKNOWN_HACK',
      }).success,
      false,
    );

    const validSave = protocol.createDefaultSaveData(10_000_000);
    validSave.settings.language = 'en';
    assert.equal(valibotMod.safeParse(saveSchemaMod.SaveDataSchema, validSave).success, true);

    const badSave = {
      ...validSave,
      settings: { ...validSave.settings, language: 'fr' },
    };
    assert.equal(valibotMod.safeParse(saveSchemaMod.SaveDataSchema, badSave).success, false);
  });

  it('guarantees 100% vi/en key & placeholder parity, clean prose, engine determinism, and /api/daily?lang', async () => {
    const extractPlaceholders = (s) =>
      [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();

    const compareTrees = (viNode, enNode, pathPrefix) => {
      if (typeof viNode === 'string') {
        assert.equal(typeof enNode, 'string', `Expected string at ${pathPrefix}`);
        assert.equal(
          /\p{Extended_Pictographic}/u.test(viNode),
          false,
          `Forbidden emoji in vi.${pathPrefix}: ${viNode}`,
        );
        assert.equal(
          /\p{Extended_Pictographic}/u.test(enNode),
          false,
          `Forbidden emoji in en.${pathPrefix}: ${enNode}`,
        );
        assert.equal(/[—–→]/.test(viNode), false, `Forbidden dash/arrow in vi.${pathPrefix}: ${viNode}`);
        assert.equal(/[—–→]/.test(enNode), false, `Forbidden dash/arrow in en.${pathPrefix}: ${enNode}`);
        assert.deepEqual(
          extractPlaceholders(viNode),
          extractPlaceholders(enNode),
          `Placeholder mismatch at ${pathPrefix}`,
        );
        return;
      }
      if (Array.isArray(viNode)) {
        assert.ok(Array.isArray(enNode), `Expected array at ${pathPrefix}`);
        assert.equal(viNode.length, enNode.length, `Array length mismatch at ${pathPrefix}`);
        viNode.forEach((vItem, idx) => compareTrees(vItem, enNode[idx], `${pathPrefix}[${idx}]`));
        return;
      }
      const viKeys = Object.keys(viNode).sort();
      const enKeys = Object.keys(enNode).sort();
      assert.deepEqual(enKeys, viKeys, `Key mismatch at ${pathPrefix}`);
      for (const k of viKeys) {
        compareTrees(viNode[k], enNode[k], `${pathPrefix}.${k}`);
      }
    };

    compareTrees(i18nMod.resources.vi, i18nMod.resources.en, 'i18n');

    // Deterministic simulation produces identical mechanical numbers regardless of UI locale
    const runSeedInLocale = (locale) => {
      i18nMod.setLocale(locale);
      const save = protocol.createDefaultSaveData(1_000_000);
      let s = sim.createInitialMatchState({ matchSeed: 2026, chapterId: 2, mode: 'CAMPAIGN' });
      s = sim.applyMatchAction(s, { type: 'SUMMON', preferredWeaponId: 'duck' }, save, 0).state;
      for (let i = 0; i < 15; i += 1) {
        s = sim.stepSimulation(s, 100, save).state;
      }
      return {
        gold: s.gold,
        totalDamageDealt: s.totalDamageDealt,
        enemies: s.enemies.map((e) => ({ id: e.id, hp: e.hp, x: e.x, y: e.y })),
        projectilesCount: s.projectiles.length,
      };
    };

    const runVi = runSeedInLocale('vi');
    const runEn = runSeedInLocale('en');
    i18nMod.setLocale('vi');
    assert.deepEqual(runEn, runVi, 'Simulation state diverged between vi and en locales!');

    // Worker /api/daily?lang=vi vs ?lang=en returns same seed/chapter/mod with localized strings
    const dummyEnv = {
      DB: { prepare: () => ({ bind: () => ({ all: async () => ({ results: [] }) }) }) },
      STATE_SECRET: 's',
      ASSETS: { fetch: async () => new Response('ok') },
    };
    const dummyCtx = { waitUntil() {}, passThroughOnException() {} };
    const dailyVi = await (
      await workerMod.default.fetch(new Request('https://t.local/api/daily?lang=vi'), dummyEnv, dummyCtx)
    ).json();
    const dailyEn = await (
      await workerMod.default.fetch(new Request('https://t.local/api/daily?lang=en'), dummyEnv, dummyCtx)
    ).json();

    assert.equal(dailyVi.daily.seed, dailyEn.daily.seed);
    assert.equal(dailyVi.daily.chapterId, dailyEn.daily.chapterId);
    assert.equal(dailyVi.daily.modifierCardId, dailyEn.daily.modifierCardId);
    assert.notEqual(dailyVi.daily.title, dailyEn.daily.title);
  });

  it('tracks in-match kill EXP, levels up with queued card picks, and keeps FTUE cardless', () => {
    const save = protocol.createDefaultSaveData(1_000_000);
    let state = sim.createInitialMatchState({ matchSeed: 777, chapterId: 1, mode: 'CAMPAIGN' });
    assert.equal(state.matchLevel, 1);
    assert.equal(state.matchExp, 0);
    assert.equal(state.matchNextExp, 80);

    // 7 regular (7*12=84) + 1 boss (55) = 139 EXP -> Lv.2 + 59 EXP leftover
    state.enemies = [
      ...Array.from({ length: 7 }, (_, i) => ({
        id: `exp_e${i}`,
        defId: 'roach',
        name: 'Gián',
        svgPath: '/assets/enemies/enemy_roach.svg',
        hp: 0,
        maxHp: 50,
        speed: 0.05,
        armor: 0,
        isBoss: false,
        pathProgress: 0.2,
        x: 100,
        y: 100,
        statuses: {},
        stunUntilMs: 0,
      })),
      {
        id: 'exp_boss',
        defId: 'boss_cat',
        name: 'Mèo',
        svgPath: '/assets/enemies/boss_cat.svg',
        hp: 0,
        maxHp: 500,
        speed: 0.03,
        armor: 0,
        isBoss: true,
        pathProgress: 0.2,
        x: 120,
        y: 100,
        statuses: {},
        stunUntilMs: 0,
      },
    ];

    const step1 = sim.stepSimulation(state, 50, save, 1000);
    assert.equal(step1.state.matchLevel, 2);
    assert.equal(step1.state.matchExp, 59);
    assert.equal(step1.state.matchNextExp, sim.getExpForNextLevel(2));
    assert.equal(step1.state.pendingVoteOptions?.length, 3);
    assert.ok(step1.combatEvents.some((ev) => ev.type === 'LEVEL_UP' && ev.level === 2));

    // Multiple level-ups in one step queue additional card prompts via pendingLevelUps
    let multiState = { ...step1.state, pendingVoteOptions: undefined, pendingLevelUps: 0 };
    multiState.enemies = Array.from({ length: 12 }, (_, i) => ({
      id: `multi_${i}`,
      defId: 'boss_cat',
      name: 'Boss',
      svgPath: '/assets/enemies/boss_cat.svg',
      hp: 0,
      maxHp: 500,
      speed: 0.03,
      armor: 0,
      isBoss: true,
      pathProgress: 0.2,
      x: 100,
      y: 100,
      statuses: {},
      stunUntilMs: 0,
    }));
    const step2 = sim.stepSimulation(multiState, 50, save, 2000);
    assert.ok(step2.state.matchLevel >= 4);
    assert.equal(step2.state.pendingVoteOptions?.length, 3);
    assert.ok((step2.state.pendingLevelUps ?? 0) >= 1);

    const pick1 = sim.applyMatchAction(
      step2.state,
      { type: 'VOTE_CARD', cardId: step2.state.pendingVoteOptions[0].id },
      save,
      2100,
    );
    assert.equal(pick1.ok, true);
    assert.equal(pick1.state.pendingVoteOptions?.length, 3, 'Queued level-up should present next 3 cards immediately');

    // FTUE stays free of mid-tutorial card interruptions
    let ftue = sim.createInitialMatchState({ matchSeed: 99, chapterId: 1, mode: 'FTUE' });
    ftue.enemies = multiState.enemies.slice(0, 3);
    const ftueStep = sim.stepSimulation(ftue, 50, save, 1000);
    assert.equal(ftueStep.state.matchLevel, 1);
    assert.equal(ftueStep.state.pendingVoteOptions, undefined);
  });
});
