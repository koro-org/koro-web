'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, RadioGroup, SubmitButton } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { useStepUpGuard } from '@/components/forms/step-up';
import { NoticeText } from '@/features/consent/notice-text';
import { consentNoticeFor, consentProof } from '@/features/consent/notices';
import { useCurrentNotices } from '@/features/consent/use-current-notices';
import { useRouter } from '@/i18n/navigation';
import { useUpdateMyPrivacy } from '@/lib/api/generated/endpoints/students/students';
import type {
  NoticeDTO,
  StudentPrivacyDTO,
  UpdatePrivacyInputBody,
} from '@/lib/api/generated/model';
import { UpdateMyPrivacyBody } from '@/lib/api/generated/zod/students/students.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { useApiForm } from '@/lib/forms/use-api-form';

/**
 * Öğrenci gizlilik ayarları (`updateMyPrivacy`; hepsi varsayılan kapalı). `discoverable` (2. düzey: şirketler
 * anonim profili bulabilir) ve `show_contact_on_grant` (iletişim paylaşımı) **açık rızanın** aynasıdır: açarken
 * gösterilen rıza metninin kanıtı (`consent.discovery_profile` / `consent.contact_info_share`) gönderilir,
 * kapatmak rızayı geri çeker; ayar ve rıza kaydı Go'da tek işlemde değişir. 18 yaş altı bu ikisini açamaz (Go:
 * 422 `students.minor_restricted`). `recommendation_choice` (BE-174 "Senin için" önerileri) rıza aynası değildir.
 * Yalnız değişen alanlar gönderilir.
 */
const B = UpdateMyPrivacyBody.shape;
const RANKING = B.activity_ranking_choice.unwrap().options;
const RECOMMENDATION = B.recommendation_choice.unwrap().options;

/** Ayar → aynası olduğu rıza amacı (backend `internal/students/privacy.go`; amaç kodları consent kataloğunda). */
export const PRIVACY_CONSENT_PURPOSES = {
  discoverable: 'discovery_profile',
  show_contact_on_grant: 'contact_info_share',
} as const;

const schema = z.object({
  discoverable: B.discoverable.unwrap(),
  show_clubs_on_grant: B.show_clubs_on_grant.unwrap(),
  show_contact_on_grant: B.show_contact_on_grant.unwrap(),
  activity_ranking_choice: B.activity_ranking_choice.unwrap(),
  recommendation_choice: B.recommendation_choice.unwrap(),
});

type Values = z.output<typeof schema>;

/** Değişen alanlar + açılan rıza aynalarının kanıtı → `updateMyPrivacy` gövdesi (saf; birim testli). */
export function privacyBody(
  changes: Partial<Values>,
  notices: readonly NoticeDTO[],
): UpdatePrivacyInputBody {
  const consent: NonNullable<UpdatePrivacyInputBody['consent']> = {};
  for (const [setting, purpose] of Object.entries(PRIVACY_CONSENT_PURPOSES)) {
    if (changes[setting as keyof typeof PRIVACY_CONSENT_PURPOSES] !== true) continue;
    const notice = consentNoticeFor(notices, purpose);
    if (!notice) throw new FormMessageError('privacy.settings.noticeUnavailable');
    consent[purpose] = consentProof(notice);
  }
  return { ...changes, ...(Object.keys(consent).length > 0 ? { consent } : {}) };
}

export function PrivacyForm({
  privacy,
  isMinor,
}: {
  privacy: StudentPrivacyDTO;
  isMinor: boolean;
}) {
  const t = useTranslations('privacy.settings');
  const router = useRouter();
  const guard = useStepUpGuard();
  const notices = useCurrentNotices('student');
  const [saved, setSaved] = useState(false);
  const { mutateAsync } = useUpdateMyPrivacy();
  const form = useApiForm(schema, {
    discoverable: privacy.discoverable,
    show_clubs_on_grant: privacy.show_clubs_on_grant,
    show_contact_on_grant: privacy.show_contact_on_grant,
    activity_ranking_choice: privacy.activity_ranking_choice,
    recommendation_choice: privacy.recommendation_choice,
  });
  const text = (purpose: string) => {
    const notice = notices.data ? consentNoticeFor(notices.data, purpose) : undefined;
    return notice ? <NoticeText notice={notice} summary={t('readText')} /> : null;
  };

  return (
    <ApiForm
      id="privacy"
      form={form}
      labels={{
        discoverable: t('discoverable'),
        show_contact_on_grant: t('showContact'),
        show_clubs_on_grant: t('showClubs'),
        activity_ranking_choice: t('ranking'),
        recommendation_choice: t('recommendation'),
      }}
      submit={(values) =>
        guard(async () => {
          setSaved(false);
          const changes = dirtyValues(values, form.formState.dirtyFields);
          if (!notices.data && (changes.discoverable || changes.show_contact_on_grant)) {
            throw new FormMessageError('privacy.settings.noticeUnavailable');
          }
          return okData(await mutateAsync({ data: privacyBody(changes, notices.data ?? []) }));
        })
      }
      onSuccess={(result) => {
        form.reset(result);
        setSaved(true);
        router.refresh();
      }}
    >
      {isMinor ? <p>{t('minorHint')}</p> : null}
      <CheckboxField
        name="discoverable"
        description={
          <>
            <p>{t('discoverableHint')}</p>
            {text(PRIVACY_CONSENT_PURPOSES.discoverable)}
          </>
        }
      />
      <CheckboxField
        name="show_contact_on_grant"
        description={
          <>
            <p>{t('showContactHint')}</p>
            {text(PRIVACY_CONSENT_PURPOSES.show_contact_on_grant)}
          </>
        }
      />
      <CheckboxField name="show_clubs_on_grant" description={<p>{t('showClubsHint')}</p>} />
      <RadioGroup
        name="activity_ranking_choice"
        hint={t('rankingHint')}
        options={RANKING.map((value) => ({ value, label: t(`rankingOptions.${value}`) }))}
      />
      {/* Kişisel öneriler (BE-174): rıza değil, kendi verinle yalnız sana; reşit olmayan da açabilir. "Varsayılan"
          ürün ayarını izler (yetişkinde açık, 18 yaş altında kapalı). */}
      <RadioGroup
        name="recommendation_choice"
        hint={t('recommendationHint')}
        options={RECOMMENDATION.map((value) => ({
          value,
          label: t(`recommendationOptions.${value}`, { minor: String(isMinor) }),
        }))}
      />
      <SubmitButton>{t('submit')}</SubmitButton>
      <SavedStatus saved={saved} />
    </ApiForm>
  );
}
