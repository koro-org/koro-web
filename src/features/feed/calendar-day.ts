import type { getFormatter } from 'next-intl/server';

type Formatter = Awaited<ReturnType<typeof getFormatter>>;

const CALENDAR_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Takvim günü (`YYYY-MM-DD`; fırsatın son başvurusu, `OpportunityDTO.deadline`) → "1 Aralık". Gün öğlene sabitlenir,
 * saat dilimi günü kaydırmaz. Sözleşmeye uymayan değer biçimlenmez, olduğu gibi gösterilir (next-intl
 * `FORMATTING_ERROR` atmaz, kart düşmez).
 */
export function formatCalendarDay(format: Formatter, day: string): string {
  const date = CALENDAR_DAY.test(day) ? new Date(`${day}T12:00:00`) : undefined;
  if (!date || Number.isNaN(date.getTime())) return day;
  return format.dateTime(date, { day: 'numeric', month: 'long' });
}
