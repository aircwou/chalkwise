import { useState } from "react";
import FileUpload from "./FileUpload";
import { api } from "@/lib/api";
export const post = (path, json, method = "POST") =>
  api("/api/" + path, { method, json });
export const rules = [
  "Prohibited",
  "Limited",
  "Disclosed assistance",
  "Required",
];
export const label = (c) =>
  c
    ? [c.data.name, c.data.term, c.data.section].filter(Boolean).join(" · ")
    : "No course";
export function Field({
  name,
  value,
  set,
  choices,
  area,
  upload,
  type = "text",
  ...props
}) {
  const change = (e) => set(e.target.value);
  return (
    <div className="reading-field">
      <label className="field-label">
        {name}
        {choices ? (
          <select className="input" value={value ?? ""} onChange={change} {...props}>
            {choices.map((x) => (
              <option key={x} value={x}>
                {x || "Choose…"}
              </option>
            ))}
          </select>
        ) : area ? (
          <textarea
            className="input"
            rows={area}
            value={value ?? ""}
            onChange={change}
            {...props}
          />
        ) : (
          <input
            className="input"
            type={type}
            value={value ?? ""}
            onChange={change}
            {...props}
          />
        )}
      </label>
      {upload && (
        <>
          <small>
            PDF, DOCX or TXT · 4 MB · 80 pages · 25,000 characters. Check the
            extracted text.
          </small>
          <FileUpload
            label="Upload document"
            onText={(text) => {
              if (!value || confirm("Replace the current text?")) set(text);
            }}
          />
        </>
      )}
    </div>
  );
}
export function Group({ data, set, fields }) {
  return (
    <div className="reading-group">
      {Object.entries(fields).map(([k, v]) => (
        <Field
          key={k}
          name={v[0]}
          area={v[1]}
          choices={v[2]}
          value={data[k]}
          set={(x) => set({ ...data, [k]: x })}
        />
      ))}
    </div>
  );
}
export function Button({ primary, children, ...p }) {
  return (
    <button
      className={"btn reading-button " + (primary ? "btn-primary" : "btn-secondary")}
      {...p}
    >
      {children}
    </button>
  );
}
export function Courses({ courses, refresh, start, run }) {
  const [saving, lock] = useState(false);
  const [c, edit] = useState(null),
    [text, read] = useState(""),
    [templates, choose] = useState([]);
  const data = c?.data,
    set = (data) => edit({ ...c, data });
  async function duplicate(x) {
    let all = [],
      page;
    do {
      page = await api("/api/materials?offset=" + all.length);
      all.push(...page.materials);
    } while (page.more);
    choose(
      all
        .filter((i) => i.course === x.id)
        .map((i) => ({ ...i, selected: false })),
    );
    edit({ data: { ...x.data, term: "" }, copy: true });
  }
  async function save() {
    await post("courses", {
      ...c,
      templates: templates
        .filter((t) => t.selected)
        .map((t) => ({ id: t.id, rev: t.rev })),
    });
    edit(null);
    choose([]);
    read("");
    await refresh();
  }
  return (
    <>
      <h1>Courses</h1>
      {!c ? (
        <>
          <Button onClick={() => edit({ data: {} })}>
            New course
          </Button>
          {!courses.length && <p className="my-6">Create a course to keep its outcomes and assessments together.</p>}
          {courses.map((x) => (
            <article key={x.id} className="course-sheet">
              <h2>
                {label(x)} {x.archived ? " · Archived" : ""}
              </h2>
              <p>{x.dependencies} linked materials</p>
              <div className="actions">
                {!x.archived && (
                  <Button primary onClick={() => start("assignment", x.id)}>
                    Design an assignment
                  </Button>
                )}
                </div>
              <details>
                <summary>Manage course</summary>
                <div className="actions">
                <Button onClick={() => edit(x)}>Edit</Button>
                <Button onClick={() => run(() => duplicate(x))}>
                  New semester
                </Button>
                <Button
                  onClick={() =>
                    run(async () => {
                      await post("courses", { ...x, archived: !x.archived });
                      await refresh();
                    })
                  }
                >
                  {x.archived ? "Unarchive" : "Archive"}
                </Button>
                <Button
                  onClick={() =>
                    confirm(
                      "Delete course and detach " +
                        x.dependencies +
                        " materials? Previous versions will remain.",
                    ) &&
                    run(async () => {
                      await api("/api/courses/" + x.id + "?rev=" + x.rev, {
                        method: "DELETE",
                      });
                      await refresh();
                    })
                  }
                >
                  Detach and delete
                </Button>
                </div>
              </details>
            </article>
          ))}
        </>
      ) : (
        <article className="reading-sheet">
          <h2>{c.id ? "Edit course" : "New course"}</h2>
          <Group
            data={data}
            set={set}
            fields={{ name: ["Course name"], term: ["Term"] }}
          />
          <details>
            <summary>Bring in a syllabus</summary>
            <Field
              name="Syllabus preview"
              area={8}
              upload
              value={text}
              set={read}
            />
            {text &&
              Object.entries({
                outcomes: /outcome|students will|objectives/i,
                scale: /grading|marks|points|%/i,
                preferences: /must|deadline|constraint|submission/i,
              }).map(([k, re]) => {
                const quote = text
                  .split("\n")
                  .filter((l) => re.test(l))
                  .join("\n");
                return (
                  <div key={k}>
                    <strong>{k}</strong>
                    <p>{quote || "No match. Enter manually."}</p>
                    {quote && (
                      <Button
                        onClick={() =>
                          set({
                            ...data,
                            [k]: [data[k], quote].filter(Boolean).join("\n"),
                          })
                        }
                      >
                        {data[k]
                          ? "Keep current and append"
                          : "Confirm excerpt"}
                      </Button>
                    )}
                  </div>
                );
              })}
          </details>
          <details open={!!c.id || c.copy}>
            <summary>Course defaults and details</summary>
            <Group
              data={data}
              set={set}
              fields={{
                code: ["Code"],
                section: ["Section"],
                level: ["Academic level"],
                size: ["Class size"],
                modality: ["Modality"],
                outcomes: ["Outcomes", 4],
                scale: ["Grading scale"],
                target: ["Marks"],
                rule: ["AI policy", 0, ["", ...rules]],
                wording: ["Syllabus wording", 3],
                preferences: ["Teaching preferences", 3],
              }}
            />
          </details>
          {templates.map((t) => (
            <label key={t.id}>
              <input
                type="checkbox"
                checked={t.selected}
                onChange={() =>
                  choose(
                    templates.map((i) =>
                      i === t ? { ...i, selected: !i.selected } : i,
                    ),
                  )
                }
              />{" "}
              Copy {t.title} without feedback
            </label>
          ))}
          <div className="actions">
            <Button
              primary
              disabled={saving}
              onClick={() => {
                lock(true);
                run(save).finally(() => lock(false));
              }}
            >
              Save course
            </Button>
            <Button
              onClick={() => {
                edit(null);
                choose([]);
                read("");
              }}
            >
              Cancel
            </Button>
          </div>
        </article>
      )}
    </>
  );
}
