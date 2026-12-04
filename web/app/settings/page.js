"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import Icon from "@/components/Icons";
import Notice from "@/components/Notice";
import { api } from "@/lib/api";
import { getSupabase } from "@/lib/supabase";
import { KEYS, readStore, removeStore, writeStore } from "@/lib/storage";

const PROVIDERS = [
  {
    id: "gemini",
    storeKey: KEYS.geminiKey,
    name: "Google Gemini (free)",
    steps: [
      "Go to aistudio.google.com and sign in with any Google account.",
      "Click “Get API key”, then “Create API key”.",
      "Copy the long code it shows and paste it below.",
    ],
    link: "https://aistudio.google.com/apikey",
  },
  {
    id: "groq",
    storeKey: KEYS.groqKey,
    name: "Groq (free backup)",
    steps: [
      "Go to console.groq.com and sign up (free, no card needed).",
      "Open “API Keys” and click “Create API Key”.",
      "Copy the code (it starts with gsk_) and paste it below.",
    ],
    link: "https://console.groq.com/keys",
  },
];

function KeyCard({ provider }) {
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState("");
  const [show, setShow] = useState(false);
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const existing = readStore(provider.storeKey, "");
    setSaved(existing);
    setValue(existing);
  }, [provider.storeKey]);

  function save() {
    const key = value.trim();
    if (key.length < 10) {
      setStatus({ tone: "error", text: "That looks too short. Please copy the whole code again." });
      return;
    }
    writeStore(provider.storeKey, key);
    setSaved(key);
    setStatus({ tone: "success", text: "Saved on this device. Chalkwise will use it from now on." });
  }

  function remove() {
    removeStore(provider.storeKey);
    setSaved("");
    setValue("");
    setStatus({ tone: "info", text: "Removed from this device." });
  }

  async function check() {
    const key = value.trim();
    if (!key) return;
    setBusy(true);
    setStatus({ tone: "info", text: "Checking your key…" });
    try {
      await api("/api/check-key", { method: "POST", json: { provider: provider.id, key }, timeoutMs: 60000 });
      setStatus({ tone: "success", text: "It works! Remember to press Save." });
    } catch (err) {
      setStatus({ tone: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  const inputId = `key-${provider.id}`;
  return (
    <section className="card p-6" aria-labelledby={`${inputId}-title`}>
      <h3 id={`${inputId}-title`} className="text-xl font-bold">
        {provider.name}
        {saved ? <span className="ml-2 rounded-full bg-ok-soft px-3 py-1 text-sm font-semibold text-ok">In use</span> : null}
      </h3>
      <ol className="mt-3 list-decimal space-y-1 pl-6">
        {provider.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <a href={provider.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-semibold text-navy underline underline-offset-4">
        Open the page in a new tab<span className="sr-only"> (opens in a new tab)</span>
      </a>
      <div className="mt-4">
        <label htmlFor={inputId} className="field-label">
          Paste your key
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            className="input"
            type={show ? "text" : "password"}
            autoComplete="off"
            spellCheck={false}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <button type="button" className="btn btn-quiet shrink-0" onClick={() => setShow(!show)} aria-pressed={show}>
            {show ? "Hide" : "Show"}
          </button>
        </div>
      </div>
      {status ? (
        <Notice tone={status.tone} className="mt-4">
          {status.text}
        </Notice>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" onClick={save}>
          Save
        </button>
        <button type="button" className="btn btn-secondary" onClick={check} disabled={busy || !value.trim()}>
          {busy ? "Checking…" : "Check that it works"}
        </button>
        {saved ? (
          <button type="button" className="btn btn-quiet" onClick={remove}>
            Remove
          </button>
        ) : null}
      </div>
    </section>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const [usage, setUsage] = useState(null);
  const [hasOwnKey, setHasOwnKey] = useState(false);

  useEffect(() => {
    setHasOwnKey(Boolean(readStore(KEYS.geminiKey, "") || readStore(KEYS.groqKey, "")));
    api("/api/usage")
      .then(setUsage)
      .catch(() => setUsage(null));
  }, []);

  async function replayTour() {
    removeStore(KEYS.tourDone);
    await getSupabase()?.auth.updateUser({ data: { chalkwise_tour_done: false } }).catch(() => {});
    router.push("/");
  }

  return (
    <div className="space-y-10">
      <div>
        <h1 className="text-3xl font-bold sm:text-4xl">Settings</h1>
        <p className="mt-2 text-lg text-muted">Signed in as {user?.email}</p>
      </div>

      <section aria-labelledby="usage-title" className="card p-6">
        <h2 id="usage-title" className="text-2xl font-bold">
          Today's free creations
        </h2>
        {usage ? (
          <p className="mt-2 text-lg">
            {hasOwnKey ? (
              "You're using your own free key, so there is no daily limit."
            ) : (
              <>
                You've used <strong>{usage.used}</strong> of <strong>{usage.limit}</strong> today. The count resets at midnight (UTC).
              </>
            )}
          </p>
        ) : (
          <p className="mt-2 text-muted">We couldn't load this just now.</p>
        )}
      </section>

      <section aria-labelledby="keys-title">
        <h2 id="keys-title" className="text-2xl font-bold">
          Optional: use your own free key
        </h2>
        <p className="mt-2 max-w-3xl">
          Chalkwise works without this. If you create a lot of material, you can connect your own free account so you
          never hit the daily limit. Your key is kept <strong>only in this browser</strong> on this device — it is never
          saved in our database.
        </p>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          {PROVIDERS.map((p) => (
            <KeyCard key={p.id} provider={p} />
          ))}
        </div>
      </section>

      <section aria-labelledby="help-title" className="card p-6">
        <h2 id="help-title" className="text-2xl font-bold">
          Help
        </h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className="btn btn-secondary" onClick={replayTour}>
            <Icon name="sparkle" className="h-5 w-5" />
            Show me the tour again
          </button>
          <button type="button" className="btn btn-quiet" onClick={signOut}>
            Sign out
          </button>
        </div>
      </section>
    </div>
  );
}
