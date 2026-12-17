"use client";

import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
} from "motion/react";
import type { ReactNode } from "react";

// Adapted from Aceternity's Card Spotlight. Track the pointer without rendering on each move.
export function CardSpotlight({
  className,
  children,
  onClick,
  label,
}: {
  className: string;
  children: ReactNode;
  onClick?: (source: HTMLElement) => void;
  label?: string;
}) {
  const x = useMotionValue(0),
    y = useMotionValue(0);
  const reduced = useReducedMotion();
  const maskImage = useMotionTemplate`radial-gradient(180px circle at ${x}px ${y}px, black, transparent)`;
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      className={"spotlight-card " + className}
      onClick={onClick ? (event) => onClick(event.currentTarget) : undefined}
      aria-label={label}
      onPointerMove={
        reduced
          ? undefined
          : (e) => {
              const bounds = e.currentTarget.getBoundingClientRect();
              x.set(e.clientX - bounds.left);
              y.set(e.clientY - bounds.top);
            }
      }
    >
      {!reduced && (
        <motion.span aria-hidden className="card-light" style={{ maskImage }} />
      )}
      {children}
    </Tag>
  );
}
