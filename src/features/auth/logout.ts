import { LOGOUT_WEB_PUSH_TIMEOUT_MS, removeWebPush, withTimeout } from '@/features/web-push/client';
import { deleteCurrentSession } from '@/lib/api/generated/endpoints/identity/identity';
import { ApiError } from '@/lib/api/http';

/** Oturum neden kapatılamadı: Go'ya ulaşılamadı ya da Go isteği yerine getirmedi (5xx, sınır …). */
export type LogoutFailure = 'network' | 'server';

/** Yanıtsız bağlantıda kişi oturumlu ekranda beklemesin; geç kapanan oturum yeniden denemede 401 verir. */
const LOGOUT_TIMEOUT_MS = 10_000;

/**
 * Oturumu Go'da kapatır (`deleteCurrentSession`); önce bu tarayıcının web push kaydı silinir (WEB-058). Zaten geçersiz
 * oturum (401) kapanmış sayılır. Ham istek: TanStack mutation'ı bağlantı yokken istek atmadan bekler, hata da vermez.
 */
export async function closeSession(): Promise<LogoutFailure | undefined> {
  await withTimeout(removeWebPush(), LOGOUT_WEB_PUSH_TIMEOUT_MS).catch(() => undefined);
  try {
    const closed = await withTimeout(
      deleteCurrentSession().then(() => true),
      LOGOUT_TIMEOUT_MS,
    );
    return closed ? undefined : 'network';
  } catch (error) {
    if (!(error instanceof ApiError)) return 'network';
    return error.status === 401 ? undefined : 'server';
  }
}

/**
 * Tamamlanamayan çıkışın izi (WEB-223): yalnız bu sekmenin `sessionStorage`'ında, yalnız nedeni. Geri tuşu daha önce
 * yüklenmiş bir sayfayı açarsa orada da kişisel veri yerine çıkış ekranı görünür. Sayfa yenilenirse iz silinir: oturum
 * gerçekten açıktır, sayfa da öyle görünür.
 */
const STORAGE_KEY = 'koro.logout.unfinished';

export function unfinishedLogout(): LogoutFailure | undefined {
  try {
    const value = window.sessionStorage.getItem(STORAGE_KEY);
    return value === 'network' || value === 'server' ? value : undefined;
  } catch {
    return undefined;
  }
}

export function markUnfinishedLogout(failure: LogoutFailure | undefined): void {
  try {
    if (failure) window.sessionStorage.setItem(STORAGE_KEY, failure);
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Depo kapalı: ekran bu belgede yine durur.
  }
}

/** Bu belge geri ya da ileri tuşuyla mı yüklendi. */
function openedFromHistory(): boolean {
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return entry?.type === 'back_forward';
}

/** Geri tuşuyla dönülen (yeniden yüklenen ya da tarayıcının bellekten açtığı) sayfada yarım kalmış çıkışı bildirir. */
export function watchUnfinishedLogout(onFound: (failure: LogoutFailure) => void): () => void {
  const check = () => {
    const failure = unfinishedLogout();
    if (failure) onFound(failure);
  };
  if (openedFromHistory()) check();
  else markUnfinishedLogout(undefined);
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) check();
  };
  window.addEventListener('pageshow', onPageShow);
  return () => window.removeEventListener('pageshow', onPageShow);
}
