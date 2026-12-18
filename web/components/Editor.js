import { useState, useRef, useEffect } from "react";
import { importRows } from "@/lib/scoring.mjs";
import { DRAFT_PRIVACY_NOTICE, hasStudentDraft } from "@/lib/privacy";
import { api } from "@/lib/api";
import { Button, Field, Group, rules, label, post } from "./Fields";
import { Rubric, Preview, blank } from "./Assessment";
const text = (id, title, content = "") => ({
  id,
  title,
  kind: "text",
  content,
});
const example =
  "Compare two local businesses. Recommend a pricing strategy in 500 words. Support your decision with evidence.";
const goals = {
  "Verify understanding": "verify",
  "Allow AI with evidence of reasoning": "process",
  "Apply learning in practice": "real_world",
};
export default function Editor({
  t,
  me,
  courses,
  start,
  nav,
  close,
  personal,
  active,
}) {
  const root = useRef(),
    initial = courses.find((c) => c.id === t.course),
    policy = me.policy;
  const [course, attach] = useState(t.course),
    [data, render] = useState(
      () =>
        t.item?.data || {
          title: t.sample
            ? "Pricing strategy example"
            : {
                review: "Assessment review",
                assignment: "New assignment",
                rubric: "New rubric",
              }[t.tool],
          tool: t.tool,
          snapshot: initial,
          options: {
            target: "100",
            preferences: me.profile.preferences,
            ...initial?.data,
            rule: policy.mandatory || initial?.data.rule || "Limited",
          },
          sections: [
            text(
              "brief",
              t.tool === "rubric" ? "Source or learning goal" : "Student brief",
              t.sample ? example : "",
            ),
          ],
        },
    );
  const [stage, view] = useState(t.item ? "edit" : "start"),
    [record, recorded] = useState(t.item),
    [saveState, status] = useState(t.item ? "Saved" : ""),
    [message, say] = useState(""),
    [busy, wait] = useState(false),
    [elapsed, tick] = useState(0),
    [proposal, propose] = useState(),
    [history, versions] = useState([]),
    [review, report] = useState(t.item?.review),
    [ack, accept] = useState(false),
    [request, ask] = useState(""),
    [draft, privateText] = useState(""),
    [consent, agree] = useState(false),
    [feedback, comment] = useState(""),
    [safe, checked] = useState(false),
    [from, source] = useState("Use existing brief"),
    [goal, choose] = useState(Object.keys(goals)[0]),
    [historical, inspect] = useState(null),
    [pane, switchPane] = useState("brief");
  const current = useRef(data),
    saved = useRef(t.item),
    dirty = useRef(false),
    pending = useRef(),
    job = useRef(),
    courseRef = useRef(course);
  const sections = data.sections,
    brief = sections.find((s) => s.id === "brief")?.content || "",
    rubric = sections.find((s) => s.kind === "rubric"),
    options = data.options || {},
    path = "materials/" + t.id;
  const selected = courses.find((c) => c.id === course);
  // The opening action already fetched the whole item. Revalidate only after returning.
  const wasOpen = useRef(active);
  useEffect(() => {
    const returning = !wasOpen.current && active;
    wasOpen.current = active;
    if (!returning || !saved.current || dirty.current) return;
    const before = saved.current;
    const id = before.id;
    let alive = true;
    api("/api/materials/" + id)
      .then((r) => {
        if (!alive || dirty.current || r.id !== id || before !== saved.current)
          return;
        if (r.rev !== saved.current.rev) {
          status("Conflict");
          report((v) => v && { ...v, stale: true });
        } else {
          saved.current = r;
          recorded(r);
          report(r.review);
        }
      })
      .catch((e) => {
        if (alive) say(e.message);
      });
    return () => {
      alive = false;
    };
  }, [active]);
  function change(d) {
    current.current = d;
    dirty.current = true;
    render(d);
    status("Unsaved");
    accept(false);
    report((v) => v && { ...v, stale: true });
  }
  function replace(s) {
    change({
      ...data,
      sections: sections.some((x) => x.id === s.id)
        ? sections.map((x) => (x.id === s.id ? s : x))
        : [...sections, s],
    });
  }
  function modify(next) {
    if (next.mode === "percent") next.target = "100";
    const scaleChanged =
      next.target !== options.target || next.mode !== options.mode;
    change({
      ...data,
      options: next,
      sections: scaleChanged
        ? sections.map((s) =>
            s.kind === "rubric"
              ? {
                  ...s,
                  rubric: {
                    ...s.rubric,
                    target: next.target,
                    mode: next.mode || "points",
                  },
                }
              : s,
          )
        : sections,
    });
  }
  async function save() {
    while (pending.current) await pending.current;
    if (!dirty.current) return saved.current;
    const d = current.current,
      r = saved.current;
    status("Saving");
    pending.current = (async () => {
      try {
        const result = await post(
          r ? path : "materials",
          { data: d, id: t.id, course: courseRef.current, rev: r?.rev },
          r ? "PATCH" : "POST",
        );
        saved.current = result;
        recorded(result);
        dirty.current = current.current !== d;
        status(dirty.current ? "Unsaved" : "Saved");
        return result;
      } catch (e) {
        status(e.status === 409 ? "Conflict" : "Unsaved · Retry");
        throw e;
      } finally {
        pending.current = null;
      }
    })();
    return pending.current;
  }
  async function run(fn) {
    say("");
    try {
      await fn();
    } catch (e) {
      if (e.message !== "cancelled") say(e.message);
    }
  }
  useEffect(() => {
    if (
      !dirty.current ||
      saveState === "Conflict" ||
      saveState.includes("Retry")
    )
      return;
    const id = setTimeout(() => run(save), 2000);
    return () => clearTimeout(id);
  }, [data, saveState]);
  useEffect(() => {
    function signout(e) {
      if (dirty.current || job.current || draft || feedback) e.preventDefault();
    }
    window.addEventListener("cw-leave", signout);
    function leave(e) {
      if (dirty.current || job.current || draft || feedback) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("beforeunload", leave);
      window.removeEventListener("cw-leave", signout);
    };
  }, [draft, feedback]);
  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [busy]);
  function cancel() {
    const id = job.current;
    job.current = null;
    wait(false);
    if (id) post("cancel/" + id, {}).catch(() => {});
    say("Cancelled. Your inputs are still here.");
  }
  async function generate(tool, inputs) {
    if (job.current) throw Error("Wait for the current request or cancel.");
    const id = crypto.randomUUID();
    job.current = id;
    wait(true);
    tick(0);
    try {
      const result = await api("/api/generate", {
        method: "POST",
        timeoutMs: 115000,
        personal: tool === "feedback" ? null : personal,
        json: {
          tool,
          inputs,
          version: policy.version,
          request_id: id,
          draft_privacy_acknowledged: tool === "feedback" && consent,
        },
      });
      if (job.current !== id) throw Error("cancelled");
      return result;
    } catch (e) {
      if (job.current !== id) throw Error("cancelled");
      throw e;
    } finally {
      if (job.current === id) {
        job.current = null;
        wait(false);
      }
    }
  }
  const input = {
    course: label(selected),
    assignment_text: brief,
    goal: goals[goal],
    options: { ...options, from },
    scale: options.mode === "passfail" ? "passfail" : "100",
    target: options.mode === "percent" ? "100" : options.target,
    mode: options.mode || "points",
  };
  async function create(tool) {
    if (!brief.trim())
      throw Error("Paste instructions or enter a learning goal first.");
    const original = current.current;
    await save();
    if (current.current !== original)
      throw Error("Your input changed. Try again.");
    const res = await generate(tool, input);
    if (original !== current.current)
      throw Error("The source changed. Generate a fresh comparison.");
    const missing =
      options.locks
        ?.split("\n")
        .filter(
          (l) => l.trim() && !res.sections[0].content?.includes(l.trim()),
        ) || [];
    if (tool === "assignment" && missing.length)
      throw Error(
        "The proposed brief changed locked text. Revise locks or retry. " +
          missing.join(", "),
      );
    const ruleText = [
      policy.rule,
      options.rule,
      options.wording,
      "Example: " +
        ({
          Prohibited: "Write independently without AI.",
          Limited: "Use AI only for the listed tasks.",
          "Disclosed assistance":
            "Identify the tool and explain what you changed.",
          Required: "Include a prompt and explain how you checked its output.",
        }[options.rule] || ""),
      options.rule !== "Prohibited"
        ? "Disclosure: I used ___ for ___ and verified ___."
        : "",
    ]
      .filter(Boolean)
      .join("\n");
    const next =
      tool === "assignment"
        ? {
            ...data,
            title: res.title,
            sections: [
              ...res.sections,
              text("rules", "AI instructions", ruleText),
              ...sections.filter(
                (s) =>
                  !["brief", "rules", "checklist", "questions"].includes(s.id),
              ),
              ...(!sections.some((s) => s.id === "notes")
                ? [text("notes", "Instructor notes")]
                : []),
            ],
          }
        : {
            ...data,
            title: t.tool === "rubric" ? res.title : data.title,
            rubric_basis: brief,
            sections: [
              ...sections.filter(
                (s) => !["rubric", "feedback_bank"].includes(s.id),
              ),
              ...res.sections,
            ],
          };
    if (
      (tool === "rubric" && rubric) ||
      (tool === "assignment" && stage === "edit")
    ) {
      propose({ original, next });
      return;
    }
    change(next);
    view("edit");
    switchPane(tool === "rubric" ? "rubric" : "brief");
    await save();
  }
  async function check() {
    const r = await save();
    if (current.current !== data) throw Error("Review the latest edits again.");
    if (!r) throw Error("Add a brief or rubric first.");
    let advisory = [];
    try {
      advisory = (await generate("review", { sections, options })).findings;
    } catch (e) {
      if (e.message === "cancelled") throw e;
      say(
        "AI checks unavailable. You can still use the rule and scoring checks. " +
          e.message,
      );
    }
    if (current.current !== data) throw Error("Source changed. Review again.");
    const v = await post(path + "/review", { rev: r.rev, advisory });
    report(current.current === data ? v : { ...v, stale: true });
    view("edit");
    accept(false);
  }
  async function decide(decisions, approve = false) {
    await post(path + "/decision", {
      decisions,
      approve,
      ack,
      review: review.id,
      rev: review.rev,
    });
    if (current.current !== data) return;
    report({ ...review, decisions });
    if (approve) {
      saved.current = { ...saved.current, status: "approved" };
      recorded(saved.current);
      say("Approved revision " + review.rev);
    }
  }
  function locate(id, quote) {
    switchPane(id === "rubric" ? "rubric" : "brief");
    setTimeout(() => {
      const el = [...root.current.querySelectorAll("[data-part]")].find(
        (e) => e.dataset.part === id,
      );
      if (!el) return;
      if (el.tagName === "DETAILS") el.open = true;
      const fields = [...el.querySelectorAll("textarea,input")];
      const input =
        fields.find((x) => quote && x.value.includes(quote)) || fields[0];
      input?.focus();
      const i = input?.value.indexOf(quote);
      if (i >= 0) input.setSelectionRange(i, i + quote.length);
      el.scrollIntoView({ block: "center" });
    }, 60);
  }
  async function applyProposal() {
    const p = proposal;
    await save();
    if (p.original !== current.current)
      throw Error("Source changed. Compare again.");
    change(p.next);
    propose(null);
  }
  const approved = record?.status === "approved" && !dirty.current;
  useEffect(() => {
    if (active && proposal)
      root.current?.querySelector("[data-comparison]")?.focus();
  }, [proposal]);
  const buttons = (
    <div className="actions no-print">
      <Button onClick={() => nav("home")}>Back to Home</Button>
      <Button
        onClick={() => {
          if (
            (dirty.current || busy || draft || feedback) &&
            !confirm("Discard unsaved changes and close?")
          )
            return;
          if (busy) cancel();
          close();
        }}
      >
        Close editor
      </Button>
      <span role="status">
        {record &&
          "Revision " +
            record.rev +
            " · " +
            (approved ? "Approved" : "Draft") +
            " · "}
        {saveState}
      </span>
      {saveState.startsWith("Unsaved") && (
        <Button onClick={() => run(save)}>Retry save</Button>
      )}
      {saveState === "Conflict" && (
        <Button
          onClick={() =>
            run(async () => {
              const r = await api("/api/" + path);
              if (!confirm("Reload and discard local edits?")) return;
              dirty.current = false;
              saved.current = r;
              recorded(r);
              current.current = r.data;
              render(r.data);
              courseRef.current = r.course;
              attach(r.course);
              status("Saved");
              report(r.review);
            })
          }
        >
          Reload
        </Button>
      )}
      {(record || saveState === "Conflict") && (
        <Button
          onClick={() =>
            run(async () => {
              const r = await post("materials", {
                course,
                data: { ...data, title: data.title + " copy" },
              });
              start(t.tool, course, r);
            })
          }
        >
          Save as copy
        </Button>
      )}
      {busy && (
        <>
          <span role="status">Working · {elapsed}s</span>
          <Button onClick={cancel}>Cancel</Button>
        </>
      )}
    </div>
  );
  const advanced = (
    <details>
      <summary>More options</summary>
      <Group
        data={options}
        set={modify}
        fields={{
          outcomes: ["Learning outcomes", 3],
          target: ["Total marks"],
          mode: ["Scale", 0, ["points", "percent", "letters", "passfail"]],
          locks: [
            "Lock marks, dates, format, outcomes or exact wording · one phrase per line",
            4,
          ],
          size: ["Class size"],
          minutes: ["Available minutes"],
          oral: ["Oral minutes per student"],
          group: ["Individual or group"],
          discipline: ["Discipline and context"],
          alternative: ["Alternative to speaking"],
          rule: ["AI use", 0, rules],
          wording: ["AI instructions or syllabus wording", 3],
          preferences: ["Task instructions", 4],
        }}
      />
      <Button
        onClick={() => {
          const rule = text(
            "rules",
            "AI instructions",
            [
              policy.rule,
              options.rule,
              options.wording,
              options.rule !== "Prohibited"
                ? "Disclosure: I used ___ for ___ and verified ___."
                : "",
            ]
              .filter(Boolean)
              .join("\n"),
          );
          if (!sections.some((s) => s.id === "rules") || stage === "start") {
            replace(rule);
            return;
          }
          propose({
            original: data,
            id: "rules",
            next: {
              ...data,
              sections: sections.map((s) => (s.id === "rules" ? rule : s)),
            },
          });
        }}
      >
        Update student AI instructions
      </Button>
      <p>
        Institutional requirements · {policy.mandatory}{" "}
        {policy.rule || "No additional wording"}
      </p>
    </details>
  );
  return (
    <div ref={root} className="editor-workspace">
      {buttons}
      {message && (
        <p role="alert" className="no-print">
          {message}
        </p>
      )}
      {stage === "preview" ? (
        <Preview
          data={historical?.data || data}
          approved={historical ? !!historical.approved : approved}
          run={run}
          back={() => {
            inspect(null);
            view("edit");
          }}
        />
      ) : (
        <div className="no-print">
          {selected && selected.rev !== data.snapshot?.rev && (
            <p role="alert">
              Course details changed. Review outcomes and AI rules before
              approving.
            </p>
          )}
          <details>
            <summary>
              Using {label(selected)}{" "}
              {options.size && " · " + options.size + " students"} ·{" "}
              {options.target} marks · Change
            </summary>
            <select
              className="input"
              aria-label="Switch course workspace"
              value={course || ""}
              onChange={(e) => start(t.tool, e.target.value || null)}
            >
              <option value="">No course</option>
              {courses
                .filter((c) => !c.archived)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {label(c)}
                  </option>
                ))}
            </select>
            <p>
              Switching keeps this workspace open. Attach without changing the
              content below.
            </p>
            <div className="actions">
              {[null, ...courses.filter((x) => !x.archived)].map((c) => (
                <Button
                  key={c?.id || "none"}
                  onClick={() => {
                    courseRef.current = c?.id || null;
                    attach(courseRef.current);
                    change({ ...data, snapshot: c });
                  }}
                >
                  Attach · {label(c)}
                </Button>
              ))}
            </div>
            {selected && selected.rev !== data.snapshot?.rev && (
              <Button
                onClick={() =>
                  change({
                    ...data,
                    snapshot: selected,
                    options: { ...options, outcomes: selected.data.outcomes },
                  })
                }
              >
                Update outcomes only
              </Button>
            )}
          </details>
          {stage === "start" ? (
            <article className="reading-sheet">
              <h1>
                {
                  {
                    assignment: "Design an assignment",
                    rubric: "Create a rubric",
                    review: "Review an assessment",
                  }[t.tool]
                }
              </h1>
              {t.tool === "assignment" && (
                <Field
                  name="Start from"
                  choices={["Use existing brief", "Learning goal"]}
                  value={from}
                  set={source}
                />
              )}
              <Field
                name={
                  from === "Learning goal"
                    ? "Learning goal"
                    : "Assignment brief or learning goal"
                }
                area={7}
                upload
                value={brief}
                set={(v) => replace(text("brief", "Student brief", v))}
              />
              {t.tool === "assignment" && (
                <Field
                  name="What should students demonstrate?"
                  choices={Object.keys(goals)}
                  value={goal}
                  set={choose}
                />
              )}
              {t.tool === "review" && (
                <details>
                  <summary>Attach a rubric</summary>
                  <p>
                    Paste rows separated by tabs or vertical bars. Use a
                    criterion and points, with optional descriptions for three
                    levels between them.
                  </p>
                  <Field
                    name="External rubric"
                    area={5}
                    upload
                    value={sections.find((s) => s.id === "external")?.content}
                    set={(v) => {
                      const rows = importRows(v);
                      change({
                        ...data,
                        sections: [
                          ...sections.filter(
                            (s) => !["external", "rubric"].includes(s.id),
                          ),
                          text("external", "Imported rubric", v),
                          ...(rows
                            ? [
                                {
                                  id: "rubric",
                                  kind: "rubric",
                                  title: "Imported scoring rows",
                                  rubric: {
                                    ...blank(),
                                    target: options.target,
                                    ...rows,
                                  },
                                },
                              ]
                            : []),
                        ],
                      });
                    }}
                  />
                  {rubric && (
                    <p role="status">
                      {rubric.rubric.criteria.length} scoring rows recognized.
                      Confirm descriptions and passing rule after review.
                    </p>
                  )}
                </details>
              )}
              {advanced}
              <div className="actions">
                <Button
                  primary
                  disabled={busy}
                  onClick={() =>
                    run(() => (t.tool === "review" ? check() : create(t.tool)))
                  }
                >
                  {t.tool === "assignment"
                    ? from === "Learning goal"
                      ? "Design assignment"
                      : "Redesign assignment"
                    : t.tool === "rubric"
                      ? "Create rubric"
                      : "Review assessment"}
                </Button>
                <Button
                  onClick={() => {
                    if (t.tool === "rubric")
                      replace({
                        id: "rubric",
                        kind: "rubric",
                        title: "Rubric",
                        rubric: blank(),
                      });
                    view("edit");
                  }}
                >
                  Edit manually
                </Button>
                <Button onClick={() => nav("home")}>Cancel</Button>
              </div>
            </article>
          ) : (
            <>
              <h1>{data.title || "Untitled assessment"}</h1>
              <Field
                name="Title"
                value={data.title}
                set={(title) => change({ ...data, title })}
              />
              {advanced}
              {brief && (
                <details>
                  <summary>Redesign this saved brief</summary>
                  <Field
                    name="Design goal"
                    choices={Object.keys(goals)}
                    value={goal}
                    set={choose}
                  />
                  <Button
                    disabled={busy}
                    onClick={() => run(() => create("assignment"))}
                  >
                    Compare redesign
                  </Button>
                  <Button
                    onClick={() =>
                      run(async () => {
                        const r = await save();
                        if (current.current !== data)
                          throw Error("Save the latest changes first.");
                        const copy = await post("materials", {
                          course,
                          data: {
                            title: data.title.slice(0, 180) + " · rubric",
                            tool: "rubric",
                            options,
                            snapshot: data.snapshot,
                            source: r.id,
                            source_rev: r.rev,
                            sections: sections.filter((s) =>
                              ["brief", "rules", "checklist"].includes(s.id),
                            ),
                          },
                        });
                        start("rubric", course, copy);
                      })
                    }
                  >
                    Start separate linked rubric
                  </Button>
                </details>
              )}
              <div className="actions">
                {brief && (
                  <Button
                    disabled={busy}
                    onClick={() => run(() => create("rubric"))}
                  >
                    {rubric ? "Recreate rubric" : "Create rubric"}
                  </Button>
                )}
                {!rubric && (
                  <Button
                    onClick={() =>
                      replace({
                        id: "rubric",
                        kind: "rubric",
                        title: "Rubric",
                        rubric: blank(),
                      })
                    }
                  >
                    Add scoring rows
                  </Button>
                )}
                <Button primary disabled={busy} onClick={() => run(check)}>
                  Review
                </Button>
                <Button onClick={() => view("preview")}>Preview</Button>
                {record && (
                  <Button
                    onClick={() =>
                      run(async () =>
                        versions(await api("/api/" + path + "/history")),
                      )
                    }
                  >
                    History
                  </Button>
                )}
              </div>
              {history.length > 0 && (
                <article>
                  <Button onClick={() => versions([])}>Close history</Button>
                  {history.map((h) => (
                    <details key={h.rev}>
                      <summary>
                        Revision {h.rev} {h.approved ? "· Approved" : ""} ·{" "}
                        {new Date(h.at).toLocaleString()}
                      </summary>
                      <Button
                        onClick={() => {
                          inspect(h);
                          view("preview");
                        }}
                      >
                        Preview revision
                      </Button>
                      <Button
                        onClick={() =>
                          run(async () => {
                            await save();
                            change(h.data);
                            await save();
                            versions([]);
                          })
                        }
                      >
                        Restore as draft
                      </Button>
                    </details>
                  ))}
                </article>
              )}
              {review && (
                <article>
                  <h2>Review · revision {review.rev}</h2>
                  {review.stale ? (
                    <p role="alert">Outdated review. Run checks again.</p>
                  ) : (
                    <>
                      {!review.findings.length && <p>No findings for this revision.</p>}
                      {review.findings.map((f, i) => (
                        <div className="finding-example my-4" key={i}>
                          <strong className={({ missing: "text-muted", faculty: "text-ochre", suggestion: "text-forest", error: "text-bad" })[f.kind]}>
                            {
                              {
                                missing: "Not checked",
                                faculty: "Faculty review",
                                suggestion: "Suggestion",
                                error: "Blocking error",
                              }[f.kind]
                            }
                          </strong>
                          <div className="grid justify-items-start gap-2">
                            <h3 className="font-serif text-section">{f.message}</h3>
                            {f.quote && <blockquote>{f.quote}</blockquote>}

                            <Button onClick={() => locate(f.field, f.quote)}>
                              Show source
                            </Button>
                            {f.fix && <p><strong>Suggested fix</strong><br />{f.fix}</p>}
                            {f.fix &&
                              f.quote &&
                              sections.some(
                                (s) =>
                                  s.id === f.field &&
                                  s.content?.includes(f.quote),
                              ) && (
                                <Button
                                  onClick={() =>
                                    replace({
                                      ...sections.find((s) => s.id === f.field),
                                      content: sections
                                        .find((s) => s.id === f.field)
                                        .content.replace(f.quote, () => f.fix),
                                    })
                                  }
                                >
                                  Apply suggested wording
                                </Button>
                              )}
                            <div className="flex flex-wrap items-center gap-2">
                              {!approved &&
                                ["faculty", "suggestion"].includes(f.kind) &&
                                ["Accept", "Dismiss"].map((x) => (
                                  <Button
                                    key={x}
                                    primary={x === "Accept"}
                                    onClick={() =>
                                      run(() =>
                                        decide({ ...review.decisions, [i]: x }),
                                      )
                                    }
                                  >
                                    {x}
                                  </Button>
                                ))}{" "}
                              {review.decisions[i] && <span>Decision · {review.decisions[i]}</span>}
                            </div>
                          </div>
                        </div>
                      ))}
                      {!approved && (
                        <>
                          <label>
                            <input
                              type="checkbox"
                              checked={ack}
                              onChange={(e) => accept(e.target.checked)}
                            />{" "}
                            I acknowledge the unavailable checks.
                          </label>
                          <Button
                            disabled={review.findings.some(
                              (f) =>
                                f.kind === "error" ||
                                (f.kind === "missing" && !ack),
                            )}
                            onClick={() =>
                              run(() => decide(review.decisions, true))
                            }
                          >
                            Approve revision
                          </Button>
                        </>
                      )}
                    </>
                  )}
                </article>
              )}

              {data.rubric_basis != null && brief !== data.rubric_basis && (
                <p role="alert">Brief changed. Recheck the rubric.</p>
              )}
              {proposal && (
                <article>
                  <h2 data-comparison tabIndex={-1}>
                    Compare proposed changes
                  </h2>
                  <div className="tiles">
                    {[data, proposal.next].map((d, i) => (
                      <div key={i}>
                        <strong>{i ? "Proposed" : "Current"}</strong>
                        {d.sections
                          .filter((s) => !proposal.id || s.id === proposal.id)
                          .map((s) => (
                            <p key={s.id}>
                              {s.content ||
                                s.rubric?.criteria
                                  .map((x) =>
                                    [
                                      x.name,
                                      x.points,
                                      x.excellent,
                                      x.good,
                                      x.needs_work,
                                    ].join(" · "),
                                  )
                                  .join("\n")}
                            </p>
                          ))}
                      </div>
                    ))}
                  </div>
                  {proposal.original !== data && (
                    <p>Source changed. Discard and compare again.</p>
                  )}
                  <Button
                    disabled={proposal.original !== data}
                    onClick={() => run(applyProposal)}
                  >
                    Apply
                  </Button>
                  <Button onClick={() => propose(null)}>Discard</Button>
                </article>
              )}
              {rubric && (
                <div className="mobile actions">
                  <Button onClick={() => switchPane("brief")}>Brief</Button>
                  <Button onClick={() => switchPane("rubric")}>Rubric</Button>
                </div>
              )}
              <div className={rubric ? "split " + pane : ""}>
                <article>
                  {sections
                    .filter((s) => s.kind !== "rubric")
                    .map((s) => {
                      const Tag = s.id === "brief" ? "div" : "details";
                      return (
                        <Tag key={s.id} data-part={s.id}>
                          {Tag === "details" && <summary>{s.title}</summary>}
                          <Field
                            name={s.title}
                            area={s.id === "brief" ? 16 : 6}
                            value={s.content}
                            set={(content) => replace({ ...s, content })}
                          />
                          <details>
                            <summary>Improve this section</summary>
                            <Field name="Request" value={request} set={ask} />
                            <Button
                              disabled={!request || busy}
                              onClick={() =>
                                run(async () => {
                                  const result = await generate("rewrite", {
                                    request,
                                    options,
                                    section: s,
                                  });
                                  propose({
                                    id: s.id,
                                    original: data,
                                    next: {
                                      ...data,
                                      sections: sections.map((x) =>
                                        x === s
                                          ? { ...s, content: result.text }
                                          : x,
                                      ),
                                    },
                                  });
                                })
                              }
                            >
                              Compare changes
                            </Button>
                          </details>
                        </Tag>
                      );
                    })}
                </article>
                {rubric && (
                  <article data-part="rubric">
                    <Rubric
                      outcomes={options.outcomes}
                      r={rubric.rubric}
                      set={(r) =>
                        change({
                          ...data,
                          sections: sections.map((s) =>
                            s === rubric ? { ...s, rubric: r } : s,
                          ),
                          options: {
                            ...options,
                            mode: r.mode,
                            target: r.target,
                          },
                        })
                      }
                    />
                  </article>
                )}
              </div>
              {rubric && (
                <details>
                  <summary>Private formative feedback</summary>
                  {!policy.drafts ? (
                    <p>
                      Student drafts are disabled pending institutional
                      approval.
                    </p>
                  ) : (
                    <>
                      <p>
                        {DRAFT_PRIVACY_NOTICE} Your institution processes the
                        file. Text goes to {policy.draftProviders.join(" and ")}{" "}
                        including fallback. Permitted data: {policy.types}.
                        Retention: {policy.retention}. Deletion:{" "}
                        {policy.deletion}. Backup expiry: {policy.backup}.{" "}
                        {policy.support}
                      </p>
                      <Field
                        name="Student draft"
                        area={5}
                        upload
                        value={draft}
                        set={(v) => {
                          if (busy) cancel();
                          privateText(v);
                          agree(false);
                          comment("");
                          checked(false);
                        }}
                      />
                      <label>
                        <input
                          type="checkbox"
                          checked={consent}
                          onChange={(e) => agree(e.target.checked)}
                        />{" "}
                        I acknowledge the disclosure for this draft.
                      </label>
                      <Button
                        disabled={
                          !consent ||
                          !hasStudentDraft({ student_draft: draft }) ||
                          busy
                        }
                        onClick={() =>
                          run(async () => {
                            checked(false);
                            comment(
                              (
                                await generate("feedback", {
                                  student_draft: draft,
                                  brief,
                                  rubric,
                                })
                              ).text,
                            );
                          })
                        }
                      >
                        Suggest feedback
                      </Button>
                      {feedback && (
                        <>
                          <Field
                            name="Review feedback and remove sensitive quotations"
                            area={6}
                            value={feedback}
                            set={(v) => {
                              comment(v);
                              checked(false);
                            }}
                          />
                          <label>
                            <input
                              type="checkbox"
                              checked={safe}
                              onChange={(e) => checked(e.target.checked)}
                            />{" "}
                            I reviewed possible quotations.
                          </label>
                          <Button
                            disabled={!safe}
                            onClick={() =>
                              run(() => navigator.clipboard.writeText(feedback))
                            }
                          >
                            Copy individual feedback
                          </Button>
                          <Button
                            disabled={!safe}
                            onClick={() => {
                              const link = document.createElement("a");
                              link.href = URL.createObjectURL(
                                new Blob([feedback], { type: "text/plain" }),
                              );
                              link.download = "Reviewed feedback.txt";
                              link.click();
                              setTimeout(
                                () => URL.revokeObjectURL(link.href),
                                5000,
                              );
                            }}
                          >
                            Download reviewed feedback
                          </Button>
                        </>
                      )}
                    </>
                  )}
                </details>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
