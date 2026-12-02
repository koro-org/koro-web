import { ChevronRightIcon, EllipsisIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { Button } from './button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from './dropdown-menu';

/**
 * Sayfa başlığı (07 §5.1 `PageHeader`, §4.3–4.4; WEB-093): konum (breadcrumb), tek satır `h1`, sayı, durum rozeti,
 * birincil eylem ve `⋯` menüsü. Başlığın altında açıklama paragrafı yok (07 §1 ilke 2). Görünümde tek birincil eylem
 * (`actions`); ikincil ve tehlikeli eylemler `menu`'ye (`DropdownMenuItem`, tehlikeli olan `variant="destructive"`).
 *
 * ```tsx
 * <PageHeader title="Kaynaklar" count={38} breadcrumb={[{ href: '/admin', label: 'Yönetim' }]}
 *   actions={<Button>Kaynak ekle</Button>} menu={<DropdownMenuItem>CSV indir</DropdownMenuItem>} />
 * ```
 */
export function PageHeader({
  title,
  count,
  badge,
  breadcrumb,
  actions,
  menu,
  className,
}: {
  title: ReactNode;
  count?: number;
  /** Başlığın yanındaki durum rozeti (`<Badge>`): "Ödendi". */
  badge?: ReactNode;
  /** Üst sayfalar (son öğe bu sayfa değildir; o `title`). */
  breadcrumb?: readonly { href: string; label: string }[];
  actions?: ReactNode;
  menu?: ReactNode;
  className?: string;
}) {
  const t = useTranslations('ui');
  return (
    <div data-slot="page-header" className={cn('mb-6 flex flex-col gap-2', className)}>
      {breadcrumb && breadcrumb.length > 0 ? (
        <nav aria-label={t('breadcrumb')}>
          <ol className="m-0 flex list-none flex-wrap items-center gap-1 p-0 text-sm text-muted-foreground">
            {breadcrumb.map((item) => (
              <li key={item.href} className="flex items-center gap-1">
                <Link
                  href={item.href}
                  className="text-muted-foreground no-underline hover:underline"
                >
                  {item.label}
                </Link>
                <ChevronRightIcon aria-hidden="true" className="size-3.5" />
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="my-0 min-w-0 panel:text-2xl panel:leading-8">{title}</h1>
        {count !== undefined ? (
          <span className="text-lg font-semibold text-muted-foreground tabular-nums">{count}</span>
        ) : null}
        {badge}
        {actions || menu ? (
          <div className="ml-auto flex items-center gap-2">
            {actions}
            {menu ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label={t('moreActions')}>
                    <EllipsisIcon aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">{menu}</DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
