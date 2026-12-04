"use client";

import { useEffect, useState } from "react";

export default function LoadingPanel({ messages }) {
  const [index, setIndex] = useState(0);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const tick = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    if (seconds > 0 && seconds % 4 === 0) {
      setIndex((i) => Math.min(i + 1, messages.length - 1));
    }
  }, [seconds, messages.length]);

  return (
    <div className="card flex flex-col items-center px-6 py-14 text-center" aria-busy="true">
      <div className="relative h-16 w-16" aria-hidden="true">
        <span className="absolute inset-0 animate-spin rounded-full border-4 border-navy-soft border-t-navy" />
      </div>
      <p className="mt-6 font-serif text-2xl font-bold text-navy" role="status" aria-live="polite">
        {messages[index]}
      </p>
      <p className="mt-3 text-muted">
        This usually takes 15–40 seconds. Please keep this page open.
        {seconds > 45 ? " Still working — the free assistants are busy, so we're trying a backup." : ""}
      </p>
    </div>
  );
}
