import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
} from 'framer-motion';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { Logo } from './Logo';

/**
 * Shared Farm2Connect editorial motion curve tokens.
 * Compositor-only (transform, opacity, clip-path) for silky 60fps rendering.
 */
export const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;
export const EASE_SNAP = [0.16, 1, 0.3, 1] as const;

export const VIEWPORT_ONCE = {
  once: true,
  amount: 0.2,
} as const;

export const STAGGER_CONTAINER = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.04,
    },
  },
};

export const STAGGER_ITEM = {
  hidden: { opacity: 0, y: 22 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.62,
      ease: EASE_EDITORIAL,
    },
  },
};

/**
 * Thin hairline scroll progress bar pinned along the bottom edge of the header.
 */
export function ScrollProgressBar() {
  const shouldReduce = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  if (shouldReduce) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="pointer-events-none absolute bottom-0 inset-x-0 h-[2px] origin-left bg-gradient-to-r from-[#4CAF50] via-[#B7E36A] to-[#4CAF50]"
    />
  );
}

/**
 * Subtle, non-blocking initial entrance loader (< 750ms) showing the brand mark
 * settling cleanly into the hero. Skipped automatically when reduced motion is enabled.
 */
export function IntroLoader() {
  const shouldReduce = useReducedMotion();
  const [visible, setVisible] = useState(!shouldReduce);

  useEffect(() => {
    if (shouldReduce) {
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => setVisible(false), 680);
    return () => window.clearTimeout(timer);
  }, [shouldReduce]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="f2c-intro-loader"
          aria-hidden="true"
          initial={{ opacity: 1 }}
          exit={{
            opacity: 0,
            transition: { duration: 0.42, ease: EASE_EDITORIAL },
          }}
          className="fixed inset-0 z-[100] bg-[#0B261A] flex flex-col items-center justify-center pointer-events-none"
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 1.02 }}
            transition={{ duration: 0.4, ease: EASE_EDITORIAL }}
          >
            <Logo tone="light" />
          </motion.div>
          <div className="mt-5 w-32 h-[2px] bg-white/12 rounded-full overflow-hidden">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.56, ease: EASE_EDITORIAL }}
              className="h-full w-full origin-left bg-gradient-to-r from-[#4CAF50] to-[#B7E36A]"
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Refined 3D perspective tilt card with compositor-only rotateX/rotateY
 * and a whisper-subtle cursor-following light sheen. Disabled automatically
 * on touch devices and when prefers-reduced-motion is active.
 */
interface TiltCardProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  glareTone?: 'light' | 'lime';
}

export function TiltCard({
  children,
  className = '',
  maxTilt = 6,
  glareTone = 'light',
}: TiltCardProps) {
  const shouldReduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const glareX = useMotionValue(50);
  const glareY = useMotionValue(50);
  const glareOpacity = useMotionValue(0);

  const smoothRotateX = useSpring(rotateX, { stiffness: 220, damping: 24, mass: 0.5 });
  const smoothRotateY = useSpring(rotateY, { stiffness: 220, damping: 24, mass: 0.5 });
  const smoothGlareOpacity = useSpring(glareOpacity, { stiffness: 180, damping: 26 });

  const glareColor =
    glareTone === 'lime'
      ? 'rgba(183, 227, 106, 0.18)'
      : 'rgba(255, 255, 255, 0.22)';

  const background = useMotionTemplate`radial-gradient(360px circle at ${glareX}% ${glareY}%, ${glareColor}, transparent 68%)`;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (shouldReduce) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    rotateX.set((0.5 - py) * 2 * maxTilt);
    rotateY.set((px - 0.5) * 2 * maxTilt);
    glareX.set(px * 100);
    glareY.set(py * 100);
    glareOpacity.set(1);
  };

  const handleMouseLeave = () => {
    rotateX.set(0);
    rotateY.set(0);
    glareOpacity.set(0);
  };

  if (shouldReduce) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        rotateX: smoothRotateX,
        rotateY: smoothRotateY,
        transformPerspective: 950,
        transformStyle: 'preserve-3d',
      }}
      className={`relative will-change-transform ${className}`}
    >
      {children}
      <motion.div
        aria-hidden="true"
        style={{ background, opacity: smoothGlareOpacity }}
        className="pointer-events-none absolute inset-0 rounded-[inherit] z-20"
      />
    </motion.div>
  );
}

/**
 * Scroll-triggered editorial reveal wrapper.
 */
interface RevealBlockProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

export function RevealBlock({
  children,
  className = '',
  delay = 0,
  y = 22,
}: RevealBlockProps) {
  const shouldReduce = useReducedMotion();

  if (shouldReduce) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.65, delay, ease: EASE_EDITORIAL }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Smooth image loader with subtle shimmer placeholder and clean opacity settle.
 */
interface SmoothImageProps {
  src: string;
  alt: string;
  className?: string;
  onError?: () => void;
  eager?: boolean;
}

export function SmoothImage({
  src,
  alt,
  className = '',
  onError,
  eager = false,
}: SmoothImageProps) {
  const [loaded, setLoaded] = useState(false);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#123D2A]/12">
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 shimmer-surface"
        />
      )}
      <img
        src={src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => {
          setLoaded(true);
          onError?.();
        }}
        className={`${className} transition-opacity duration-500 ease-out ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
