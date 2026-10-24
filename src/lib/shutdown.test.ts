import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  installGracefulShutdown,
  isDraining,
  resetShutdownForTests,
  type SignalTarget,
} from './shutdown';

type Listener = (signal: 'SIGTERM' | 'SIGINT') => void;

/** process'in sinyal kısmının sahtesi. */
function fakeProcess(initial: Partial<Record<'SIGTERM' | 'SIGINT', Listener[]>> = {}) {
  const map = new Map<string, Listener[]>([
    ['SIGTERM', [...(initial.SIGTERM ?? [])]],
    ['SIGINT', [...(initial.SIGINT ?? [])]],
  ]);
  const exit = vi.fn();
  const target: SignalTarget = {
    listeners: (e) => [...(map.get(e) ?? [])],
    removeListener: (e, l) =>
      map.set(
        e,
        (map.get(e) ?? []).filter((x) => x !== l),
      ),
    on: (e, l) => map.set(e, [...(map.get(e) ?? []), l]),
    exit,
  };
  const emit = (e: 'SIGTERM' | 'SIGINT') => (map.get(e) ?? []).forEach((l) => l(e));
  return { target, emit, exit, count: (e: string) => map.get(e)?.length ?? 0 };
}

function timers() {
  const queue: { fn: () => void; ms: number }[] = [];
  return {
    setTimer: (fn: () => void, ms: number) => queue.push({ fn, ms }),
    queue,
    flush: () => queue.splice(0).forEach((t) => t.fn()),
  };
}

afterEach(() => resetShutdownForTests());

describe('installGracefulShutdown', () => {
  it('Next’in işleyicisini devralır: SIGTERM → boşaltma → gecikme sonra Next kapanışı', () => {
    const next = vi.fn();
    const p = fakeProcess({ SIGTERM: [next] });
    const t = timers();
    installGracefulShutdown({
      delayMs: 15_000,
      target: p.target,
      setTimer: t.setTimer,
      log: () => {},
    });

    expect(p.count('SIGTERM')).toBe(1); // yalnız bizimki
    expect(isDraining()).toBe(false);

    p.emit('SIGTERM');
    expect(isDraining()).toBe(true);
    expect(next).not.toHaveBeenCalled(); // gecikme bitmeden Next dinleyiciyi kapatmaz
    expect(t.queue[0]?.ms).toBe(15_000);

    t.flush();
    expect(next).toHaveBeenCalledWith('SIGTERM');
    expect(p.exit).not.toHaveBeenCalled(); // çıkışı Next yapar (süren istekleri bitirerek)
  });

  it('çift sinyalde tek zamanlayıcı', () => {
    const p = fakeProcess({ SIGTERM: [vi.fn()] });
    const t = timers();
    installGracefulShutdown({ delayMs: 1, target: p.target, setTimer: t.setTimer, log: () => {} });
    p.emit('SIGTERM');
    p.emit('SIGTERM');
    expect(t.queue).toHaveLength(1);
  });

  it('devralınacak işleyici yoksa gecikmeden sonra kendisi çıkar', () => {
    const p = fakeProcess();
    const t = timers();
    installGracefulShutdown({ delayMs: 5, target: p.target, setTimer: t.setTimer, log: () => {} });
    p.emit('SIGINT');
    expect(p.exit).not.toHaveBeenCalled();
    t.flush();
    expect(p.exit).toHaveBeenCalledWith(0);
  });

  it('ikinci kurulum bir şey yapmaz', () => {
    const p = fakeProcess({ SIGTERM: [vi.fn()] });
    const opts = { delayMs: 0, target: p.target, setTimer: timers().setTimer, log: () => {} };
    installGracefulShutdown(opts);
    installGracefulShutdown(opts);
    expect(p.count('SIGTERM')).toBe(1);
  });
});
