import { wholePage } from '@/components/shell/whole-page';
import {
  legalPage,
  legalPageMetadata,
  type LegalPageProps,
} from '@/features/legal/components/legal-page';

export const generateMetadata = (props: LegalPageProps) =>
  legalPageMetadata(props, 'privacy_notice');

/** Aydınlatma metni: oturumsuz okur için yürürlükteki sürüm (WEB-073). */
function Page(props: LegalPageProps) {
  return legalPage(props, 'privacy_notice');
}

export default wholePage(Page);
