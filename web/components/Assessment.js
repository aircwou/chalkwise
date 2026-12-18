import { useState } from "react";
import { Button, Field, Group } from "./Fields";
import { materialToHtml, materialToPlain } from "@/lib/markdown";
import { copyRich } from "@/lib/clipboard";
import { downloadWord } from "@/lib/api";
export const levels = ["Excellent", "Good", "Needs work"];
const fields = ["name", "excellent", "good", "needs_work", "points", "outcome"];
export const blank = () => ({ mode: "points", target: "100", criteria: [{}] });
import { total, ranges } from "@/lib/scoring.mjs";
export function Rubric({ r, set, outcomes }) {
  const names = r.levels || levels;
  const change = (i, k, v) =>
    set({
      ...r,
      criteria: r.criteria.map((x, j) => (i === j ? { ...x, [k]: v } : x)),
    });
  const move = (i, j) => {
    const a = [...r.criteria];
    a.splice(j, 0, a.splice(i, 1)[0]);
    set({ ...r, criteria: a });
  };
  return (
    <div id="rubric" className="rubric-editor">
      <h2>Rubric</h2>
      <p role="status" className="allocation">
        {total(r)} {ranges(r)}
      </p>
      <h3 className="font-semibold">Scoring rules</h3>
      <Group
        data={r}
        set={(v) =>
          set({ ...v, target: v.mode === "percent" ? "100" : v.target })
        }
        fields={{
          mode: ["Scale", 0, ["points", "percent", "letters", "passfail"]],
          ...(!["passfail", "percent"].includes(r.mode)
            ? { target: ["Target marks"] }
            : {}),
          passing: ["Passing rule"],
        }}
      />
      {r.mode !== "passfail" && (
        <Field
          name="Bands · one per line, e.g. F,0,50 then P,50,100. Upper bound excluded except final band."
          area={3}
          value={r.bands}
          set={(bands) => set({ ...r, bands })}
        />
      )}
      <details>
        <summary>Rename levels</summary>
        {names.map((n, i) => (
          <Field
            key={i}
            name={"Level " + (i + 1)}
            value={n}
            set={(v) =>
              set({ ...r, levels: names.map((x, j) => (j === i ? v : x)) })
            }
          />
        ))}
      </details>
      <h3 className="mt-6 text-section">Assessment criteria</h3>
      {!r.criteria.length && <p>Add the first criterion to begin allocating marks.</p>}
      {r.criteria.map((row, i) => (
        <fieldset key={i}>
          <legend>Criterion {i + 1}</legend>
          <div className="criterion-fields">
            {fields.map((k, j) =>
              k === "outcome" && outcomes ? (
                <Field
                  key={k}
                  name="Linked outcome"
                  choices={[
                    ...new Set([
                      "",
                      ...outcomes.split("\n").filter(Boolean),
                      row.outcome || "",
                    ]),
                  ]}
                  value={row.outcome}
                  set={(v) => change(i, k, v)}
                />
              ) : k === "points" && r.mode === "passfail" ? null : (
                <Field
                  key={k}
                  name={
                    [
                      "Criterion",
                      ...names,
                      r.mode === "percent" ? "Weight (%)" : "Points",
                      "Linked outcome",
                    ][j]
                  }
                  area={j >= 1 && j <= 3 ? 4 : 0}
                  value={row[k]}
                  set={(v) => change(i, k, v)}
                />
              ),
            )}
          </div>
          <div className="actions">
            <Button disabled={!i} onClick={() => move(i, i - 1)}>
              Move up
            </Button>
            <Button
              disabled={i === r.criteria.length - 1}
              onClick={() => move(i, i + 1)}
            >
              Move down
            </Button>
            <Button
              onClick={() =>
                set({ ...r, criteria: r.criteria.filter((_, j) => i !== j) })
              }
            >
              Remove row
            </Button>
          </div>
        </fieldset>
      ))}
      <Button onClick={() => set({ ...r, criteria: [...r.criteria, {}] })}>
        Add criterion
      </Button>
    </div>
  );
}
export function Preview({ data, approved, back, run }) {
  const [staff, audience] = useState(false),
    [include, select] = useState(true),
    [msg, say] = useState("");
  const sections = data.sections
    .filter(
      (s) =>
        !["draft_feedback", "student_draft"].includes(s.id) &&
        (staff || ["brief", "rules", "checklist", "rubric"].includes(s.id)) &&
        (include || s.kind !== "rubric"),
    )
    .map((s) => {
      if (s.kind !== "rubric") return s;
      const r = s.rubric;
      return {
        ...s,
        rubric: {
          ...r,
          points_label:
            r.mode === "percent"
              ? "Weight (%)"
              : r.mode === "passfail"
                ? "Rule"
                : r.points_label || "Points",
          total:
            r.mode === "passfail"
              ? r.passing
              : [r.target ? total(r) : r.total, r.passing, r.bands]
                  .filter(Boolean)
                  .join(" · "),
          criteria: r.criteria.map((x) => ({
            ...x,
            name: [x.name, x.outcome].filter(Boolean).join(" — "),
            points: r.mode === "passfail" ? "—" : x.points,
          })),
        },
      };
    });
  const m = {
    sections,
    title:
      (approved ? "" : "DRAFT · ") +
      (staff ? "Instructor · " : "") +
      data.title,
    audience: staff ? "instructor" : "student",
  };
  const html = materialToHtml(m);
  return (
    <article className="audience-preview">
      <div className="no-print preview-options">
        <h1>{staff ? "Instructor" : "Student"} preview</h1>
        <label>
          <input
            type="checkbox"
            checked={staff}
            onChange={(e) => audience(e.target.checked)}
          />{" "}
          Instructor copy including private notes
        </label>
        <label>
          <input
            type="checkbox"
            checked={include}
            onChange={(e) => select(e.target.checked)}
          />{" "}
          Include rubric
        </label>
        <div className="actions">
          <Button onClick={back}>Back</Button>
          <Button
            disabled={!sections.length}
            onClick={() =>
              run(async () =>
                say(
                  (await copyRich(html, materialToPlain(m)))
                    ? "Copied"
                    : "Select and copy manually.",
                ),
              )
            }
          >
            Copy
          </Button>
          <Button
            disabled={!sections.length}
            onClick={() => run(() => downloadWord(m))}
          >
            Word
          </Button>
          <Button disabled={!sections.length} onClick={() => window.print()}>
            Print / Save PDF
          </Button>
        </div>
        <p role="status">{msg}</p>
      </div>
      {sections.length ? (
        <div
          tabIndex={0}
          role="region"
          aria-label="Export document"
          className="cw-doc overflow-auto preview-document"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <p>{staff ? "This instructor copy has no sections to export." : "No student sections. Switch to instructor copy."}</p>
      )}
    </article>
  );
}
