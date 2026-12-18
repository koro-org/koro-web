import type { ReactNode } from 'react';

import { ProblemAudienceProvider } from '@/lib/api/problem-audience';

/**
 * Finans yönetimi: kaydın tarafı olan kuruluşa (alıcı, satıcı ya da satıcının parasının yattığı kurum) üye yöneticinin
 * işlemini Go düz 403 `forbidden` ile reddeder (BE-229, BE-254, BE-256). Yanıt o kurumu adlandırmadığı için düğme açık
 * kalır; ret, düğmenin ya da formun yanında taraf notudur (`partyErrors`; öteki kodlar `errors.*`).
 */
export default function Layout({ children }: { children: ReactNode }) {
  return <ProblemAudienceProvider audience="party">{children}</ProblemAudienceProvider>;
}
