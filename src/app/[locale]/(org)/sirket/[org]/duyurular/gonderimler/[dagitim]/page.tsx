import { orgTitle } from '@/features/org/metadata';
import { openOrgPage } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { renderDispatch } from '@/features/outreach/server/pages';

export const generateMetadata = orgTitle('dispatch');

type Props = { params: Promise<{ locale: string; org: string; dagitim: string }> };

/** Dağıtım ayrıntısı (`getDispatch`) + planlanmışsa iptal: ortak `renderDispatch`. */
export default async function Page({ params }: Props) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => renderDispatch(ctx, (await params).dagitim));
}
