import { z } from 'zod';

import { CompanyDTOTaxIdKind } from '@/lib/api/generated/model';

/**
 * Şirketin vergi kimliği (BE-165, Q-45; WEB-054). Kayıtta zorunlu: tüzel kişi **VKN** (`tax_no`, 10 hane) ya da şahıs
 * şirketi sahibinin **TCKN**'si (`tckn`, 11 hane) + vergi dairesi (`tax_office`); eksikse Go 422
 * `orgs.tax_id_required` (alan hatası `body.tax_no` / `body.tax_office`), sağlama basamağı tutmazsa 422 `body.tax_no` /
 * `body.tckn`. İstemcide yalnız **biçim** denetlenir (ayırıcılar atılınca 10 / 11 rakam): yanlış yazılan numara istek
 * gitmeden söylenir; sağlama algoritması Go'dadır (kural kopyası yok).
 *
 * Türü seçen radyo (`tax_id_kind`) yalnız formdadır, gövdeye girmez: gövdeye seçilen türün tek alanı gider (`taxIdBody`),
 * ikisi birden asla (Go 422). KVKK: TCKN Go'da yalnız doğrulanır, saklanmaz ve hiçbir yanıtta dönmez (06 H-60); web de
 * onu yalnız formun girdisinde ve o isteğin gövdesinde tutar, ön doldurmaz, göstermez.
 */
export const TAX_ID_KINDS = Object.values(CompanyDTOTaxIdKind);
export type TaxIdKind = (typeof TAX_ID_KINDS)[number];

const DIGITS: Record<TaxIdKind, number> = { vkn: 10, tckn: 11 };

/** Türün numara alanı (gövde ve Go'nun hata konumu `body.<alan>`). */
export const TAX_ID_FIELD = { vkn: 'tax_no', tckn: 'tckn' } as const satisfies Record<
  TaxIdKind,
  string
>;

/** Biçim dışı numara iletisi (çeviri anahtarı, türe göre). */
export const TAX_ID_FORMAT_KEY: Record<TaxIdKind, string> = {
  vkn: 'company.taxId.vknFormat',
  tckn: 'company.taxId.tcknFormat',
};

/** Go'nun yok saydığı ayırıcıları (boşluk, nokta, tire) atar: `123.456 78-90` → `1234567890`. */
export function compactTaxId(raw: string): string {
  return raw.replace(/[\s.-]/g, '');
}

/** Biçim ön denetimi: ayırıcılar atılınca türün hane sayısı kadar rakam (sağlama Go'da). */
export function isTaxIdFormat(kind: TaxIdKind, raw: string): boolean {
  return new RegExp(`^\\d{${DIGITS[kind]}}$`).test(compactTaxId(raw));
}

export function isTaxIdKind(value: unknown): value is TaxIdKind {
  return TAX_ID_KINDS.includes(value as TaxIdKind);
}

/** Formun vergi kimliği değerleri (radyo + iki numara girdisi; yalnız seçilen türünki kullanılır). */
export type TaxIdValues = { tax_id_kind: string; tax_no?: string; tckn?: string };

/**
 * Seçilen türün numarasını denetler (`superRefine` gövdesi). `required`: kayıtta numara zorunlu; düzenlemede boş =
 * değişmez, ama tür değiştirildiyse (`currentKind` dışında) yeni türün numarası istenir.
 */
export function checkTaxId(
  values: TaxIdValues,
  ctx: z.RefinementCtx,
  { required, currentKind }: { required: boolean; currentKind?: TaxIdKind },
) {
  const kind = values.tax_id_kind;
  if (!isTaxIdKind(kind)) {
    if (required)
      ctx.addIssue({ code: 'custom', path: ['tax_id_kind'], message: 'forms.errors.choose' });
    return;
  }
  const field = TAX_ID_FIELD[kind];
  const raw = (values[field] ?? '').trim();
  if (raw === '') {
    if (required || (currentKind !== undefined && kind !== currentKind)) {
      ctx.addIssue({ code: 'custom', path: [field], message: 'forms.errors.required' });
    }
    return;
  }
  if (!isTaxIdFormat(kind, raw)) {
    ctx.addIssue({ code: 'custom', path: [field], message: TAX_ID_FORMAT_KEY[kind] });
  }
}

/**
 * `superRefine` seçeneği: vergi kimliği denetimi formun öteki alanları hatalıyken de koşar (Zod varsayılanı atlar), hata
 * özeti bütün eksikleri bir kerede göstersin. Yalnız vergi alanlarının kendi biçim hatası varsa atlanır.
 */
export const TAX_ID_CHECK: z.core.$ZodSuperRefineParams = {
  when: (payload) =>
    !payload.issues.some((issue) =>
      ['tax_id_kind', 'tax_no', 'tckn'].includes(String(issue.path?.[0])),
    ),
};

/**
 * Gövdenin vergi kimliği kısmı: seçilen türün sadeleşmiş numarası (boşsa hiç). Öteki türün girdisi (kullanıcı türü
 * değiştirmeden önce yazmış olabilir) gönderilmez.
 */
export function taxIdBody(values: TaxIdValues): { tax_no?: string; tckn?: string } {
  const kind = values.tax_id_kind;
  if (!isTaxIdKind(kind)) return {};
  const field = TAX_ID_FIELD[kind];
  const number = compactTaxId(values[field] ?? '');
  return number ? { [field]: number } : {};
}
