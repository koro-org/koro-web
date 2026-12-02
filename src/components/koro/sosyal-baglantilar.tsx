import { GlobeIcon, LinkIcon, MailIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import { InstagramGlifi } from './instagram-glifi';

/** Sosyal bağlantı: ağ adı (Go `social_links` anahtarı, küçük harf) ve yalnız http(s)/mailto adres (çağıran doğrular). */
export type SosyalBaglanti = { network: string; url: string };

const WEBSITE = new Set(['website', 'web', 'site']);
const EMAIL = new Set(['email', 'e-posta', 'eposta', 'mail']);
/** Bilinen ağların görünen adı (marka adları çevrilmez; anahtar yoksa ağ adı baş harfi büyük). */
const NETWORK_NAMES: Record<string, string> = {
  x: 'X',
  twitter: 'X',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  facebook: 'Facebook',
  github: 'GitHub',
  discord: 'Discord',
  spotify: 'Spotify',
  medium: 'Medium',
  telegram: 'Telegram',
  whatsapp: 'WhatsApp',
  threads: 'Threads',
  bluesky: 'Bluesky',
  twitch: 'Twitch',
};

export function networkName(network: string): string {
  return NETWORK_NAMES[network] ?? network.charAt(0).toLocaleUpperCase('tr') + network.slice(1);
}

/** Instagram önce (resmî glif + "Instagram'da takip et"), sonra web sitesi, sonra öteki ağlar ad sırasıyla. */
export function sortSocialLinks(links: readonly SosyalBaglanti[]): SosyalBaglanti[] {
  const rank = (n: string) => (n === 'instagram' ? 0 : WEBSITE.has(n) ? 1 : EMAIL.has(n) ? 2 : 3);
  return [...links].sort(
    (a, b) => rank(a.network) - rank(b.network) || a.network.localeCompare(b.network),
  );
}

const iconLink =
  'inline-flex size-11 items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring';

/**
 * Kulüp başlığının sosyal simge dizisi (07 §6.2, Meta marka kuralları). Instagram: tek renk resmî glif (29 px, yarım
 * glif boşluğu) ve görünür "Instagram'da takip et". Öteki ağların resmî simgesi elimizde yok ve marka simgesi ikon
 * kütüphanesinden alınmaz (07 §2.3): web sitesi ve e-posta için genel lucide simgesi, öteki ağlar genel bağlantı
 * simgesi + erişilebilir ad (ağın adı). Hepsi aynı renk (`currentColor`) ve 29 px. Dış bağlantı: yeni sekme,
 * `noopener noreferrer nofollow ugc` (kullanıcı içeriği).
 */
export function SosyalBaglantilar({
  links,
  label,
  className,
}: {
  links: readonly SosyalBaglanti[];
  /** Listenin erişilebilir adı ("Sosyal medya"). */
  label: string;
  className?: string;
}) {
  const t = useTranslations('koro.social');
  const tSource = useTranslations('koro.source');
  if (links.length === 0) return null;
  return (
    <ul
      aria-label={label}
      data-slot="sosyal-baglantilar"
      className={cn('m-0 flex list-none flex-wrap items-center gap-1 p-0', className)}
    >
      {sortSocialLinks(links).map(({ network, url }) => {
        const external = { href: url, target: '_blank', rel: 'noopener noreferrer nofollow ugc' };
        if (network === 'instagram') {
          return (
            <li key={network}>
              <a
                {...external}
                className="inline-flex min-h-11 items-center gap-0 rounded-full pr-4 font-semibold text-foreground no-underline transition-colors hover:bg-accent focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {/* Glif süs: görünür metin bağlantının adı. Yarım glif boşluğu (14,5 px) korunur. */}
                <InstagramGlifi label={null} className="-my-[14.5px]" />
                <span>{tSource('followOnInstagram')}</span>
                <span className="sr-only"> {tSource('newTab')}</span>
              </a>
            </li>
          );
        }
        const name = WEBSITE.has(network)
          ? t('website')
          : EMAIL.has(network)
            ? t('email')
            : networkName(network);
        const Icon = WEBSITE.has(network) ? GlobeIcon : EMAIL.has(network) ? MailIcon : LinkIcon;
        return (
          <li key={network}>
            <a {...external} aria-label={name} title={name} className={iconLink}>
              <Icon aria-hidden="true" className="size-[29px] [stroke-width:1.75]" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
