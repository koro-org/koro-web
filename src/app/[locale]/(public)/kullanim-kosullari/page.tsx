import { wholePage } from '@/components/shell/whole-page';
import {
  legalPage,
  legalPageMetadata,
  type LegalPageProps,
} from '@/features/legal/components/legal-page';

export const generateMetadata = (props: LegalPageProps) => legalPageMetadata(props, 'terms_of_use');

/** Kullanım koşulları: oturumsuz okur için yürürlükteki sürüm (WEB-073). */
function Page(props: LegalPageProps) {
  return legalPage(props, 'terms_of_use');
}

export default wholePage(Page);
