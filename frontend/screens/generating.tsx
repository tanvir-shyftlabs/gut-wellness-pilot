import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertCircle, Check, RotateCw } from 'lucide-react';
import { go } from '@/lib/router';
import { useSession } from '@/lib/session';
import { postReport, ReportError, toReportBody, type ReportBody } from '@/lib/report';
import { cn } from '@/lib/utils';
import { LoaderOne } from '@/components/aceternity/loader';
import { BodyScene } from './three-d';
import { Page, StepBar } from './shared';

const steps = [
  'Checking your answers for safety flags',
  'Calculating your BMI and daily needs',
  'Matching meals to Indian foods you can find',
  'Writing your wellness report',
  'Building your PDF',
];
const STEP_MS = 1100;

// AI-Pilot [AAP-836]: one message per API failure; only 502 and network errors can be retried
type Failure = 'global' | 'session' | 'ip' | 'unavailable' | 'invalid' | 'retry';

function failureOf(e: unknown): Failure {
  const err = e instanceof ReportError ? e : new ReportError(0);
  if (err.status === 429) return err.scope === 'session' ? 'session' : err.scope === 'ip' ? 'ip' : 'global';
  if (err.status === 503) return 'unavailable';
  if (err.status === 400) return 'invalid';
  return 'retry';
}

const messages: Record<Failure, string> = {
  global: "Today's reports are used up, please try tomorrow.",
  session: 'You have reached the report limit for this session. Your answers are not saved.',
  ip: 'Too many reports were requested from your network just now. Please wait a few minutes and come back.',
  unavailable: 'Reports are not available right now. Please come back later.',
  invalid: 'Something in your answers was not accepted.',
  retry: 'We could not make your report.',
};

// AI-Pilot [AAP-836]: ConsentAlert pattern; focus moves to the alert when it appears
function ReportAlert({ failure, retrying, onRetry }: { failure: Failure; retrying: boolean; onRetry: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus(); }, [failure]);
  return (
    <div ref={ref} tabIndex={-1} role="alert" className="flex flex-col gap-3 rounded-xl bg-destructive/10 p-4 text-sm text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <p className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden />
        {messages[failure]}
      </p>
      {failure === 'retry' && (
        <div className="flex flex-col gap-1.5">
          <button type="button" onClick={onRetry} disabled={retrying} aria-describedby="retry-note" className="inline-flex h-12 items-center justify-center gap-2 self-start rounded-full border border-current px-5 font-medium transition-colors hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60">
            <RotateCw className="size-4" aria-hidden />
            {retrying ? 'Retrying…' : 'Retry'}
          </button>
          <p id="retry-note" className="text-xs">Retrying counts toward the daily limit</p>
        </div>
      )}
      {failure === 'invalid' && (
        <button type="button" onClick={() => go('about-you')} className="inline-flex min-h-11 items-center self-start font-medium underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Check your details
        </button>
      )}
    </div>
  );
}

export function Generating() {
  const still = useReducedMotion();
  const session = useSession();
  const { setReport } = session;
  const [done, setDone] = useState(0);
  // AI-Pilot [AAP-836]: request state; refs keep one POST per mount and one per Retry click
  const [failure, setFailure] = useState<Failure | null>(null);
  const [retrying, setRetrying] = useState(false);
  const started = useRef(false);
  const inFlight = useRef(false);
  const body = useRef<ReportBody | null>(null);

  const post = useCallback(async (b: ReportBody) => {
    inFlight.current = true;
    try {
      const report = await postReport(b);
      setReport(report);
      go('report');
    } catch (e) {
      setFailure(failureOf(e));
    } finally {
      inFlight.current = false;
      setRetrying(false);
    }
  }, [setReport]);

  // An incomplete session (opened directly or after a refresh) goes back to welcome without a request.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    body.current = session.consentReceiptId ? toReportBody(session) : null;
    if (body.current) void post(body.current);
    else go('welcome');
  }, [session, post]);

  const onRetry = () => {
    if (!body.current || inFlight.current) return;
    setRetrying(true);
    void post(body.current);
  };

  // AI-Pilot [AAP-836]: progress is time-based and stops before the last step until the API answers
  useEffect(() => {
    if (failure) return;
    const t = setInterval(() => setDone(d => Math.min(d + 1, steps.length - 1)), STEP_MS);
    return () => clearInterval(t);
  }, [failure]);

  return (
    <Page className="max-w-xl gap-6 px-6 py-8" busy={!failure}>
      <StepBar step={3} fill={Math.max(0.1, done / steps.length)} />
      <div className="flex flex-col items-center gap-3 text-center">
        <motion.div
          initial={still ? false : { opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="w-52"
        >
          <BodyScene scan />
        </motion.div>
        <h1 className="font-display text-3xl font-semibold">Writing your report</h1>
        <p className="max-w-[34ch] text-sm text-muted-foreground">Your answers stay in this session and are erased when you finish.</p>
        <div className="flex h-8 items-start overflow-hidden pt-1"><LoaderOne /></div>
      </div>

      {failure ? (
        <ReportAlert failure={failure} retrying={retrying} onRetry={onRetry} />
      ) : (
        <>
          {/* AI-Pilot [AAP-836]: current step announced politely; bar fills without easing under reduced motion */}
          <p role="status" aria-live="polite" className="sr-only">{steps[done]}</p>
          <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round((done / steps.length) * 100)} aria-valuemin={0} aria-valuemax={100}>
            <motion.div className="h-full rounded-full bg-primary" animate={{ width: `${(done / steps.length) * 100}%` }} transition={still ? { duration: 0 } : { duration: 0.8, ease: [0.16, 1, 0.3, 1] }} />
          </div>

          <ol className="flex flex-col gap-3">
            {steps.map((s, k) => {
              const complete = k < done;
              const active = k === done;
              return (
                <li key={s} className={cn('flex items-center gap-3 text-base transition-colors', complete ? 'text-foreground' : active ? 'font-medium text-foreground' : 'text-muted-foreground/60')}>
                  <span className={cn('grid size-7 shrink-0 place-items-center rounded-full border transition-colors', complete ? 'border-success bg-success/15 text-success' : active ? 'border-primary' : 'border-border')}>
                    <AnimatePresence mode="wait">
                      {complete ? (
                        <motion.span key="c" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}>
                          <Check className="size-4" />
                        </motion.span>
                      ) : active ? (
                        <motion.span key="a" initial={{ opacity: 0 }} animate={{ opacity: 1, scale: still ? 1 : [1, 1.5, 1] }} transition={{ duration: 1, repeat: Infinity }} className="size-2.5 rounded-full bg-primary" />
                      ) : null}
                    </AnimatePresence>
                  </span>
                  {s}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </Page>
  );
}
