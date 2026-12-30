import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertCircle, Check, Database, Eraser, FlaskConical, Lock, RotateCw, Sparkles, Stethoscope } from 'lucide-react';
import { go } from '@/lib/router';
import { track } from '@/lib/track';
import { useSession } from '@/lib/session';
import { ConsentError, getConfig, sendConsent, type PilotConfig } from '@/lib/consent';
import { cn } from '@/lib/utils';
import { Button as StatefulButton } from '@/components/aceternity/stateful-button';
import { Tooltip } from '@/components/aceternity/tooltip-card';
import { Page, StepBar } from './shared';

const rows = [
  { icon: Database, tone: 'bg-chart-2/15 text-chart-2', title: 'What you share', body: 'Age, gender, height, weight and your answers about food, sleep, stress and digestion.' },
  {
    icon: Sparkles,
    tone: 'bg-chart-3/15 text-chart-3',
    title: 'How it is used',
    body: (
      <>
        An{' '}
        {/* AI-Pilot [AAP-849]: Gemini API key disclosure; legal review before real users */}
        <Tooltip content="Your answers go to Google's Gemini AI. Google may keep and use them, so enter made-up details only.">
          <span className="underline decoration-dotted underline-offset-4">AI model</span>
        </Tooltip>{' '}
        reads them once to write your report and diet plan. Nothing else.
      </>
    ),
  },
  { icon: Eraser, tone: 'bg-chart-5/15 text-chart-5', title: 'What we erase', body: 'Everything you entered is cleared after your report is made and when you close the session.' },
  { icon: Stethoscope, tone: 'bg-chart-4/15 text-chart-4', title: 'What this is not', body: 'Wellness and nutrition guidance. It cannot diagnose or treat. Talk to a doctor about symptoms.' },
];

function Tick({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: string }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm transition-colors focus-within:ring-2 focus-within:ring-ring', checked ? 'border-primary bg-primary/5' : 'border-border bg-card')}>
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="peer sr-only" />
      <span className={cn('mt-0.5 grid size-5 shrink-0 place-items-center rounded border transition-colors', checked ? 'border-primary bg-primary text-primary-foreground' : 'border-border')}>
        <AnimatePresence>
          {checked && (
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
              <Check className="size-3.5" />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      {children}
    </label>
  );
}

// AI-Pilot [AAP-832, AAP-844]: inline alert; focus moves to it in the same commit it appears
function ConsentAlert({ children, onRetry }: { children: string; onRetry?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { ref.current?.focus(); }, [children]);
  return (
    <div ref={ref} tabIndex={-1} role="alert" className="flex flex-col gap-3 rounded-xl bg-destructive/10 p-4 text-sm text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <p className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden />
        {children}
      </p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="inline-flex h-12 items-center justify-center gap-2 self-start rounded-full border border-current px-5 font-medium transition-colors hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <RotateCw className="size-4" aria-hidden />
          Try again
        </button>
      )}
    </div>
  );
}

// AI-Pilot [AAP-832]: shown instead of the form while the pilot is closed; announced and focused on mount
function ClosedPanel() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <section ref={ref} role="status" tabIndex={-1} className="flex gap-4 rounded-2xl bg-muted/60 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
        <Lock className="size-5" aria-hidden />
      </span>
      <div>
        <h2 className="text-base font-semibold">The pilot is not open yet</h2>
        <p className="mt-1 text-sm text-muted-foreground">We are not taking part-takers right now. Please come back when we tell you it has opened. Nothing you have entered was saved.</p>
      </div>
    </section>
  );
}

const CONFIG_ERROR = 'We could not load this page. Your connection may have dropped. Nothing was saved.';
const SUBMIT_ERROR = 'We could not record your consent. Your connection may have dropped. Nothing was saved.';
const RATE_LIMITED = 'Many people are joining right now. Please try again in a little while.';

type Phase = 'loading' | 'ready' | 'closed' | 'error';
type SubmitState = 'idle' | 'submitting' | 'error' | 'rate_limited' | 'done';

