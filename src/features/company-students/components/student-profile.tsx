import { getFormatter, getTranslations } from 'next-intl/server';

import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem, ChipList, ChipListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { RoleName } from '@/features/org/components/role-name';
import { Paragraphs } from '@/features/public/components/paragraphs';
import { Link } from '@/i18n/navigation';
import type { StudentProfileL3DTO } from '@/lib/api/generated/model';
import type { OrgPanelPaths } from '@/lib/routes';

/**
 * Düzey 3 öğrenci profili (`getCompanyStudentProfile`; WEB-013, BE-046): öğrenci şirketin iletişim talebini kabul
 * ettiği için açıktır; her okuma Go'da denetlenir. Yalnız Go'nun verdiği alanlar: e-posta yalnız öğrenci paylaştıysa,
 * kulüpler yalnız paylaştıysa (hassas kulüp hiç). Sunucuda önbelleksiz çizilir; istemciye yalnız eylem kimlikleri
 * gider. Avatar imzalı kısa ömürlü adres olduğu için gösterilmez. CV adresi yalnız düğmeyle (`CvDownload`).
 */
export async function StudentProfile({
  profile: p,
  paths,
}: {
  profile: StudentProfileL3DTO;
  paths: OrgPanelPaths['company'];
}) {
  const [t, tDegree, tLevel, tLang, tKind, format] = await Promise.all([
    getTranslations('companyStudents.profile'),
    getTranslations('profile.degreeLevels'),
    getTranslations('profile.languageLevels'),
    getTranslations('profile.languageNames'),
    getTranslations('profile.experiences.kinds'),
    getFormatter(),
  ]);
  return (
    <>
      <h1>
        {p.first_name} {p.last_name}
      </h1>
      {p.headline ? <p>{p.headline}</p> : null}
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
        {p.expected_graduation ? (
          <>
            <dt>{t('graduation')}</dt>
            <dd>{p.expected_graduation}</dd>
          </>
        ) : null}
        {p.city ? (
          <>
            <dt>{t('city')}</dt>
            <dd>{p.city}</dd>
          </>
        ) : null}
        {p.contact ? (
          <>
            <dt>{t('email')}</dt>
            <dd>{p.contact.email}</dd>
          </>
        ) : null}
        <dt>{t('grantedAt')}</dt>
        <dd>
          <time dateTime={p.grant.granted_at}>
            {format.dateTime(new Date(p.grant.granted_at), { dateStyle: 'long' })}
          </time>
          {p.grant.contact_request_id ? (
            <>
              {' · '}
              <Link href={paths.contactRequest(p.grant.contact_request_id)}>{t('request')}</Link>
            </>
          ) : null}
        </dd>
      </DescriptionList>
      {p.about ? (
        <SectionCard aria-labelledby="student-about-title">
          <h2 id="student-about-title">{t('about')}</h2>
          <Paragraphs text={p.about} />
        </SectionCard>
      ) : null}
      {p.skills.length > 0 ? (
        <section aria-labelledby="student-skills-title">
          <h2 id="student-skills-title">{t('skills')}</h2>
          <ChipList>
            {p.skills.map((s) => (
              <ChipListItem key={s.skill_id}>
                {s.name}
                {s.level ? ` · ${t('skillLevel', { level: s.level })}` : null}
              </ChipListItem>
            ))}
          </ChipList>
        </section>
      ) : null}
      {p.languages.length > 0 ? (
        <section aria-labelledby="student-languages-title">
          <h2 id="student-languages-title">{t('languages')}</h2>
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
        </section>
      ) : null}
      {p.experiences.length > 0 ? (
        <section aria-labelledby="student-experiences-title">
          <h2 id="student-experiences-title">{t('experiences')}</h2>
          <CardList>
            {p.experiences.map((e, i) => (
              <CardListItem key={i}>
                <p>
                  {tKind(e.kind)} · {e.title}
                  {e.organization_name ? ` · ${e.organization_name}` : null} ·{' '}
                  {t('period', { start: e.start_month, end: e.end_month ?? t('ongoing') })}
                </p>
                {e.description ? <Paragraphs text={e.description} /> : null}
              </CardListItem>
            ))}
          </CardList>
        </section>
      ) : null}
      {p.clubs && p.clubs.length > 0 ? (
        <section aria-labelledby="student-clubs-title">
          <h2 id="student-clubs-title">{t('clubs')}</h2>
          <ChipList>
            {p.clubs.map((c) => (
              <ChipListItem key={c.org_id}>
                {c.name} · <RoleName role={c.role} />
              </ChipListItem>
            ))}
          </ChipList>
        </section>
      ) : null}
    </>
  );
}
