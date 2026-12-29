import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { go } from '@/lib/router';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Button as StatefulButton } from '@/components/aceternity/stateful-button';
import { feedbackQs } from '@/data';
import { Page } from './shared';

const ease = [0.16, 1, 0.3, 1] as const;

function Thanks() {
  const still = useReducedMotion();
  return (
    <Page className="max-w-xl items-center justify-center gap-4 px-6 py-10 text-center">
      <svg viewBox="0 0 80 80" className="size-24" role="img" aria-label="Sent">
        <motion.circle cx="40" cy="40" r="34" fill="none" strokeWidth="5" className="stroke-success/30" initial={still ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 14 }} style={{ transformOrigin: '40px 40px' }} />
        <motion.circle cx="40" cy="40" r="34" fill="none" strokeWidth="5" strokeLinecap="round" className="stroke-success" initial={{ pathLength: still ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: still ? 0 : 0.8, ease }} style={{ rotate: -90, transformOrigin: '40px 40px' }} />
        <motion.path d="M26 41 L36 51 L55 30" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className="stroke-success" initial={{ pathLength: still ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: still ? 0 : 0.5, delay: still ? 0 : 0.7, ease }} />
      </svg>
      <h1 className="font-display text-3xl font-semibold">Feedback sent</h1>
      <p className="max-w-[40ch] text-muted-foreground">It has no name, no answers and no report attached. Thank you for helping us test.</p>
      <Button size="lg" onClick={() => go('welcome')}>Finish and clear session</Button>
    </Page>
  );
}

function Scale({ opts, value, onPick }: { opts: string[]; value?: string; onPick: (o: string) => void }) {
  const idx = value ? opts.indexOf(value) : -1;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-1.5" aria-hidden>
        {opts.map((o, k) => (
          <div key={o} className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <motion.div className="h-full rounded-full bg-primary" initial={false} animate={{ width: k <= idx ? '100%' : '0%' }} transition={{ duration: 0.35, delay: k <= idx ? k * 0.05 : 0, ease }} />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {opts.map(o => (
          <motion.button
            key={o}
            aria-pressed={value === o}
            onClick={() => onPick(o)}
            whileTap={{ scale: 0.95 }}
            className={cn(
              'min-h-12 rounded-xl border px-3 text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              value === o ? 'border-primary bg-primary/10 font-medium' : 'border-border bg-card hover:bg-muted',
            )}
          >
            {o}
          </motion.button>
        ))}
      </div>
    </div>
  );
}

export function Feedback() {
  const [a, setA] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);
  const answered = Object.keys(a).length;

  if (sent) return <Thanks />;

  return (
    <Page className="max-w-xl gap-6 px-6 py-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-3xl font-semibold">How did we do?</h1>
        <p className="text-muted-foreground">Five taps. Anonymous, and you can skip any of them.</p>
        <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <motion.div className="h-full rounded-full bg-chart-5" animate={{ width: `${(answered / feedbackQs.length) * 100}%` }} transition={{ duration: 0.4, ease }} />
          </div>
          <span className="tabular-nums">{answered} of {feedbackQs.length} answered</span>
        </div>
      </div>
      {feedbackQs.map((f, k) => (
        <motion.fieldset key={f.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + k * 0.08, duration: 0.5, ease }} className="flex flex-col gap-3">
          <legend className="mb-2 font-medium">{f.q}</legend>
          <Scale opts={f.opts} value={a[f.id]} onPick={o => setA({ ...a, [f.id]: o })} />
        </motion.fieldset>
      ))}
      <AnimatePresence>
        <StatefulButton
          className="h-12 w-full bg-primary text-primary-foreground hover:ring-primary"
          onClick={() => new Promise<void>(r => setTimeout(() => { r(); setSent(true); }, 900))}
        >
          Send feedback
        </StatefulButton>
      </AnimatePresence>
    </Page>
  );
}
