import { audienceMetadata, IcinSayfasi } from '@/features/audiences/components/icin-sayfasi';
import type { LocaleParams } from '@/i18n/server';

export const generateMetadata = (props: LocaleParams) => audienceMetadata(props, 'university');

/** "… için" sayfası (koro-design S1 B34; WEB-112). */
export default function Page({ params }: LocaleParams) {
  return <IcinSayfasi params={params} audience="university" />;
}
