"use client";

import { useState } from "react";
import { getSupabase, GOOGLE_SIGN_IN_ENABLED } from "@/lib/supabase";
import Icon from "./Icons";
import Notice from "./Notice";

const FEATURES = [
  [
    "scroll",
    "Design an assignment",
    "Start with a learning goal or revise an existing brief.",
  ],
  [
    "table",
    "Create a rubric",
    "Edit criteria and check the total as you work.",
  ],
  ["shield", "Review an assessment", "Find issues and decide what to change."],
  [
    "lightbulb",
    "Preview and share",
    "Check the student copy before exporting.",
  ],
];

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState("email"); // email | sent
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function sendLink(event) {
    event.preventDefault();
    setError("");
    const address = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(address)) {
      setError(
        "Please type your full email address, for example name@university.edu.",
      );
      return;
    }
    setBusy(true);
    const { error: sendError } = await getSupabase().auth.signInWithOtp({
      email: address,
      options: {
        emailRedirectTo: window.location.origin,
        shouldCreateUser: true,
      },
    });
    setBusy(false);
    if (sendError) {
      setError(
        sendError.status === 429
          ? "We just sent you an email. Please wait a minute before asking for another one."
          : "We couldn't send the email. Check your email address and invitation, then retry.",
      );
      return;
    }
    setStage("sent");
  }

  async function verifyCode(event) {
    event.preventDefault();
    setError("");
    const token = code.replace(/\s/g, "");
    if (!/^\d{6,8}$/.test(token)) {
      setError("Please type the number from the email (6 to 8 digits).");
      return;
    }
    setBusy(true);
    const { error: verifyError } = await getSupabase().auth.verifyOtp({
      email: email.trim(),
      token,
      type: "email",
    });
    setBusy(false);
    if (verifyError)
      setError(
        "That code didn't work. It may have expired — please ask for a new email.",
      );
  }

  async function google() {
    setError("");
    const { error: oauthError } = await getSupabase().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (oauthError)
      setError(
        "Google sign-in isn't available right now. Please use your email instead.",
      );
  }

  return (
    <div className="grid items-start gap-10 lg:grid-cols-2">
      <section aria-labelledby="welcome-title" className="pt-2">
        <h1 id="welcome-title" className="text-4xl font-bold sm:text-5xl">
          Teaching help that feels calm and simple.
        </h1>
        <p className="mt-5 text-lg text-muted">
          Chalkwise is made for busy professors. Pick a task, paste your course
          information, press one button, and copy or download the result. No
          technical knowledge needed.
        </p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {FEATURES.map(([icon, title, text]) => (
            <li key={title} className="flex gap-3">
              <span className="mt-1 rounded-xl bg-navy-soft p-2 text-navy">
                <Icon name={icon} />
              </span>
              <span>
                <span className="block font-bold text-navy">{title}</span>
                <span className="text-muted">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="signin-title" className="card p-6 sm:p-8">
        {stage === "email" ? (
          <>
            <h2 id="signin-title" className="text-2xl font-bold">
              Sign in to Chalkwise
            </h2>
            <p className="mt-2 text-muted">
              Use your existing account or an email approved by your
              institution.
            </p>
            <form onSubmit={sendLink} className="mt-6 space-y-4" noValidate>
              <div>
                <label htmlFor="email" className="field-label">
                  Your email address
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  className="input"
                  placeholder="name@university.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              {error ? <Notice tone="error">{error}</Notice> : null}
              <button
                type="submit"
                className="btn btn-primary btn-big w-full"
                disabled={busy}
              >
                {busy ? "Sending…" : "Send sign-in email"}
              </button>
            </form>
            {GOOGLE_SIGN_IN_ENABLED ? (
              <>
                <div
                  className="my-6 flex items-center gap-3 text-muted"
                  aria-hidden="true"
                >
                  <span className="h-px flex-1 bg-line" /> or{" "}
                  <span className="h-px flex-1 bg-line" />
                </div>
                <button
                  type="button"
                  onClick={google}
                  className="btn btn-secondary w-full"
                >
                  Continue with Google
                </button>
              </>
            ) : null}
          </>
        ) : (
          <>
            <h2 id="signin-title" className="text-2xl font-bold">
              Check your email
            </h2>
            <p className="mt-3" role="status">
              We sent an email to <strong>{email.trim()}</strong>. If it
              contains a sign-in link, click it to continue.
            </p>
            <details className="mt-4">
              <summary className="cursor-pointer font-semibold text-navy">
                My email includes a sign-in code
              </summary>
              <form onSubmit={verifyCode} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="code" className="field-label">
                    Code from the email
                  </label>
                  <input
                    id="code"
                    className="input text-center text-2xl tracking-[0.4em]"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={10}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </div>
                {error ? <Notice tone="error">{error}</Notice> : null}
                <button
                  type="submit"
                  className="btn btn-primary btn-big w-full"
                  disabled={busy}
                >
                  {busy ? "Checking…" : "Sign in with this code"}
                </button>
              </form>
            </details>
            <button
              type="button"
              className="btn btn-quiet mt-4 w-full"
              onClick={() => {
                setStage("email");
                setCode("");
                setError("");
              }}
            >
              Use a different email
            </button>
            <p className="mt-4 text-sm text-muted">
              Can't find it? Check your spam or “Promotions” folder.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
