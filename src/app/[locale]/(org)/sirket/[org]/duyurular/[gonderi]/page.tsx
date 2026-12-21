import type { SearchParams } from '@/features/org/list';
import { orgTitle } from '@/features/org/metadata';
import { guardOrgPage } from '@/features/org/server/guard';
import { renderPost } from '@/features/posts-manage/server/pages';

export const generateMetadata = orgTitle('post');

type Props = {
  params: Promise<{ locale: string; org: string; gonderi: string }>;
  searchParams: Promise<SearchParams>;
};

/** Gönderi (`getPostManage` + ETag): ortak `renderPost` (durum, eylemler, dağıtım, sayılar, düzenleme). */
export default async function Page({ params, searchParams }: Props) {
  return guardOrgPage(async () => renderPost(params, await searchParams, 'company'));
}
