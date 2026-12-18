/**
 * Gönderim sürerken formun kilidi (WEB-139). İstek formun gönderim anındaki değerleriyle gider; yanıt beklenirken
 * yapılan düzenleme ona girmez ve başarıda kaybolur (sayfa değişir ya da form "kaydedildi" sayılır). Bu yüzden istek
 * bitene dek alanlar, seçimler ve adım düğmeleri `inert`'tir: tıklanmaz, odak almaz.
 *
 * Odak yerinde kalır: gönderen düğme (`aria-disabled`, "Gönderiliyor…") kilitlenmez; Enter ile gönderilen metin alanı
 * `readOnly` olur. `disabled` kullanılmaz: odağı düşürür ve react-hook-form devre dışı alanı değerlerden çıkarır. Canlı
 * bölgeler (`status`, `alert`) duyurulmaya devam eder. Dönen işlev kilidi kaldırır; yinelenirse etkisizdir.
 */
export function lockForm(form: HTMLFormElement, submitter?: HTMLElement | null): () => void {
  const undo: (() => void)[] = [];
  const active = form.contains(document.activeElement) ? document.activeElement : null;
  const typing = isTextControl(active) ? active : null;
  const keep = typing ?? submitter ?? form.querySelector<HTMLElement>('button[type=submit]');
  if (typing && !typing.readOnly) {
    typing.readOnly = true;
    undo.push(() => (typing.readOnly = false));
  }
  if (active && keep && active !== keep) keep.focus();
  // Korunan öğeden forma kadar her düzeyde kardeşler kilitlenir.
  let node: Element = keep && form.contains(keep) ? keep : form;
  if (node === form) lockChildren(form, null, undo);
  while (node !== form) {
    const parent: Element = node.parentElement!;
    lockChildren(parent, node, undo);
    node = parent;
  }
  return () => undo.splice(0).forEach((restore) => restore());
}

function lockChildren(parent: Element, except: Element | null, undo: (() => void)[]) {
  for (const child of parent.children) {
    if (child === except || child.hasAttribute('inert') || child.matches(LIVE)) continue;
    child.setAttribute('inert', '');
    undo.push(() => child.removeAttribute('inert'));
  }
}

const LIVE = '[role="status"], [role="alert"], [aria-live]';

const NOT_TEXT = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

function isTextControl(el: Element | null): el is HTMLInputElement | HTMLTextAreaElement {
  return (
    el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NOT_TEXT.has(el.type))
  );
}
