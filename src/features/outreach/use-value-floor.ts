'use client';

import { useCallback, useState } from 'react';

import type { SegmentDefinitionDTO } from '@/lib/api/generated/model';

import { type FlaggedValue, flaggedValue } from './value-floor';

/**
 * Formun alt sınır işareti (BE-203, WEB-090): kitle sayımı ve gönderim aynı durumu paylaşır. `watch(sent, send)` her
 * denemede işareti siler, Go 422 `outreach.audience_value_too_small` derse gönderilen tanımdaki değeri işaretler ve
 * hatayı aynen fırlatır (metni ve alan hatası her zamanki yoldan).
 */
export type ValueFloor = {
  flagged?: FlaggedValue;
  watch: <T>(sent: SegmentDefinitionDTO | undefined, send: () => Promise<T>) => Promise<T>;
};

export function useValueFloor(): ValueFloor {
  const [flagged, setFlagged] = useState<FlaggedValue>();
  const watch = useCallback(
    async <T>(sent: SegmentDefinitionDTO | undefined, send: () => Promise<T>): Promise<T> => {
      setFlagged(undefined);
      try {
        return await send();
      } catch (error) {
        setFlagged(flaggedValue(error, sent));
        throw error;
      }
    },
    [],
  );
  return { flagged, watch };
}
