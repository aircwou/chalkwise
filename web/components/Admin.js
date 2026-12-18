import { useState, useEffect } from "react";
import { getSupabase } from "@/lib/supabase";
import { api } from "@/lib/api";
import { Button, Field, Group, post, rules } from "./Fields";
export default function Admin({ me }) {
  const [data, load] = useState(),
    [section, tab] = useState("Overview"),
    [error, msg] = useState(""),
    [code, enter] = useState(""),
    [factor, setup] = useState(),
    [days, period] = useState("7"),
    [email, invite] = useState(""),
    [provider, select] = useState("gemini"),
    [key, secret] = useState(""),
    [s, set] = useState(),
    [preview, compare] = useState(false),
    [busy, wait] = useState(false);
  async function run(f) {
    wait(true);
    msg("");
    try {
      await f();
    } catch (e) {
      msg(e.message);
    } finally {
      wait(false);
    }
  }
  async function refresh(d = days) {
    const r = await api("/api/admin?days=" + d);
    load(r);
    const { version, ...settings } = r.settings;
    set(settings);
    compare(false);
  }
  useEffect(() => {
    if (me.verified) run(() => refresh());
  }, []);
  async function enroll() {
    const m = getSupabase().auth.mfa;
    const { data, error } = await m.listFactors();
    if (error) throw error;
    if (data.totp.length) return setup(data.totp[0]);
    const result = await m.enroll({ factorType: "totp" });
    if (result.error) throw result.error;
    setup(result.data);
  }
  async function verify() {
    const { error } = await getSupabase().auth.mfa.challengeAndVerify({
      factorId: factor.id,
      code,
    });
    if (error) throw error;
    location.reload();
  }
  function action(name, b) {
    run(async () => {
      await post("admin/" + name, { ...b, version: data.settings.version });
      secret("");
      invite("");
      await refresh();
      msg("Operation completed.");
    });
  }
  function list(name, value, change) {
    return (
      <Field
        key={name + data.settings.version}
        name={name}
        value={value.join(",")}
        set={(v) => change(v.split(",").map((x) => x.trim()))}
      />
    );
  }
  function clean(x) {
    return Array.isArray(x)
      ? x.filter(Boolean)
      : x && typeof x === "object"
        ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, clean(v)]))
        : x;
  }
  return (
    <div className="studio">
      <h1>Super Admin</h1>
      {error && <p role="alert">{error}</p>}
      {!me.verified ? (
        <article className="reading-sheet">
          <h2>Verify with your authenticator</h2>
          {!factor ? (
            <Button primary disabled={busy} onClick={() => run(enroll)}>
              Set up or verify MFA
            </Button>
          ) : (
            <>
              {factor.totp && (
                <>
                  <img
                    src={factor.totp.qr_code}
                    alt="Scan with your authenticator"
                  />
                  <p>Manual setup key · {factor.totp.secret}</p>
                </>
              )}
              <Field name="Authenticator code" value={code} set={enter} />
              <Button primary disabled={busy} onClick={() => run(verify)}>
                Verify
              </Button>
            </>
          )}
          <p>
            Lost your device? Contact the institution’s verified account
            recovery administrator.
          </p>
        </article>
      ) : !data ? (
        <div role="status">{busy ? "Loading administration…" : <Button onClick={() => run(() => refresh())}>Reload portal</Button>}</div>
      ) : (
        <div className="admin-layout">
          <nav className="admin-nav" aria-label="Administration">
            {["Overview", "Accounts", "Providers", "Controls", "Audit"].map(
              (k) => (
                <Button key={k} primary={section === k} onClick={() => tab(k)}>
                  {k}
                </Button>
              ),
            )}
          </nav>
          <section className="min-w-0">
          <h2>{section}</h2>
          {section === "Overview" && (
            <>
              <Field
                name="Reporting period in days"
                choices={["1", "7", "30", "90"]}
                value={days}
                set={(d) => {
                  period(d);
                  run(() => refresh(d));
                }}
              />
              <div className="tiles">
                {Object.entries({
                  enabled_faculty: data.accounts.filter(
                    (x) => x.active && x.role === "professor",
                  ).length,
                  ...data.stats,
                }).map(([k, v]) => (
                  <button
                    key={k}
                    onClick={() =>
                      tab(
                        k.endsWith("faculty")
                          ? "Accounts"
                          : ["failures", "uncertain", "latency_ms"].includes(k)
                            ? "Providers"
                            : "Controls",
                      )
                    }
                  >
                    {k.replaceAll("_", " ")}
                    <h2>{v ?? 0}</h2>
                  </button>
                ))}
              </div>
              {data.reconciliation?.map((x) => (
                <p key={x.provider + x.model + x.source}>
                  {x.provider} · {x.model} · {x.source} · {x.attempts} attempts
                  · {x.cost} estimated · {x.uncertain} uncertain
                </p>
              ))}
              <p>
                Active faculty made a generation attempt in this period. Enabled
                accounts and remaining quota reflect current settings. Estimated
                spend uses configured per-attempt costs. Check uncertain
                attempts against provider invoices.
              </p>
            </>
          )}
          {section === "Accounts" && (
            <>
              <Field name="Email to invite" value={email} set={invite} />
              <Button
                primary
                disabled={busy}
                onClick={() => action("invite", { email })}
              >
                Authorize invitation
              </Button>
              <p>
                Send the sign-in link to the authorized address separately. No
                email is sent here.
              </p>
              {!data.accounts.length && <p>No accounts listed.</p>}
              {data.accounts.map((a) => (
                <article key={a.id}>
                  {a.email} · {a.role} · {a.active ? "Active" : "Suspended"}{" "}
                  {a.deletion_requested && " · Deletion requested"}
                  <div className="actions">
                    <Button
                      disabled={busy}
                      onClick={() =>
                        confirm("Change account access immediately?") &&
                        action("access", { ...a, active: !a.active })
                      }
                    >
                      {a.active ? "Suspend" : "Restore"}
                    </Button>
                    <Button
                      disabled={busy}
                      onClick={() =>
                        confirm(
                          "Switch role? Administrator access requires MFA and hides private materials.",
                        ) &&
                        action("access", {
                          ...a,
                          role: a.role === "admin" ? "professor" : "admin",
                        })
                      }
                    >
                      Switch role
                    </Button>
                  </div>
                </article>
              ))}
            </>
          )}
          {section === "Providers" && (
            <article>
              <h2>Server credentials</h2>
              {!data.credentials.length && <p>No server credentials configured.</p>}
              {data.credentials.map((c) => (
                <p key={c.provider}>
                  {c.provider} · {c.enabled ? "••••" + c.suffix : "Disabled"}
                </p>
              ))}
              <Field
                name="Provider"
                choices={["gemini", "groq"]}
                value={provider}
                set={(p) => {
                  select(p);
                  secret("");
                }}
              />
              <Field name="New key" type="password" value={key} set={secret} />
              <div className="actions">
                {["test", "rotate", "disable"].map((k) => (
                  <Button
                    key={k}
                    disabled={busy}
                    onClick={() =>
                      confirm(
                        k === "disable"
                          ? "Stop using this provider immediately?"
                          : "Send a fixed test request" +
                              (k === "rotate"
                                ? " and replace the key on success?"
                                : "?"),
                      ) &&
                      action(k, { provider, key: k === "disable" ? "" : key })
                    }
                  >
                    {k}
                  </Button>
                ))}
              </div>
            </article>
          )}
          {["Providers", "Controls"].includes(section) && (
            <article>
              {section === "Providers" ? (
                <>
                  <h2>Routing and fallback</h2><p>Enter providers in order,
                  separated by commas. Leave blank to block a feature.</p>
                  {Object.entries(s.routes).map(([k, v]) =>
                    list(k, v, (x) =>
                      set({ ...s, routes: { ...s.routes, [k]: x } }),
                    ),
                  )}
                  {Object.entries(s.models).map(([k, v]) =>
                    list(k + " models", v, (x) =>
                      set({ ...s, models: { ...s.models, [k]: x } }),
                    ),
                  )}
                  {list(
                    "Approved student draft providers",
                    s.draftProviders,
                    (x) => set({ ...s, draftProviders: x }),
                  )}
                </>
              ) : (
                <>
                  <section className="consequence-panel">
                  <h3 className="text-section">Pause generation immediately</h3>
                  <p>{data.settings.paused ? "Generation is paused." : "New generation requests will stop. Editing and export remain available."}</p>
                  <Button
                    disabled={busy || data.settings.paused}
                    onClick={() => {
                      const { version, ...old } = data.settings;
                      if (
                        confirm(
                          "Pause new AI attempts immediately? Editing and export stay available.",
                        )
                      )
                        action("settings", { data: { ...old, paused: true } });
                    }}
                  >
                    Emergency pause
                  </Button>
                  </section>
                  <h3 className="text-section mt-6">Institution policy</h3>
                  {["paused", "personal", "drafts"].map((k) => (
                    <label key={k}>
                      <input
                        type="checkbox"
                        checked={s[k]}
                        onChange={(e) => set({ ...s, [k]: e.target.checked })}
                      />{" "}
                      {
                        {
                          paused: "Pause generation",
                          personal: "Allow personal keys",
                          drafts:
                            "Institution approved student drafts and all terms below",
                        }[k]
                      }
                    </label>
                  ))}
                  {["quota", "globalQuota", "budget", "cost"].map((k, i) => (
                    <Field
                      key={k}
                      type="number"
                      name={
                        [
                          "Daily attempts per professor",
                          "Institution daily attempts",
                          "Daily budget",
                          "Estimated cost per attempt",
                        ][i]
                      }
                      value={s[k]}
                      set={(v) => set({ ...s, [k]: Number(v) })}
                    />
                  ))}
                  {list(
                    "Approved domains · empty means invitations only",
                    s.domains,
                    (x) => set({ ...s, domains: x }),
                  )}
                  {list("Disabled features", s.disabled, (x) =>
                    set({ ...s, disabled: x }),
                  )}
                  <Group
                    data={s}
                    set={set}
                    fields={{
                      timezone: ["Institution time zone"],
                      mandatory: ["Mandatory AI use", 0, ["", ...rules]],
                      rule: ["Institutional rules", 3],
                      escalation: ["Escalation contact"],
                      types: ["Permitted student data"],
                      support: ["Support contact"],
                      retention: ["Retention period"],
                      deletion: ["Deletion period"],
                      backup: ["Backup expiry"],
                    }}
                  />
                </>
              )}
              <Button primary onClick={() => compare(true)}>
                Preview changes
              </Button>
              {preview && (
                <article className="consequence-panel">
                  <h2>Changes for all users</h2>
                  {Object.entries(clean(s)).map(
                    ([k, v]) =>
                      JSON.stringify(v) !==
                        JSON.stringify(data.settings[k]) && (
                        <p key={k}>
                          {k} · {JSON.stringify(data.settings[k])} →{" "}
                          {JSON.stringify(v)}
                        </p>
                      ),
                  )}
                  <p>
                    Applies to new attempts. Ineligible fallback stops. Existing
                    materials stay available. Revoked keys remain disabled.
                  </p>
                  <Button
                    disabled={busy}
                    onClick={() => action("settings", { data: clean(s) })}
                  >
                    Apply changes
                  </Button>
                  <Button onClick={() => run(() => refresh())}>Discard</Button>
                </article>
              )}
              <details>
                <summary>Restore previous configuration</summary>
                {data.history.slice(1).map((h) => (
                  <Button
                    key={h.version}
                    onClick={() => {
                      set({ ...s, ...h.data, paused: h.data.paused ?? true });
                      compare(true);
                    }}
                  >
                    Preview version {h.version}
                  </Button>
                ))}
              </details>
            </article>
          )}
          {section === "Audit" && !data.audit.length && <p>No audit events in this reporting period.</p>}
          {section === "Audit" &&
            data.audit.map((a) => (
              <article key={a.id}>
                {new Date(a.at).toLocaleString()} · {a.actor} · {a.action} ·{" "}
                {a.target} · {a.outcome}
              </article>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
