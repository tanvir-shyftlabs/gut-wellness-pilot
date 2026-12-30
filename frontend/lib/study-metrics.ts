// AI-Pilot [AAP-835]: typed client for GET /api/study/metrics
export type Ratio = { numerator: number; denominator: number };
export type DayRow = {
  day: string; started: number; consented: number; completed: number; pdf_downloaded: number; client_error: number;
  reports_ok: number; reports_failed: number; cap_hits_global: number; cap_hits_session: number; cap_hits_ip: number;
};
export type Rating = { distribution: Record<'1' | '2' | '3' | '4' | '5', number>; suppressed?: undefined } | { suppressed: true; distribution?: undefined };
export type Gate = { id: string; name: string; status: 'pending' | 'approved'; approver?: string; approvedOn?: string };
export type StudyMetrics = {
  asOf: string; timeZone: string; unauthenticatedPilotData: boolean;
  days: DayRow[];
  completionRate: Ratio;
  reportDurationBuckets: { lt5s: number; s5_10: number; s10_20: number; s20_40: number; gt40s: number };
  errorRate: Ratio;
  consent: { accepted: number; withdrawn: number };
  ratings: Record<'satisfaction' | 'ease' | 'relevance' | 'usefulness', Rating>;
  gates: Gate[];
};

export class StudyMetricsError extends Error {
  constructor(public status: number) {
    super(`study_metrics_${status}`);
  }
}

// Resolves on 200; throws StudyMetricsError (status 0 on network failure) otherwise.
export async function fetchStudyMetrics(days: number, signal?: AbortSignal): Promise<StudyMetrics> {
  let res: Response;
  try {
    res = await fetch(`/api/study/metrics?days=${days}`, { signal });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new StudyMetricsError(0);
  }
  if (res.status !== 200) throw new StudyMetricsError(res.status);
  try {
    return (await res.json()) as StudyMetrics;
  } catch {
    throw new StudyMetricsError(res.status);
  }
}
