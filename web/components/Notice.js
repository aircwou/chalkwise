const STYLES = {
  error: "border-bad bg-bad-soft text-bad",
  success: "border-ok bg-ok-soft text-ok",
  info: "border-navy/30 bg-navy-soft text-navy",
  warning: "border-gold/50 bg-gold-soft text-ink",
};

export default function Notice({ tone = "info", children, className = "", action }) {
  const isAlert = tone === "error";
  return (
    <div
      role={isAlert ? "alert" : "status"}
      className={`flex flex-col gap-3 rounded-xl border-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${STYLES[tone]} ${className}`}
    >
      <div className="font-medium">{children}</div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
