// Copies formatted text (bold, lists, tables) so it pastes cleanly into
// Canvas, Blackboard, Moodle, Word, Google Docs or email, with a plain-text
// version for places that only accept plain text.

export async function copyRich(html, plain) {
  const wrapped = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5">${html}</div>`;
  try {
    if (window.ClipboardItem && navigator.clipboard?.write) {
      await navigator.clipboard.write([
        new window.ClipboardItem({
          "text/html": new Blob([wrapped], { type: "text/html" }),
          "text/plain": new Blob([plain], { type: "text/plain" }),
        }),
      ]);
      return true;
    }
  } catch {
    /* fall through to the older methods */
  }
  try {
    const holder = document.createElement("div");
    holder.contentEditable = "true";
    holder.innerHTML = wrapped;
    holder.style.position = "fixed";
    holder.style.left = "-9999px";
    holder.setAttribute("aria-hidden", "true");
    document.body.appendChild(holder);
    const range = document.createRange();
    range.selectNodeContents(holder);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    const ok = document.execCommand("copy");
    selection.removeAllRanges();
    holder.remove();
    if (ok) return true;
  } catch {
    /* fall through */
  }
  try {
    await navigator.clipboard.writeText(plain);
    return true;
  } catch {
    return false;
  }
}
