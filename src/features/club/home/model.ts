import { metrikSayisi, type Sayi } from '@/components/koro/grafik/sayi';
import { countOf } from '@/features/company/insights/model';
import type {
  ClubEventDTO,
  ClubEventsDTO,
  ClubMembersDTO,
  ClubStats,
  ClubTrend,
  HomeMetricDTO,
  MonthDTO,
} from '@/lib/api/generated/model';

/**
 * Kulüp ana sayfasının saf yardımcıları (WEB-197; tasarım `kulup-yonetim-icgoruleri-2026-12-21` §2). Sayılar Go'nun
 * (`getOrgHomeSummary`, `getClubStats`); burada seçilir, yerleştirilir ve yalnız grafik cümlesinin toplamı alınır.
 *
 * Katılım oranı yalnız girişte bilet okutulan etkinliklerden hesaplanır (BE-291: `attendance_registered`,
 * `attendance_checked_in`, `checkin_enabled`). Bu alanları vermeyen eski sunucuda oran okutmasız etkinlikleri de sayar
 * ve düşük çıkar: yüzde gösterilmez.
 */

/** Yüzde yazmak için en az kayıt: daha azında "6 kayıttan 4 kişi geldi" denir. Gizlilik değil, anlam sınırı. */
export const MIN_FOR_RATE = 10;

/** Kulüp ölçüleri (`HomeMetricDTO.key`), gösterim sırasıyla. */
export const CLUB_METRICS = [
  'members',
  'registrations',
  'attendance_rate',
  'sponsorship_orders',
] as const;
export type ClubMetricKey = (typeof CLUB_METRICS)[number];

/** Sayının altındaki cümle: `club.home.baglam.<id>` + değerleri. */
export type ClubMetricContext = {
  id:
    | 'uyeDegisti'
    | 'uyeKatildi'
    | 'uyeAyrildi'
    | 'uyeAyni'
    | 'etkinlikte'
    | 'etkinlikYok'
    | 'kayitYok'
    | 'geldi'
    | 'okutulanlardaGeldi'
    | 'okutulmadi'
    | 'teslimBekliyor'
    | 'teslimBekleyenYok';
  values: Record<string, number>;
};

export type ClubNumber = { key: ClubMetricKey; sayi: Sayi; context: ClubMetricContext | null };

const context = (
  id: ClubMetricContext['id'],
  values: ClubMetricContext['values'] = {},
): ClubMetricContext => ({ id, values });

/** Oranın payı ve paydası; eski sunucu vermezse `null`. */
export function attendanceOf(
  events: ClubEventsDTO,
): { registered: number; checkedIn: number } | null {
  const { attendance_registered: registered, attendance_checked_in: checkedIn } =
    events as Partial<ClubEventsDTO>;
  return registered === undefined || checkedIn === undefined ? null : { registered, checkedIn };
}

function memberContext({ joined_in_range: joined, left_in_range: left }: ClubMembersDTO) {
  if (joined > 0 && left > 0) return context('uyeDegisti', { joined, left });
  if (joined > 0) return context('uyeKatildi', { joined });
  if (left > 0) return context('uyeAyrildi', { left });
  return context('uyeAyni');
}

/** Kaydın kaç etkinlikten geldiği. Liste kısaltılmışsa (Go en çok 50 etkinlik verir) cümle yok. */
function registrationContext(events: ClubEventsDTO) {
  if (events.items.length < events.count + events.cancelled) return null;
  const count = events.items.filter((item) => item.held).length;
  if (count === 0) return context('etkinlikYok');
  return context(events.registered > 0 ? 'etkinlikte' : 'kayitYok', { count });
}

function attendanceNumber(metric: HomeMetricDTO, events: ClubEventsDTO | undefined) {
  const attendance = events && attendanceOf(events);
  if (metric.value === null || metric.value === undefined) {
    // Okutma kullanılmadıysa oran %0 değil, yoktur.
    const unscanned = attendance?.registered === 0 && events!.registered > 0;
    return { sayi: metrikSayisi(metric), context: unscanned ? context('okutulmadi') : null };
  }
  if (!attendance) return { sayi: { tur: 'gosterilmiyor' } as const, context: null };
  return {
    sayi:
      attendance.registered < MIN_FOR_RATE
        ? ({ tur: 'gosterilmiyor' } as const)
        : metrikSayisi(metric),
    // Payda yandaki "Etkinlik kaydı"ndan küçükse nedeni cümlede yazar.
    context: context(
      attendance.registered < events!.registered ? 'okutulanlardaGeldi' : 'geldi',
      attendance,
    ),
  };
}

