"use client";

// Controlled adaptation of https://ui.aceternity.com/components/tabs
import { motion, useReducedMotion } from "motion/react";
import { useId, type ReactNode } from "react";

export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: { title: ReactNode; value: string }[];
  active: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const reduced = useReducedMotion();
  return (
    <div className="tabstrip" role="group" aria-label="Filter by status">
      {tabs.map(({ value, title }) => (
        <button
          key={value}
          aria-pressed={value === active}
          onClick={() => onChange(value)}
        >
          {title}
          {value === active && (
            <motion.span
              className="indicator"
              layoutId={reduced ? undefined : id}
              transition={{ type: "spring", stiffness: 520, damping: 40 }}
            />
          )}
        </button>
      ))}
    </div>
  );
}
