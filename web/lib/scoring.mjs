function units(str) {
  if (!/^\d{1,9}(\.\d{1,6})?$/.test(str)) return null;
  const [a, b = ""] = String(str).split(".");
  return BigInt(a + b.padEnd(6, "0"));
}
function fmt(n) {
  return (
    (n / 1000000n).toString() +
    ("." + String(n % 1000000n).padStart(6, "0"))
      .replace(/0+$/, "")
      .replace(/\.$/, "")
  );
}
export function total(r) {
  if (r.mode === "passfail") return r.passing || "State the passing rule.";
  const target = units(r.target),
    values = r.criteria.map((x) => units(x.points));
  if (!target || values.includes(null))
    return "Enter valid nonnegative marks and a positive target.";
  const n = values.reduce((a, b) => a + b, 0n);
  return (
    fmt(n) +
    " of " +
    fmt(target) +
    " allocated." +
    (n === target
      ? ""
      : " " +
        (n < target ? "Add " + fmt(target - n) : "Remove " + fmt(n - target)) +
        " points.")
  );
}
export function ranges(r) {
  if (r.mode === "passfail" || (r.mode !== "letters" && !r.bands)) return "";
  const error = "Cover 0 through the target in order without gaps or overlaps.";
  let edge = 0n;
  for (const line of (r.bands || "").trim().split("\n")) {
    const [name, lo, hi, ...extra] = line.split(",").map((x) => x.trim());
    const top = units(hi);
    if (
      !name ||
      extra.length ||
      units(lo) !== edge ||
      top === null ||
      top <= edge
    )
      return error;
    edge = top;
  }
  return edge === units(r.target) ? "" : error;
}

// Import only unambiguous rows. Keep original text available for comparison.
export function importRows(text) {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .filter((x) => x.trim());
  const rows = lines.map((line) =>
    line
      .trim()
      .replace(/^\||\|$/g, "")
      .split(/\t|\|/)
      .map((v) => v.trim()),
  );
  const header = /^(criterion|criteria|name)$/i.test(rows[0]?.[0])
    ? rows.shift()
    : null;
  if (
    !rows.length ||
    rows.some(
      (row) =>
        ![2, 5].includes(row.length) || !row[0] || units(row.at(-1)) == null,
    )
  )
    return null;
  const criteria = rows.map((row) =>
    row.length === 2
      ? { name: row[0], points: row[1] }
      : {
          name: row[0],
          excellent: row[1],
          good: row[2],
          needs_work: row[3],
          points: row[4],
        },
  );
  return {
    criteria,
    ...(header?.length === 5 ? { levels: header.slice(1, 4) } : {}),
  };
}
