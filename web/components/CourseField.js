"use client";

import { useId } from "react";
import { courseNames, useMaterials } from "@/lib/useMaterials";

// A text box that also suggests the professor's existing courses (and the
// BUS 101 sample course). Typing a new name creates a new course.
export default function CourseField({ id, label, value, onChange, placeholder, required, help }) {
  const listId = useId();
  const helpId = useId();
  const { materials } = useMaterials();
  const courses = courseNames(materials);

  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
        {required ? <span className="sr-only"> (required)</span> : null}
      </label>
      <p id={helpId} className="field-help">
        {help || "Choose one of your courses or type a new one."}
      </p>
      <input
        id={id}
        className="input"
        list={listId}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        aria-required={required ? "true" : undefined}
        aria-describedby={helpId}
        autoComplete="off"
        maxLength={160}
      />
      <datalist id={listId}>
        {courses.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </div>
  );
}
