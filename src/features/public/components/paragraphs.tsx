/** Düz metin açıklamayı paragraflara böler (boş satır = yeni paragraf). HTML yorumlanmaz. */
export function Paragraphs({ text }: { text?: string }) {
  const parts = (text ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.map((p, i) => <p key={i}>{p}</p>);
}
