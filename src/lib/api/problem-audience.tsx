'use client';

import { createContext, type ReactNode, useContext } from 'react';

import type { ProblemAudience } from './problems';

/**
 * Hata metninin okuru (WEB-026): alt ağaçtaki `problemMessageKey` çağrıları önce bu okura özgü metni dener
 * (`problemMessageKey`'in `audience` parametresi). Sağlayıcı yoksa okur belirtilmemiştir; satıcı/yönetici dili geçerli.
 */
const ProblemAudienceContext = createContext<ProblemAudience | undefined>(undefined);

export function ProblemAudienceProvider({
  audience,
  children,
}: {
  audience: ProblemAudience;
  children: ReactNode;
}) {
  return <ProblemAudienceContext.Provider value={audience}>{children}</ProblemAudienceContext.Provider>;
}

export function useProblemAudience(): ProblemAudience | undefined {
  return useContext(ProblemAudienceContext);
}
