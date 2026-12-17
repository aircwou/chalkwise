"use client";

import { useAuth } from "./AuthProvider";
import SignIn from "./SignIn";
import Icon from "./Icons";

export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <svg viewBox="0 0 64 64" className="h-9 w-9" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#faf7f2" />
        <path
          d="M14 44 L30 20 L36 28 L42 22 L50 44"
          fill="none"
          stroke="#1b2a4a"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="46" cy="16" r="4" fill="#b7791f" />
      </svg>
      <span className="font-serif text-2xl font-bold tracking-tight">
        Chalkwise
      </span>
    </span>
  );
}

function SetupNeeded() {
  return (
    <div className="card mx-auto max-w-2xl p-8">
      <h1 className="text-3xl font-bold">Almost ready</h1>
      <p className="mt-4">
        Chalkwise is installed, but the sign-in service isn't connected yet. The
        person setting up Chalkwise should follow the setup guide and add the
        Supabase settings (<code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
        <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>), then redeploy.
      </p>
    </div>
  );
}

export default function AppShell({ children }) {
  const { ready, configured, user, signOut } = useAuth();

  let content;
  if (!configured) content = <SetupNeeded />;
  else if (!ready)
    content = (
      <p className="py-24 text-center text-lg text-muted" role="status">
        Opening Chalkwise…
      </p>
    );
  else if (!user) content = <SignIn />;
  else content = <div key={user.id}>{children}</div>;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="no-print bg-navy text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Logo />
          {user && (
            <button
              className="min-h-12 font-semibold"
              onClick={() => {
                if (
                  window.dispatchEvent(
                    new Event("cw-leave", { cancelable: true }),
                  ) ||
                  confirm(
                    "Signing out will discard unsaved work and private feedback. Continue?",
                  )
                )
                  signOut();
              }}
            >
              Sign out
            </button>
          )}
        </div>
      </header>

      <main
        id="main"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10"
      >
        {content}
      </main>

      <footer className="no-print border-t border-line bg-white/60">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="flex items-center gap-2">
            <Icon name="lock" className="h-4 w-4" />
            Please don't enter student names, IDs or confidential records.
          </p>
          <p>
            Chalkwise drafts — you decide. Always review before sharing with
            students.
          </p>
        </div>
      </footer>
    </div>
  );
}
