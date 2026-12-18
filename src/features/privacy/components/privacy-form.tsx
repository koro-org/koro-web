'use client';

import { LockIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { z } from 'zod';

import { FieldError } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Switch } from '@/components/ui/switch';
import { NoticeText } from '@/features/consent/notice-text';
import { consentNoticeFor, consentProof } from '@/features/consent/notices';
import { useCurrentNotices } from '@/features/consent/use-current-notices';
import { useRouter } from '@/i18n/navigation';
import { updateMyPrivacy } from '@/lib/api/generated/endpoints/students/students';
import type {
  NoticeDTO,
  StudentPrivacyDTO,
  UpdatePrivacyInputBody,
} from '@/lib/api/generated/model';
import { UpdateMyPrivacyBody } from '@/lib/api/generated/zod/students/students.zod';
import { okData } from '@/lib/api/http';
import { useApiAction } from '@/lib/actions/use-api-action';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { cn } from '@/lib/utils';

import type { PrivacyLevel } from '../levels';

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

/** Ayar alanları (gövdenin rıza dışı kısmı). */
type Values = Required<Omit<z.output<typeof UpdateMyPrivacyBody>, 'consent'>>;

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

type SwitchKey = 'discoverable' | 'show_contact_on_grant' | 'show_clubs_on_grant';

/**
 * Görünürlük ayarları (koro-design B26 "Görünürlük", WEB-111): üç anahtar (`role="switch"`) ve iki seçim kutusu,
 * hepsi **hemen etkili** (kaydetme düğmesi yok; değişen tek alan gider, Go'nun yanıtı benimsenir, hata olursa
 * eski değer kalır). Rıza aynası olan iki anahtarın altında "Rıza metnini oku" (açarken o metnin kanıtı gider:
 * `privacyBody`). 18 yaş altında bu ikisi kapalı ve kilitli, nedeni `aria-describedby` ile okunur. Altında
 * "Şirketler seni nasıl görür?" basamak şeridi.
 */
export function PrivacyForm({
  privacy,
  isMinor,
  level,
}: {
  privacy: StudentPrivacyDTO;
  isMinor: boolean;
  /** Basamak şeridinde bulunduğun basamak (0–3; sayfa erişimlerle birlikte hesaplar, `privacyLevel`). */
  level?: PrivacyLevel;
}) {
  const t = useTranslations('privacy.settings');
  const { tk } = useKeyTranslator();
  const notices = useCurrentNotices('student');
  const api = useApiAction();
  const router = useRouter();
  const [current, setCurrent] = useState(privacy);
  const minorId = useId();

  const save = async (changes: Partial<Values>) => {
    if (api.blocked) return;
    const result = await api.run(async () => {
      const turningOnConsent =
        changes.discoverable === true || changes.show_contact_on_grant === true;
      if (!notices.data && turningOnConsent) {
        throw new FormMessageError('privacy.settings.noticeUnavailable');
      }
      return okData(await updateMyPrivacy(privacyBody(changes, notices.data ?? [])));
    });
    if (result.ok) {
      setCurrent(result.value);
      router.refresh();
    }
  };
  const text = (purpose: string) => {
    const notice = notices.data ? consentNoticeFor(notices.data, purpose) : undefined;
    return notice ? <NoticeText notice={notice} summary={t('readText')} /> : null;
  };
  const row = (key: SwitchKey, label: string, hint: string, consent?: string) => {
    const locked = isMinor && key !== 'show_clubs_on_grant';
    const hintId = `${minorId}-${key}`;
    return (
      <div key={key} className="flex flex-col gap-2 border-t-[1.5px] py-5 [&_p]:m-0">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <span id={`${hintId}-label`} className="font-bold">
              {label}
            </span>
            <span id={hintId} className="text-sm text-muted-foreground">
              {locked ? (
                <span className="inline-flex items-start gap-1.5">
                  <LockIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  {t('minorHint')}
                </span>
              ) : (
                hint
              )}
            </span>
          </div>
          <Switch
            checked={current[key]}
            disabled={locked}
            aria-disabled={api.blocked || undefined}
            aria-labelledby={`${hintId}-label`}
            aria-describedby={hintId}
            onCheckedChange={(next) => void save({ [key]: next })}
          />
        </div>
        {consent ? text(consent) : null}
      </div>
    );
  };

  return (
    <div className="flex flex-col">
      {api.errorKey ? (
        <p role="alert" className="mb-2">
          <FieldError>{tk(api.errorKey)}</FieldError>
        </p>
      ) : null}
      {row(
        'discoverable',
        t('discoverable'),
        t('discoverableHint'),
        PRIVACY_CONSENT_PURPOSES.discoverable,
      )}
      {row(
        'show_contact_on_grant',
        t('showContact'),
        t('showContactHint'),
        PRIVACY_CONSENT_PURPOSES.show_contact_on_grant,
      )}
      {row('show_clubs_on_grant', t('showClubs'), t('showClubsHint'))}
      <div className="grid gap-4 border-t-[1.5px] py-5 sm:grid-cols-2">
        <ChoiceSelect
          label={t('recommendation')}
          value={current.recommendation_choice}
          options={RECOMMENDATION.map((value) => ({
            value,
            label: t(`recommendationOptions.${value}`, { minor: String(isMinor) }),
          }))}
          onChange={(value) =>
            void save({ recommendation_choice: value as Values['recommendation_choice'] })
          }
        />
        <ChoiceSelect
          label={t('ranking')}
          value={current.activity_ranking_choice}
          options={RANKING.map((value) => ({ value, label: t(`rankingOptions.${value}`) }))}
          onChange={(value) =>
            void save({ activity_ranking_choice: value as Values['activity_ranking_choice'] })
          }
        />
      </div>
      {level !== undefined ? <PrivacyLevels level={level} /> : null}
    </div>
  );
}

function ChoiceSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      <NativeSelect id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((o) => (
          <NativeSelectOption key={o.value} value={o.value}>
            {o.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

const LEVELS = ['aggregate', 'targeted', 'anonymous', 'full'] as const;

function PrivacyLevels({ level }: { level: PrivacyLevel }) {
  const t = useTranslations('privacy.levels');
  return (
    <section aria-labelledby="gorunurluk-basamaklari" className="mb-0 pt-2">
      <h3 id="gorunurluk-basamaklari" className="mt-0 mb-3 text-lg font-bold">
        {t('title')}
      </h3>
      <ol aria-label={t('label')} className="m-0 grid list-none gap-3 p-0 sm:grid-cols-4">
        {LEVELS.map((key, i) => {
          const here = i === level;
          return (
            <li
              key={key}
              aria-current={here ? 'step' : undefined}
              className={cn(
                'flex flex-col gap-1.5 rounded-[18px] p-4',
                here ? 'bg-card ring-[1.5px] ring-primary ring-inset' : 'bg-secondary',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'size-3 rounded-full',
                  here ? 'bg-koro-limon ring-2 ring-primary' : 'bg-input',
                )}
              />
              <span className="font-bold">{t(`${key}.name`)}</span>
              <span className="text-sm text-muted-foreground">{t(`${key}.description`)}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
