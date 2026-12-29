import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check } from 'lucide-react';
import { go } from '@/lib/router';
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

export function Generating() {
  const still = useReducedMotion();
  const [done, setDone] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setDone(d => Math.min(d + 1, steps.length)), STEP_MS);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (done < steps.length) return;
    const t = setTimeout(() => go('report'), 700);
    return () => clearTimeout(t);
  }, [done]);

  return (
    <Page className="max-w-xl gap-6 px-6 py-8">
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

      <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round((done / steps.length) * 100)} aria-valuemin={0} aria-valuemax={100}>
        <motion.div className="h-full rounded-full bg-primary" animate={{ width: `${(done / steps.length) * 100}%` }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} />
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
    </Page>
  );
}
