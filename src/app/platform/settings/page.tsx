"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Loader2, Mail, Save, Send, Settings } from "lucide-react";
import { salesApi, type EmailSettings } from "../service/salesApi";

const input = "border border-gray-300 rounded-lg px-3 py-2 text-sm w-full focus:ring-2 focus:ring-orange-500 focus:border-orange-500 disabled:bg-gray-100";
const label = "block text-sm font-medium text-gray-700 mb-1";

export default function SettingsPage() {
  const [settings, setSettings] = useState<EmailSettings | null>(null);
  const [error, setError] = useState("");

  useEffect(() => { salesApi.emailSettings().then(setSettings).catch((e: Error) => setError(e.message)); }, []);

  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2 mb-6"><Settings className="h-5 w-5" /> Settings</h1>
      <section className="bg-white rounded-xl border border-gray-200 shadow-sm">
        <div className="px-5 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900 flex items-center gap-2"><Mail className="h-4 w-4" /> Email for demo requests</h2>
          <p className="text-sm text-gray-500 mt-1">Get an email each time someone asks for a demo on epospilot.co.uk.</p>
        </div>
        <div className="p-5">
          {settings ? <EmailForm initial={settings} />
            : error ? <p role="alert" className="text-sm text-red-700">{error}</p>
              : <p className="flex items-center gap-2 text-gray-400 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> Loading settings...</p>}
        </div>
      </section>
    </div>
  );
}

const toForm = (s: EmailSettings) => ({ enabled: s.enabled, host: s.host, port: String(s.port), user: s.user, password: "", from: s.from, to: s.to.join(", ") });

function EmailForm({ initial }: { initial: EmailSettings }) {
  const [saved, setSaved] = useState(initial);
  const [form, setForm] = useState(() => toForm(initial));
  const [busy, setBusy] = useState<"" | "save" | "test">("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const changed = JSON.stringify(form) !== JSON.stringify(toForm(saved));
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function run(kind: "save" | "test", action: () => Promise<string>) {
    setBusy(kind);
    setMessage(null);
    try {
      setMessage({ ok: true, text: await action() });
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setBusy("");
    }
  }

  const save = (e: FormEvent) => {
    e.preventDefault();
    run("save", async () => {
      const next = await salesApi.saveEmailSettings({ ...form, port: Number(form.port) });
      setSaved(next);
      setForm(toForm(next));
      return "Saved. Send a test email to check it works.";
    });
  };

  return (
    <form onSubmit={save} className="space-y-4">
      {!saved.canSave && (
        <p className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-900">
          One step is needed on your server first. Add a variable called <code>SETTINGS_KEY</code> to the EposPilot sales API, with at least 32 random characters, and restart it. It encrypts your email password.
        </p>
      )}
      {saved.source === "server" && <p className="p-3 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700">These settings come from your server. If you save here, the saved ones are used instead.</p>}
      <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
        <input type="checkbox" checked={form.enabled} onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))} className="rounded border-gray-300 h-4 w-4" />
        Email me about new demo requests
      </label>
      <label className="block"><span className={label}>Send alerts to</span>
        <input value={form.to} onChange={set("to")} required className={input} placeholder="you@example.com" />
        <span className="block text-xs text-gray-400 mt-1">Separate more than one address with commas.</span>
      </label>
      <label className="block"><span className={label}>Send from</span>
        <input type="email" value={form.from} onChange={set("from")} required className={input} placeholder="sales@example.com" />
        <span className="block text-xs text-gray-400 mt-1">Usually the same address as the username below.</span>
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block sm:col-span-2"><span className={label}>Mail server (SMTP)</span>
          <input value={form.host} onChange={set("host")} required className={input} placeholder="smtp.example.com" />
        </label>
        <label className="block"><span className={label}>Port</span>
          <select value={form.port} onChange={set("port")} className={input}>
            {["587", "465", "2525", "25"].map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block"><span className={label}>Username</span>
          <input value={form.user} onChange={set("user")} autoComplete="off" className={input} />
        </label>
        <label className="block"><span className={label}>Password</span>
          <input type="password" value={form.password} onChange={set("password")} autoComplete="new-password" className={input} placeholder={saved.hasPassword ? "Saved. Leave blank to keep it" : ""} />
        </label>
      </div>
      {message && <p role={message.ok ? "status" : "alert"} className={`p-3 rounded-lg text-sm border ${message.ok ? "bg-green-50 border-green-200 text-green-800" : "bg-red-50 border-red-200 text-red-700"}`}>{message.text}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={!!busy || !saved.canSave} className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-orange-500 to-orange-600 text-white rounded-lg hover:from-orange-600 hover:to-orange-700 disabled:opacity-50 font-medium text-sm shadow-sm">
          {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
        </button>
        <button type="button" disabled={!!busy || changed || saved.source === "none"} onClick={() => run("test", async () => { await salesApi.sendTestEmail(); return `Test email sent to ${saved.to.join(", ")}. Check your spam folder if it isn't there.`; })}
          className="inline-flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
          {busy === "test" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send test email
        </button>
        {changed && saved.source !== "none" && <span className="text-xs text-gray-500">Save your changes before you test.</span>}
      </div>
    </form>
  );
}
