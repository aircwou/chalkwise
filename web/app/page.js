"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  Courses,
  Group,
  Field,
  Button,
  label,
  post,
} from "@/components/Fields";
import { inputsForStorage } from "@/lib/privacy";
import Editor from "@/components/Editor";
import Admin from "@/components/Admin";
const actions = {
  assignment: "Design an assignment",
  rubric: "Create a rubric",
  review: "Review an assessment",
};
export default function Page() {
  const [me, account] = useState(),
    [courses, list] = useState([]),
    [items, show] = useState([]),
    [page, go] = useState("home"),
    [tabs, open] = useState([]),
    [error, warn] = useState(""),
    [q, search] = useState(""),
    [status, filter] = useState(""),
    [more, next] = useState(false),
    [personal, key] = useState({ provider: "gemini" });
  async function run(fn) {
    warn("");
    try {
      return await fn();
    } catch (e) {
      warn(e.message);
    }
  }
  async function load(offset = 0, query = q, filter = status) {
    const r = await api(
      "/api/materials?" +
        new URLSearchParams({ offset, q: query, status: filter }),
    );
    show((old) => (offset ? [...old, ...r.materials] : r.materials));
    next(r.more);
  }
  async function refresh() {
    list(await api("/api/courses"));
    await load(0, "", "");
  }
  function nav(p) {
    go(p);
    warn("");
    window.scrollTo(0, 0);
    if (["home", "materials", "courses"].includes(p)) {
      search("");
      filter("");
      run(() => refresh());
    }
  }
  function start(tool, course = null, item = null, sample = false) {
    const id = item?.id || crypto.randomUUID();
    open((old) =>
      old.some((t) => t.id === id)
        ? old
        : [...old, { id, tool, course, item, sample }],
    );
    nav(id);
  }
  useEffect(() => {
    run(async () => {
      // Preserve legacy local work without exposing it to another signed-in user.
      try {
        const legacy = JSON.parse(localStorage.getItem("cw_draft_rubric"));
        if (legacy)
          localStorage.setItem(
            "cw_draft_rubric",
            JSON.stringify(inputsForStorage(legacy)),
          );
      } catch {
        /* Browser storage may be disabled. */
      }
      const a = await api("/api/me");
      account(a);
      if (a.role === "admin") return;
      await refresh();
      const hash = location.hash.slice(1);
      if (Object.hasOwn(actions, hash)) start(hash);
      else if (["materials", "courses", "account"].includes(hash)) go(hash);
      if (hash) history.replaceState(null, "", "/");
    });
  }, []);
  if (!me) return <p className="entry-sheet entry-flush" role={error ? "alert" : "status"}>{error || "Opening workspace…"}</p>;
  if (me.role === "admin") return <Admin me={me} />;
  const home = page === "home";
  return (
    <div className="studio">
      <nav aria-label="Workspace" className="actions no-print">
        {["home", "courses", "materials", "account"].map((x) => (
          <Button key={x} primary={page === x} onClick={() => nav(x)}>
            {x[0].toUpperCase() + x.slice(1)}
          </Button>
        ))}
      </nav>
      {error && <p role="alert">{error}</p>}
      {home && (
        <>
          <h1>Teaching workspace</h1>
          {!!tabs.length && (
            <>
              <h2>Open in this tab</h2>
              <div className="actions">
                {tabs.map((t) => (
                  <Button key={t.id} onClick={() => nav(t.id)}>
                    {t.item?.data.title || actions[t.tool]} ·{" "}
                    {label(courses.find((x) => x.id === t.course))}
                  </Button>
                ))}
              </div>
            </>
          )}
          <h2>Recent work</h2>
        </>
      )}
      {page === "courses" && <Courses {...{ courses, refresh, start, run }} />}
      {page === "materials" && (
        <>
          <h1>Materials</h1>
          <form
            className="actions"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => load());
            }}
          >
            <Field name="Title, course or status" value={q} set={search} />
            <Field
              name="Status"
              value={status}
              choices={["", "draft", "approved", "archived", "trash"]}
              set={filter}
            />
            <Button primary>Search</Button>
          </form>
        </>
      )}
      {(home || page === "materials") && (
        <>
          {!items.length && <p>{home ? "Saved work will appear here." : "No matching materials. Try another title, course or status."}</p>}
          {items.slice(0, home ? 5 : items.length).map((i) => (
            <article key={i.id} className="material-row">
              <button
                className="material-open"
                onClick={() =>
                  run(async () =>
                    start(
                      i.tool,
                      i.course,
                      await api("/api/materials/" + i.id),
                    ),
                  )
                }
              >
                <strong>{i.title}</strong>
                <span className="text-muted">{label(courses.find((x) => x.id === i.course))}</span>
              </button>
              <div className="material-meta">
                <span>Status · {i.status}{i.stale && " · Recheck"}</span>
                <span>Updated · {new Date(i.updated).toLocaleString()}</span>
                {i.legacy_course && <span>Previously · {i.legacy_course}</span>}
              </div>
              {!home && (
                <>
                  {["trash", "archived"].includes(i.status) ? (
                    <Button onClick={() => move(i, "draft")}>Recover</Button>
                  ) : (
                    <>
                      <Button className="quiet-action" onClick={() => move(i, "archived")}>
                        Archive
                      </Button>
                      <Button className="quiet-action" onClick={() => move(i, "trash")}>Trash</Button>
                    </>
                  )}
                </>
              )}
            </article>
          ))}
          {!home && more && (
            <Button onClick={() => run(() => load(items.length))}>
              Load more
            </Button>
          )}
        </>
      )}
      {home && (
        <section className="mt-8 border-t border-line pt-4">
          <h2>Start new work</h2>
          <div className="grid justify-items-start gap-1">
            {Object.entries(actions).map(([k, name]) => (
              <Button key={k} className="quiet-action" onClick={() => start(k)}>{name}</Button>
            ))}
          </div>
          <Button onClick={() => start("assignment", null, null, true)}>Try a worked example</Button>
        </section>
      )}
      {page === "account" && (
        <article className="reading-sheet">
          <h1>Account settings</h1>
          <section className="grid gap-4 justify-items-stretch">
            <h2>Teaching profile</h2>
            <Group
              data={me.profile}
              set={(profile) => account({ ...me, profile })}
              fields={{
                name: ["Display name"],
                preferences: ["Teaching preferences", 4],
              }}
            />
            <Button
              primary
              onClick={() =>
                run(async () => {
                  await post("me", me.profile, "PATCH");
                  warn("Preferences saved.");
                })
              }
            >
              Save preferences
            </Button>
          </section>
          {me.policy.personal && (
            <details>
              <summary>Personal key for this tab</summary>
              <Field
                name="Provider"
                choices={["gemini", "groq"]}
                value={personal.provider}
                set={(provider) => key({ provider })}
              />
              <Field
                type="password"
                name="Key"
                value={personal.key}
                set={(v) => key({ ...personal, key: v })}
              />
            </details>
          )}
          <details>
            <summary>Help and privacy</summary>Start on Home. Paste a brief,
            choose a goal, then review the editable draft. Use Preview to check
            what students will see. Your documents are private.{" "}
            {me.policy.support}
            <div className="actions">
              <Button
                onClick={() =>
                  run(async () => {
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(
                      new Blob([JSON.stringify(await api("/api/me/export"))]),
                    );
                    a.download = "chalkwise.json";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
                  })
                }
              >
                Export my data
              </Button>
            </div>
            <div className="consequence-panel">
              <h3>Account deletion</h3>
              <p>Your institution’s retention rules apply to deletion requests.</p>
              <Button
                onClick={() =>
                  confirm(
                    "Request deletion under institutional retention rules?",
                  ) &&
                  run(async () => {
                    await post("me", { delete: true }, "PATCH");
                    warn("Deletion requested.");
                  })
                }
              >
                Request deletion
              </Button>
            </div>
          </details>
        </article>
      )}
      {tabs.map((t) => (
        <div hidden={page !== t.id} key={t.id}>
          <Editor
            {...{ t, me, courses, start, nav, personal }}
            active={page === t.id}
            close={() => {
              open((old) => old.filter((x) => x !== t));
              nav("home");
            }}
          />
        </div>
      ))}
    </div>
  );
  function move(i, status) {
    run(async () => {
      if (tabs.some((t) => t.id === i.id))
        throw Error("Close the open editor before moving this material.");
      await post("materials/" + i.id, { rev: i.rev, status }, "PATCH");
      await load();
    });
  }
}
