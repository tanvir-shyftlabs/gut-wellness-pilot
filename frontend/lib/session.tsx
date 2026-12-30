'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Diet } from '@/data';
import type { Answers } from './engine';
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
  setConsentReceiptId: (id: string) => void;
  setBasics: (b: Basics) => void;
  setDiet: (d: Diet) => void;
  setAnswers: (a: Answers) => void;
}

export const emptyBasics: Basics = { age: null, gender: 'Female', heightCm: null, weightKg: null };

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children, initialConsentReceiptId }: { children: ReactNode; initialConsentReceiptId?: string }) {
  const [sessionId] = useState(newSessionId);
  const [consentReceiptId, setConsentReceiptId] = useState<string | undefined>(initialConsentReceiptId);
  const [basics, setBasics] = useState<Basics>(emptyBasics);
  const [diet, setDiet] = useState<Diet | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const value = useMemo(
    () => ({ sessionId, consentReceiptId, basics, diet, answers, setConsentReceiptId, setBasics, setDiet, setAnswers }),
    [sessionId, consentReceiptId, basics, diet, answers],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession must be used inside SessionProvider');
  return s;
}