/**
 * "Son 30 gün"ün sayıları: özetin ölçüleri + aynı dönemle okunmuş `getClubStats`'tan birer cümle. Ticaret kapalıysa
 * sipariş yok (üç sayı kalır). İstatistik okunamadıysa sayılar cümlesizdir ve oran gösterilmez (kaç kayda dayandığı
 * bilinmez).
 */
export function clubNumbers(
  metrics: readonly HomeMetricDTO[],
  stats: ClubStats | null | undefined,
  commerce: boolean,
): ClubNumber[] {
  return CLUB_METRICS.flatMap((key): ClubNumber[] => {
    const metric = metrics.find((item) => item.key === key);
    if (!metric) return [];
    const sayi = metrikSayisi(metric);
    switch (key) {
      case 'members':
        return [{ key, sayi, context: stats ? memberContext(stats.members) : null }];
      case 'registrations':
        return [{ key, sayi, context: stats ? registrationContext(stats.events) : null }];
      case 'attendance_rate':
        return [{ key, ...attendanceNumber(metric, stats?.events) }];
      case 'sponsorship_orders': {
        if (!commerce) return [];
        if (!stats || !metric.value) return [{ key, sayi, context: null }];
        const by = stats.sponsorship.by_status;
        const count = countOf(by, 'paid') + countOf(by, 'in_fulfilment');
        return [
          {
            key,
            sayi,
            context:
              count > 0 ? context('teslimBekliyor', { count }) : context('teslimBekleyenYok'),
          },
        ];
      }
    }
  });
}

// --- Etkinliklere katılım ---

/** Grafikte gösterilen en yeni etkinlik sayısı. */
export const CHART_EVENTS = 5;

export type AttendanceRow = {
  id: string;
  title: string;
  registered: number;
  /** Gelen; girişte bilet okutulmadıysa `null`. */
  checkedIn: number | null;
  /** Go'nun oranı; okutma yoksa ya da kayıt `MIN_FOR_RATE` altındaysa `null`. */
  rate: number | null;
};

export type AttendanceChart = {
  rows: AttendanceRow[];
  /** Gösterilen etkinliklerin dışında da biten etkinlik var mı. */
  more: boolean;
  /** Girişte bilet okutulan ve kaydı olan etkinliklerin toplamı; öyle etkinlik yoksa `null`. */
  total: { count: number; registered: number; checkedIn: number } | null;
};

/** Etkinlik bitti mi. Bitişi vermeyen eski sunucuda başlamış olması yeter. */
function ended(event: ClubEventDTO, now: Date): boolean {
  const end = (event as Partial<ClubEventDTO>).ends_at;
  return event.held && (end === undefined || Date.parse(end) <= now.getTime());
}

/** Okutma kullanıldı mı. Eski sunucu ayarı vermez: hiç giriş yoksa okutulmamış sayılır. */
export function usedCheckin(event: ClubEventDTO): boolean {
  return (event as Partial<ClubEventDTO>).checkin_enabled ?? event.checked_in > 0;
}

/** Biten en yeni etkinlikler (Go'nun sırası: en yeni önce). İptal edilen, süren ve yapılmamış etkinlik girmez. */
export function attendanceChart(items: readonly ClubEventDTO[], now: Date): AttendanceChart {
  const past = items.filter((item) => ended(item, now));
  const rows = past.slice(0, CHART_EVENTS).map((item): AttendanceRow => {
    const scanned = usedCheckin(item);
    return {
      id: item.event_id,
      title: item.title,
      registered: item.registered,
      checkedIn: scanned ? item.checked_in : null,
      rate: scanned && item.registered >= MIN_FOR_RATE ? item.attendance_rate : null,
    };
  });
  const counted = rows.filter((row) => row.checkedIn !== null && row.registered > 0);
  return {
    rows,
    more: past.length > rows.length,
    total:
      counted.length === 0
        ? null
        : {
            count: counted.length,
            registered: counted.reduce((sum, row) => sum + row.registered, 0),
            checkedIn: counted.reduce((sum, row) => sum + (row.checkedIn ?? 0), 0),
          },
  };
}

// --- Üyelik ---

/** Ana sayfadaki üyelik grafiğinin ayları (Sonuçlar'da seçili dönemin hepsi çizilir). */
export const CHART_MONTHS = 6;

