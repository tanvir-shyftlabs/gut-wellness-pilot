'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Diet } from '@/data';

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
  setConsentReceiptId: (id: string) => void;
  setBasics: (b: Basics) => void;
  setDiet: (d: Diet) => void;
}

export const emptyBasics: Basics = { age: null, gender: 'Female', heightCm: null, weightKg: null };

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children, initialConsentReceiptId }: { children: ReactNode; initialConsentReceiptId?: string }) {
  const [sessionId] = useState(() => crypto.randomUUID());
  const [consentReceiptId, setConsentReceiptId] = useState<string | undefined>(initialConsentReceiptId);
  const [basics, setBasics] = useState<Basics>(emptyBasics);
  const [diet, setDiet] = useState<Diet | null>(null);
  const value = useMemo(
    () => ({ sessionId, consentReceiptId, basics, diet, setConsentReceiptId, setBasics, setDiet }),
    [sessionId, consentReceiptId, basics, diet],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession must be used inside SessionProvider');
  return s;
}
