import { bmi } from './bmi';
import { toReportRecord, type OtherText } from './engine';
import type { Basics } from './session';
import type { Diet } from '@/data';

// AI-Pilot [AAP-836]: POST /api/report client; response shape from backend/src/api/report.js
export interface ReportMeal {
  name: string;
  items: string[];
  nonVeg: boolean;
}

// AI-Pilot [AAP-853]: one numbered day of the 7-day plan
export interface ReportDay {
  day: number;
  meals: ReportMeal[];
}

export interface ReportResponse {
  contentVersion: string;
  scores: Record<string, number>;
  redFlags: { id: string; text: string }[];
  consultText?: string;
  concerns: string[];
  // AI-Pilot [AAP-853]: 7 days of 4 meals
  dietPlan: { label: string; days: ReportDay[] };
  lifestyle: string[];
  disclaimer: string;
}

export interface ReportBody {
  sessionId: string;
  basics: { age: number; gender: string; bmi: number };
  diet: string;
  // AI-Pilot [AAP-850]: { other } for a typed answer
  answers: Record<string, string | string[] | { other: string }>;
}

export class ReportError extends Error {
  constructor(public status: number, public code?: string, public scope?: string) {
    super(`report_${status}`);
  }
}

const genders: Record<string, string> = {
  Female: 'female',
  Male: 'male',
  'Another gender': 'other',
  'Prefer not to say': 'prefer_not_to_say',
};
const diets: Record<Diet, string> = { Vegetarian: 'vegetarian', 'Non-vegetarian': 'non-vegetarian' };

// AI-Pilot [AAP-836, AAP-850]: null when the session lacks what the API needs, so no request is sent
export function toReportBody(s: { sessionId: string; basics: Basics; diet: Diet | null; answers: Record<string, string[]>; otherText?: OtherText }): ReportBody | null {
  const { age, gender, heightCm, weightKg } = s.basics;
  if (!s.diet || age == null || heightCm == null || weightKg == null || !genders[gender]) return null;
  return {
    sessionId: s.sessionId,
    basics: { age, gender: genders[gender], bmi: bmi(heightCm, weightKg) },
    diet: diets[s.diet],
    answers: toReportRecord(s.diet, s.answers, s.otherText),
  };
}

// Resolves on 200; throws ReportError (status 0 on network failure or a bad body) otherwise.
export async function postReport(body: ReportBody): Promise<ReportResponse> {
  let res: Response;
  try {
    res = await fetch('/api/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'omit',
    });
  } catch {
    throw new ReportError(0);
  }
  let data: { error?: unknown; scope?: unknown } & Partial<ReportResponse>;
  try {
    data = await res.json();
  } catch {
    throw new ReportError(res.status === 200 ? 0 : res.status);
  }
  if (res.status !== 200) {
    throw new ReportError(res.status, typeof data?.error === 'string' ? data.error : undefined, typeof data?.scope === 'string' ? data.scope : undefined);
  }
  // AI-Pilot [AAP-853]: the plan must carry days
  if (!data || typeof data.scores !== 'object' || !Array.isArray(data.concerns) || !Array.isArray(data.dietPlan?.days) || !Array.isArray(data.lifestyle) || !Array.isArray(data.redFlags)) {
    throw new ReportError(0);
  }
  return data as ReportResponse;
}
