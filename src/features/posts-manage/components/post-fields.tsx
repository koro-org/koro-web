'use client';

import { useTranslations } from 'next-intl';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';

import {
  CheckboxField,
  ChoiceGroup,
  FileField,
  RadioGroup,
  SelectField,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { maxMegabytes, UPLOAD_RULES } from '@/features/files/upload';
import type { MediaDTO } from '@/lib/api/generated/model';
import type { PanelKind } from '@/lib/routes';

import {
  ALWAYS_COMMERCIAL,
  APPLY_VIAS,
  CLASS_YEARS,
  type EventOption,
  MAX_IMAGES,
  OPPORTUNITY_TYPES,
  POST_AUDIENCES,
  POST_KINDS,
  WORK_MODES,
} from '../post-form-model';
import { EventPicker } from './event-picker';

/** Gönderi alanlarının etiketleri (hata özetiyle aynı metin; görsel yuvaları en çok `MAX_IMAGES`). */
export function usePostLabels(): Record<string, string> {
  const t = useTranslations('postsManage.form');
  const labels: Record<string, string> = {
    kind: t('kind'),
    title: t('title'),
    body_json: t('body'),
    audience_kind: t('audience'),
    commercial_flag: t('commercial'),
    event_id: t('event'),
    media: t('images'),
    'opportunity.type': t('opportunityType'),
    'opportunity.apply_via': t('applyVia'),
    'opportunity.external_url': t('externalUrl'),
    'opportunity.city': t('city'),
    'opportunity.deadline': t('deadline'),
    'opportunity.work_mode': t('workMode'),
    'opportunity.eligible_years': t('eligibleYears'),
  };
  for (let i = 0; i < MAX_IMAGES; i++) {
    labels[`media.${i}.file`] = t('imageFile', { n: i + 1 });
    labels[`media.${i}.alt_text`] = t('imageAlt', { n: i + 1 });
  }
  return labels;
}

/**
 * Gönderinin içerik alanları (oluşturma, hedefli gönderi, düzenleme ortak; stilsiz). Tür seçimine göre yalnız o türün
 * alanları görünür; düzenlemede tür sabittir (`fixedKind`). Kitle (`public`/`followers`) ve ticari etiket yalnız
 * oluşturmada (`audience`, `commercial`): yayımlanmış gönderide değişmez (Go 409 `feed.published_immutable`).
 */
export function PostContentFields({
  orgId,
  panelKind,
  events,
  fixedKind = false,
  audience = false,
  commercial = false,
  richBody = false,
  currentMedia = [],
}: {
  orgId: string;
  panelKind: PanelKind;
  events: readonly EventOption[];
  fixedKind?: boolean;
  audience?: boolean;
  commercial?: boolean;
  richBody?: boolean;
  currentMedia?: readonly MediaDTO[];
}) {
  const t = useTranslations('postsManage.form');
  const tFeed = useTranslations('feed');
  const kind = useWatch({ name: 'kind' }) as (typeof POST_KINDS)[number];
  // Şirket gönderisi her zaman ticaridir (WEB-052): seçim yerine not.
  const commercialFixed = commercial && ALWAYS_COMMERCIAL[panelKind];
  return (
    <>
      <fieldset>
        <legend>{t('contentGroup')}</legend>
        {fixedKind ? (
          <p>
            {t('kind')}: {t(`kinds.${kind}`)}
          </p>
        ) : (
          <RadioGroup
            name="kind"
            options={POST_KINDS.map((value) => ({
              value,
              label: t(`kinds.${value}`),
              description: t(`kindDescriptions.${value}`),
            }))}
            required
          />
        )}
        <TextField name="title" hint={t('titleHint')} />
        <TextAreaField
          name="body_json"
          rows={8}
          hint={richBody ? t('bodyRichHint') : t('bodyHint')}
        />
      </fieldset>
      {kind === 'image' ? <ImageSlots current={currentMedia} /> : null}
      {kind === 'event_share' ? <EventPicker orgId={orgId} events={events} /> : null}
      {kind === 'opportunity_call' ? (
        <fieldset>
          <legend>{t('opportunityGroup')}</legend>
          <SelectField
            name="opportunity.type"
            options={OPPORTUNITY_TYPES.map((value) => ({
              value,
              label: tFeed(`opportunityTypes.${value}`),
            }))}
            required
          />
          {APPLY_VIAS[panelKind].length > 1 ? (
            <RadioGroup
              name="opportunity.apply_via"
              options={APPLY_VIAS[panelKind].map((value) => ({
                value,
                label: t(`applyVias.${value}`),
              }))}
              required
            />
          ) : null}
          <TextField
            name="opportunity.external_url"
            type="url"
            inputMode="url"
            spellCheck={false}
            hint={t('externalUrlHint')}
          />
          <TextField name="opportunity.city" autoComplete="address-level2" />
          <TextField name="opportunity.deadline" type="date" />
          <SelectField
            name="opportunity.work_mode"
            options={WORK_MODES.map((value) => ({ value, label: tFeed(`workModes.${value}`) }))}
            empty={t('anyWorkMode')}
          />
          <ChoiceGroup
            name="opportunity.eligible_years"
            options={CLASS_YEARS.map((value) => ({ value, label: t('year', { year: value }) }))}
            hint={t('eligibleYearsHint')}
          />
        </fieldset>
      ) : null}
      {audience || commercial ? (
        <fieldset>
          <legend>{t('reachGroup')}</legend>
          {audience ? (
            <RadioGroup
              name="audience_kind"
              options={POST_AUDIENCES.map((value) => ({
                value,
                label: t(`audiences.${value}`),
                description: t(`audienceDescriptions.${value}`),
              }))}
              required
            />
          ) : null}
          {commercial && !commercialFixed ? (
            <CheckboxField name="commercial_flag" hint={t('commercialHint')} />
          ) : null}
          {commercialFixed ? <p>{t('commercialFixed')}</p> : null}
        </fieldset>
      ) : null}
    </>
  );
}

/**
 * Görsel yuvaları (dosya + alternatif metin); "görsel ekle" en çok `MAX_IMAGES` yuvaya kadar. Düzenlemede mevcut
 * görseller yalnız alternatif metinleriyle listelenir (imzalı adres gösterilmez; CSP `img-src`), yeni görsel seçilirse
 * hepsinin yerine geçer.
 */
export function ImageSlots({ current }: { current: readonly MediaDTO[] }) {
  const t = useTranslations('postsManage.form');
  const tFeed = useTranslations('feed');
  const { control } = useFormContext();
  const { fields, append } = useFieldArray({ control, name: 'media' });
  return (
    <fieldset>
      <legend>{t('images')}</legend>
      <p>{t('imagesHint', { max: MAX_IMAGES, mb: maxMegabytes('post_media') })}</p>
      {current.length > 0 ? (
        <>
          <p>{t('currentImages')}</p>
          <CardList>
            {current.map((m) => (
              <CardListItem key={m.file_id}>
                <p>
                  {m.alt_text || tFeed('imageWithoutAlt')}
                  {m.url ? null : ` · ${t('imagePendingScan')}`}
                </p>
              </CardListItem>
            ))}
          </CardList>
          <p>{t('replaceImagesHint')}</p>
        </>
      ) : null}
      {fields.map((field, i) => (
        <div key={field.id}>
          <FileField name={`media.${i}.file`} accept={UPLOAD_RULES.post_media.mime_types} />
          <TextField name={`media.${i}.alt_text`} hint={t('imageAltHint')} />
        </div>
      ))}
      {fields.length < MAX_IMAGES ? (
        <button
          type="button"
          onClick={() => append({ alt_text: '' })}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('addImage')}
        </button>
      ) : null}
    </fieldset>
  );
}
