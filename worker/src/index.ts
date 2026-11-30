import { MatchmakerDO } from './do/MatchmakerDO';
import { MatchRoomDO } from './do/MatchRoomDO';
import { createWorkerApp } from './app';
import type { Env } from './types';

export { MatchmakerDO, MatchRoomDO };
export type { Env };

const app = createWorkerApp();

export default {
  fetch: app.fetch,
};
