/**
 * Üniversite e-posta alan adı (WEB-015; saf, birim testli). Alan adı Go ucunun **yol** parametresidir
 * (`/admin/universities/{id}/email-domains/{domain}`); Orval yol yardımcısı değeri kodlamaz, bu yüzden istekten önce
 * katı biçim denetimi yapılır (yol enjeksiyonu yok): küçük harf, etiketler harf/rakam/tire, `.edu.tr` ile biter,
 * en çok 253 karakter. Asıl kural Go'da (`.edu.tr`, başka üniversitenin alan adı 409 `directory.domain_taken`).
 */
const LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
const EDU_TR_DOMAIN = new RegExp(`^(?:${LABEL}\\.)+edu\\.tr$`);

export const EMAIL_DOMAIN_MAX = 253;

export function normalizeEduDomain(value: string): string | undefined {
  const domain = value.trim().toLowerCase();
  return domain.length <= EMAIL_DOMAIN_MAX && EDU_TR_DOMAIN.test(domain) ? domain : undefined;
}
