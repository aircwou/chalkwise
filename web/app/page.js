"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import Icon from "@/components/Icons";
import Tour from "@/components/Tour";
import { getSupabase } from "@/lib/supabase";
import { KEYS, readStore, writeStore } from "@/lib/storage";
import { SAMPLE_COURSE, TOOLS, toolLabel } from "@/lib/tools";
import { useMaterials } from "@/lib/useMaterials";

const TOUR_STEPS = [
  {
    target: "cards",
    title: "Your four helpers",
    text: "Each big card is one task. Click a card, fill in a short form, and press one button. That's all.",
  },
  {
    target: "sample",
    title: "Nervous? Try the sample first",
    text: "We've prepared a sample course, BUS 101: Intro to Strategy. Click a sample button and everything is filled in for you — just press the big button.",
  },
  {
    target: "saved",
    title: "Your work is kept safe",
    text: "Anything you save goes into “My Saved Materials”, organised by course. You can edit, copy or download it later.",
  },
];

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default function Dashboard() {
  const { user } = useAuth();
  const { materials } = useMaterials();
  const [showTour, setShowTour] = useState(false);
  const [hello, setHello] = useState("Welcome");

  useEffect(() => {
    setHello(greeting());
    const done = readStore(KEYS.tourDone, false) || user?.user_metadata?.chalkwise_tour_done;
    if (!done) setShowTour(true);
  }, [user]);

  function finishTour() {
    setShowTour(false);
    writeStore(KEYS.tourDone, true);
    getSupabase()
      ?.auth.updateUser({ data: { chalkwise_tour_done: true } })
      .catch(() => {});
  }

  const recent = materials.slice(0, 3);

  return (
    <div>
      <h1 className="text-3xl font-bold sm:text-4xl">{hello}. What would you like help with today?</h1>
      <p className="mt-2 text-lg text-muted">Choose a card to begin. Each one takes about a minute.</p>

      <ul data-tour="cards" className="mt-8 grid gap-5 md:grid-cols-2" aria-label="Chalkwise tools">
        {TOOLS.map((tool, i) => (
          <li key={tool.id}>
            <Link
              href={`/tool/${tool.id}`}
              className="card group flex h-full flex-col gap-4 p-6 transition hover:-translate-y-0.5 hover:border-navy hover:shadow-lg sm:p-7"
            >
              <span className="flex items-center gap-4">
                <span className="rounded-2xl bg-navy p-3 text-white">
                  <Icon name={tool.icon} className="h-8 w-8" />
                </span>
                <span>
                  <span className="block text-sm font-semibold uppercase tracking-wide text-gold">
                    {i + 1}. {tool.shortName}
                  </span>
                  <span className="block font-serif text-2xl font-bold text-navy">{tool.name}</span>
                </span>
              </span>
              <span className="text-[1.02rem] text-ink">{tool.description}</span>
              <span className="mt-auto inline-flex items-center gap-2 font-semibold text-navy group-hover:underline">
                Start <Icon name="arrow" className="h-5 w-5" />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <section
        data-tour="sample"
        aria-labelledby="sample-title"
        className="mt-8 rounded-2xl border-2 border-dashed border-gold/60 bg-gold-soft p-6"
      >
        <h2 id="sample-title" className="flex items-center gap-2 text-xl font-bold">
          <Icon name="sparkle" className="h-6 w-6 text-gold" />
          Try it with no typing: sample course “{SAMPLE_COURSE}”
        </h2>
        <p className="mt-2">Pick any helper below. The form opens already filled in with example course material.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          {TOOLS.map((tool) => (
            <Link key={tool.id} href={`/tool/${tool.id}?sample=1`} className="btn btn-secondary">
              {tool.name}
            </Link>
          ))}
        </div>
      </section>

      {recent.length ? (
        <section aria-labelledby="recent-title" className="mt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="recent-title" className="text-2xl font-bold">
              Recently saved
            </h2>
            <Link href="/saved" className="font-semibold text-navy underline underline-offset-4">
              See all my saved materials
            </Link>
          </div>
          <ul className="mt-4 grid gap-3 md:grid-cols-3">
            {recent.map((m) => (
              <li key={m.id}>
                <Link href={`/saved?open=${m.id}`} className="card block h-full p-5 hover:border-navy">
                  <span className="block text-sm text-muted">{m.course_name}</span>
                  <span className="mt-1 block font-bold text-navy">{m.title}</span>
                  <span className="mt-1 block text-sm text-muted">{toolLabel(m.tool)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="mt-10 text-muted">
        Want the tour again?{" "}
        <button type="button" className="font-semibold text-navy underline underline-offset-4" onClick={() => setShowTour(true)}>
          Show me around
        </button>
      </p>

      {showTour ? <Tour steps={TOUR_STEPS} onFinish={finishTour} /> : null}
    </div>
  );
}
