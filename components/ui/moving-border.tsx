"use client";

// Aceternity Moving Border, adapted for a compact sidebar action.
// https://ui.aceternity.com/components/moving-border
import {
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import { useRef, useState } from "react";

function MovingBorder() {
  const path = useRef<SVGRectElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  useAnimationFrame((time) => {
    const rect = path.current;
    if (!rect) return;
    const point = rect.getPointAtLength(
      ((time % 2400) / 2400) * rect.getTotalLength(),
    );
    x.set(point.x);
    y.set(point.y);
  });
  return (
    <i aria-hidden className="moving-border">
      <svg width="100%" height="100%">
        <rect width="100%" height="100%" rx="6" ref={path} />
      </svg>
      <motion.i style={{ x, y }} />
    </i>
  );
}

export function AssistantButton({ onClick }: { onClick: () => void }) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const reduced = useReducedMotion();
  return (
    <button
      type="button"
      className="assistant-link"
      title="AI assistant (M)"
      aria-keyshortcuts="M"
      aria-label="AI assistant"
      onClick={onClick}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      {!reduced && (hover || focus) && <MovingBorder />}
      <i className="mark" aria-hidden />
      <span>AI assistant</span>
      <kbd aria-hidden="true">M</kbd>
    </button>
  );
}
