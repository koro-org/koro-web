'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { useValueFloor } from '@/features/outreach/use-value-floor';
import { useRouter } from '@/i18n/navigation';
import { createSegment, updateSegment } from '@/lib/api/generated/endpoints/outreach/outreach';
import type { SegmentDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths } from '@/lib/routes';

import {
  type ChosenItems,
  companySegmentSchema,
  definitionValues,
  EMPTY_DEFINITION_VALUES,
  NO_CHOSEN,
  segmentPatch,
  toDefinition,
} from '../definition';
import { DefinitionFields, useDefinitionLabels } from './definition-fields';

/**
 * Şirket segmenti (WEB-046, WEB-052; BE-161, Q-39): ad + kitle tanımı (`DefinitionFields`: üniversite, bölüm, sınıf,
 * kulüp, etkinlik + "yalnız katılanlar"). Oluşturma `createSegment` (`Idempotency-Key`), düzenleme `updateSegment`
 * (`If-Match` = `getSegment`'in ETag'i; yalnız değişen, tanım değişmezse yeniden sayım yok). Kapsam, hedeflenebilirlik
 * (422 `outreach.event_not_targetable`, `outreach.sensitive_target`), eşik (k ≥ 10), değer alt sınırı (422
 * `outreach.audience_value_too_small`: seçim işaretlenir, `useValueFloor`) ve ticari rıza Go'da. Segment kişisel
 * veri taşımaz (toplu tanım).
 */
function useSegmentLabels() {
  const t = useTranslations('segments');
  return { name: t('form.name'), ...useDefinitionLabels() } as const;
}

export function CreateCompanySegmentForm({ orgId }: { orgId: string }) {
  const t = useTranslations('segments.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const labels = useSegmentLabels();
  const floor = useValueFloor();
  const form = useApiForm(companySegmentSchema(), {
    name: '',
    definition: EMPTY_DEFINITION_VALUES,
  });
  return (
    <ApiForm
      id="segment-create"
      form={form}
      labels={labels}
      submit={(values) =>
        guard(async () => {
          const body = { name: values.name, definition: toDefinition(values.definition) };
          return floor.watch(body.definition, async () =>
            okData(await createSegment(orgId, body, { headers: idempotency.headers(body) })),
          );
        })
      }
      onSuccess={(segment) =>
        router.push(orgPanelPaths('company', orgId).segment(segment.segment_id))
      }
    >
      <DefinitionFields
        orgId={orgId}
        chosen={NO_CHOSEN}
        floor={floor}
        editor={{
          before: <TextField name="name" required hint={t('nameHint')} />,
          actions: <SubmitButton>{t('create')}</SubmitButton>,
        }}
      />
    </ApiForm>
  );
}

type EditableSegment = Pick<SegmentDTO, 'segment_id' | 'name' | 'definition'>;

export function EditCompanySegmentForm({
  orgId,
  segment,
  etag,
  chosen,
}: {
  orgId: string;
  segment: EditableSegment;
  etag?: string;
  /** Tanımdaki öğelerin gösterimi (sunucu `loadChosenItems` ile okur; okunamayan yalnız kimlikle). */
  chosen: ChosenItems;
}) {
  const version = useEtagVersion(etag);
  return (
    <Fragment key={version.generation}>
      <StaleNotice stale={version.stale} />
      <EditForm orgId={orgId} segment={segment} version={version} chosen={chosen} />
    </Fragment>
  );
}

function EditForm({
  orgId,
  segment,
  version,
  chosen,
}: {
  orgId: string;
  segment: EditableSegment;
  version: EtagVersion;
  chosen: ChosenItems;
}) {
  const t = useTranslations('segments.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const labels = useSegmentLabels();
  const floor = useValueFloor();
  const [saved, setSaved] = useState(false);
  const [current, setCurrent] = useState({ name: segment.name, definition: segment.definition });
  const form = useApiForm(companySegmentSchema(), {
    name: current.name,
    definition: definitionValues(current.definition),
  });
  return (
    // Boş durum satırı ve form tek çocuk: sayfanın bölüm boşluğu (`PanelSayfa` `gap`) ikisi arasında tekrarlanmaz.
    <div className="[&>form]:mb-0 [&>p:empty]:mb-0">
      <SavedStatus saved={saved} />
      <ApiForm
        id="segment-edit"
        form={form}
        labels={labels}
        submit={(values) =>
          guard(async () => {
            setSaved(false);
            const body = segmentPatch(current, values);
            return floor.watch(body.definition, async () =>
              okData(
                await version.send((headers) =>
                  updateSegment(orgId, segment.segment_id, body, { headers }),
                ),
              ),
            );
          })
        }
        onSuccess={(updated) => {
          setCurrent({ name: updated.name, definition: updated.definition });
          form.reset({ name: updated.name, definition: definitionValues(updated.definition) });
          setSaved(true);
          router.refresh();
        }}
      >
        <DefinitionFields
          orgId={orgId}
          chosen={chosen}
          floor={floor}
          editor={{
            before: <TextField name="name" required hint={t('nameHint')} />,
            actions: <SubmitButton>{t('saveChanges')}</SubmitButton>,
          }}
        />
      </ApiForm>
    </div>
  );
}
