import type { PointerEvent } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { Apple, Carrot, Leaf, Wheat, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { colon, gut } from './welcome';

const faces = ['rotateY(0deg)', 'rotateY(90deg)', 'rotateY(180deg)', 'rotateY(270deg)', 'rotateX(90deg)', 'rotateX(-90deg)'];

/** A real six-sided CSS cube that turns slowly and bobs. */
function NutriCube({ Icon, tone, className, z, delay = 0, size = 44 }: { Icon: LucideIcon; tone: string; className: string; z: number; delay?: number; size?: number }) {
  const still = useReducedMotion();
  return (
    <div aria-hidden className={cn('absolute', className)} style={{ transform: `translateZ(${z}px)`, transformStyle: 'preserve-3d' }}>
      <motion.div
        style={{ width: size, height: size, transformStyle: 'preserve-3d', rotateX: -18, rotateY: 30 }}
        animate={still ? undefined : { rotateY: [30, 390], y: [0, -10, 0] }}
        transition={{ rotateY: { duration: 16, delay, repeat: Infinity, ease: 'linear' }, y: { duration: 5, delay, repeat: Infinity, ease: 'easeInOut' } }}
      >
        {faces.map(f => (
          <span key={f} className="absolute inset-0 rounded-lg border border-border bg-card" style={{ transform: `${f} translateZ(${size / 2}px)`, backfaceVisibility: 'hidden' }}>
            <span className={cn('grid size-full place-items-center rounded-lg', tone)}>
              <Icon className="size-5" />
            </span>
          </span>
        ))}
      </motion.div>
    </div>
  );
}

/**
 * Layered 3D body with the digestive tract inside and four floating nutrition cubes.
 * Tilts with the pointer, sways on its own, holds still when motion is off.
 */
export function BodyScene({ className, scan = false }: { className?: string; scan?: boolean }) {
  const still = useReducedMotion();
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const sx = useSpring(rx, { stiffness: 120, damping: 16 });
  const sy = useSpring(ry, { stiffness: 120, damping: 16 });
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (still) return;
    const r = e.currentTarget.getBoundingClientRect();
    ry.set(((e.clientX - r.left) / r.width - 0.5) * 44);
    rx.set(-((e.clientY - r.top) / r.height - 0.5) * 26);
  };
  const rest = () => { rx.set(0); ry.set(0); };

  return (
    <div
      role="img"
      aria-label="Interactive 3D body showing the digestive system"
      onPointerMove={move}
      onPointerLeave={rest}
      className={cn('relative aspect-[4/5] w-full touch-pan-y [perspective:900px]', className)}
    >
      <motion.div className="absolute inset-0" style={{ rotateX: sx, rotateY: sy, transformStyle: 'preserve-3d' }}>
        <div className="absolute inset-[4%] rounded-[2rem] border border-border bg-gradient-to-b from-primary/10 to-card shadow-lg" style={{ transform: 'translateZ(-50px)' }} />
        <div className="absolute inset-x-[22%] bottom-[3%] h-4 rounded-full bg-foreground/15 blur-md" style={{ transform: 'translateZ(-20px)' }} />
        <motion.div
          className="absolute inset-0"
          style={{ transformStyle: 'preserve-3d' }}
          animate={still ? undefined : { rotateY: [-10, 10, -10] }}
          transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        >
          <svg viewBox="0 0 200 340" className="absolute inset-0 h-full w-full p-[8%]" aria-hidden>
            <circle cx="100" cy="34" r="22" className="fill-muted stroke-border" strokeWidth="2" />
            <path
              d="M62 76 C62 70 80 66 100 66 C120 66 138 70 138 76 L150 170 C151 178 140 180 138 172 L130 120 L128 210 L134 320 L108 320 L100 230 L92 320 L66 320 L72 210 L70 120 L62 172 C60 180 49 178 50 170 Z"
              className="fill-muted stroke-border"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
          <svg viewBox="0 0 200 340" className="absolute inset-0 h-full w-full p-[8%]" style={{ transform: 'translateZ(36px)' }} aria-hidden>
            <g transform="translate(50 95) scale(0.5)">
              <motion.path d={colon} fill="none" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" className="stroke-chart-1/50" initial={{ pathLength: still ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: still ? 0 : 2.2, ease: [0.16, 1, 0.3, 1] }} />
              <motion.path d={gut} fill="none" strokeWidth="7" strokeLinecap="round" className="stroke-primary" initial={{ pathLength: still ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: still ? 0 : 2.2, delay: still ? 0 : 0.4, ease: [0.16, 1, 0.3, 1] }} />
              <motion.path
                d={gut}
                fill="none"
                strokeWidth="9"
                strokeLinecap="round"
                className="stroke-accent"
                initial={{ pathLength: 0.1, pathOffset: still ? 0.4 : 0 }}
                animate={still ? undefined : { pathOffset: [0, 0.9] }}
                transition={{ duration: scan ? 2.2 : 4.5, repeat: Infinity, ease: 'linear' }}
              />
            </g>
          </svg>
          {scan && (
            <motion.div
              aria-hidden
              className="absolute inset-x-[16%] h-0.5 rounded-full bg-primary shadow-[0_0_14px_2px] shadow-primary/50"
              style={{ transform: 'translateZ(52px)' }}
              initial={{ top: '12%' }}
              animate={still ? undefined : { top: ['12%', '88%', '12%'] }}
              transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
            />
          )}
          <NutriCube Icon={Apple} tone="bg-chart-1/15 text-chart-1" className="left-[2%] top-[12%]" z={70} />
          <NutriCube Icon={Wheat} tone="bg-chart-3/15 text-chart-3" className="right-[2%] top-[6%]" z={90} delay={0.8} size={40} />
          <NutriCube Icon={Carrot} tone="bg-chart-4/15 text-chart-4" className="bottom-[22%] left-[4%]" z={110} delay={1.4} size={38} />
          <NutriCube Icon={Leaf} tone="bg-chart-5/15 text-chart-5" className="bottom-[14%] right-[4%]" z={80} delay={2} />
        </motion.div>
      </motion.div>
    </div>
  );
}
