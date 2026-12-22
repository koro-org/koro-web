/**
 * Sunucu sürecinin saatini takımın saatine alır (`e2e/clock.ts`): `node --import ./e2e/clock-preload.mjs`.
 * `E2E_CLOCK=frozen` saati o anda durdurur (WEB-206 metin sığma ölçümü).
 */
import { CLOCK_OFFSET, E2E_NOW, setClock } from './clock.ts';

setClock(
  process.env.E2E_CLOCK === 'frozen' ? { frozenAt: Date.parse(E2E_NOW) } : { offset: CLOCK_OFFSET },
);
