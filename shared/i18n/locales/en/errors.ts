import type { ErrorsLocaleShape } from '../vi/errors';

export const enErrors = {
  ACTION_UNAVAILABLE: 'Action is not available right now.',
  NOT_ENOUGH_GOLD: 'Need {{need}} Gold!',
  BOARD_FULL: 'Board is full! Merge towers or clear clutter.',
  INVALID_CELL: 'Invalid board tile!',
  MOVE_ON_COOLDOWN: 'Move on cooldown (pay {{cost}}g to move now)!',
  CANNOT_MERGE_PAIR: 'Towers cannot merge or form a 4★ recipe!',
  REINFORCE_EMPTY: 'Aid slot is empty, wait for teammate delivery (25s)!',
  REINFORCE_COOLDOWN: 'Aid delivery is on a 25s cooldown!',
  REINFORCE_SLOTS_FULL: 'Both teammate Aid slots are full!',
  NO_PENDING_VOTE: 'No active card hand to pick or reroll!',
  ALREADY_REROLLED: 'Already rerolled cards this round!',
  ULTIMATE_NOT_READY: 'Mega Pan gauge is not at 100% yet!',
  COUPLE_MEAL_ALREADY_CLAIMED: 'Already claimed today’s Duo Lunch!',
  INSUFFICIENT_TICKETS: 'Not enough Blind Box tickets!',
  INSUFFICIENT_COINS_OR_DUST: 'Not enough Coins or Dust!',
  STATE_VERSION_CONFLICT: 'Progress was updated on another device.',
  INVALID_SIGNATURE: 'Could not verify save signature. Please sync again.',
  COUPLE_NOT_FOUND: 'Couple code not found.',
  PIN_INVALID: 'PIN must be exactly 4 digits.',
} as const satisfies ErrorsLocaleShape;
