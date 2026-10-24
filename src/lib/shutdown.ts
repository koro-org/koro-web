/**
 * Kesintisiz kapanış (teknik rapor §4.4: SIGTERM'de 10–30 sn boşaltma; Go'daki `/readyz` deseninin eşi).
 *
 * Swarm görevi durdururken SIGTERM gönderir, ama Traefik görevi yük dengeleyiciden ancak kendi sağlık
 * denetimi (`/healthz`, 10 sn'de bir) ya da Swarm sağlayıcısının yenilemesiyle çıkarır. Next'in kendi SIGTERM
 * işleyicisi dinleyiciyi hemen kapattığı için bu arada gelen istekler 502 alırdı. Bu yüzden:
 *
 *   SIGTERM → `/healthz` 503 (boşaltılıyor) → `delayMs` boyunca isteklere hizmet sürer
 *           → Next'in kendi işleyicisi çağrılır: yeni bağlantı almaz, süren istekleri bitirir, 143 ile çıkar.
 *
 * Next işleyicilerini (`process.on('SIGTERM')`) `instrumentation.register`'dan ÖNCE kaydediyor
 * (next/dist/server/lib/start-server.js); burada onları devralıp gecikmeli çağırıyoruz. Devralacak işleyici
 * yoksa (Next sırası değişirse) gecikmeden sonra süreç kendisi çıkar; Next'inki zaten çalıştıysa davranış
 * Next varsayılanına döner, bozulmaz. `NEXT_MANUAL_SIG_HANDLE` kullanılmaz (Next'in boşaltmasını kaybederdik).
 *
 * Durum `globalThis` üzerinde: instrumentation ve route handler'lar ayrı paketlenir, modül değişkeni
 * paylaşılmaz.
 */
const STATE = Symbol.for('koro.web.shutdown');

type State = { draining: boolean; installed: boolean };

function state(): State {
  const g = globalThis as typeof globalThis & { [STATE]?: State };
  g[STATE] ??= { draining: false, installed: false };
  return g[STATE];
}

/** Kapanış başladıysa true (`/healthz` 503 döner). */
export function isDraining(): boolean {
  return state().draining;
}

type Signal = 'SIGTERM' | 'SIGINT';
type Listener = (signal: Signal) => void;

/** `process`'in burada kullanılan kısmı (testte sahte nesne). */
export type SignalTarget = {
  listeners(event: Signal): Listener[];
  removeListener(event: Signal, listener: Listener): unknown;
  on(event: Signal, listener: Listener): unknown;
  exit(code: number): never | void;
};

export type ShutdownOptions = {
  delayMs: number;
  target?: SignalTarget;
  setTimer?: (fn: () => void, ms: number) => unknown;
  log?: (message: string) => void;
};

const SIGNALS: Signal[] = ['SIGTERM', 'SIGINT'];

/** Kapanış işleyicisini kurar (süreç başına bir kez; ikinci çağrı bir şey yapmaz). */
export function installGracefulShutdown({
  delayMs,
  target = process as unknown as SignalTarget,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  log = (m) => console.warn(m),
}: ShutdownOptions): void {
  const s = state();
  if (s.installed) return;
  s.installed = true;

  for (const signal of SIGNALS) {
    const inherited = target.listeners(signal);
    for (const l of inherited) target.removeListener(signal, l);

    let started = false;
    target.on(signal, () => {
      if (started) return; // kabuktan çift sinyal
      started = true;
      s.draining = true;
      log(`koro-web: ${signal} alındı; ${delayMs} ms boşaltma, sonra kapanış`);
      setTimer(() => {
        if (inherited.length === 0) {
          target.exit(0);
          return;
        }
        for (const l of inherited) l(signal);
      }, delayMs);
    });
  }
}

/** Yalnız testlerde. */
export function resetShutdownForTests() {
  const s = state();
  s.draining = false;
  s.installed = false;
}
