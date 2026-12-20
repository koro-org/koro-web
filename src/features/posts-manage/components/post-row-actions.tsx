'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { DispatchAction } from '@/features/outreach/components/dispatch-form';
import { useRouter } from '@/i18n/navigation';
import { deletePost, publishPost } from '@/lib/api/generated/endpoints/feed/feed';
import { okData } from '@/lib/api/http';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import type { PanelKind } from '@/lib/routes';

import { postActions, type PostRow } from '../post-status';

/**
 * Gönderi satırının eylemleri (WEB-011; geçerli geçişe Go karar verir, 409 `feed.invalid_state`): taslak → yayımla
 * (`publishPost`; yeni org'un ilk gönderileri moderatör onayına düşer, görseller taranmış olmalı: 409
 * `files.not_clean`), sil (hiç yayımlanmamış gönderi silinir, yayımlanmış olan yayından kaldırılır: `deletePost`),
 * hedefli gönderide kitleye bildirim (`createDispatch`). Ayrıntı sayfasında silinen gönderi listeye döner
 * (`removedHref`; kalıcı silinen taslak artık okunamaz).
 */
export function PostRowActions({
  orgId,
  kind,
  post,
  removedHref,
}: {
  orgId: string;
  kind: PanelKind;
  post: PostRow;
  removedHref?: string;
}) {
  const t = useTranslations('postsManage.actions');
  const router = useRouter();
  const idempotency = useIdempotencyKeeper();
  const [published, setPublished] = useState<string>();
  const actions = postActions(post);
  const name = post.title || t('untitled');
  return (
    <>
      {published ? <p role="status">{published}</p> : null}
      {actions.publish ? (
        <ActionButton
          run={async () =>
            okData(
              await publishPost(post.post_id, {
                headers: idempotency.headers({ publish: post.post_id }),
              }),
            )
          }
          confirm={t('publishConfirm', { title: name })}
          onDone={(result) => {
            setPublished(result.status === 'pending_review' ? t('sentToReview') : t('published'));
            router.refresh();
          }}
        >
          {t('publish')}
        </ActionButton>
      ) : null}{' '}
      {actions.dispatch ? (
        <DispatchAction
          orgId={orgId}
          kind={kind}
          postId={post.post_id}
          commercial={post.commercial_flag}
        />
      ) : null}
      {actions.remove ? (
        <details>
          <summary className="cursor-pointer py-3 font-medium">{t('otherActions')}</summary>
          <ActionButton
            run={async () => okData(await deletePost(post.post_id))}
            confirm={
              actions.remove === 'delete'
                ? t('deleteConfirm', { title: name })
                : t('removeConfirm', { title: name })
            }
            onDone={() => (removedHref ? router.push(removedHref) : router.refresh())}
          >
            {actions.remove === 'delete' ? t('delete') : t('remove')}
          </ActionButton>
        </details>
      ) : null}
    </>
  );
}
