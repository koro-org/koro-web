import { setNonce } from 'get-nonce';

/**
 * Tarayıcıda eklenen `<style>` etiketlerinin CSP nonce'u (WEB-093). CSP `style-src 'self' 'nonce-…'` (unsafe-inline
 * yok): Radix Dialog/Sheet/AlertDialog ve açılır menü, sayfa kaydırmasını kilitlerken `react-remove-scroll-bar`
 * üzerinden `<head>`'e bir `<style>` ekler. Nonce'suz etiket engellenir (konsolda CSP ihlali, kaydırma kilidi
 * çalışmaz). Bu kütüphane nonce'u `get-nonce`'tan okur; burada sayfanın kendi nonce'u verilir.
 *
 * Nonce, Next'in istek başına nonce'lu `<script>` etiketlerinden okunur (`proxy.ts` → CSP başlığı → Next). Tarayıcı
 * nonce özniteliğini DOM'da boşaltır ("nonce hiding"), değer `HTMLElement.nonce` özelliğinde kalır. Yeni bir sır
 * açılmaz: sayfadaki her betik bu değeri zaten okuyabilir. Sunucuda (document yok) ve nonce bulunamazsa işlem yapmaz;
 * sonraki çağrı yeniden dener.
 *
 * Satır içi `style=""` öznitelikleri nonce ile açılamaz: Radix'in konumlama stilleri istemcide CSSOM ile yazılır
 * (CSP kapsamında değil); sunucuda `style` basan primitive'ler (Tabs, Select, Checkbox, Switch, Toast görünümü)
 * kullanılmaz ya da yalnız istemcide çizilir (`components/ui` başlık yorumları).
 */
let applied = false;

export function ensureStyleNonce(doc: Document | undefined = globalThis.document): boolean {
  if (applied) return true;
  if (!doc) return false;
  const script = doc.querySelector<HTMLScriptElement>('script[nonce]');
  const nonce = script?.nonce || script?.getAttribute('nonce') || '';
  if (!nonce) return false;
  setNonce(nonce);
  applied = true;
  return true;
}
