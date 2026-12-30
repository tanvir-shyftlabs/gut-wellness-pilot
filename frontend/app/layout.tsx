import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/dm-sans/700.css';
import '@fontsource/fraunces/700.css';
import './globals.css';
import './craft.css';
import type { Metadata } from 'next';
import { SessionProvider } from '@/lib/session';
export const metadata: Metadata = { title: 'gut-wellness-pilot', description: "Single Next.js codebase built into one container image and deployed as three Cloud Run services: the public participant app with its Report and Pilot data APIs, the IAP-protected study dashboard, and the IAP-protected admin withdrawal API. Also holds the operator withdrawal script, the withdrawal runbook, and the versioned question, scoring, safety, reference and validation-scenario content." };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  // AI-Pilot [AAP-829, AAP-844]: session survives navigation; @container scroll frame as in prototype v6
  return (
    <html lang="en">
      <body>
        <SessionProvider>
          <div className="@container h-dvh overflow-y-auto">
            <div className="relative min-h-full">{children}</div>
          </div>
        </SessionProvider>
      </body>
    </html>
  );
}
