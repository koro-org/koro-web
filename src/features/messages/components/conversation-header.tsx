import { ArrowLeftIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { Amblem } from '@/components/koro/kulup-karti';
import { Link } from '@/i18n/navigation';
import { MESSAGES_PATH } from '@/lib/routes';

/**
 * Talep ve konuşma ekranının başı (koro-design B20 `koro-konusma__ust`, WEB-111): dar ekranda "Mesajlar" geri
 * bağlantısı (geniş ekranda kutu yanda), şirketin amblemi, adı (h1), "Konu: …" ve durum rozeti.
 */
export async function ConversationHeader({
  company,
  orgId,
  subject,
  status,
  menu,
}: {
  company: string;
  orgId?: string;
  subject?: string;
  status: ReactNode;
  menu?: ReactNode;
}) {
  const t = await getTranslations('messages');
  return (
    <header className="mb-5 flex flex-col gap-3 border-b pb-5">
      <p className="m-0 lg:hidden">
        <Link
          href={MESSAGES_PATH}
          className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-foreground no-underline [&_svg]:size-[18px]"
        >
          <ArrowLeftIcon aria-hidden="true" />
          {t('title')}
        </Link>
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Amblem name={company} seed={orgId} size="sm" />
        {/* En az 160 px: dar ekranda rozet adın altına iner, ad sıkışmaz. */}
        <div className="min-w-40 flex-1">
          <h1
            dir="auto"
            className="my-0 text-[22px] leading-7 font-bold tracking-[-0.015em] break-words"
          >
            {company}
          </h1>
          {subject ? (
            <p dir="auto" className="m-0 text-[15px] text-muted-foreground break-words">
              {t('subject', { subject })}
            </p>
          ) : null}
        </div>
        <span className="flex shrink-0 items-center gap-2">
          {status}
          {menu}
        </span>
      </div>
    </header>
  );
}
