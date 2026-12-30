import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { go } from '@/lib/router';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Button as StatefulButton } from '@/components/aceternity/stateful-button';
import { feedbackQs } from '@/data';
import { buildPayload, sendFeedback } from '@/lib/feedback';
import { useSession } from '@/lib/session';
import { Page } from './shared';

const ease = [0.16, 1, 0.3, 1] as const;

// AI-Pilot [AAP-826]: end view for both sent and skipped; focus moves to the heading
function Thanks({ skipped = false }: { skipped?: boolean }) {
  const still = useReducedMotion();
  const heading = useRef<HTMLHeadingElement>(null);
  const { reset } = useSession();
  useEffect(() => heading.current?.focus(), []);
  return (
    <Page className="max-w-xl items-center justify-center gap-4 px-6 py-10 text-center">
      {skipped ? (
        <Check className="size-12 text-muted-foreground" aria-hidden />
      ) : (
        <svg viewBox="0 0 80 80" className="size-24" role="img" aria-label="Sent">
          <motion.circle cx="40" cy="40" r="34" fill="none" strokeWidth="5" className="stroke-success/30" initial={still ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 14 }} style={{ transformOrigin: '40px 40px' }} />
          <motion.circle cx="40" cy="40" r="34" fill="none" strokeWidth="5" strokeLinecap="round" className="stroke-success" initial={{ pathLength: still ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: still ? 0 : 0.8, ease }} style={{ rotate: -90, transformOrigin: '40px 40px' }} />
          <motion.path d="M26 41 L36 51 L55 30" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className="stroke-success" initial={{ pathLength: still ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: still ? 0 : 0.5, delay: still ? 0 : 0.7, ease }} />
        </svg>
      )}
      <h1 ref={heading} tabIndex={-1} className="font-display text-3xl font-semibold focus-visible:outline-none">{skipped ? 'Skipped' : 'Feedback sent'}</h1>
      <p className="max-w-[40ch] text-muted-foreground">{skipped ? 'No problem. Nothing was sent.' : 'It has no name, no answers and no report attached. Thank you for helping us test.'}</p>
      {/* AI-Pilot [AAP-844]: clear the whole session before returning to welcome */}
      <Button size="lg" onClick={() => { reset(); go('welcome'); }}>Finish and clear session</Button>
    </Page>
  );
}

// AI-Pilot [AAP-826]: five rated options per question; option 5 spans the row on 2 columns
function Scale({ opts, value, onPick, disabled }: { opts: { label: string; rating: number }[]; value?: number; onPick: (r: number) => void; disabled: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1.5" aria-hidden>
        {opts.map((o, k) => (
          <div key={o.rating} className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <motion.div className="h-full rounded-full bg-primary" initial={false} animate={{ width: value !== undefined && k < value ? '100%' : '0%' }} transition={{ duration: 0.35, delay: value !== undefined && k < value ? k * 0.05 : 0, ease }} />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {opts.map(o => (
          <motion.button
            key={o.rating}
            type="button"
            aria-pressed={value === o.rating}
            aria-label={`${o.label}, ${o.rating} of ${opts.length}`}
            disabled={disabled}
            onClick={() => onPick(o.rating)}
            whileTap={{ scale: 0.95 }}
            className={cn(
              'min-h-12 rounded-xl border px-3 text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 last:odd:md:col-span-2',
              value === o.rating ? 'border-primary bg-primary/10 font-medium' : 'border-border bg-card hover:bg-muted',
            )}
          >
            {o.label}
          </motion.button>
        ))}
      </div>
    </div>
  );
}

type Status = 'idle' | 'sending' | 'error' | 'sent' | 'skipped';

export function Feedback() {
  const still = useReducedMotion();
  const [a, setA] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<Status>('idle');
  const [full, setFull] = useState(false);
  const alertRef = useRef<HTMLDivElement>(null);
  const answered = Object.keys(a).length;
  const sending = status === 'sending';

  useEffect(() => {
    if (status === 'error') alertRef.current?.focus();
  }, [status]);

  if (status === 'sent') return <Thanks />;
  if (status === 'skipped') return <Thanks skipped />;

  // AI-Pilot [AAP-826]: submit; errors keep the answers, 429 offers no retry
  const submit = async () => {
    setStatus('sending');
    try {
      await sendFeedback(buildPayload(a));
      setStatus('sent');
    } catch (e) {
      setFull((e as { status?: number }).status === 429);
      setStatus('error');
    }
  };

  return (
    <Page className="max-w-xl gap-6 px-6 py-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl font-semibold">How did we do?</h1>
        <p className="text-muted-foreground">Anonymous. Nothing about you is stored.</p>
        <p className="text-muted-foreground">Four taps, and you can skip any of them.</p>
        <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <motion.div className="h-full rounded-full bg-chart-5" animate={{ width: `${(answered / feedbackQs.length) * 100}%` }} transition={{ duration: 0.4, ease }} />
          </div>
          <span className="tabular-nums">{answered} of {feedbackQs.length} answered</span>
        </div>
      </div>
      {feedbackQs.map((f, k) => (
        <motion.fieldset key={f.id} initial={still ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: still ? 0 : 0.05 + k * 0.05, duration: still ? 0 : 0.4, ease }} className="flex flex-col gap-3">
          <legend className="mb-2 font-medium">{f.q}</legend>
          <Scale opts={f.opts} value={a[f.id]} disabled={sending} onPick={r => setA({ ...a, [f.id]: r })} />
        </motion.fieldset>
      ))}
      {status === 'error' && (
        <div ref={alertRef} tabIndex={-1} role="alert" className="flex items-start gap-2 text-destructive focus-visible:outline-none">
          <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p>{full ? "Today's feedback box is full. You can skip, or try again tomorrow." : "We couldn't send your feedback. Your answers are still here. Try again."}</p>
        </div>
      )}
      <div className="flex flex-col gap-3">
        <AnimatePresence>
          <StatefulButton
            className="h-12 w-full bg-primary text-primary-foreground hover:ring-primary disabled:cursor-not-allowed disabled:opacity-60"
            disabled={answered === 0 || sending || (status === 'error' && full)}
            onClick={submit}
          >
            {status === 'error' && !full ? 'Try again' : 'Send feedback'}
          </StatefulButton>
        </AnimatePresence>
        <Button variant="ghost" size="lg" className="w-full" disabled={sending} onClick={() => setStatus('skipped')}>Skip</Button>
      </div>
    </Page>
  );
}
