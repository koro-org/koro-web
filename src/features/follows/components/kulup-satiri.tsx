import type { ReactNode } from 'react';

import { Amblem } from '@/components/koro/kulup-karti';
import { orgPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

/**
 * Kulüplerim satırı (koro-design `koro-kulup-satiri`, WEB-111): 48 px amblem, ad (public sayfası varsa bağlantı),
 * altında "Üniversite · durum" satırı (kulüpte; BE-242, BE-248), sağda tek eylem. Amblem süstür (ad yanında okunur).
 */
export function KulupSatiri({
  org,
  detail,
  action,
}: {
  org: {
    org_id?: string;
    kind?: string;
    name: string;
    slug?: string;
    university?: { name: string; short_name?: string };
  };
  detail: ReactNode;
  action?: ReactNode;
}) {
  const university = org.university?.short_name || org.university?.name;
  const path = org.kind && org.slug ? orgPath(org.kind, org.slug) : undefined;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b py-5 last:border-b-0">
      <Amblem
        name={org.name}
        seed={org.org_id}
        size="sm"
        className="size-12 rounded-[14px] text-base"
      />
      <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1.5">
        {path ? (
          <Link
            href={path}
            className="text-lg leading-6 font-bold break-words text-foreground no-underline hover:underline"
          >
            {org.name}
          </Link>
        ) : (
          <span className="text-lg leading-6 font-bold break-words">{org.name}</span>
        )}
        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
          {university ? <span>{university} ·</span> : null}
          {detail}
        </span>
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </li>
  );
}

/** Satır listesi kabı. */
export function KulupSatirlari({ children }: { children: ReactNode }) {
  return <ul className="m-0 list-none border-t p-0">{children}</ul>;
}
