import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Database, Eraser, Sparkles, Stethoscope } from 'lucide-react';
import { go } from '@/lib/router';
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
        <Tooltip content="Your answers go to a Google Cloud AI model in a region we confirm before launch. We check that the provider does not keep them.">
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

export function Consent() {
  const still = useReducedMotion();
  const [agree, setAgree] = useState(false);
  const [adult, setAdult] = useState(false);
  const ready = agree && adult;
  return (
    <Page className="max-w-xl gap-6 px-6 py-8">
      <StepBar step={0} fill={ready ? 1 : 0.4} />
      <div className="flex flex-col gap-2">
        <h1 className="text-balance text-3xl font-semibold">Before we start, here is the deal</h1>
        <p className="text-muted-foreground">You decide. You can leave at any point and your answers disappear.</p>
      </div>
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
      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">Consent</legend>
        <Tick checked={adult} onChange={setAdult}>I am 18 or older.</Tick>
        <Tick checked={agree} onChange={setAgree}>
          I agree to share my health and lifestyle details so an AI model can write my report, and I understand this is not medical advice.
        </Tick>
      </fieldset>
      <div className="flex flex-col gap-2">
        <StatefulButton
          disabled={!ready}
          className="h-12 w-full bg-primary text-primary-foreground hover:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
          onClick={() => new Promise<void>(r => setTimeout(() => { r(); go('about-you'); }, 900))}
        >
          Agree and continue
        </StatefulButton>
        <p className="text-center text-xs text-muted-foreground">{ready ? 'Thank you. Nothing is saved after your report.' : 'Tick both boxes to continue.'}</p>
      </div>
    </Page>
  );
}
