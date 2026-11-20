'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { useRouter } from '@/i18n/navigation';
import {
  adminAddPilotIngestSources,
  adminCreateIngestSource,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type { IngestPilotResultDTO } from '@/lib/api/generated/model';
import {
  AdminAddPilotIngestSourcesBody,
  AdminCreateIngestSourceBody,
} from '@/lib/api/generated/zod/ingest/ingest.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';

type UniversityOption = { value: string; label: string };

const C = AdminCreateIngestSourceBody.shape;
const createSchema = z.object({
  kind: C.kind,
  adapter: C.adapter,
  url: filled(C.url),
  label: filled(C.label),
  university_id: C.university_id,
  club_id: blankAsUndefined(C.club_id),
  interval_hours: blankAsUndefined(z.coerce.number().pipe(C.interval_hours.unwrap()).optional()),
});

/** Kaynak türleri ve adaptörler sözleşmeden (yer tutucu adaptörler — `instagram_graph`, `manual_paste` — Go'da getirmez). */
export const SOURCE_ADAPTERS = C.adapter.options;

/**
 * Kaynak ekle (`adminCreateIngestSource`, 201; 03 §5.25 `ingest.source.create`, pad). Adres herkese açık http(s) sayfa
 * olmalı (Go: 80/443, kimlik bilgisi yok, özel/yerel adres yok → `ingest.url_not_allowed`), adaptör türü vermeli
 * (`ingest.adapter_mismatch`). Açık/kapalı başlangıç ortamın ayarı (Q-66: prod da açık); sonra ayrıntıdan değişir.
 * Başarıda kaynağın ayrıntısına gidilir.
 */
export function CreateSourceForm({ universities }: { universities: readonly UniversityOption[] }) {
  const t = useTranslations('admin.ingest.sources.create');
  const tKinds = useTranslations('admin.ingest.kinds');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(createSchema, {
    url: '',
    label: '',
    university_id: '',
    club_id: '',
    interval_hours: '',
  });
  return (
    <SectionCard aria-labelledby="ingest-create-title">
      <h2 id="ingest-create-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      <ApiForm
        id="ingest-create"
        form={form}
        labels={{
          kind: t('kind'),
          adapter: t('adapter'),
          url: t('url'),
          label: t('label'),
          university_id: t('university'),
          club_id: t('club'),
          interval_hours: t('interval'),
        }}
        submit={(body) =>
          guard(async () =>
            okData(await adminCreateIngestSource(body, { headers: idempotency.headers(body) })),
          )
        }
        onSuccess={(source) => {
          idempotency.reset();
          router.push(ADMIN_PATHS.ingestSource(source.id));
        }}
      >
        <SelectField
          name="kind"
          empty={t('choose')}
          options={C.kind.options.map((value) => ({ value, label: tKinds(value) }))}
          required
        />
        <SelectField
          name="adapter"
          empty={t('choose')}
          options={SOURCE_ADAPTERS.map((value) => ({ value, label: value }))}
          hint={t('adapterHint')}
          required
        />
        <TextField name="url" type="url" autoCapitalize="off" spellCheck={false} required />
        <TextField name="label" required />
        <SelectField name="university_id" empty={t('choose')} options={universities} required />
        <TextField name="club_id" hint={t('clubHint')} autoCapitalize="off" spellCheck={false} />
        <TextField
          name="interval_hours"
          type="number"
          inputMode="numeric"
          hint={t('intervalHint')}
        />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}

const P = AdminAddPilotIngestSourcesBody.shape;
const pilotSchema = z.object({ pilot: P.pilot, university_id: P.university_id });

/**
 * Pilot üniversitenin yerleşik kaynakları (`adminAddPilotIngestSources`; YTÜ, Boğaziçi, Sabancı, ODTÜ, İTÜ resmî kulüp
 * listeleri ve etkinlik sayfaları). Var olan adres olduğu gibi kalır (idempotent): sonuç "eklenen / zaten olan".
 */
export function PilotSourcesForm({ universities }: { universities: readonly UniversityOption[] }) {
  const t = useTranslations('admin.ingest.sources.pilot');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [result, setResult] = useState<IngestPilotResultDTO>();
  const form = useApiForm(pilotSchema, { university_id: '' });
  return (
    <SectionCard aria-labelledby="ingest-pilot-title">
      <h2 id="ingest-pilot-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      <p role="status" className="text-sm font-medium text-success">
        {result ? t('result', { created: result.created, existing: result.existing }) : null}
      </p>
      <ApiForm
        id="ingest-pilot"
        form={form}
        labels={{ pilot: t('pilot'), university_id: t('university') }}
        submit={(body) =>
          guard(async () => {
            setResult(undefined);
            return okData(
              await adminAddPilotIngestSources(body, { headers: idempotency.headers(body) }),
            );
          })
        }
        onSuccess={(done) => {
          idempotency.reset();
          setResult(done);
          router.refresh();
        }}
      >
        <SelectField
          name="pilot"
          empty={t('choose')}
          options={P.pilot.options.map((value) => ({ value, label: t(`pilots.${value}`) }))}
          required
        />
        <SelectField name="university_id" empty={t('choose')} options={universities} required />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
