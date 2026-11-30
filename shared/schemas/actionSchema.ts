import * as v from 'valibot';
import { ALL_WEAPON_IDS } from '../constants';

const WeaponIdSchema = v.picklist(ALL_WEAPON_IDS as [string, ...string[]]);
const ElementSchema = v.picklist(['HEAT', 'COLD', 'WET', 'SPICE', 'SOUND', 'PHYS']);
const PrioritySchema = v.picklist(['FIRST', 'STRONGEST', 'LOWEST_HP']);
const BoardIdxSchema = v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(14));

const OccupiedCellSchema = v.object({
  kind: v.literal('TOWER'),
  towerId: v.pipe(v.string(), v.minLength(1), v.maxLength(32)),
  stars: v.picklist([1, 2, 3, 4]),
  level: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(15)),
  gifted: v.optional(v.boolean()),
  giftedBuffUntilMs: v.optional(v.number()),
  giftedPermBuff: v.optional(v.boolean()),
  targetPriority: PrioritySchema,
});

export const MatchActionSchema = v.variant('type', [
  v.object({
    type: v.literal('SUMMON'),
    preferredWeaponId: v.optional(WeaponIdSchema),
  }),
  v.object({
    type: v.literal('MERGE'),
    fromIndex: v.pipe(v.number(), v.integer(), v.minValue(-1), v.maxValue(14)),
    toIndex: BoardIdxSchema,
    fromReinforcementSlot: v.optional(v.picklist([0, 1])),
  }),
  v.object({
    type: v.literal('MOVE'),
    fromIndex: BoardIdxSchema,
    toIndex: BoardIdxSchema,
    payGoldOverride: v.optional(v.boolean()),
  }),
  v.object({
    type: v.literal('SELL_TOWER'),
    index: BoardIdxSchema,
  }),
  v.object({
    type: v.literal('CLEAN_CLUTTER'),
    index: BoardIdxSchema,
  }),
  v.object({
    type: v.literal('CALL_WAVE_EARLY'),
  }),
  v.object({
    type: v.literal('SEND_TOWER'),
    fromIndex: BoardIdxSchema,
    tower: v.optional(OccupiedCellSchema),
  }),
  v.object({
    type: v.literal('RECEIVE_REINFORCEMENT'),
    slotIndex: v.optional(v.picklist([0, 1])),
    tower: OccupiedCellSchema,
    senderName: v.pipe(v.string(), v.minLength(1), v.maxLength(32)),
  }),
  v.object({
    type: v.literal('PARTNER_SHOOT'),
    partnerSlot: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(14))),
    towerId: v.optional(WeaponIdSchema),
    stars: v.optional(v.picklist([1, 2, 3])),
    damage: v.optional(v.pipe(v.number(), v.minValue(1), v.maxValue(50_000))),
    element: v.optional(ElementSchema),
  }),
  v.object({
    type: v.literal('SEND_GOLD'),
    amount: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(500)),
  }),
  v.object({
    type: v.literal('FUND_CANNON'),
    amount: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(50)),
  }),
  v.object({
    type: v.literal('BONK'),
    senderName: v.optional(v.string()),
  }),
  v.object({
    type: v.literal('VOTE_CARD'),
    cardId: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
  }),
  v.object({
    type: v.literal('REROLL_VOTE'),
  }),
  v.object({
    type: v.literal('ULTIMATE'),
  }),
  v.object({
    type: v.literal('SET_PRIORITY'),
    index: BoardIdxSchema,
    priority: PrioritySchema,
  }),
  v.object({
    type: v.literal('AUTO_MERGE_TICK'),
  }),
  v.object({
    type: v.literal('PING'),
    senderName: v.optional(v.string()),
  }),
]);
