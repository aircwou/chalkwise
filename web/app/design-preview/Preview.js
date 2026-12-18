"use client";

import { useState } from "react";
import { Button, Field, Group } from "@/components/Fields";
import Icon, { iconNames } from "@/components/Icons";

const states = ["Default", "Hover", "Focus", "Pressed", "Disabled"];
const kinds = [
  ["Blocking error", "text-bad"],
  ["Faculty review", "text-ochre"],
  ["Suggestion", "text-forest"],
  ["Not checked", "text-muted"],
];

export default function DesignPreview() {
  const [course, edit] = useState({ title: "Historical Methods", term: "Autumn" });
  const [values, change] = useState({});
  const [source, showSource] = useState(false);
  const [decision, decide] = useState("");
  const field = (name) => ({
    name,
    value: values[name] ?? "",
    set: (value) => change((old) => ({ ...old, [name]: value })),
  });

  return (
    <main id="main" className="reading-preview mx-auto max-w-5xl px-4 py-8 sm:px-8">
      <h1 className="text-title font-semibold">Faculty Reading Room</h1>
      <section>
        <h2>Review finding</h2>
        <article className="finding-example">
          <strong className="text-ochre">Faculty review</strong>
          <div className="grid gap-2">
            <h3 className="font-serif text-section">Clarify the evidence requirement</h3>
            <blockquote className="border-l-2 border-line pl-4">“Compare the two accounts and support your interpretation.”</blockquote>
            <div><Button aria-expanded={source} onClick={() => showSource(!source)}>Show source</Button></div>
            {source && <p>Assignment brief · paragraph 2</p>}
            <p><strong>Suggested fix</strong><br />Ask students to cite one passage from each account. The rubric awards points for using both sources.</p>
            <div className="flex flex-wrap gap-2">
              <Button primary onClick={() => decide("Suggestion accepted.")}>Accept</Button>
              <Button onClick={() => decide("Suggestion dismissed.")}>Dismiss</Button>
            </div>
            {decision && <p role="status">{decision}</p>}
          </div>
        </article>
        <div className="mt-4 flex flex-wrap gap-4">{kinds.map(([name, tone]) => <strong key={name} className={tone}>{name}</strong>)}</div>
      </section>
      <section>
        <h2>Buttons</h2>
        <div className="flex flex-wrap gap-4">
          {states.map((state) => (
            <div key={state} className="grid gap-2" data-sample={state}>
              <span>{state}</span>
              <Button primary disabled={state === "Disabled"}>Primary</Button>
              <Button disabled={state === "Disabled"}>Secondary</Button>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2>Fields</h2>
        <div className="preview-fields">
          {["Default", "Hover", "Focus", "Filled", "Disabled", "Invalid"].map((state) => (
            <div key={state} className="grid gap-2" data-sample={state}>
              <h3 className="font-semibold">{state}</h3>
              {["Title", "Term", "Notes"].map((kind) => {
                const props = field(kind + " · " + state);
                const initial = { Title: "Historical Methods", Term: "Autumn", Notes: "Compare two accounts." };
                return <Field key={kind} {...props}
                  value={values[props.name] ?? (state === "Filled" ? initial[kind] : "")}
                  area={kind === "Notes" ? 2 : undefined}
                  choices={kind === "Term" ? ["", "Autumn", "Spring"] : undefined}
                  disabled={state === "Disabled"} aria-invalid={state === "Invalid" || undefined}
                  aria-describedby={state === "Invalid" ? "preview-error" : undefined} />;
              })}
              {state === "Invalid" && <p id="preview-error" className="text-bad">Complete each field before saving.</p>}
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2>Grouped fields</h2>
        <Group data={course} set={edit} fields={{ title: ["Course title"], term: ["Teaching term", 0, ["Autumn", "Spring"]] }} />
      </section>
      <section>
        <h2>Icons</h2>
        <div className="flex flex-wrap gap-4">{iconNames.map((name) => (
          <span key={name} className="flex items-center gap-2"><Icon name={name} />{name}</span>
        ))}</div>
      </section>
    </main>
  );
}
