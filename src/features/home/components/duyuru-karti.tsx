import { BadgeCheckIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Amblem } from '@/components/koro/kulup-karti';
import { postTime } from '@/features/feed/components/post-list';
import { postExcerpt, postTitle } from '@/features/feed/seo';
import { DurumCipi } from '@/features/me/components/site-page';
import { postPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import type { PostDTO } from '@/lib/api/generated/model';

/**
 * Ana sayfanın kompakt duyuru kartı (koro-design v1.2 `koro-duyuru-kart`): amblem, kuruluş adı + doğrulama tiki, kısa
 * zaman, ticari içerikte "Tanıtım" çipi, tek satır başlık (gönderi sayfasına bağlantı, kartı kaplar) ve iki satır düz
 * metin. Eylem yok; okur eylemleri gönderi sayfasında.
 */
export async function DuyuruKarti({ post }: { post: PostDTO }) {
  const [t, when] = await Promise.all([
    getTranslations('feed'),
    post.published_at ? postTime(post.published_at) : null,
  ]);
  const title = postTitle(post);
  const excerpt = postExcerpt(post);
  return (
    <article className="relative flex h-full min-w-0 flex-col gap-2 rounded-koro-kart bg-card p-5 text-card-foreground ring-1 ring-border ring-inset has-[[data-card-link]:focus-visible]:outline-3 has-[[data-card-link]:focus-visible]:outline-offset-2 has-[[data-card-link]:focus-visible]:outline-ring">
      <div className="flex min-w-0 items-center gap-3">
        <Amblem name={post.author.name} seed={post.author.org_id} size="sm" />
        <p className="m-0 flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-center gap-1 text-sm leading-5 font-bold">
            <span className="min-w-0 truncate">{post.author.name}</span>
            {post.author.verified ? (
              <BadgeCheckIcon
                role="img"
                aria-label={t('verified')}
                className="size-[15px] shrink-0 text-primary"
              />
            ) : null}
          </span>
          {when && post.published_at ? (
            <time
              dateTime={post.published_at}
              className="text-[13px] leading-[18px] text-muted-foreground"
            >
              {when}
            </time>
          ) : null}
        </p>
        {post.commercial_label ? <DurumCipi>{t('commercial')}</DurumCipi> : null}
      </div>
      <h3 className="mt-1 mb-0 line-clamp-1 text-base leading-[22px] font-bold tracking-[-0.01em] break-words">
        <Link
          href={postPath(post.post_id)}
          data-card-link=""
          className="text-foreground no-underline after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none"
        >
          {title}
        </Link>
      </h3>
      {excerpt && excerpt !== title ? (
        <p className="m-0 line-clamp-2 text-sm leading-5 text-muted-foreground">{excerpt}</p>
      ) : null}
    </article>
  );
}
