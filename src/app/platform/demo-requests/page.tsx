"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Inbox, Loader2, Mail, Phone, Store, Trash2 } from "lucide-react";
import { LoginDetails, PasswordField, isStrongPassword } from "@/components/PasswordField";
import { platformApi, type PlanCatalogItem } from "../service/platformApi";
import { LEAD_STATUSES, salesApi, type Lead } from "../service/salesApi";

const input = "border border-gray-300 rounded-lg px-3 py-1.5 text-sm w-full bg-white focus:ring-2 focus:ring-orange-500 focus:border-orange-500";
const label = "block text-xs font-medium text-gray-600 mb-1";
const primary = "inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-orange-500 to-orange-600 text-white rounded-lg hover:from-orange-600 hover:to-orange-700 disabled:opacity-50 font-medium text-sm shadow-sm";
const secondary = "inline-flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50";

const toSubdomain = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30).replace(/^-+|-+$/g, "");

export default function DemoRequestsPage() {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ data: Lead[]; pages: number } | null>(null);
  const [plans, setPlans] = useState<PlanCatalogItem[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    salesApi.leads(status, page)
      .then((r) => { if (current) { setResult(r); setError(""); } })
      .catch((e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [status, page]);

  useEffect(() => { platformApi.getPlanCatalog(true).then(setPlans).catch(() => setPlans([])); }, []);

  const change = (id: string, lead: Lead | null) =>
    setResult((r) => r && { ...r, data: r.data.flatMap((l) => (l._id !== id ? [l] : lead ? [lead] : [])) });

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2"><Inbox className="h-5 w-5" /> Demo Requests</h1>
          <p className="text-sm text-gray-500 mt-1">
            Sent from epospilot.co.uk. Choose who gets an email about new ones in <Link href="/platform/settings" className="text-orange-600 hover:underline">Settings</Link>.
          </p>
        </div>
        <select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className={`${input} !w-auto`}>
          <option value="">All statuses</option>
          {LEAD_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      {error && <p role="alert" className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</p>}
      {!result && !error && <p className="flex items-center gap-2 text-gray-400 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> Loading requests...</p>}
      {result?.data.length === 0 && (
        <p className="bg-white rounded-xl border border-gray-200 shadow-sm p-8 text-center text-gray-500 text-sm">
          {status ? "No requests with this status." : "No demo requests yet. New ones from the website will show here."}
        </p>
      )}
      <div className="space-y-4">
        {result?.data.map((l) => <LeadCard key={l._id} lead={l} plans={plans} onChange={(next) => change(l._id, next)} />)}
      </div>
      {result && result.pages > 1 && (
        <div className="flex items-center gap-3 mt-6 text-sm text-gray-600">
          <button className={secondary} disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          Page {page} of {result.pages}
          <button className={secondary} disabled={page >= result.pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}

function LeadCard({ lead, plans, onChange }: { lead: Lead; plans: PlanCatalogItem[]; onChange: (lead: Lead | null) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState(lead.notes);
  const [creating, setCreating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // Kept only in this page's memory so it can be sent to the customer once; never stored.
  const [newPassword, setNewPassword] = useState("");

  async function run(action: () => Promise<Lead | null>) {
    setBusy(true);
    setError("");
    try {
      onChange(await action());
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <h2 className="font-semibold text-gray-900">{lead.shopName}</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            {lead.name}, {lead.shopCount === "not-open-yet" ? "not open yet" : `${lead.shopCount} ${lead.shopCount === "1" ? "shop" : "shops"}`}
          </p>
          <div className="mt-3 space-y-1.5 text-sm">
            <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} className="flex items-center gap-2 text-orange-600 hover:underline w-fit"><Phone className="h-4 w-4" /> {lead.phone}</a>
            {lead.email && <a href={`mailto:${lead.email}`} className="flex items-center gap-2 text-orange-600 hover:underline w-fit"><Mail className="h-4 w-4" /> {lead.email}</a>}
            {lead.shop && <Link href={`/platform/tenants/${encodeURIComponent(lead.shop.tenantId)}`} className="flex items-center gap-2 text-orange-600 hover:underline w-fit"><Store className="h-4 w-4" /> {lead.shop.tenantId}</Link>}
          </div>
          <p className="text-xs text-gray-400 mt-3">
            Received {new Date(lead.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" })}
          </p>
        </div>
        <div className="space-y-3">
          <label className="block"><span className={label}>Status</span>
            <select value={lead.status} disabled={busy} onChange={(e) => run(() => salesApi.updateLead(lead._id, { status: e.target.value }))} className={input}>
              {LEAD_STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="block"><span className={label}>Notes</span>
            <textarea value={notes} maxLength={5000} rows={3} onChange={(e) => setNotes(e.target.value)} className={input} />
          </label>
          <div className="flex flex-wrap gap-2">
            {notes !== lead.notes && <button className={secondary} disabled={busy} onClick={() => run(() => salesApi.updateLead(lead._id, { notes }))}>Save notes</button>}
            {!lead.shop && !creating && <button className={primary} onClick={() => setCreating(true)}><Store className="h-4 w-4" /> Create shop</button>}
            {confirming ? (
              <>
                <button className="px-4 py-2 rounded-lg text-sm font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-50" disabled={busy} onClick={() => run(async () => { await salesApi.deleteLead(lead._id); return null; })}>Delete request</button>
                <button className={secondary} onClick={() => setConfirming(false)}>Keep</button>
              </>
            ) : (
              <button className={`${secondary} !px-2.5`} aria-label={`Delete request from ${lead.shopName}`} onClick={() => setConfirming(true)}><Trash2 className="h-4 w-4" /></button>
            )}
          </div>
        </div>
      </div>
      {error && <p role="alert" className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</p>}
      {creating && !lead.shop && (
        <CreateShop lead={lead} plans={plans} busy={busy} onCancel={() => setCreating(false)}
          onSubmit={async (body) => { if (await run(() => salesApi.createShop(lead._id, body))) { setCreating(false); setNewPassword(body.adminPassword); } }} />
      )}
      {newPassword && lead.shop && (
        <div className="mt-4 pt-4 border-t border-gray-100"><LoginDetails url={lead.shop.url} email={lead.shop.adminEmail} password={newPassword} /></div>
      )}
    </article>
  );
}

function CreateShop({ lead, plans, busy, onSubmit, onCancel }: {
  lead: Lead; plans: PlanCatalogItem[]; busy: boolean; onSubmit: (body: Parameters<typeof salesApi.createShop>[1]) => void; onCancel: () => void;
}) {
  const [subdomain, setSubdomain] = useState(() => toSubdomain(lead.shopName));
  const [chosenPlan, setChosenPlan] = useState("");
  const [locations, setLocations] = useState("1");
  const [billingCycle, setBillingCycle] = useState("monthly");
  const [adminEmail, setAdminEmail] = useState(lead.email);
  const [adminPassword, setAdminPassword] = useState("");
  const planKey = chosenPlan || (plans.length === 1 ? plans[0].planKey : "");

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit({ subdomain, planKey, locations: Number(locations), billingCycle, adminEmail: adminEmail.trim(), adminPassword });
  }

  return (
    <form onSubmit={submit} className="mt-5 pt-5 border-t border-gray-100 grid gap-4 sm:grid-cols-2">
      <label><span className={label}>Shop web address</span>
        <input value={subdomain} onChange={(e) => setSubdomain(e.target.value.toLowerCase())} pattern="[a-z0-9][a-z0-9\-]{1,28}[a-z0-9]" title="3 to 30 letters, numbers or hyphens" required className={input} />
        <span className="block text-xs text-gray-400 mt-1">https://{subdomain || "..."}.inflix.uk. This can&apos;t be changed later.</span>
      </label>
      <label><span className={label}>Plan</span>
        <select value={planKey} onChange={(e) => setChosenPlan(e.target.value)} required className={input}>
          <option value="" disabled>Choose a plan</option>
          {plans.map((p) => <option key={p.planKey} value={p.planKey}>{p.name}</option>)}
        </select>
      </label>
      <label><span className={label}>Locations paid for</span>
        <input type="number" min={1} max={500} step={1} value={locations} onChange={(e) => setLocations(e.target.value)} required className={input} />
      </label>
      <label><span className={label}>Paying</span>
        <select value={billingCycle} onChange={(e) => setBillingCycle(e.target.value)} className={input}>
          <option value="monthly">Monthly</option>
          <option value="yearly">Yearly</option>
        </select>
      </label>
      <label><span className={label}>Owner&apos;s login email</span>
        <input type="email" autoComplete="off" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} required className={input} />
      </label>
      <div><span className={label}>First password</span><PasswordField compact value={adminPassword} onChange={setAdminPassword} /></div>
      <div className="sm:col-span-2 flex gap-2">
        <button className={primary} disabled={busy || !isStrongPassword(adminPassword)}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} {busy ? "Creating..." : "Create shop"}</button>
        <button type="button" className={secondary} disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
