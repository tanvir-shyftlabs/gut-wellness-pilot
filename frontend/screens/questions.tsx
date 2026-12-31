import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, Check, Info, TriangleAlert } from 'lucide-react';
import { go } from '@/lib/router';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/misc';
import { Page, StepBar } from './shared';
import { Tooltip } from '@/components/aceternity/tooltip-card';
import { topic, topics } from '@/data';
import { cn } from '@/lib/utils';
import { useSession } from '@/lib/session';
import { OTHER_MAX, setAnswer, setOther, visibleQuestions } from '@/lib/engine';

// AI-Pilot [AAP-833]: exclusive "none" options come from content
const NONE_IDS = ['symptom-none', 'condition-none'];

// AI-Pilot [AAP-833]: questions follow session diet via the engine; answers are option IDs in session state
export function Questions() {
  const { consentReceiptId, basics, diet, answers, setAnswers, otherText, setOtherText } = useSession();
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
  // AI-Pilot [AAP-850]: typed "Other" answer; a present key means Other is on
  const typed = otherText[q.id];
  const otherOn = typed !== undefined;
  const otherIndex = q.options.length;
  const reduce = useReducedMotion();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const otherBoxRef = useRef<HTMLTextAreaElement>(null);
  const focusOtherBox = useRef(false);
  const moved = useRef(false);
  useEffect(() => { if (moved.current) headingRef.current?.focus(); }, [i]);
  // AI-Pilot [AAP-850]: focus the box only when Other is picked by click, not on Back
  useEffect(() => {
    if (otherOn && focusOtherBox.current) otherBoxRef.current?.focus();
    focusOtherBox.current = false;
  }, [otherOn]);
  useEffect(() => { if (missing) go(missing); }, [missing]);
  if (missing) return null;

  // AI-Pilot [AAP-850]: picking options switches Other off
  const choose = (ids: string[]) => {
    const cleared = setOther(diet, answers, otherText, q.id, null);
    setAnswers(setAnswer(diet, cleared.answers, q.id, ids));
    setOtherText(cleared.otherText);
  };
  // AI-Pilot [AAP-850]: Other clears every picked option; a second click unticks it on multi-select
  const pickOther = (focusBox: boolean) => {
    if (otherOn && !q.multi) return;
    const next = setOther(diet, answers, otherText, q.id, otherOn ? null : '');
    focusOtherBox.current = focusBox && !otherOn;
    setAnswers(next.answers);
    setOtherText(next.otherText);
  };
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
    // AI-Pilot [AAP-850]: Other is the last radio in the roving index
    const n = (k + step + otherIndex + 1) % (otherIndex + 1);
    optionRefs.current[n]?.focus();
    if (n === otherIndex) pickOther(false);
    else choose([q.options[n].id]);
  };
  const last = i === questions.length - 1;
  const tabbable = otherOn ? otherIndex : Math.max(0, q.options.findIndex(o => picked.includes(o.id)));
  const otherEmpty = otherOn && !typed.trim();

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
            {/* AI-Pilot [AAP-850]: "Other" option and its inline text box */}
            <motion.button
              ref={el => { optionRefs.current[otherIndex] = el; }}
              role={q.multi ? 'checkbox' : 'radio'}
              aria-checked={otherOn}
              tabIndex={q.multi || otherIndex === tabbable ? 0 : -1}
              onKeyDown={q.multi ? undefined : e => onRadioKey(e, otherIndex)}
              onClick={() => pickOther(true)}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 * Math.max(0, otherIndex - 1), duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              whileTap={{ scale: 0.97 }}
              className={cn(
                'relative flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 text-left text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                otherOn ? 'border-primary bg-primary/10 font-medium' : 'border-border bg-card hover:bg-muted',
              )}
            >
              <span className={cn('grid size-5 shrink-0 place-items-center border transition-colors', q.multi ? 'rounded' : 'rounded-full', otherOn ? 'border-primary bg-primary text-primary-foreground' : 'border-border')}>
                <AnimatePresence>
                  {otherOn && (
                    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
                      <Check className="size-3.5" />
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
              Other (type your answer)
            </motion.button>
            {otherOn && (
              <motion.div
                initial={reduce ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col gap-1.5"
              >
                <textarea
                  ref={otherBoxRef}
                  rows={3}
                  maxLength={OTHER_MAX}
                  value={typed}
                  onChange={e => setOtherText({ ...otherText, [q.id]: e.target.value.slice(0, OTHER_MAX) })}
                  placeholder="Type your answer"
                  aria-label={`Your answer to: ${q.text}`}
                  aria-describedby={otherEmpty ? 'other-count other-hint' : 'other-count'}
                  className="w-full rounded-xl border border-border bg-card px-4 py-3 text-base placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <div className="flex items-start justify-between gap-3">
                  {otherEmpty ? <p id="other-hint" className="text-sm text-muted-foreground">Write at least one character to continue.</p> : <span />}
                  <span id="other-count" className={cn('text-sm tabular-nums', typed.length >= 180 ? 'text-destructive' : 'text-muted-foreground')}>{typed.length}/{OTHER_MAX}</span>
                </div>
              </motion.div>
            )}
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

      <Button size="lg" className="h-12 w-full text-base" disabled={otherOn ? otherEmpty : picked.length === 0} onClick={() => move(1)}>
        {last ? 'Make my report' : 'Next question'}
      </Button>
    </Page>
  );
}
