'use client';

import { createContext, type ReactNode, useCallback, useContext, useState } from 'react';

import { ApiError } from './http';

const ReportProblem = createContext<(error: unknown) => void>(() => {});

/** Ekran açıkken Go erişimi geri alırsa içerik, önceki veriler ve açık diyaloglarla birlikte kaldırılır. */
export function ProblemBoundary({
  status,
  code,
  fallback,
  children,
}: {
  status: number;
  code: string;
  fallback: ReactNode;
  children: ReactNode;
}) {
  const [blocked, setBlocked] = useState(false);
  const report = useCallback(
    (error: unknown) => {
      if (error instanceof ApiError && error.status === status && error.code === code)
        setBlocked(true);
    },
    [status, code],
  );
  if (blocked) return fallback;
  return <ReportProblem.Provider value={report}>{children}</ReportProblem.Provider>;
}

/** İsteklerin catch bloğunda çağrılır. Sınır yoksa veya hata eşleşmezse yerel hata akışı değişmez. */
export function useReportProblem() {
  return useContext(ReportProblem);
}
