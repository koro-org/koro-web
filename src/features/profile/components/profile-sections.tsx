import { BadgeCheckIcon, ChevronDownIcon, ChevronRightIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { DurumCipi } from '@/features/me/components/site-page';
import { Link } from '@/i18n/navigation';
import { initials } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

/**
 * Profil sayfasının parçaları (koro-design B21, WEB-111): başlık (`koro-profil-ust`), doğrulama satırı, katlanan
 * bölüm (`koro-profil-bolum`, `<details>`), Gizlilik/Ayarlar bağlantı satırları (`koro-profil-gizlilik`).
 */
export async function ProfileTop({
  name,
  university,
  verification,
  subline,
  headline,
  completed,
  action,
}: {
  name: string;
  university?: string;
  /** Go `getMe.student.status`: doğrulanmışta tik, süresi geçmişte uyarı çipi. */
  verification: 'none' | 'verified' | 'lapsed';
  subline?: string;
  headline?: string;
  /** Go'nun tamamlanan ve toplam bölüm sayısı (`completed_sections`, `total_sections`): "3/5 bölüm tamam". */
  completed?: { count: number; total: number };
  action: ReactNode;
}) {
  const t = await getTranslations('profile.page');
  return (
    <section
      aria-labelledby="profil-ad"
      className="flex flex-wrap items-center gap-x-6 gap-y-4 pt-2 pb-6"
    >
      <span
        aria-hidden="true"
        className="inline-flex size-[72px] shrink-0 items-center justify-center rounded-full bg-secondary text-2xl font-bold"
      >
        {initials(name)}
      </span>
      <div className="flex min-w-0 flex-1 basis-full flex-col gap-0.5 min-[480px]:basis-56">
        <h1
          id="profil-ad"
          className="my-0 text-[28px] leading-[34px] font-bold tracking-[-0.02em] break-words"
        >
          {name}
        </h1>
        {university || verification === 'lapsed' ? (
          <p className="m-0 flex flex-wrap items-center gap-2 font-bold">
            {university}
            {verification === 'verified' ? (
              <BadgeCheckIcon
                role="img"
                aria-label={t('verified')}
                className="size-5 text-primary"
              />
            ) : null}
            {verification === 'lapsed' ? (
              <DurumCipi ton="uyari">{t('lapsedChip')}</DurumCipi>
            ) : null}
          </p>
        ) : null}
        {subline ? <p className="m-0 text-[15px] text-muted-foreground">{subline}</p> : null}
        {headline ? <p className="m-0 text-[15px] text-muted-foreground">{headline}</p> : null}
        {completed ? (
          <p className="m-0 text-sm text-muted-foreground">{t('completed', completed)}</p>
        ) : null}
      </div>
      <div className="shrink-0 max-[479px]:w-full max-[479px]:[&>*]:w-full">{action}</div>
    </section>
  );
}

export function VerificationRow({
  text,
  href,
  label,
  warning = false,
}: {
  text: string;
  href: string;
  label: string;
  warning?: boolean;
}) {
  return (
    <section
      aria-label={text}
      className={cn(
        'mb-3 flex flex-wrap items-center justify-between gap-3 rounded-koro-kart px-5 py-4',
        warning ? 'bg-warning text-warning-foreground' : 'bg-muted',
      )}
    >
      <p className="m-0 font-semibold">{text}</p>
      <Link href={href} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
        {label}
      </Link>
    </section>
  );
}

export function ProfileFold({
  title,
  open = false,
  children,
}: {
  title: string;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={open} className="group border-b">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-4 text-lg font-bold [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDownIcon
          aria-hidden="true"
          className="size-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="flex flex-col gap-4 pb-6 [&>*>h2:first-child]:sr-only">{children}</div>
    </details>
  );
}

export function ProfileLinkRow({
  href,
  label,
  target,
}: {
  href: string;
  label: string;
  target: string;
}) {
  return (
    <Link
      href={href}
      className="mt-6 flex min-h-14 items-center justify-between gap-3 rounded-[20px] bg-muted px-5 py-3 font-bold text-foreground no-underline hover:bg-accent"
    >
      <span className="min-w-0">{label}</span>
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
        {target}
        <ChevronRightIcon aria-hidden="true" className="size-5" />
      </span>
    </Link>
  );
}
