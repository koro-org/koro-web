import type { UniversiteKutusuVerisi } from '@/components/koro/kulup-karti';
import { universityPath } from '@/features/public/paths';
import { safeExternalUrl } from '@/features/public/text';
import type {
  DepartmentDTO,
  FacultyDTO,
  UniversityCardDTO,
  UniversityDTO,
} from '@/lib/api/generated/model';
import { listUniversitiesQueryQMax } from '@/lib/api/generated/zod/directory/directory.zod';

/**
 * Public üniversite dizininin görünümü: sayfanın ve "use cache"in taşıdığı tek biçim. Yalnız gösterilen alanlar seçilir
 * (izin listesi): `yok_code` ve `yok_program_code` görünüme girmez (bugünkü örnek veride `ORNEK-*`, okura anlamı yok).
 */
export type UniversityCardView = {
  universityId: string;
  /** Üniversitenin org kimliği ("Takip et": `followOrg`). */
  orgId: string;
  name: string;
  shortName?: string;
  city: string;
  type: UniversityCardDTO['type'];
};

export type FacultyView = { facultyId: string; name: string };

export type UniversityView = UniversityCardView & {
  websiteUrl?: string;
  faculties: FacultyView[];
};

export type DepartmentView = {
  departmentId: string;
  name: string;
  degreeLevel: DepartmentDTO['degree_level'];
  durationYears?: number;
  facultyId?: string;
};

/** Fakülte ve bölümleri; adı olmayan grup, fakülteye bağlı olmayan bölümlerdir. */
export type FacultyGroup = { facultyId?: string; name?: string; departments: DepartmentView[] };

export function toUniversityCardView(dto: UniversityCardDTO): UniversityCardView {
  return {
    universityId: dto.university_id,
    orgId: dto.org_id,
    name: dto.name,
    city: dto.city,
    type: dto.type,
    ...(dto.short_name ? { shortName: dto.short_name } : {}),
  };
}

export function toUniversityView(dto: UniversityDTO): UniversityView {
  const websiteUrl = safeExternalUrl(dto.website_url);
  return {
    ...toUniversityCardView(dto),
    faculties: dto.faculties.map(toFacultyView),
    ...(websiteUrl ? { websiteUrl } : {}),
  };
}

function toFacultyView(dto: FacultyDTO): FacultyView {
  return { facultyId: dto.faculty_id, name: dto.name };
}

export function toDepartmentView(dto: DepartmentDTO): DepartmentView {
  return {
    departmentId: dto.department_id,
    name: dto.name,
    degreeLevel: dto.degree_level,
    ...(dto.duration_years ? { durationYears: dto.duration_years } : {}),
    ...(dto.faculty_id ? { facultyId: dto.faculty_id } : {}),
  };
}

/**
 * Bölümleri fakültelere dağıtır. Fakülte sırası Go'nunki (ad sırası), bölüm sırası Türkçe ada göre (Go en yeniyi önce
 * verir). Bölümü olmayan fakülte de listelenir; fakültesi olmayan ya da fakültesi listede bulunmayan (kapatılmış)
 * bölümler sondaki adsız gruba düşer, bölüm kaybolmaz.
 */
export function groupByFaculty(
  faculties: readonly FacultyView[],
  departments: readonly DepartmentView[],
): FacultyGroup[] {
  const sorted = [...departments].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const known = new Set(faculties.map((f) => f.facultyId));
  const groups: FacultyGroup[] = faculties.map(({ facultyId, name }) => ({
    facultyId,
    name,
    departments: sorted.filter((d) => d.facultyId === facultyId),
  }));
  const others = sorted.filter((d) => !d.facultyId || !known.has(d.facultyId));
  return others.length > 0 ? [...groups, { departments: others }] : groups;
}

/** Arama kutusunun adresteki adı; aranan kurum adı ya da şehirdir, kişisel veri değil (Go'nun `q`'su). */
export const UNIVERSITY_SEARCH_PARAM = 'ara';
export const UNIVERSITY_SEARCH_MIN = 2;
export const UNIVERSITY_SEARCH_MAX = listUniversitiesQueryQMax;

/** Adresteki arama metni. Go `q` için 2-100 karakter ister: kısası yok sayılır, uzunu kırpılır (422 sayfası çıkmaz). */
export function readUniversitySearch(value: string | string[] | undefined): string | undefined {
  const text = (Array.isArray(value) ? value[0] : value)?.trim().slice(0, UNIVERSITY_SEARCH_MAX);
  return text && text.length >= UNIVERSITY_SEARCH_MIN ? text : undefined;
}

/** Üniversite kutusu (`UniversiteKutusu`, WEB-100): ad ve kısa ad; Go liste DTO'sunda logo ve etkinlik sayısı yok. */
export function toUniversiteKutusu(university: UniversityCardView): UniversiteKutusuVerisi {
  return {
    id: university.universityId,
    href: universityPath(university.universityId),
    name: university.name,
    ...(university.shortName ? { shortName: university.shortName } : {}),
  };
}
