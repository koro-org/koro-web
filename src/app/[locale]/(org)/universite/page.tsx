import { Placeholder } from '@/components/placeholder';
import { initLocale, type LocaleParams } from '@/i18n/server';

export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  return <Placeholder page="universityPanel" />;
}
