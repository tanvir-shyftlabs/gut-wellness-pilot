'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { setNavigator } from '@/lib/router';
import { prototype } from '@/prototype';

// Renders one approved screen; replace its sample data (data.ts) with real API calls ticket by ticket.
export function ScreenView({ id }: { id: string }) {
  const router = useRouter();
  useEffect(() => setNavigator(path => router.push(path)), [router]);
  const screen = prototype.screens.find(s => s.id === id);
  if (!screen) return <main style={{ padding: 24 }}>Screen not found: {id}</main>;
  const Screen = screen.component;
  return <Screen />;
}
