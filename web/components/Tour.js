"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * A short, skippable guided tour. Each step points at an element marked with
 * data-tour="<target>". Escape or "Skip tour" closes it at any time.
 */
export default function Tour({ steps, onFinish }) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const headingRef = useRef(null);
  const step = steps[index];

  const measure = useCallback(() => {
    const el = document.querySelector(`[data-tour="${step.target}"]`);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [step]);

  useLayoutEffect(() => {
    const el = document.querySelector(`[data-tour="${step.target}"]`);
    el?.scrollIntoView({ block: "center", behavior: "auto" });
    measure();
  }, [step, measure]);

  useEffect(() => {
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [measure]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [index]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onFinish();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onFinish]);

  const pad = 8;
  const viewportH = typeof window !== "undefined" ? window.innerHeight : 800;
  const viewportW = typeof window !== "undefined" ? window.innerWidth : 1200;
  const below = rect ? rect.top + rect.height + 16 : 0;
  const placeBelow = rect && below + 220 < viewportH;
  const placeAbove = rect && rect.top - 236 >= 16;
  // Tall targets (like the four cards) leave no room above or below, so the
  // box then sits at the bottom of the screen instead of covering the target.
  const popoverStyle =
    rect && viewportW >= 640 && (placeBelow || placeAbove)
      ? {
          top: placeBelow ? below : rect.top - 236,
          left: Math.min(Math.max(16, rect.left), viewportW - 416),
        }
      : undefined;

  return (
    <div className="no-print fixed inset-0 z-50" role="presentation">
      {rect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-2xl ring-4 ring-gold"
          style={{
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: "0 0 0 9999px rgba(17, 28, 51, 0.6)",
          }}
        />
      ) : (
        <div aria-hidden="true" className="fixed inset-0 bg-navy-dark/60" />
      )}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-text"
        className={`card fixed w-[calc(100%-2rem)] max-w-sm p-6 ${popoverStyle ? "" : "bottom-4 left-4 right-4 mx-auto"}`}
        style={popoverStyle}
      >
        <p className="text-sm font-semibold text-gold">
          Quick tour · {index + 1} of {steps.length}
        </p>
        <h2 id="tour-title" ref={headingRef} tabIndex={-1} className="mt-1 text-xl font-bold">
          {step.title}
        </h2>
        <p id="tour-text" className="mt-2">
          {step.text}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <button type="button" className="btn btn-quiet" onClick={onFinish}>
            Skip tour
          </button>
          <div className="flex gap-2">
            {index > 0 ? (
              <button type="button" className="btn btn-secondary" onClick={() => setIndex(index - 1)}>
                Back
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => (index === steps.length - 1 ? onFinish() : setIndex(index + 1))}
            >
              {index === steps.length - 1 ? "Got it" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
