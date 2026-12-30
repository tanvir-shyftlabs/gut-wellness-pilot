import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Check, Info, TriangleAlert } from 'lucide-react';
import { go } from '@/lib/router';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/misc';
import { Page, StepBar } from './shared';
import { Tooltip } from '@/components/aceternity/tooltip-card';
import { topic, topics } from '@/data';
import { cn } from '@/lib/utils';
import { useSession } from '@/lib/session';
import { setAnswer, visibleQuestions } from '@/lib/engine';

// AI-Pilot [AAP-833]: exclusive "none" options come from content
const NONE_IDS = ['symptom-none', 'condition-none'];

// AI-Pilot [AAP-833]: questions follow session diet via the engine; answers are option IDs in session state
export function Questions() {
  const { consentReceiptId, basics, diet, answers, setAnswers } = useSession();
  // AI-Pilot [AAP-844]: redirect to the earliest missing step; render nothing meanwhile
  const missing = !consentReceiptId ? 'consent'
    : basics.age === null || basics.heightCm === null || basics.weightKg === null || !diet ? 'about-you'
    : null;
  const questions = visibleQuestions(diet, answers);
  const [pos, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const i = Math.min(pos, questions.length - 1);
  const q = questions[i];
  const t = topic(q.topic);
  const picked = answers[q.id] ?? [];
  const flagged = picked.includes('symptom-blood-in-stool');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const moved = useRef(false);
  useEffect(() => { if (moved.current) headingRef.current?.focus(); }, [i]);
  useEffect(() => { if (missing) go(missing); }, [missing]);
  if (missing) return null;

  const choose = (ids: string[]) => setAnswers(setAnswer(diet, answers, q.id, ids));
  const toggle = (o: string) => {
    if (!q.multi) return choose([o]);
    if (NONE_IDS.includes(o)) return choose(picked.includes(o) ? [] : [o]);
    const base = picked.filter(x => !NONE_IDS.includes(x));
    choose(picked.includes(o) ? base.filter(x => x !== o) : [...base, o]);
  };
  const onRadioKey = (e: KeyboardEvent, k: number) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const n = (k + step + q.options.length) % q.options.length;
    optionRefs.current[n]?.focus();
    choose([q.options[n].id]);
  };
  const last = i === questions.length - 1;
  const tabbable = Math.max(0, q.options.findIndex(o => picked.includes(o.id)));

  const move = (d: number) => {
    moved.current = true;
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
        <span className="text-sm tabular-nums text-muted-foreground" aria-live="polite">{i + 1} of {questions.length}</span>
      </div>

      <AnimatePresence mode="wait" custom={dir}>
        <motion.section
          key={q.id}
          custom={dir}
          initial={{ opacity: 0, x: dir * 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: dir * -40 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-1 flex-col gap-4"
        >
          <h1 id="question-heading" ref={headingRef} tabIndex={-1} className="text-balance font-display text-3xl font-semibold leading-tight focus:outline-none">{q.text}</h1>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Info className="size-4" />
            <Tooltip content={q.why}>
              <span className="underline decoration-dotted underline-offset-4">Why we ask</span>
            </Tooltip>
          </p>
          {q.multi && <p className="text-sm font-medium">Select all that apply</p>}
          <div
            role={q.multi ? 'group' : 'radiogroup'}
            aria-labelledby="question-heading"
            className="flex flex-col gap-2.5"
          >
            {q.options.map((o, k) => {
              const on = picked.includes(o.id);
              return (
                <motion.button
                  key={o.id}
                  ref={el => { optionRefs.current[k] = el; }}
                  role={q.multi ? 'checkbox' : 'radio'}
                  aria-checked={on}
                  tabIndex={q.multi || k === tabbable ? 0 : -1}
                  onKeyDown={q.multi ? undefined : e => onRadioKey(e, k)}
                  onClick={() => toggle(o.id)}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.05 * k, duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                  whileTap={{ scale: 0.97 }}
                  className={cn(
                    'relative flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 text-left text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    on ? 'border-primary bg-primary/10 font-medium' : 'border-border bg-card hover:bg-muted',
                    NONE_IDS.includes(o.id) && 'border-dashed',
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
                  {o.label}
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
        </motion.section>
      </AnimatePresence>

      <Button size="lg" className="h-12 w-full text-base" disabled={picked.length === 0} onClick={() => move(1)}>
        {last ? 'Make my report' : 'Next question'}
      </Button>
    </Page>
  );
}
