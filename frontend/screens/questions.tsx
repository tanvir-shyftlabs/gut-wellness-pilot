import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Check, Info, TriangleAlert } from 'lucide-react';
import { go } from '@/lib/router';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/misc';
import { Page, StepBar } from './shared';
import { Tooltip } from '@/components/aceternity/tooltip-card';
import { activeDiet, adaptiveNote, questionsFor, topic, topics } from '@/data';
import { cn } from '@/lib/utils';
import { DietTag } from './shared';

const NONE = 'None of these';

export function Questions() {
  const diet = activeDiet();
  const questions = useMemo(() => questionsFor(diet), [diet]);
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const [answers, setAnswers] = useState<Record<number, string[]>>({});
  const q = questions[i];
  const t = topic(q.topic);
  const picked = answers[i] ?? [];
  const flagged = !!q.redFlag && picked.includes(q.redFlag);

  const toggle = (o: string) => {
    let next: string[];
    if (!q.multi) next = [o];
    else if (o === NONE) next = picked.includes(NONE) ? [] : [NONE];
    else {
      const base = picked.filter(x => x !== NONE);
      next = picked.includes(o) ? base.filter(x => x !== o) : [...base, o];
    }
    setAnswers({ ...answers, [i]: next });
  };
  const last = i === questions.length - 1;

  const move = (d: number) => {
    setDir(d);
    if (d > 0 && last) return go('generating');
    setI(i + d);
  };

  return (
    <Page className="max-w-xl gap-6 overflow-hidden px-6 py-8">
      <StepBar step={2} fill={(i + 1) / questions.length} />
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" aria-label="Back" disabled={i === 0} onClick={() => move(-1)}>
          <ArrowLeft />
        </Button>
        <div className="flex flex-1 gap-1.5" aria-label="Topics">
          {topics.map(x => (
            <span key={x.id} className="relative grid size-9 place-items-center rounded-full bg-muted text-muted-foreground/50">
              {x.id === q.topic && (
                <motion.span layoutId="topic-pill" className={cn('absolute inset-0 rounded-full', x.tone)} transition={{ type: 'spring', stiffness: 300, damping: 26 }} />
              )}
              <x.icon className={cn('relative size-4', x.id === q.topic && 'text-foreground')} />
            </span>
          ))}
        </div>
        <span className="text-sm tabular-nums text-muted-foreground">{i + 1} of {questions.length}</span>
      </div>

      <AnimatePresence mode="wait" custom={dir}>
        <motion.section
          key={i}
          custom={dir}
          initial={{ opacity: 0, x: dir * 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: dir * -40 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-1 flex-col gap-4"
        >
          {q.text.includes('how you eat') && <DietTag diet={diet} className="self-start" />}
          <h1 className="text-balance font-display text-3xl font-semibold leading-tight">{q.text}</h1>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Info className="size-4" />
            <Tooltip content={q.why}>
              <span className="underline decoration-dotted underline-offset-4">Why we ask</span>
            </Tooltip>
          </p>
          {q.multi && <p className="text-sm font-medium">Select all that apply</p>}
          <div
            role={q.multi ? 'group' : 'radiogroup'}
            aria-label={q.multi ? 'Select all that apply' : 'Choose one'}
            className="flex flex-col gap-2.5"
          >
            {(q.multi ? [...q.options, NONE] : q.options).map((o, k) => {
              const on = picked.includes(o);
              return (
                <motion.button
                  key={o}
                  role={q.multi ? 'checkbox' : 'radio'}
                  aria-checked={on}
                  onClick={() => toggle(o)}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.05 * k, duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  whileTap={{ scale: 0.97 }}
                  className={cn(
                    'relative flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 text-left text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    on ? 'border-primary bg-primary/10 font-medium' : 'border-border bg-card hover:bg-muted',
                    o === NONE && 'border-dashed',
                  )}
                >
                  <span className={cn('grid size-5 shrink-0 place-items-center border transition-colors', q.multi ? 'rounded' : 'rounded-full', on ? 'border-primary bg-primary text-primary-foreground' : 'border-border')}>
                    <AnimatePresence>
                      {on && (
                        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
                          <Check className="size-3.5" />
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </span>
                  {o}
                </motion.button>
              );
            })}
          </div>
          {flagged && (
            <Alert title="Please see a doctor about this" className="border-destructive/40 bg-destructive/5">
              <span className="flex gap-2">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
                Blood in stool needs a medical check. You can continue, but the report cannot assess this and will say so.
              </span>
            </Alert>
          )}
          {i === 3 && picked.length > 0 && !flagged && (
            <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">{adaptiveNote}</p>
          )}
        </motion.section>
      </AnimatePresence>

      <Button size="lg" className="h-12 w-full text-base" disabled={picked.length === 0} onClick={() => move(1)}>
        {last ? 'Make my report' : 'Next question'}
      </Button>
    </Page>
  );
}
