import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { DurumCipi } from '@/components/koro/panel/panel-p2';
import { BolumBasligi, ikincilClassName, TanimListesi } from '@/components/koro/panel/sayfa';
import { Link } from '@/i18n/navigation';
import type { AnonProfileDTO } from '@/lib/api/generated/model';

/**
 * Takma adlı (düzey 2) öğrenci profili (WEB-013; BE-051/102 → WEB-114 koro-design `kesif.html` kartı, `aday.html`
 * bölümleri): yalnız Go'nun verdiği alanlar — üniversite, bölüm, derece, sınıf, mezuniyet yılı, beceriler, diller,
 * deneyim başlıkları (kurum adı yok), profil doluluğu (dolu bölüm sayısı). Ad, e-posta, fotoğraf, CV, puan ve sıra yok;
 * başka kaynakla **birleştirilmez** (kimlik tahmini yok). `anon_id` şirketin takma adıdır (iletişim talebinde aynı kod).
 */
function useProfileText() {
  const t = useTranslations('discovery.profile');
  const tDegree = useTranslations('profile.degreeLevels');
  const tLevel = useTranslations('profile.languageLevels');
  const tLang = useTranslations('profile.languageNames');
  const tKind = useTranslations('profile.experiences.kinds');
  return {
    t,
    degree: (p: AnonProfileDTO) =>
      p.class_year
        ? t('degreeYear', { degree: tDegree(p.degree_level), year: p.class_year })
        : tDegree(p.degree_level),
    skill: (s: AnonProfileDTO['skills'][number]) =>
      s.level ? t('skillWithLevel', { name: s.name, level: s.level }) : s.name,
    language: (l: AnonProfileDTO['languages'][number]) =>
      t('languageWithLevel', {
        name: tLang.has(l.language_code as never)
          ? tLang(l.language_code as never)
          : l.language_code,
        level: tLevel(l.level),
      }),
    experience: (e: AnonProfileDTO['experiences'][number]) =>
      t('experience', {
        kind: tKind(e.kind),
        title: e.title,
        years: !e.end_year
          ? t('since', { start: e.start_year })
          : e.end_year === e.start_year
            ? String(e.start_year)
            : t('years', { start: e.start_year, end: e.end_year }),
      }),
  };
}

function Etiketler({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul aria-label={label} className="m-0 flex list-none flex-wrap gap-2 p-0">
      {children}
    </ul>
  );
}

/** Beceri adı bir satıra sığmayabilir: durum çiplerinden farklı olarak bu etiket sarar (WEB-215). */
function Etiket({ children }: { children: ReactNode }) {
  return (
    <li className="min-w-0">
      <DurumCipi className="max-w-full rounded-xl whitespace-normal">{children}</DurumCipi>
    </li>
  );
}

/** Keşif sonucundaki aday kartı (`p4-aday`): başlık bağlantısı profil sayfasına gider. */
export function AnonProfileCard({ profile: p, href }: { profile: AnonProfileDTO; href: string }) {
  const { t, degree, skill, language, experience } = useProfileText();
  const titleId = `aday-${p.anon_id}`;
  return (
    <article
      aria-labelledby={titleId}
      className="flex h-full flex-col gap-2 rounded-2xl bg-card px-6 py-5 ring-1 ring-border ring-inset"
    >
      <h2 id={titleId} className="m-0 panel-baslik-2">
        <Link
          href={href}
          className="inline-flex min-h-9 items-center text-foreground no-underline hover:text-primary hover:underline"
        >
          {t('title', { code: p.anon_id })}
        </Link>
      </h2>
      <p className="m-0 font-semibold">
        {p.department ? `${p.university.name} · ${p.department.name}` : p.university.name}
      </p>
      <p className={ikincilClassName}>
        {degree(p)}
        {p.expected_graduation_year
          ? ` · ${t('graduationShort', { year: String(p.expected_graduation_year) })}`
          : null}
      </p>
      {p.skills.length > 0 ? (
        <Etiketler label={t('skills')}>
          {p.skills.map((s) => (
            <Etiket key={s.skill_id}>{skill(s)}</Etiket>
          ))}
        </Etiketler>
      ) : null}
      {p.languages.length > 0 ? (
        <p className={ikincilClassName}>
          {t('languagesLine', { list: p.languages.map(language).join(', ') })}
        </p>
      ) : null}
      {p.experiences.length > 0 ? (
        <p className={ikincilClassName}>
          {t('experiencesLine', { list: p.experiences.map(experience).join(' · ') })}
        </p>
      ) : null}
      <p className={`${ikincilClassName} mt-auto pt-2`}>
        {t('completenessLine', { count: p.profile_completeness })}
      </p>
    </article>
  );
}

/** Profil sayfasının bölümleri (`p4-profil`): Okul, Beceriler, Diller, Deneyim, Profil doluluğu. */
export function AnonProfile({ profile: p }: { profile: AnonProfileDTO }) {
  const { t, degree, skill, language, experience } = useProfileText();
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <section aria-labelledby="aday-okul" className="flex flex-col gap-3">
        <BolumBasligi id="aday-okul">{t('school')}</BolumBasligi>
        <TanimListesi>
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
            <dt>{t('degreeAndYear')}</dt>
            <dd>{degree(p)}</dd>
          </div>
          {p.expected_graduation_year ? (
            <div>
              <dt>{t('graduation')}</dt>
              <dd>{p.expected_graduation_year}</dd>
            </div>
          ) : null}
        </TanimListesi>
      </section>
      {p.skills.length > 0 ? (
        <section aria-labelledby="aday-beceri" className="flex flex-col gap-3">
          <BolumBasligi id="aday-beceri">{t('skills')}</BolumBasligi>
          <Etiketler label={t('skills')}>
            {p.skills.map((s) => (
              <Etiket key={s.skill_id}>{skill(s)}</Etiket>
            ))}
          </Etiketler>
        </section>
      ) : null}
      {p.languages.length > 0 ? (
        <section aria-labelledby="aday-dil" className="flex flex-col gap-3">
          <BolumBasligi id="aday-dil">{t('languages')}</BolumBasligi>
          <Etiketler label={t('languages')}>
            {p.languages.map((l) => (
              <Etiket key={l.language_code}>{language(l)}</Etiket>
            ))}
          </Etiketler>
        </section>
      ) : null}
      {p.experiences.length > 0 ? (
        <section aria-labelledby="aday-deneyim" className="flex flex-col gap-3">
          <BolumBasligi id="aday-deneyim">{t('experiences')}</BolumBasligi>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {p.experiences.map((e, i) => (
              <li key={i}>{experience(e)}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <section aria-labelledby="aday-doluluk" className="flex flex-col gap-3">
        <BolumBasligi id="aday-doluluk">{t('completeness')}</BolumBasligi>
        <p className="m-0">{t('sections', { count: p.profile_completeness })}</p>
      </section>
    </div>
  );
}
