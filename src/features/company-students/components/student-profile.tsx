import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { DurumCipi, Ikincil } from '@/components/koro/panel/panel-p2';
import { BolumBasligi, TanimListesi } from '@/components/koro/panel/sayfa';
import { RoleName } from '@/features/org/components/role-name';
import { Paragraphs } from '@/features/public/components/paragraphs';
import type { StudentProfileL3DTO } from '@/lib/api/generated/model';

/**
 * Düzey 3 öğrenci profili (`getCompanyStudentProfile`; WEB-013, BE-046): öğrenci şirketin iletişim talebini kabul
 * ettiği için açıktır; her okuma Go'da denetlenir. Yalnız Go'nun verdiği alanlar: e-posta yalnız öğrenci paylaştıysa,
 * kulüpler yalnız paylaştıysa (hassas kulüp hiç). Sunucuda önbelleksiz çizilir; istemciye yalnız eylem kimlikleri
 * gider. Avatar imzalı kısa ömürlü adres olduğu için gösterilmez. CV adresi yalnız düğmeyle (`CvDownload`). Görünüm
 * koro-design panel `erisim-verenler.html?durum=ayrinti` (WEB-114): Hakkında, Kulüpler, Beceriler, Diller, Deneyim.
 */
export async function StudentProfile({ profile: p }: { profile: StudentProfileL3DTO }) {
  const [t, tDegree, tLevel, tLang, tKind] = await Promise.all([
    getTranslations('companyStudents.profile'),
    getTranslations('profile.degreeLevels'),
    getTranslations('profile.languageLevels'),
    getTranslations('profile.languageNames'),
    getTranslations('profile.experiences.kinds'),
  ]);
  const chip = (key: string, text: ReactNode) => (
    <li key={key} className="min-w-0">
      {/* Kulüp adı ve görev telefonda bir satıra sığmayabilir: durum çiplerinden farklı olarak bu liste sarar. */}
      <DurumCipi className="max-w-full rounded-xl whitespace-normal">{text}</DurumCipi>
    </li>
  );
  const chips = (label: string, items: ReactNode[]) => (
    <ul aria-label={label} className="m-0 flex list-none flex-wrap gap-2 p-0">
      {items}
    </ul>
  );
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <section aria-labelledby="ogrenci-hakkinda" className="flex flex-col gap-3">
        <BolumBasligi id="ogrenci-hakkinda">{t('about')}</BolumBasligi>
        {p.headline ? <p className="m-0 text-xl leading-7 font-bold">{p.headline}</p> : null}
        {p.about ? <Paragraphs text={p.about} /> : null}
        <TanimListesi duzen="dar" className="max-w-120">
          <div>
            <dt>{t('university')}</dt>
            <dd>{p.university.name}</dd>
          </div>
          {p.department ? (
            <div>
              <dt>{t('department')}</dt>
              <dd>{p.department.name}</dd>
            </div>
          ) : null}
          <div>
            <dt>{t('degree')}</dt>
            <dd>
              {p.class_year
                ? t('degreeYear', { degree: tDegree(p.degree_level), year: p.class_year })
                : tDegree(p.degree_level)}
            </dd>
          </div>
          {p.expected_graduation ? (
            <div>
              <dt>{t('graduation')}</dt>
              <dd>{p.expected_graduation}</dd>
            </div>
          ) : null}
          {p.city ? (
            <div>
              <dt>{t('city')}</dt>
              <dd>{p.city}</dd>
            </div>
          ) : null}
          <div>
            <dt>{t('email')}</dt>
            <dd>{p.contact ? p.contact.email : t('emailHidden')}</dd>
          </div>
        </TanimListesi>
        <Ikincil>{t('emailNote')}</Ikincil>
      </section>
      {p.clubs && p.clubs.length > 0 ? (
        <section aria-labelledby="ogrenci-kulup" className="flex flex-col gap-3">
          <BolumBasligi id="ogrenci-kulup">{t('clubs')}</BolumBasligi>
          {chips(
            t('clubs'),
            p.clubs.map((c) =>
              chip(
                c.org_id,
                <>
                  {c.name} · <RoleName role={c.role} />
                </>,
              ),
            ),
          )}
        </section>
      ) : null}
      {p.skills.length > 0 ? (
        <section aria-labelledby="ogrenci-beceri" className="flex flex-col gap-3">
          <BolumBasligi id="ogrenci-beceri">{t('skills')}</BolumBasligi>
          {chips(
            t('skills'),
            p.skills.map((s) =>
              chip(
                s.skill_id,
                s.level ? `${s.name} · ${t('skillLevel', { level: s.level })}` : s.name,
              ),
            ),
          )}
        </section>
      ) : null}
      {p.languages.length > 0 ? (
        <section aria-labelledby="ogrenci-dil" className="flex flex-col gap-3">
          <BolumBasligi id="ogrenci-dil">{t('languages')}</BolumBasligi>
          {chips(
            t('languages'),
            p.languages.map((l) =>
              chip(
                l.language_code,
                `${tLang.has(l.language_code as never) ? tLang(l.language_code as never) : l.language_code} · ${tLevel(l.level)}`,
              ),
            ),
          )}
        </section>
      ) : null}
      {p.experiences.length > 0 ? (
        <section aria-labelledby="ogrenci-deneyim" className="flex flex-col gap-3">
          <BolumBasligi id="ogrenci-deneyim">{t('experiences')}</BolumBasligi>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {p.experiences.map((e, i) => (
              <li key={i} className="flex flex-col gap-1">
                <span>
                  {tKind(e.kind)} · {e.title}
                  {e.organization_name ? ` · ${e.organization_name}` : null} ·{' '}
                  {t('period', { start: e.start_month, end: e.end_month ?? t('ongoing') })}
                </span>
                {e.description ? <Paragraphs text={e.description} /> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
