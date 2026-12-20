/**
 * Etkinliğin kayıt formu durumu (WEB-177, R-008 E8): taslağa dönen yönetici sıradaki adımı bundan okur. Go kayıt
 * isteyen etkinliği ancak yayımlanmış bir form sürümüyle yayımlar (422 `events.form_required`).
 *
 * - `none`: hiç yayımlanmış sürüm yok → önce "Kayıt formunu hazırla".
 * - `published`: güncel sürüm numarası; taslakta sonradan yapılan değişiklikler yeni sürüm yayımlanana dek kullanılmaz.
 * - `unknown`: okunamadı → "sürüm yok" sonucuna varılmaz, yayımlama düğmesi kalır, karar Go'nun.
 */
export type FormState =
  { kind: 'none' } | { kind: 'published'; version: number } | { kind: 'unknown' };

export function formStateOf(draft: { current_version_no?: number }): FormState {
  return draft.current_version_no
    ? { kind: 'published', version: draft.current_version_no }
    : { kind: 'none' };
}
