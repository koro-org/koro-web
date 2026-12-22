import { withLongNames } from './long-names';
import { startMockApi } from './mock-api';

/** Uzun adlı API taklidi ayrı süreçte: saati durmuş (`frozen-clock.mjs`), durum tutmaz, öteki testlerden bağımsız (WEB-206). */
await startMockApi(Number(process.env.PORT), { transform: withLongNames, stateless: true });
