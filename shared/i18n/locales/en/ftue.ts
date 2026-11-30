import type { FtueLocaleShape } from '../vi/ftue';

export const enFtue = {
  stepBadge: 'Step {{step}}/4',
  step1: 'Tap SUMMON twice ({{count}}/2)',
  step2: 'Drag 2 Ducks (1★) to merge 2★!',
  step3: 'Drag 3★ Fan (Aid 1) onto 3★ Chicken!',
  step4: 'Open your Rookie Gift!',
  skip: 'Skip',
  hintCleanClutter: 'Tap a cluttered tile to unlock space!',
  hintCannon: 'Pool 50g to fire the Shared Cannon!',
  followCoach: 'Follow the highlighted spotlight guide!',
} as const satisfies FtueLocaleShape;
