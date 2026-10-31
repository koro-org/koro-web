'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { useRouter } from '@/i18n/navigation';
import {
  archiveSegment,
  createSegment,
  updateSegment,
} from '@/lib/api/generated/endpoints/outreach/outreach';
import type { SegmentDefinitionDTO, SegmentDTO } from '@/lib/api/generated/model';
import {
  CreateSegmentBody,
  UpdateSegmentBody,
} from '@/lib/api/generated/zod/outreach/outreach.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

/**
 * Segmentler (kayıtlı kitleler; WEB-011): oluştur (`createSegment`), adını değiştir (`updateSegment`, `If-Match` =
 * `getSegment`'in ETag'i), arşivle (`archiveSegment`). Tanımı sayfa verir (kulüp: kendi üyeleri; 03 k16 Go'da);
 * oluşturma ve tanım değişikliği kitleyi yeniden sayar (org'un sayım bütçesi). Segment kişisel veri taşımaz (toplu).
 */
const createSchema = z.object({ name: CreateSegmentBody.shape.name });
const renameSchema = z.object({ name: UpdateSegmentBody.shape.name.unwrap() });

export function CreateSegmentForm({
  orgId,
  kind,
  definition,
}: {
  orgId: string;
  kind: PanelKind;
  definition: SegmentDefinitionDTO;
}) {
  const t = useTranslations('segments.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(createSchema, { name: '' });
  return (
    <SectionCard aria-labelledby="segment-create-title">
      <h2 id="segment-create-title">{t('createTitle')}</h2>
      <p>{t(`definitionNote.${kind}`)}</p>
      <ApiForm
        id="segment-create"
        form={form}
        labels={{ name: t('name') }}
        submit={(values) =>
          guard(async () => {
            const body = { name: values.name, definition };
            return okData(await createSegment(orgId, body, { headers: idempotency.headers(body) }));
          })
        }
        onSuccess={(segment) => router.push(orgPanelPaths(kind, orgId).segment(segment.segment_id))}
      >
        <TextField name="name" required hint={t('nameHint')} />
        <SubmitButton>{t('create')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}

export function RenameSegmentForm({
  orgId,
  segment,
  etag,
}: {
  orgId: string;
  segment: Pick<SegmentDTO, 'segment_id' | 'name'>;
  etag?: string;
}) {
  const version = useEtagVersion(etag);
  return (
    <Fragment key={version.generation}>
      <StaleNotice stale={version.stale} />
      <RenameForm orgId={orgId} segment={segment} version={version} />
    </Fragment>
  );
}

function RenameForm({
  orgId,
  segment,
  version,
}: {
  orgId: string;
  segment: Pick<SegmentDTO, 'segment_id' | 'name'>;
  version: EtagVersion;
}) {
  const t = useTranslations('segments.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const form = useApiForm(renameSchema, { name: segment.name });
  return (
    <>
      <SavedStatus saved={saved} />
      <ApiForm
        id="segment-rename"
        form={form}
        labels={{ name: t('name') }}
        submit={(body) =>
          guard(async () => {
            setSaved(false);
            return okData(
              await version.send((headers) =>
                updateSegment(orgId, segment.segment_id, body, { headers }),
              ),
            );
          })
        }
        onSuccess={(updated) => {
          form.reset({ name: updated.name });
          setSaved(true);
          router.refresh();
        }}
      >
        <TextField name="name" required />
        <SubmitButton>{t('save')}</SubmitButton>
      </ApiForm>
    </>
  );
}

export function ArchiveSegment({
  orgId,
  segment,
}: {
  orgId: string;
  segment: Pick<SegmentDTO, 'segment_id' | 'name'>;
}) {
  const t = useTranslations('segments.form');
  const router = useRouter();
  const idempotency = useIdempotencyKeeper();
  return (
    <ActionButton
      run={async () =>
        okData(
          await archiveSegment(orgId, segment.segment_id, {
            headers: idempotency.headers({ archive: segment.segment_id }),
          }),
        )
      }
      confirm={t('archiveConfirm', { name: segment.name })}
      onDone={() => router.refresh()}
    >
      {t('archive')}
    </ActionButton>
  );
}
