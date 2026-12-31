'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { resetDiet, type Diet } from '@/data';
import type { Answers, OtherText } from './engine';
import type { ReportResponse } from './report';
// AI-Pilot [AAP-840]: plain-HTTP safe session id
import { newSessionId } from './session-id';

// AI-Pilot [AAP-829]: in-memory participant session; React state only, never stored or put in the URL
export interface Basics {
  age: number | null;
  gender: string;
  heightCm: number | null;
  weightKg: number | null;
}

export interface Session {
  sessionId: string;
  consentReceiptId?: string;
  basics: Basics;
  diet: Diet | null;
  // AI-Pilot [AAP-833]: option IDs per question ID, in memory only
  answers: Answers;
  // AI-Pilot [AAP-850]: typed "Other" answers per question ID, in memory only
  otherText: OtherText;
  // AI-Pilot [AAP-836]: generated report, in memory only; lost on refresh by design
  report: ReportResponse | null;
  setConsentReceiptId: (id: string) => void;
  setBasics: (b: Basics) => void;
  setDiet: (d: Diet) => void;
  setAnswers: (a: Answers) => void;
  setOtherText: (o: OtherText) => void;
  setReport: (r: ReportResponse | null) => void;
  // AI-Pilot [AAP-844]: Finish and clear session; wipes every field and renews sessionId
  reset: () => void;
}

export const emptyBasics: Basics = { age: null, gender: 'Female', heightCm: null, weightKg: null };

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children, initialConsentReceiptId }: { children: ReactNode; initialConsentReceiptId?: string }) {
  const [sessionId, setSessionId] = useState(newSessionId);
  const [consentReceiptId, setConsentReceiptId] = useState<string | undefined>(initialConsentReceiptId);
  const [basics, setBasics] = useState<Basics>(emptyBasics);
  const [diet, setDiet] = useState<Diet | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [otherText, setOtherText] = useState<OtherText>({});
  const [report, setReport] = useState<ReportResponse | null>(null);
  // AI-Pilot [AAP-844]: clear all session state and the data.ts diet bridge
  const reset = useCallback(() => {
    setConsentReceiptId(undefined);
    setBasics(emptyBasics);
    setDiet(null);
    setAnswers({});
    setOtherText({});
    setReport(null);
    setSessionId(newSessionId());
    resetDiet();
  }, []);
  const value = useMemo(
    () => ({ sessionId, consentReceiptId, basics, diet, answers, otherText, report, setConsentReceiptId, setBasics, setDiet, setAnswers, setOtherText, setReport, reset }),
    [sessionId, consentReceiptId, basics, diet, answers, otherText, report, reset],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession must be used inside SessionProvider');
  return s;
}
