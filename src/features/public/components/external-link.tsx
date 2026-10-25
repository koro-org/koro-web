import type { ReactNode } from 'react';

/** Kullanıcı içeriğinden gelen dış bağlantı: yeni sekme, referrer ve opener yok, sıralama sinyali yok. */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow ugc">
      {children}
    </a>
  );
}
