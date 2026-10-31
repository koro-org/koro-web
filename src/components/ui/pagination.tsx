import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Sayfalama çubuğu (WEB-048): imleçli listelerin "sonraki sayfa" bağlantısı (`Pager`, public) ve "daha fazla göster"
 * düğmesi (`LoadMore`, oturumlu) aynı yerde, ortada ve dokunmaya uygun durur. Koro sayfalaması imleçlidir (Go'nun
 * opak imleci): numaralı sayfa yok, geri dönüş tarayıcı geçmişiyle.
 */
export const paginationClassName = 'mt-6 flex flex-wrap items-center justify-center gap-3';

export function Pagination({ className, ...props }: ComponentProps<'nav'>) {
  return <nav className={cn(paginationClassName, className)} {...props} />;
}
