import { useTranslations } from 'next-intl';

import { CardList, CardListItem, ChipList, ChipListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import type { AnonProfileDTO } from '@/lib/api/generated/model';

/**
 * Takma adlı (düzey 2) öğrenci profili (WEB-013; BE-051/102): yalnız Go'nun verdiği alanlar — üniversite, bölüm, derece,
 * sınıf, mezuniyet yılı, beceriler, diller, deneyim başlıkları (kurum adı yok), profil doluluğu. Ad, e-posta, CV,
 * kulüpler bu düzeyde yoktur ve başka kaynakla **birleştirilmez** (kimlik tahmini yok). `anon_id` şirketin takma adıdır
 * (iletişim talebinde aynı kod görünür). Sunucu sayfası ve tarayıcıdaki arama sonucu aynı bileşenle çizer.
 */
export function AnonProfile({
  profile: p,
  headingLevel = 2,
}: {
  profile: AnonProfileDTO;
  headingLevel?: 1 | 2 | 3;
}) {
  const t = useTranslations('discovery.profile');
  const tDegree = useTranslations('profile.degreeLevels');
  const tLevel = useTranslations('profile.languageLevels');
  const tLang = useTranslations('profile.languageNames');
  const tKind = useTranslations('profile.experiences.kinds');
  const Heading = (['h1', 'h2', 'h3'] as const)[headingLevel - 1]!;
  const titleId = `anon-${p.anon_id}`;
  return (
    <article aria-labelledby={titleId}>
      <Heading id={titleId}>{t('title', { code: p.anon_id })}</Heading>
      <DescriptionList>
        <dt>{t('university')}</dt>
        <dd>{p.university.name}</dd>
        {p.department ? (
          <>
            <dt>{t('department')}</dt>
            <dd>{p.department.name}</dd>
          </>
        ) : null}
        <dt>{t('degree')}</dt>
        <dd>{tDegree(p.degree_level)}</dd>
        {p.class_year ? (
          <>
            <dt>{t('classYear')}</dt>
            <dd>{p.class_year}</dd>
          </>
        ) : null}
        {p.expected_graduation_year ? (
          <>
            <dt>{t('graduation')}</dt>
            <dd>{p.expected_graduation_year}</dd>
          </>
        ) : null}
        <dt>{t('completeness')}</dt>
        <dd>{t('sections', { count: p.profile_completeness })}</dd>
      </DescriptionList>
      {p.skills.length > 0 ? (
        <>
          <p>{t('skills')}</p>
          <ChipList>
            {p.skills.map((s) => (
              <ChipListItem key={s.skill_id}>
                {s.name}
                {s.level ? ` · ${t('skillLevel', { level: s.level })}` : null}
              </ChipListItem>
            ))}
          </ChipList>
        </>
      ) : null}
      {p.languages.length > 0 ? (
        <>
          <p>{t('languages')}</p>
          <ChipList>
            {p.languages.map((l) => (
              <ChipListItem key={l.language_code}>
                {tLang.has(l.language_code as never)
                  ? tLang(l.language_code as never)
                  : l.language_code}{' '}
                · {tLevel(l.level)}
              </ChipListItem>
            ))}
          </ChipList>
        </>
      ) : null}
      {p.experiences.length > 0 ? (
        <>
          <p>{t('experiences')}</p>
          <CardList>
            {p.experiences.map((e, i) => (
              <CardListItem key={i}>
                {tKind(e.kind)} · {e.title} ·{' '}
                {e.end_year
                  ? t('years', { start: e.start_year, end: e.end_year })
                  : t('since', { start: e.start_year })}
              </CardListItem>
            ))}
          </CardList>
        </>
      ) : null}
    </article>
  );
}
