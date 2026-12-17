"use client";
import { useEffect, useEffectEvent } from "react";
import { ChevronLeft, ChevronRight, Home } from "lucide-react";

export function Breadcrumbs({
  labels,
  forward,
  navigate,
  disabled,
}: {
  labels: string[];
  forward?: string;
  navigate: (index: number) => void;
  disabled: boolean;
}) {
  const current = labels.length - 1;
  const step = useEffectEvent((delta: number) => {
    if (!disabled && (delta < 0 ? current > 0 : forward))
      navigate(current + delta);
  });
  useEffect(() => {
    if (disabled) return;
    let last = -Infinity,
      distance = 0,
      locked = false;
    function wheel(event: WheelEvent) {
      const target = event.target;
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.shiftKey ||
        event.metaKey ||
        event.altKey ||
        !(target instanceof Element) ||
        target.closest(
          "input,textarea,select,[contenteditable=true],[role=dialog],[role=listbox]",
        )
      )
        return;
      if (event.timeStamp - last > 180) {
        distance = 0;
        locked = false;
      }
      last = event.timeStamp;
      if (
        Math.abs(event.deltaX) < 1.6 * Math.abs(event.deltaY) ||
        !event.deltaX
      ) {
        if (!distance && Math.abs(event.deltaY) > 3) locked = true;
        return;
      }
      for (
        let node: Element | null = target;
        node && node !== document.body;
        node = node.parentElement
      ) {
        if (
          node.scrollWidth > node.clientWidth + 1 &&
          /auto|scroll/.test(getComputedStyle(node).overflowX)
        ) {
          locked = true;
          return;
        }
      }
      if (event.cancelable) event.preventDefault();
      if (locked) return;
      distance +=
        event.deltaX *
        (event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? window.innerWidth
            : 1);
      if (Math.abs(distance) >= 72) {
        locked = true;
        step(Math.sign(distance));
      }
    }
    window.addEventListener("wheel", wheel, { passive: false });
    return () => window.removeEventListener("wheel", wheel);
  }, [disabled]);
  return (
    <div className="pathbar" role="navigation" aria-label="Breadcrumb">
      <div className="path-controls">
        <button
          disabled={!current}
          title={current ? "Back to " + labels[current - 1] : "Back"}
          aria-label="Back"
          onClick={() => navigate(current - 1)}
        >
          <ChevronLeft />
        </button>
        <button
          disabled={!forward}
          title={forward ? "Forward to " + forward : "Forward"}
          aria-label="Forward"
          onClick={() => navigate(current + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      <ol className="path">
        {labels.map((label, i) => (
          <li key={i}>
            {i > 0 && <ChevronRight aria-hidden />}
            {i === current ? (
              <span aria-current="page" title={label}>
                {label}
              </span>
            ) : (
              <button
                onClick={() => navigate(i)}
                title={label}
                aria-label={label}
              >
                {i === 0 ? <Home /> : label}
              </button>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
