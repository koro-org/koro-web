import { getFormatter } from 'next-intl/server';

/** Etkinlik zamanı; etkinliğin gösterim saat diliminde (Go `display_timezone`). */
export async function EventTime({ value, timeZone }: { value: string; timeZone: string }) {
  const format = await getFormatter();
  return (
    <time dateTime={value}>
      {format.dateTime(new Date(value), { dateStyle: 'long', timeStyle: 'short', timeZone })}
    </time>
  );
}
