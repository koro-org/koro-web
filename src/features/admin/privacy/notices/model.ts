import type { NoticeDTO } from '@/lib/api/generated/model';

/**
 * Aydınlatma / rıza / kullanım koşulları metni sürümlerinin gösterim kuralları (WEB-018; 03 §5.5 `consent.notice.manage`;
 * saf, birim testli). Yayın ve emeklilik Go'dadır: yayımlanan sürüm aynı tür + amaç + kitle + dildeki yayımlı sürümü
 * aynı adımda emekli eder ve bir daha değişmez; emekli sürüm yeniden yayımlanmaz (kanıt olarak okunur kalır).
 *
 * **Kullanım koşulları (BE-124):** yeni `terms_of_use` sürümü yayımlanınca okurlarına uygulama içi + e-posta bildirimi
 * gider, kabul etmemiş kullanıcının yazma istekleri en geç bir dakika içinde kapanır ve uygulamada kabul kapısına
 * düşer. Yayın formu bunu ayrı ve açık bir uyarıyla ister (`publishImpact`).
 */
export type NoticeStep = 'publish' | 'retire';

export function noticeSteps(n: Pick<NoticeDTO, 'status'>): NoticeStep[] {
  if (n.status === 'draft') return ['publish'];
  if (n.status === 'published') return ['retire'];
  return [];
}

export type PublishImpact = 'terms' | 'consent' | 'notice';

export function publishImpact(n: Pick<NoticeDTO, 'kind'>): PublishImpact {
  if (n.kind === 'terms_of_use') return 'terms';
  return n.kind === 'consent_text' ? 'consent' : 'notice';
}

/** Rıza metni tam bir amaca bağlıdır; diğer türler amaç taşımaz (Go 422 `consent.invalid_notice`). */
export function needsPurpose(kind: string | undefined): boolean {
  return kind === 'consent_text';
}

/** Gösterim: `body_md` olduğu gibi, boş satırla ayrılmış düz paragraflar (Markdown işlenmez; `NoticeText` ile aynı). */
export function noticeParagraphs(body: string): string[] {
  return body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}
