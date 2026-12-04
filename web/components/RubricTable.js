"use client";

import { inlineHtml, rubricHeaders } from "@/lib/markdown";

const KEYS = ["name", "excellent", "good", "needs_work", "points"];

export function RubricView({ rubric }) {
  const headers = rubricHeaders(rubric);
  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-line" role="region" aria-label="Rubric table" tabIndex={0}>
        <table className="min-w-[760px] w-full border-collapse text-left text-[0.95rem]">
          <caption className="sr-only">Grading rubric</caption>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h} scope="col" className="border border-line bg-navy px-3 py-2 font-bold text-white">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(rubric?.criteria || []).map((row, i) => (
              <tr key={i} className="align-top">
                <th scope="row" className="border border-line bg-navy-soft px-3 py-2 font-bold text-navy">
                  <span dangerouslySetInnerHTML={{ __html: inlineHtml(row.name) }} />
                </th>
                {["excellent", "good", "needs_work"].map((key) => (
                  <td key={key} className="border border-line bg-white px-3 py-2">
                    <span dangerouslySetInnerHTML={{ __html: inlineHtml(row[key]) }} />
                  </td>
                ))}
                <td className="whitespace-nowrap border border-line bg-white px-3 py-2 font-semibold">
                  <span dangerouslySetInnerHTML={{ __html: inlineHtml(row.points) }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rubric?.total ? (
        <p className="mt-3">
          <strong>Total:</strong> {rubric.total}
        </p>
      ) : null}
    </div>
  );
}

export function RubricEditor({ rubric, onChange }) {
  const headers = rubricHeaders(rubric);
  const criteria = rubric?.criteria || [];

  const updateCell = (rowIndex, key, value) => {
    const next = criteria.map((row, i) => (i === rowIndex ? { ...row, [key]: value } : row));
    onChange({ ...rubric, criteria: next });
  };
  const removeRow = (rowIndex) => onChange({ ...rubric, criteria: criteria.filter((_, i) => i !== rowIndex) });
  const addRow = () =>
    onChange({ ...rubric, criteria: [...criteria, { name: "New criterion", excellent: "", good: "", needs_work: "", points: "" }] });

  return (
    <div className="space-y-4">
      {criteria.map((row, rowIndex) => (
        <fieldset key={rowIndex} className="rounded-xl border-2 border-line bg-white p-4">
          <legend className="px-2 font-bold text-navy">Criterion {rowIndex + 1}</legend>
          <div className="grid gap-3 md:grid-cols-2">
            {KEYS.map((key, k) => (
              <label key={key} className={key === "name" ? "md:col-span-2" : ""}>
                <span className="mb-1 block text-sm font-semibold text-muted">{headers[k]}</span>
                {key === "name" || key === "points" ? (
                  <input className="input" value={row[key]} onChange={(e) => updateCell(rowIndex, key, e.target.value)} />
                ) : (
                  <textarea className="input" rows={3} value={row[key]} onChange={(e) => updateCell(rowIndex, key, e.target.value)} />
                )}
              </label>
            ))}
          </div>
          <button type="button" className="btn btn-quiet mt-3" onClick={() => removeRow(rowIndex)} disabled={criteria.length <= 1}>
            Remove this criterion
          </button>
        </fieldset>
      ))}
      <button type="button" className="btn btn-secondary" onClick={addRow}>
        + Add a criterion
      </button>
      <label className="block">
        <span className="field-label">Total</span>
        <input className="input" value={rubric?.total || ""} onChange={(e) => onChange({ ...rubric, total: e.target.value })} />
      </label>
    </div>
  );
}