export function Consent() {
  const still = useReducedMotion();
  const { setConsentReceiptId } = useSession();
  const [agree, setAgree] = useState(false);
  const [adult, setAdult] = useState(false);
  // AI-Pilot [AAP-832]: config load, submit state and an in-flight guard against double taps
  const [phase, setPhase] = useState<Phase>('loading');
  const [config, setConfig] = useState<PilotConfig | null>(null);
  const [submit, setSubmit] = useState<SubmitState>('idle');
  const inFlight = useRef(false);
  const ready = agree && adult;
  const busy = submit === 'submitting' || submit === 'done';

  const loadConfig = useCallback(() => getConfig().then(
    c => { setConfig(c); setPhase(!c.pilotOpen && !c.synthetic ? 'closed' : 'ready'); },
    () => setPhase('error'),
  ), []);

  useEffect(() => { void loadConfig(); }, [loadConfig]);
  const retryConfig = () => { setPhase('loading'); void loadConfig(); };

  // AI-Pilot [AAP-832]: one request per tap; the button's promise stays pending until it settles
  const onAgree = async () => {
    if (inFlight.current || !ready || !config) return;
    inFlight.current = true;
    setSubmit('submitting');
    try {
      const receiptId = await sendConsent(config.noticeVersion);
      setSubmit('done');
      setConsentReceiptId(receiptId);
      track('consented');
      go('about-you');
    } catch (e) {
      const err = e instanceof ConsentError ? e : new ConsentError(0);
      if (err.status === 503 && err.code === 'pilot_closed') setPhase('closed');
      setSubmit(err.status === 503 && err.code === 'pilot_closed' ? 'idle' : err.status === 429 ? 'rate_limited' : 'error');
      inFlight.current = false;
    }
  };

  // AI-Pilot [AAP-832]: live region mounted empty from first paint, filled once config says synthetic
  const banner = (
    <div role="status" className="empty:-mb-6">
      {config?.synthetic && (
        <p className="flex items-center gap-2 rounded-xl bg-muted px-4 py-3 text-sm font-medium">
          <FlaskConical className="size-5 shrink-0" aria-hidden />
          Synthetic data only. Do not enter real details.
        </p>
      )}
    </div>
  );
  const heading = (
    <div className="flex flex-col gap-2">
      <h1 className="text-balance text-3xl font-semibold">Before we start, here is the deal</h1>
      <p className="text-muted-foreground">You decide. You can leave at any point and your answers disappear.</p>
    </div>
  );

  if (phase !== 'ready') {
    return (
      <Page className="max-w-xl gap-6 px-6 py-8" busy={phase === 'loading'}>
        {banner}
        <StepBar step={0} fill={0.4} />
        {heading}
        {phase === 'loading' && (
          <div role="status" className="flex flex-col gap-3">
            <span className="sr-only">Loading</span>
            {['w-full', 'w-11/12', 'w-2/3'].map(w => (
              <div key={w} className={cn('h-4 rounded bg-muted', w, !still && 'animate-pulse')} />
            ))}
          </div>
        )}
        {phase === 'closed' && <ClosedPanel />}
        {phase === 'error' && <ConsentAlert onRetry={retryConfig}>{CONFIG_ERROR}</ConsentAlert>}
      </Page>
    );
  }

  return (
    <Page className="max-w-xl gap-6 px-6 py-8">
      {banner}
      <StepBar step={0} fill={ready ? 1 : 0.4} />
      {heading}
      <ul className="flex flex-col gap-3">
        {rows.map((r, k) => (
          <motion.li
            key={r.title}
            initial={still ? false : { opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: still ? 0 : 0.25 + k * 0.15, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="flex gap-4 rounded-2xl bg-muted/60 p-4"
          >
            <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', r.tone)}>
              <r.icon className="size-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold">{r.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{r.body}</p>
            </div>
          </motion.li>
        ))}
      </ul>
      <fieldset disabled={busy} className="flex flex-col gap-3">
        <legend className="sr-only">Consent</legend>
        <Tick checked={adult} onChange={setAdult}>I am 18 or older.</Tick>
        <Tick checked={agree} onChange={setAgree}>
          I agree to share my health and lifestyle details so an AI model can write my report, and I understand this is not medical advice.
        </Tick>
      </fieldset>
      <div className="flex flex-col gap-2">
        {/* AI-Pilot [AAP-832]: button stays focusable while busy; only an unticked form dims it */}
        <StatefulButton
          disabled={!ready}
          aria-disabled={!ready || busy}
          aria-busy={busy}
          aria-describedby="consent-helper"
          className="h-12 w-full bg-primary text-primary-foreground hover:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
          onClick={onAgree}
        >
          Agree and continue
        </StatefulButton>
        <p id="consent-helper" className="min-h-4 text-center text-xs text-muted-foreground">
          {submit === 'done' ? 'Thank you.' : submit === 'submitting' ? null : ready ? 'Thank you. Nothing is saved after your report.' : 'Tick both boxes to continue.'}
        </p>
        {config?.privacyContactEmail && (
          <p className="text-center text-xs text-muted-foreground">
            Questions: <a href={`mailto:${config.privacyContactEmail}`} className="inline-block py-3 underline underline-offset-4">{config.privacyContactEmail}</a>
          </p>
        )}
      </div>
      {submit === 'error' && <ConsentAlert onRetry={onAgree}>{SUBMIT_ERROR}</ConsentAlert>}
      {submit === 'rate_limited' && <ConsentAlert>{RATE_LIMITED}</ConsentAlert>}
    </Page>
  );
}
