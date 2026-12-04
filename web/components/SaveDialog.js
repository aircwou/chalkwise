"use client";

import { useEffect, useState } from "react";
import Dialog from "./Dialog";
import CourseField from "./CourseField";
import Notice from "./Notice";

export default function SaveDialog({ open, initialTitle, initialCourse, onCancel, onSave }) {
  const [title, setTitle] = useState(initialTitle || "");
  const [course, setCourse] = useState(initialCourse || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setTitle(initialTitle || "");
      setCourse(initialCourse || "");
      setError("");
    }
  }, [open, initialTitle, initialCourse]);

  async function submit(event) {
    event.preventDefault();
    if (!title.trim()) return setError("Please give it a name.");
    if (!course.trim()) return setError("Please choose or type a course name.");
    setBusy(true);
    setError("");
    try {
      await onSave({ title: title.trim(), course_name: course.trim() });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} title="Save to My Saved Materials" onClose={onCancel}>
      <form onSubmit={submit} className="space-y-5" noValidate>
        <div>
          <label htmlFor="save-title" className="field-label">
            Name
          </label>
          <input id="save-title" className="input" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <CourseField
          id="save-course"
          label="Course"
          value={course}
          onChange={setCourse}
          required
          help="Your materials are organised by course."
        />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Save"}
          </button>
          <button type="button" className="btn btn-quiet" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </Dialog>
  );
}
