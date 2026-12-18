import type { ReactNode } from 'react';

import { LinkRow } from '@/components/ui/link-row';
import { Notice } from '@/components/ui/notice';
import { Link } from '@/i18n/navigation';

/**
 * Bağlantıdan gelen ve sekmesi olmayan süzgecin notu (BE-199 etkinlik süzgeci, WEB-086): liste neye daraltıldı ve
 * süzgeçsiz listeye dönüş. `clear` diğer süzgeçleri korur (`filterQuery`), imleç adreste yok.
 */
export function FilterNote({
  children,
  clearLabel,
  clear,
}: {
  children: ReactNode;
  clearLabel: string;
  clear: { pathname: string; query: Record<string, string> };
}) {
  return (
    <Notice role="note" className="mb-3">
      <p>{children}</p>
      <LinkRow>
        <Link href={clear}>{clearLabel}</Link>
      </LinkRow>
    </Notice>
  );
}
