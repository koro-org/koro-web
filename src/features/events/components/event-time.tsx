import { getFormatter } from 'next-intl/server';

/**
 * Zaman: etkinlikte etkinliğin gösterim saat diliminde (Go `display_timezone`); `timeZone` verilmezse uygulamanınki
 * (`i18n/request.ts`; ör. bildirim, talep tarihleri).
 */
export async function EventTime({ value, timeZone }: { value: string; timeZone?: string }) {
  const format = await getFormatter();
  return (
    <time dateTime={value}>
      {format.dateTime(new Date(value), {
        dateStyle: 'long',
        timeStyle: 'short',
        ...(timeZone ? { timeZone } : {}),
      })}
    </time>
  );
}