export type MembershipChart = {
  /** Son altı takvim ayı, eskiden yeniye. */
  months: MonthDTO[];
  joined: number;
  left: number;
  /** Hareketi olan ay ikiden azsa çubuk çizilmez, cümle yeter. */
  drawn: boolean;
};

export function membershipChart(monthly: readonly MonthDTO[]): MembershipChart {
  const months = monthly.slice(-CHART_MONTHS);
  return {
    months,
    joined: months.reduce((sum, month) => sum + month.joined, 0),
    left: months.reduce((sum, month) => sum + month.left, 0),
    drawn: months.filter((month) => month.joined > 0 || month.left > 0).length >= 2,
  };
}

// --- Sıradaki etkinliğin kayıtları (BE-293 `getClubRegistrationTrend`) ---

/** Tablodaki gün satırları bundan çoksa haftada bire iner (bugünün satırı hep kalır). */
export const TREND_TABLE_DAYS = 14;

/** Etkinliğe `daysLeft` gün kala geçerli kayıt. */
export type TrendPoint = { daysLeft: number; count: number };

export type RegistrationChart = {
  eventId: string;
  title: string;
  /** Etkinliğe kalan gün ve şu anki kayıt. */
  daysLeft: number;
  count: number;
  points: TrendPoint[];
  previous: {
    title: string;
    points: TrendPoint[];
    /** Aynı kalan günde önceki etkinliğin kaydı. */
    count: number;
    /** Etkinlik günü önceki etkinliğin sayısı artık son sayıdır, ara sayıyla karşılaştırılmaz. */
    comparable: boolean;
  } | null;
  /** Çizimin başladığı gün: iki etkinlikten kaydı erken başlayanınki. */
  span: number;
  /** Önceki etkinlik yoksa ve tek gün varsa çizgi olmaz, cümle yeter. */
  drawn: boolean;
  /** `count: null`: o gün henüz gelmedi. */
  table: { daysLeft: number; count: number | null; previous: number | null }[];
};

const trendPoints = (days: NonNullable<ClubTrend['next']>['days']): TrendPoint[] =>
  days.map((day) => ({ daysLeft: day.days_left, count: day.registered }));

/** O gün geçerli olan kayıt; ilk kayıttan önce 0. */
const countAt = (points: readonly TrendPoint[], daysLeft: number) =>
  points.find((point) => point.daysLeft === daysLeft)?.count ?? 0;

/**
 * Sıradaki etkinliğin gün gün kaydı, varsa önceki etkinlikle "etkinliğe kalan gün" üzerinden. Kulübün kendi sayısıdır,
 * 10'un altı da tam yazılır (tasarım §4). Sıradaki etkinlik yoksa `null`.
 */
export function registrationChart({ next, previous }: ClubTrend): RegistrationChart | null {
  const points = next ? trendPoints(next.days) : [];
  const now = points.at(-1);
  if (!next || !now) return null;
  const before = previous ? trendPoints(previous.days) : [];
  const span = Math.max(points[0]!.daysLeft, before[0]?.daysLeft ?? 0);
  const step = span >= TREND_TABLE_DAYS ? 7 : 1;
  const days = Array.from({ length: span + 1 }, (_, i) => span - i).filter(
    (day) => day % step === 0 || day === now.daysLeft,
  );
  const compared = previous && before.length > 0 ? previous : null;
  return {
    eventId: next.event_id,
    title: next.title,
    daysLeft: now.daysLeft,
    count: now.count,
    points,
    previous: compared && {
      title: compared.title,
      points: before,
      count: countAt(before, now.daysLeft),
      comparable: now.daysLeft > 0,
    },
    span,
    drawn: span > 0 && (points.length > 1 || compared !== null),
    table: days.map((day) => ({
      daysLeft: day,
      count: day < now.daysLeft ? null : countAt(points, day),
      previous: compared ? countAt(before, day) : null,
    })),
  };
}

/**
 * Yeni kulüp: bir yılda ne etkinlik ne üye hareketi var; grafiklerin yerinde tek kutu durur. Kulübü açan ya da
 * sahiplenen yöneticinin kendi üyeliği de bir katılmadır, sayılmaz.
 */
export function nothingYet({ events, members }: ClubStats): boolean {
  return (
    events.count === 0 &&
    events.items.every((item) => !item.held) &&
    members.joined_in_range <= 1 &&
    members.left_in_range === 0
  );
}
