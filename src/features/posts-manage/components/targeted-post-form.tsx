'use client';

import { useTranslations } from 'next-intl';
import { useWatch } from 'react-hook-form';

import { ApiForm } from '@/components/forms/api-form';
import {
  CheckboxField,
  ChoiceGroup,
  RadioGroup,
  SelectField,
  SubmitButton,
} from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { dispatchChannels } from '@/features/outreach/channels';
import { AudienceCount } from '@/features/outreach/components/audience-count';
import { EstimateText } from '@/features/outreach/components/estimate-text';
import type { EstimateText as Estimate } from '@/features/outreach/estimate';
import { useRouter } from '@/i18n/navigation';
import { createTargetedPost } from '@/lib/api/generated/endpoints/feed/feed';
import type { SegmentDefinitionDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

import { uploadImagesAndAttach } from '../media';
import {
  AUDIENCE_SOURCES,
  chosenImages,
  type EventOption,
  mediaBody,
  newTargetedPostDefaults,
  targetedPostBody,
  targetedPostFormSchema,
} from '../post-form-model';
import { PostContentFields, usePostLabels } from './post-fields';

export type SegmentOption = { value: string; label: string; estimate: Estimate };

/**
 * Hedefli gönderi (`createTargetedPost`, `Idempotency-Key` zorunlu; WEB-011). Kitle oluşturmada sabitlenir: sayfanın
 * verdiği tanım (kulüp: kendi üyeleri) ya da org'un etkin bir segmenti. Kapsam (03 k16), eşik (k ≥ 10, kulübün kendi
 * üyelerinde yok), şirketin hakkı Go'da; hata kodu çevrilir. "Yayımlanınca bildir" seçilirse dağıtım aynı işlemde
 * planlanır (`dispatch`; ticari ileti yalnız rızası olanlara, uygulama içine gitmez). Taslak açılır; yayımlama listede.
 */
export function CreateTargetedPostForm({
  orgId,
  kind,
  definition,
  segments,
  events,
}: {
  orgId: string;
  kind: PanelKind;
  definition: SegmentDefinitionDTO;
  segments: readonly SegmentOption[];
  events: readonly EventOption[];
}) {
  const t = useTranslations('postsManage.targeted');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(targetedPostFormSchema, newTargetedPostDefaults(kind));
  const labels = {
    ...usePostLabels(),
    audience_source: t('audience'),
    segment_id: t('segment'),
    notify: t('notify'),
    'dispatch.channels': t('channels'),
  };
  return (
    <ApiForm
      id="targeted-post-create"
      form={form}
      labels={labels}
      submit={(values) =>
        guard(async () => {
          const images = values.kind === 'image' ? chosenImages(values) : [];
          const create = async (fileIds: string[]) => {
            const body = targetedPostBody(values, definition, mediaBody(images, fileIds));
            return okData(
              await createTargetedPost(orgId, body, { headers: idempotency.headers(body) }),
            );
          };
          return uploadImagesAndAttach(
            images.map((i) => i.file),
            orgId,
            create,
          );
        })
      }
      onSuccess={() => router.push(orgPanelPaths(kind, orgId).posts)}
    >
      <AudienceFields orgId={orgId} kind={kind} definition={definition} segments={segments} />
      <PostContentFields orgId={orgId} panelKind={kind} events={events} commercial />
      <DispatchFields />
      <SubmitButton>{t('create')}</SubmitButton>
    </ApiForm>
  );
}

function AudienceFields({
  orgId,
  kind,
  definition,
  segments,
}: {
  orgId: string;
  kind: PanelKind;
  definition: SegmentDefinitionDTO;
  segments: readonly SegmentOption[];
}) {
  const t = useTranslations('postsManage.targeted');
  const source = useWatch({ name: 'audience_source' }) as (typeof AUDIENCE_SOURCES)[number];
  const segmentId = useWatch({ name: 'segment_id' }) as string;
  const chosen = segments.find((s) => s.value === segmentId);
  return (
    <fieldset>
      <legend>{t('audienceGroup')}</legend>
      <p>{t('audienceFixed')}</p>
      <RadioGroup
        name="audience_source"
        options={AUDIENCE_SOURCES.filter((v) => v === 'definition' || segments.length > 0).map(
          (value) => ({
            value,
            label: value === 'definition' ? t(`definitionSource.${kind}`) : t('segmentSource'),
          }),
        )}
        required
      />
      {source === 'definition' ? <AudienceCount orgId={orgId} definition={definition} /> : null}
      {source === 'segment' ? (
        <>
          <SelectField name="segment_id" options={segments} empty={t('chooseSegment')} required />
          {chosen ? (
            <p>
              {t('segmentEstimate')} <EstimateText estimate={chosen.estimate} />
            </p>
          ) : null}
        </>
      ) : null}
    </fieldset>
  );
}

function DispatchFields() {
  const t = useTranslations('postsManage.targeted');
  const tChannels = useTranslations('outreach.channels');
  const notify = useWatch({ name: 'notify' }) as boolean;
  const commercial = useWatch({ name: 'commercial_flag' }) as boolean;
  return (
    <fieldset>
      <legend>{t('dispatchGroup')}</legend>
      <CheckboxField name="notify" hint={t('notifyHint')} />
      {notify ? (
        <>
          <ChoiceGroup
            name="dispatch.channels"
            options={dispatchChannels(commercial).map((value) => ({
              value,
              label: tChannels(value),
            }))}
            hint={commercial ? t('commercialChannelsHint') : t('channelsHint')}
          />
        </>
      ) : null}
    </fieldset>
  );
}
