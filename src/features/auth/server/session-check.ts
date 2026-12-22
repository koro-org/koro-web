import 'server-only';

import { headers } from 'next/headers';

import { localePrefix } from '@/i18n/routing';
import { getGetMeUrl, type getMeResponse } from '@/lib/api/generated/endpoints/identity/identity';
import { okData } from '@/lib/api/http';
import { serverFetch, sessionCookieTrace } from '@/lib/api/server';
import { isDocumentRequest } from '@/lib/html-limited-bots';
import {
  LOGIN_PATH,
  NOTIFICATION_OPEN_PATH,
  PAGE_PATH_HEADER,
  safeNextPath,
  SESSION_CHECK_PATH,
} from '@/lib/routes';

/**
 * Sunucu okumasının 401'inden sonra, girişe yönlendirmeden önceki tek oturum denetimi (WEB-208). İkinci adım değişince
 * Go oturuma yeni çerez verir; o sırada eski çerezle yola çıkmış sayfa isteği 401 alır. O istekte yeni çerez yoktur,
 * bu yüzden tarayıcı denetim adresine gönderilir ve oraya güncel çerezle gelir:
 *
 * - Çerez yok ya da 401 alan çerezle aynı → giriş. Döngü olamaz: her tur başka bir çerez ister.
 * - Çerez değişmiş → `getMe` bir kez sorulur; oturum açıksa sayfaya geri, değilse (ya da Go hata verirse) giriş.
 *   Yalnız belge isteğinde: Next istemcisi sayfanın adresini zaten açık sayar, kendi isteğiyle geri dönerse Go'nun
 *   verisi gelmez ve içerik boş kalır. `null` = tarayıcı denetim adresini tam sayfa açsın.
 *
 * Aynı sayfada birden çok okuma 401 alırsa hepsi aynı adrese yönlenir: tek denetim.
 *
 * Bildirim bağlantısının çözücüsü (`/bildirim-ac/…`) de bu denetimden geçer (WEB-215); girişe düşerse bağlantı kaybolmaz
 * (`loginHref`).
 */
const NEXT_PARAM = 'next';
const SEEN_PARAM = 'iz';

/**
 * Giriş (dil öneksiz). Yalnız bildirim bağlantısında dönüş adresi taşır (WEB-061): o adres bir sayfa değildir, okur
 * girişten sonra bildirimin açtığı sayfayı başka türlü bulamaz.
 */
function loginHref(page: string | null | undefined): string {
  const next = safeNextPath(page);
  if (!next.startsWith(`${NOTIFICATION_OPEN_PATH}/`)) return LOGIN_PATH;
  return `${LOGIN_PATH}?${new URLSearchParams({ [NEXT_PARAM]: next })}`;
}

/**
 * 401 alan isteğin yönleneceği yer (dil öneksiz). `page`: dönülecek adres; verilmezse sayfanın kendi adresi. Adres
 * bilinmiyorsa doğrudan giriş.
 */
export async function loginOrSessionCheck(page?: string): Promise<string> {
  const trace = await sessionCookieTrace();
  page ??= (await headers()).get(PAGE_PATH_HEADER) ?? undefined;
  if (!trace || !page) return loginHref(page);
  const query = new URLSearchParams({ [NEXT_PARAM]: page, [SEEN_PARAM]: trace });
  return `${SESSION_CHECK_PATH}?${query}`;
}

/** Denetim adresinin göreli hedefi (dil önekli): sayfa ya da giriş; `null` = önce tam sayfa açılsın. */
export async function resolveSessionCheck(
  request: Request,
  locale: string,
): Promise<string | null> {
  const query = new URL(request.url).searchParams;
  const prefix = localePrefix(locale);
  const next = query.get(NEXT_PARAM);
  const login = `${prefix}${loginHref(next)}`;
  const trace = await sessionCookieTrace();
  const seen = query.get(SEEN_PARAM);
  if (!trace || !seen || trace === seen) return login;
  if (!isDocumentRequest(request.method, request.headers)) return null;
  try {
    okData(await serverFetch<getMeResponse>(getGetMeUrl()));
  } catch {
    return login;
  }
  return `${prefix}${safeNextPath(next)}`;
}
