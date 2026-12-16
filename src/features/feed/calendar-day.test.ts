import { createFormatter } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { formatCalendarDay } from './calendar-day';

const format = createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' });

describe('formatCalendarDay', () => {
  it('takvim gününü gün ve ay adıyla biçimler', () => {
    expect(formatCalendarDay(format, '2026-12-01')).toBe('1 Aralık');
  });

  it('sözleşmeye uymayan değeri olduğu gibi döndürür', () => {
    expect(formatCalendarDay(format, 'yarın')).toBe('yarın');
    expect(formatCalendarDay(format, '2026-13-45')).toBe('2026-13-45');
  });
});
