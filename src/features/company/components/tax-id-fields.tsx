'use client';

import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';

import { RadioGroup, TextField } from '@/components/forms/fields';

import { TAX_ID_KINDS, type TaxIdKind } from '../tax-id';

/**
 * Vergi kimliği girdileri (BE-165, Q-45; WEB-054): tür radyosu (tüzel kişi → VKN, şahıs şirketi → TCKN), seçilen türün
 * numara girdisi ve vergi dairesi. Şirket kaydı (`CompanyCreateForm`) ve şirket bilgileri düzenlemesi
 * (`CompanyDetailsForm`) ortak; kural ve gövde `../tax-id.ts`'te. Numara girdileri otomatik doldurmasız; kayıtlı numara
 * forma ön dolu konmaz (VKN yalnız Go'nun maskeli hâliyle ipucunda, TCKN hiç).
 */
export function useTaxIdLabels() {
  const t = useTranslations('company.taxId');
  return {
    tax_id_kind: t('kind'),
    tax_no: t('taxNo'),
    tckn: t('tckn'),
    tax_office: t('taxOffice'),
  };
}

/** Kayıtlı vergi kimliği (düzenlemede ipucu için): tür ve Go'nun maskeli VKN'si. */
export type CurrentTaxId = { kind?: TaxIdKind; taxNo?: string };

export function TaxIdFields({
  required = false,
  current,
}: {
  /** Kayıtta numara ve vergi dairesi zorunlu; düzenlemede boş numara = değişmez. */
  required?: boolean;
  current?: CurrentTaxId;
}) {
  const t = useTranslations('company.taxId');
  const { control } = useFormContext();
  const kind = useWatch({ control, name: 'tax_id_kind' }) as string;
  const keep = current?.kind !== undefined && current.kind === kind;
  // Düzenlemede tür değiştirildiyse yeni türün numarası gerekir (`checkTaxId`); vergi kimliği hiç olmayan eski şirket
  // diğer alanlarını numarasız da kaydedebilir.
  const numberRequired = required || (current?.kind !== undefined && !keep);
  return (
    <>
      <RadioGroup
        name="tax_id_kind"
        options={TAX_ID_KINDS.map((value) => ({ value, label: t(`kinds.${value}`) }))}
        required
        appearance="satir"
      />
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        {kind === 'vkn' ? (
          <TextField
            name="tax_no"
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            hint={
              keep && current?.taxNo
                ? t('taxNoKeepHint', { current: current.taxNo })
                : keep
                  ? t('taxNoNeverPrefilled')
                  : t('taxNoHint')
            }
            required={numberRequired}
          />
        ) : null}
        {kind === 'tckn' ? (
          <TextField
            name="tckn"
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            hint={
              <>
                {keep ? t('tcknKeepHint') : t('tcknHint')} {t('tcknPrivacy')}
              </>
            }
            required={numberRequired}
          />
        ) : null}
        <TextField name="tax_office" autoComplete="off" required={required} />
      </div>
    </>
  );
}
