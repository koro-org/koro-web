'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { ChoiceGroup, SelectField, SubmitButton } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { ContactRequestForm } from '@/features/contact-requests/components/contact-request-form';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { COMMON_LANGUAGES } from '@/features/profile/components/languages-form';
import { searchDiscovery } from '@/lib/api/generated/endpoints/discovery/discovery';
import type {
  AnonProfileDTO,
  DiscoveryProfileList,
  SearchDiscoveryParams,
} from '@/lib/api/generated/model';
import { SearchDiscoveryDegreeLevel } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';

import { AnonProfile } from './anon-profile';

/**
 * Keşif araması (`searchDiscovery`; WEB-013, BE-051/102). **KVKK:** ölçütler ve sonuçlar yalnız bu bileşenin
 * belleğindedir — adres çubuğuna, geçmişe, sorgu önbelleğine, tarayıcı deposuna yazılmaz; sayfadan çıkınca kaybolur.
 * Her arama Go'da denetlenir ve `search` hız sınırına girer (yalnız düğmeyle; yazarken arama yok). Sonuçlar takma
 * adlı düzey 2 profillerdir; 10'dan az eşleşmede Go boş liste + `below_threshold` döner (ölçütleri genişlet). Sıra
 * Go'nun (alaka + oturuma sabit); istemci sıralamaz, süzmez. Keşif erişimi hakkı yoksa 403
 * `entitlements.not_entitled`. Seçenek listeleri (üniversite, beceri) herkese açık dizin verisidir.
 */
const DEGREES = Object.values(SearchDiscoveryDegreeLevel);
const CLASS_YEARS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

const toArray = (value: unknown) =>
  Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
/** Boş = süzgeç yok; dolu değer yalnız verilen seçeneklerden (seçenek listesi boşsa yalnız boş). */
const optionalChoice = (values: readonly string[]) =>
  z.string().refine((value) => value === '' || values.includes(value));

export type DiscoveryOption = { value: string; label: string };

type Search = { params: SearchDiscoveryParams; first: DiscoveryProfileList; generation: number };

export function DiscoverySearch({
  orgId,
  universities,
  skills,
  canContact,
}: {
  orgId: string;
  universities: readonly DiscoveryOption[];
  skills: readonly DiscoveryOption[];
  /** İletişim talebi formu gösterilsin mi (ipucu; Go yine denetler). */
  canContact: boolean;
}) {
  const t = useTranslations('discovery.search');
  const tDegree = useTranslations('profile.degreeLevels');
  const tLang = useTranslations('profile.languageNames');
  const guard = useStepUpGuard();
  const [search, setSearch] = useState<Search>();
  const schema = useMemo(
    () =>
      z.object({
        university_id: optionalChoice(universities.map((u) => u.value)),
        degree_level: optionalChoice(DEGREES),
        class_year: z.preprocess(toArray, z.array(z.enum(CLASS_YEARS))),
        skill_id: optionalChoice(skills.map((s) => s.value)),
        language_code: optionalChoice(COMMON_LANGUAGES),
      }),
    [universities, skills],
  );
  const form = useApiForm(schema, {
    university_id: '',
    degree_level: '',
    class_year: [],
    skill_id: '',
    language_code: '',
  });
  return (
    <>
      <SectionCard aria-labelledby="discovery-search-title">
        <h2 id="discovery-search-title">{t('title')}</h2>
        <p>{t('intro')}</p>
        <ApiForm
          id="discovery-search"
          form={form}
          labels={{
            university_id: t('university'),
            degree_level: t('degree'),
            class_year: t('classYear'),
            skill_id: t('skill'),
            language_code: t('language'),
          }}
          submit={(values) =>
            guard(async () => {
              const params: SearchDiscoveryParams = {
                ...(values.university_id ? { university_id: [values.university_id] } : {}),
                ...(values.degree_level
                  ? { degree_level: values.degree_level as SearchDiscoveryDegreeLevel }
                  : {}),
                ...(values.class_year.length > 0
                  ? { class_year: values.class_year.map(Number) }
                  : {}),
                ...(values.skill_id ? { skill_id: [values.skill_id] } : {}),
                ...(values.language_code ? { language_code: [values.language_code] } : {}),
              };
              const first = okData(
                await searchDiscovery(orgId, { ...params, limit: ORG_PAGE_SIZE }),
              );
              return { params, first };
            })
          }
          onSuccess={(result) =>
            setSearch((s) => ({ ...result, generation: (s?.generation ?? 0) + 1 }))
          }
        >
          <SelectField name="university_id" empty={t('any')} options={universities} />
          <SelectField
            name="degree_level"
            empty={t('any')}
            options={DEGREES.map((value) => ({ value, label: tDegree(value) }))}
          />
          <ChoiceGroup
            name="class_year"
            options={CLASS_YEARS.map((value) => ({ value, label: value }))}
          />
          <SelectField name="skill_id" empty={t('any')} options={skills} />
          <SelectField
            name="language_code"
            empty={t('any')}
            options={COMMON_LANGUAGES.map((value) => ({ value, label: tLang(value) }))}
          />
          <SubmitButton>{t('submit')}</SubmitButton>
        </ApiForm>
      </SectionCard>
      {search ? (
        <DiscoveryResults
          key={search.generation}
          orgId={orgId}
          params={search.params}
          first={search.first}
          canContact={canContact}
        />
      ) : null}
    </>
  );
}

function DiscoveryResults({
  orgId,
  params,
  first,
  canContact,
}: {
  orgId: string;
  params: SearchDiscoveryParams;
  first: DiscoveryProfileList;
  canContact: boolean;
}) {
  const t = useTranslations('discovery.search');
  const pages = useCursorPages(first, (cursor) =>
    searchDiscovery(orgId, { ...params, limit: ORG_PAGE_SIZE, cursor }),
  );
  return (
    <section aria-labelledby="discovery-results-title" aria-live="polite">
      <h2 id="discovery-results-title">{t('resultsTitle')}</h2>
      {first.below_threshold ? <p>{t('belowThreshold')}</p> : null}
      {!first.below_threshold && pages.items.length === 0 ? (
        <EmptyState title={t('empty')} />
      ) : null}
      <CardList>
        {pages.items.map((profile) => (
          <CardListItem key={profile.anon_id}>
            <ResultCard orgId={orgId} profile={profile} canContact={canContact} />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </section>
  );
}

function ResultCard({
  orgId,
  profile,
  canContact,
}: {
  orgId: string;
  profile: AnonProfileDTO;
  canContact: boolean;
}) {
  const t = useTranslations('discovery.search');
  const [contacting, setContacting] = useState(false);
  return (
    <>
      <AnonProfile profile={profile} headingLevel={3} />
      {canContact && !contacting ? (
        <button
          type="button"
          onClick={() => setContacting(true)}
          className={buttonVariants({ variant: 'outline' })}
        >
          {t('contact')}
        </button>
      ) : null}
      {contacting ? <ContactRequestForm orgId={orgId} anonId={profile.anon_id} /> : null}
    </>
  );
}
