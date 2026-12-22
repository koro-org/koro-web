/**
 * Gerçek backend'li uçtan uca testlerin (WEB-055) ortak ayarları. Yığın `scripts/e2e-real-stack.sh` ile kalkar
 * (koro-backend `loadtest/compose.yaml` + `e2e-real/compose.yaml`): Go API `127.0.0.1:8080`, Mailpit `127.0.0.1:8025`.
 * Next üretim sunucusu `WEB_PORT`'ta; tarayıcı yalnız kenar vekiline (`EDGE_PORT`, üretimdeki Traefik'in yerine:
 * `/api/v1/*` → Go, gerisi → Next) gider, böylece oturum cookie'si ve aynı origin davranışı üretimdeki gibidir.
 */
export const EDGE_PORT = Number(process.env.E2E_REAL_PORT ?? 3000);
export const WEB_PORT = Number(process.env.E2E_REAL_WEB_PORT ?? 3100);
/** `localhost` (127.0.0.1 değil): Chromium `__Host-` Secure cookie'yi yalnız `localhost`'ta http üzerinden yazar. */
export const BASE_URL = `http://localhost:${EDGE_PORT}`;
export const API_URL = (process.env.E2E_REAL_API_URL ?? 'http://127.0.0.1:8080').replace(
  /\/+$/,
  '',
);
export const MAILPIT_URL = (process.env.E2E_REAL_MAILPIT_URL ?? 'http://127.0.0.1:8025').replace(
  /\/+$/,
  '',
);

/**
 * SeaweedFS (S3 API; yığında `127.0.0.1:8333`) ve yığının bucket'ları (koro-backend `.env.example` `S3_BUCKET_*`,
 * `loadtest/compose.yaml` `seaweedfs-buckets`). Kenar vekili bu bucket yollarını depolamaya geçirir (WEB-064).
 */
export const STORAGE_URL = (process.env.E2E_REAL_STORAGE_URL ?? 'http://127.0.0.1:8333').replace(
  /\/+$/,
  '',
);
export const STORAGE_BUCKETS = ['koro-quarantine-dev', 'koro-files-dev'] as const;

/** Demo hesaplarının sentetik parolası (`koro seed demo -password`; koro-backend `loadtest/compose.yaml`). Sır değil. */
export const DEMO_PASSWORD = process.env.KORO_DEMO_PASSWORD ?? 'demo-demo-demo-demo-2026';

/** Demo verisinin iyi bilinen hesapları (koro-backend `db/seed/seed.go`). Kişisel veri değil, `@example.test`. */
export const DEMO = {
  student: 'demo.ogrenci@example.test',
  clubAdmin: 'demo.kulup@example.test',
  companyOwner: 'demo.sirket@example.test',
  recruiter: 'demo.ik@example.test',
  /** Üçüncü üniversitenin temsilcisi: seed'in tek sahiplenilmemiş kulübü bu üniversitede (`db/seed/build.go`). MFA'lı rol. */
  unclaimedClubRep: 'demo.temsilci3@example.test',
  /** Platform yöneticisi: demo parolası yok (06 H-66); parola sıfırlama + TOTP ile açılır. */
  admin: 'demo.yonetici1@example.test',
  /** İkinci platform yöneticisi: yalnız 17 kullanır (öteki dosyaların yöneticisiyle TOTP adımı çakışmasın). */
  admin2: 'demo.yonetici2@example.test',
  /** Veri koruma sorumlusu (KVKK talepleri): parola sıfırlama + TOTP ile açılır. */
  dpo: 'demo.kvkk@example.test',
  /** Finans yöneticileri (dört göz için iki kişi; WEB-060): yöneticiler gibi parola sıfırlama + TOTP ile açılır. */
  finance1: 'demo.finans1@example.test',
  finance2: 'demo.finans2@example.test',
} as const;

/** Koşuya özgü ek: yeni hesaplar, segment ve konu adları her koşuda farklı olsun (yerel tekrar koşu dahil). */
export const RUN = `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
