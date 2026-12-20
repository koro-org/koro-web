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
import { useUploadKeeper } from '@/features/files/upload-keeper';
import { dispatchChannels } from '@/features/outreach/channels';
import { AudienceCount } from '@/features/outreach/components/audience-count';
import { EstimateText } from '@/features/outreach/components/estimate-text';
import type { EstimateText as Estimate } from '@/features/outreach/estimate';
import { useValueFloor, type ValueFloor } from '@/features/outreach/use-value-floor';
import { withFormLocations } from '@/features/outreach/value-floor';
import {
  DefinitionFields,
  useDefinitionLabels,
} from '@/features/segments/components/definition-fields';
import { NO_CHOSEN, toDefinition } from '@/features/segments/definition';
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
  targetedPostSchema,
} from '../post-form-model';
import { PostContentFields, usePostLabels } from './post-fields';

export type SegmentOption = { value: string; label: string; estimate: Estimate };

/**
 * Tanımla hedeflemede kitle: sayfanın verdiği sabit tanım (kulüp: kendi üyeleri) ya da formda düzenlenen tanım (şirket,
 * WEB-052: `DefinitionFields`; kapsam, eşik k ≥ 10, hassas kulüp yasağı Go'da).
 */
export type TargetedAudience = { definition: SegmentDefinitionDTO } | { editable: true };

/**
 * Hedefli gönderi (`createTargetedPost`, `Idempotency-Key` zorunlu; WEB-011, şirket WEB-052). Kitle oluşturmada
 * sabitlenir: tanım (`TargetedAudience`) ya da org'un etkin bir segmenti. Kapsam (03 k16), eşik (k ≥ 10, kulübün kendi
 * üyelerinde yok), şirketin `targeted_post`/`targeted_dispatch` hakkı Go'da; hata kodu (ör. 403
 * `entitlements.not_entitled`) çevrilir. "Yayımlanınca bildir" seçilirse dağıtım aynı işlemde
 * planlanır (`dispatch`; ticari ileti yalnız rızası olanlara, uygulama içine gitmez). Taslak açılır; yayımlama listede.
 * Go'nun kitle konumları (`body.audience.definition.*`, `body.audience.segment_id…`) formun alanlarına çevrilir
 * (`withFormLocations`); değer alt sınırı reddinde (BE-203) tanımdaki seçim işaretlenir (`useValueFloor`).
 */
export function CreateTargetedPostForm({
  orgId,
  kind,
  audience,
  segments,
  events,
}: {
  orgId: string;
  kind: PanelKind;
  audience: TargetedAudience;
  segments: readonly SegmentOption[];
  events: readonly EventOption[];
}) {
  const t = useTranslations('postsManage.targeted');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const uploads = useUploadKeeper();
  const editable = 'editable' in audience;
  const floor = useValueFloor();
  const form = useApiForm(
    targetedPostSchema({ editableDefinition: editable }),
    newTargetedPostDefaults(kind),
  );
  const definitionLabels = useDefinitionLabels();
  const labels = {
    ...usePostLabels(),
    ...(editable ? definitionLabels : {}),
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
          const files = images.map((i) => i.file);
          const definition =
            'definition' in audience ? audience.definition : toDefinition(values.definition);
          const bodyWith = (fileIds: string[]) =>
            targetedPostBody(values, definition, mediaBody(images, fileIds));
          const create = async (fileIds: string[]) => {
            const body = bodyWith(fileIds);
            try {
              return await floor.watch(
                'definition' in body.audience ? definition : undefined,
                async () =>
                  okData(
                    await createTargetedPost(orgId, body, { headers: idempotency.headers(body) }),
                  ),
              );
            } catch (error) {
              throw withFormLocations(error);
            }
          };
          return uploadImagesAndAttach(files, orgId, create, {
            keeper: uploads.begin(bodyWith(files.map(() => '')), files),
          });
        })
      }
      onSuccess={() => router.push(orgPanelPaths(kind, orgId).posts)}
    >
      <AudienceFields
        orgId={orgId}
        kind={kind}
        audience={audience}
        segments={segments}
        floor={floor}
      />
      <PostContentFields orgId={orgId} panelKind={kind} events={events} commercial />
      <DispatchFields />
      <SubmitButton>{t('create')}</SubmitButton>
    </ApiForm>
  );
}

function AudienceFields({
  orgId,
  kind,
  audience,
  segments,
  floor,
}: {
  orgId: string;
  kind: PanelKind;
  audience: TargetedAudience;
  segments: readonly SegmentOption[];
  floor: ValueFloor;
}) {
  const t = useTranslations('postsManage.targeted');
  const source = useWatch({ name: 'audience_source' }) as (typeof AUDIENCE_SOURCES)[number];
  const segmentId = useWatch({ name: 'segment_id' }) as string;
  const chosen = segments.find((s) => s.value === segmentId);
  if (kind === 'club' && 'definition' in audience && !segments.length) {
    return (
      <div className="mb-4">
        <p>{t('membersOnly')}</p>
        <AudienceCount orgId={orgId} definition={audience.definition} />
      </div>
    );
  }
  return (
    <fieldset>
      <legend>{t('audienceGroup')}</legend>
      <p>{t('audienceFixed')}</p>
      <RadioGroup
        name="audience_source"
        hideLegend
        options={AUDIENCE_SOURCES.filter((v) => v === 'definition' || segments.length > 0).map(
          (value) => ({
            value,
            label: value === 'definition' ? t(`definitionSource.${kind}`) : t('segmentSource'),
          }),
        )}
        required
      />
      {'definition' in audience ? (
        source === 'definition' ? (
          <AudienceCount orgId={orgId} definition={audience.definition} />
        ) : null
      ) : (
        // Segmente geçip dönünce seçimlerin adları kaybolmasın: düzenleyici takılı kalır, yalnız gizlenir.
        <div hidden={source !== 'definition'}>
          <DefinitionFields orgId={orgId} chosen={NO_CHOSEN} floor={floor} />
        </div>
      )}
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
