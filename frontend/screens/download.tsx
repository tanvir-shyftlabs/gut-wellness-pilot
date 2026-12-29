import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, FileText, ShieldCheck } from 'lucide-react';
import { go } from '@/lib/router';
import { Button } from '@/components/ui/button';
import { Button as StatefulButton } from '@/components/aceternity/stateful-button';
import { EncryptedText } from '@/components/aceternity/encrypted-text';
import { activeDiet, dietPlanFor } from '@/data';
import { CountUp, DietTag, Page } from './shared';

const SIZE_KB = 212;
const DURATION = 2400;

export function Download() {
  const still = useReducedMotion();
  const diet = activeDiet();
  const plan = dietPlanFor(diet);
  const [phase, setPhase] = useState<'idle' | 'saving' | 'done'>('idle');

  const save = () =>
    new Promise<void>(r => {
      setPhase('saving');
      setTimeout(() => { setPhase('done'); r(); }, DURATION);
    });

  return (
    <Page className="max-w-xl gap-6 px-6 py-8">
      <div className="flex items-center gap-4">
        <motion.div
          animate={phase === 'done' ? { rotate: [0, -6, 0] } : { rotate: 0 }}
          className={`grid size-16 shrink-0 place-items-center rounded-2xl transition-colors duration-500 ${phase === 'done' ? 'bg-success/15 text-success' : 'bg-primary/10 text-primary'}`}
        >
          <AnimatePresence mode="wait">
            <motion.span key={phase === 'done' ? 'ok' : 'doc'} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} transition={{ duration: 0.25 }}>
              {phase === 'done' ? <Check className="size-8" /> : <FileText className="size-8" />}
            </motion.span>
          </AnimatePresence>
        </motion.div>
        <div className="flex flex-col gap-1">
          <h1 className="text-balance font-display text-3xl font-semibold">
            {phase === 'done' ? 'Report saved' : 'Save your report'}
          </h1>
          <p className="text-sm text-muted-foreground">gut-wellness-report.pdf, 4 pages, {SIZE_KB} KB</p>
        </div>
      </div>

      <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4" aria-label="Diet plan in the PDF">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Diet plan, page 3</h2>
          <DietTag diet={diet} />
        </div>
        <ul className="flex flex-col gap-2 text-sm">
          {plan.map(m => (
            <li key={m.time} className="flex items-start gap-2">
              <span className="w-16 shrink-0 tabular-nums text-muted-foreground">{m.time}</span>
              <span className="flex-1">
                <span className="font-medium">{m.name}</span>
                <span className="block text-muted-foreground">{m.items}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="w-full" aria-live="polite">
        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <motion.div
            className="h-full rounded-full bg-primary"
            initial={false}
            animate={{ width: phase === 'idle' ? '0%' : '100%' }}
            transition={{ duration: phase === 'saving' && !still ? DURATION / 1000 : 0.2, ease: 'easeInOut' }}
          />
        </div>
        <div className="mt-2 flex justify-between text-xs text-muted-foreground">
          <span>{phase === 'idle' ? 'Not saved yet' : phase === 'saving' ? 'Saving' : 'Saved'}</span>
          <span>{phase === 'idle' ? '0 KB' : phase === 'done' ? `${SIZE_KB} KB` : <CountUp to={SIZE_KB} suffix=" KB" />}</span>
        </div>
      </div>

      <StatefulButton className="h-12 w-full bg-primary text-primary-foreground hover:ring-primary" onClick={save}>
        Download PDF
      </StatefulButton>

      <div className="flex w-full flex-col gap-1 rounded-2xl bg-muted p-4 text-sm">
        <span className="flex items-center gap-2 font-medium">
          <ShieldCheck className="size-4 text-success" />
          <EncryptedText text="Your answers are erased" className="font-mono" />
        </span>
        <span className="text-muted-foreground">Nothing about your health, BMI or diet plan is kept on our side.</span>
      </div>

      <div className="flex w-full flex-col gap-2.5">
        <Button variant={phase === 'done' ? 'default' : 'outline'} size="lg" className="h-12 w-full text-base" onClick={() => go('feedback')}>Share anonymous feedback</Button>
        <Button variant="ghost" className="h-12 w-full text-base" onClick={() => go('welcome')}>Finish and clear session</Button>
      </div>
    </Page>
  );
}
