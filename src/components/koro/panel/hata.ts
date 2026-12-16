import { ApiError } from '@/lib/api/http';

const ISTEK_ONEKI = 'urn:koro:request:';

/** Go problem'inin istek kimliği (`instance` = `urn:koro:request:<id>`); yoksa `undefined`. Kişisel veri taşımaz. */
export function istekKimligi(error: unknown): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const instance = error.problem?.instance;
  return typeof instance === 'string' && instance.startsWith(ISTEK_ONEKI)
    ? instance.slice(ISTEK_ONEKI.length)
    : undefined;
}

/**
 * Bölüm hatası mı (yerinde "Yüklenemedi." kartı): Go 5xx ya da ağ. 401 (girişe yönlenir), 403/404 (sayfa kapısı) ve
 * Next'in yönlendirme/notFound sinyalleri yeniden fırlatılmalıdır.
 */
export function bolumHatasiMi(error: unknown): boolean {
  if (error instanceof ApiError) return error.status >= 500;
  return error instanceof TypeError;
}
