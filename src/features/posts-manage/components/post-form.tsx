'use client';

import { useTranslations } from 'next-intl';
import { Fragment, useMemo, useState } from 'react';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { SavedStatus } from '@/components/forms/saved-status';
import { StaleNotice } from '@/components/forms/stale-notice';
import { useStepUpGuard } from '@/components/forms/step-up';
import { useUploadKeeper } from '@/features/files/upload-keeper';
import { useRouter } from '@/i18n/navigation';
import { createPost, updatePost } from '@/lib/api/generated/endpoints/feed/feed';
import type { PostDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { type EtagVersion, useEtagVersion } from '@/lib/forms/use-etag';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

import { uploadImagesAndAttach } from '../media';
import {
  chosenImages,
  createPostBody,
  type EventOption,
  mediaBody,
  newPostDefaults,
  postDefaults,
  postFormSchema,
  postPatchBody,
} from '../post-form-model';
import { PostContentFields, usePostLabels } from './post-fields';

/**
 * Gönderi oluşturma ve düzenleme (WEB-011). Oluşturma taslak açar (`createPost`; görseller önce `post_media` olarak
 * yüklenir) ve gönderi listesine döner (yayımlama listede). Düzenleme `updatePost` + `If-Match` (= `getPost`'un
 * ETag'i; bayatsa 412 → "güncel hâlini yükle"); yalnız değişenler gider. Yayımlanmış gönderinin düzenlemesi
 * "düzenlendi" damgası alır (Go).
 */
export function CreatePostForm({
  orgId,
  kind,
  events,
}: {
  orgId: string;
  kind: PanelKind;
  events: readonly EventOption[];
}) {
  const t = useTranslations('postsManage.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const uploads = useUploadKeeper();
  const form = useApiForm(postFormSchema, newPostDefaults(kind));
  const labels = usePostLabels();
  return (
    <ApiForm
      id="post-create"
      form={form}
      labels={labels}
      submit={(values) =>
        guard(async () => {
          const images = values.kind === 'image' ? chosenImages(values) : [];
          const files = images.map((i) => i.file);
          const bodyWith = (fileIds: string[]) =>
            createPostBody(values, mediaBody(images, fileIds));
          const create = async (fileIds: string[]) => {
            const body = bodyWith(fileIds);
            return okData(await createPost(orgId, body, { headers: idempotency.headers(body) }));
          };
          return uploadImagesAndAttach(files, orgId, create, {
            keeper: uploads.begin(bodyWith(files.map(() => '')), files),
          });
        })
      }
      onSuccess={() => router.push(orgPanelPaths(kind, orgId).posts)}
    >
      <PostContentFields orgId={orgId} panelKind={kind} events={events} audience commercial />
      <SubmitButton>{t('create')}</SubmitButton>
    </ApiForm>
  );
}

export function EditPostForm({
  orgId,
  kind,
  post,
  etag,
  events,
}: {
  orgId: string;
  kind: PanelKind;
  post: PostDTO;
  etag?: string;
  events: readonly EventOption[];
}) {
  const version = useEtagVersion(etag);
  return (
    <Fragment key={version.generation}>
      <StaleNotice stale={version.stale} />
      <EditForm orgId={orgId} kind={kind} post={post} version={version} events={events} />
    </Fragment>
  );
}

function EditForm({
  orgId,
  kind,
  post,
  version,
  events,
}: {
  orgId: string;
  kind: PanelKind;
  post: PostDTO;
  version: EtagVersion;
  events: readonly EventOption[];
}) {
  const t = useTranslations('postsManage.form');
  const router = useRouter();
  const guard = useStepUpGuard();
  const [saved, setSaved] = useState(false);
  const initial = useMemo(() => postDefaults(post, kind), [post, kind]);
  const form = useApiForm(postFormSchema, initial.values);
  const labels = usePostLabels();
  return (
    <>
      <SavedStatus saved={saved} />
      {post.published_at ? <p>{t('publishedNote')}</p> : null}
      <ApiForm
        id="post-edit"
        form={form}
        labels={labels}
        submit={(values) =>
          guard(async () => {
            setSaved(false);
            const images = values.kind === 'image' ? chosenImages(values) : [];
            const patch = async (fileIds: string[]) => {
              const media = fileIds.length > 0 ? mediaBody(images, fileIds) : undefined;
              const body = postPatchBody(values, form.formState.dirtyFields, media);
              return okData(
                await version.send((headers) => updatePost(post.post_id, body, { headers })),
              );
            };
            return uploadImagesAndAttach(
              images.map((i) => i.file),
              orgId,
              patch,
            );
          })
        }
        onSuccess={() => {
          form.reset({ ...form.getValues(), media: [{ alt_text: '' }] });
          setSaved(true);
          router.refresh();
        }}
      >
        <PostContentFields
          orgId={orgId}
          panelKind={kind}
          events={events}
          fixedKind
          richBody={!initial.plainBody}
          currentMedia={post.media}
        />
        <SubmitButton>{t('save')}</SubmitButton>
      </ApiForm>
    </>
  );
}
