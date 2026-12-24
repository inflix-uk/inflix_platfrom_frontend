"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Save, UserPlus, Building2, CreditCard, ShieldCheck, Check, Database, Pencil } from "lucide-react";
import { platformApi, type PlanCatalogItem, type CreateTenantResult } from "../../service/platformApi";

import { PasswordField, LoginDetails, isStrongPassword as isValidFirstAdminPassword } from "@/components/PasswordField";
const SUBDOMAIN_REGEX = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;
function isValidSubdomain(s: string): boolean {
  const t = s.trim().toLowerCase();
  return t.length >= 3 && t.length <= 30 && SUBDOMAIN_REGEX.test(t);
}
/** Suggest a subdomain from a business name: "Acme Phone Repairs Ltd" -> "acme-phone-repairs". */
function slugify(s: string): string {
  return s.toLowerCase().replace(/\b(ltd|limited|llc|inc|plc)\b\.?/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/, "");
}
// Shop domain. Read from NEXT_PUBLIC_TENANT_DOMAIN (same name as the POS app). The old
// NEXT_PUBLIC_TENANT_PREVIEW_DOMAIN is ignored on purpose: deployments copied "inflixpos.co.uk" into it.
const PREVIEW_DOMAIN = (process.env.NEXT_PUBLIC_TENANT_DOMAIN || "inflix.uk").trim().toLowerCase();

type PriceMeta = { monthly?: number; yearly?: number; currency?: string; perLocation?: boolean };
function priceMeta(p?: PlanCatalogItem): PriceMeta | null {
  return p && p.priceMetadata && typeof p.priceMetadata === "object" ? (p.priceMetadata as PriceMeta) : null;
}
/** Catalog price for a cycle. Plans with only a monthly price bill yearly at 12 x monthly. */
function catalogPrice(p: PlanCatalogItem | undefined, cycle: "monthly" | "yearly"): number | null {
  const pm = priceMeta(p);
  if (!pm) return null;
  if (cycle === "monthly") return pm.monthly ?? (pm.yearly != null ? Math.round((pm.yearly / 12) * 100) / 100 : null);
  return pm.yearly ?? (pm.monthly != null ? pm.monthly * 12 : null);
}
function symbolFor(c: string): string {
  return c === "EUR" ? "\u20AC" : c === "USD" ? "$" : "\u00A3";
}

const input = "border border-gray-300 rounded-lg px-3 py-1.5 text-sm w-full focus:ring-2 focus:ring-orange-500 focus:border-orange-500 transition-shadow disabled:bg-gray-100 disabled:text-gray-500";
const label = "block text-xs font-medium text-gray-600 mb-1";

function Section({ icon, title, right, children }: { icon: React.ReactNode; title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-xl border border-gray-200 shadow-sm">
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-gray-100">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-600 flex items-center gap-1.5">{icon}{title}</h2>
        {right}
      </div>
      <div className="p-4 space-y-3">{children}</div>
    </section>
  );
}

export default function AddTenantPage() {
  const [tenantSubdomain, setTenantSubdomain] = useState("");
  const [subdomainTouched, setSubdomainTouched] = useState(false);
  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [billingAddress, setBillingAddress] = useState("");
  const [billingEmail, setBillingEmail] = useState("");
  const [billingAmount, setBillingAmount] = useState("");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [currency, setCurrency] = useState("GBP");
  const [planKey, setPlanKey] = useState("");
  const [locations, setLocations] = useState("1");
  const [customPricing, setCustomPricing] = useState(false);
  const [plans, setPlans] = useState<PlanCatalogItem[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [subdomainAvailable, setSubdomainAvailable] = useState<boolean | null>(null);
  const [checkingSubdomain, setCheckingSubdomain] = useState(false);
  // On by default: the customer needs a login on day one.
  const [createFirstAdmin, setCreateFirstAdmin] = useState(true);
  const [firstAdminEmail, setFirstAdminEmail] = useState("");
  const [adminEmailTouched, setAdminEmailTouched] = useState(false);
  const [firstAdminPassword, setFirstAdminPassword] = useState("");
  // Kept only in this page's memory so the handover can include it once; never stored.
  const [createdPassword, setCreatedPassword] = useState("");
  const [firstAdminName, setFirstAdminName] = useState("");
  const [createdResult, setCreatedResult] = useState<CreateTenantResult | null>(null);

  const subdomainNormalized = tenantSubdomain.trim().toLowerCase();

  useEffect(() => {
    setSubdomainAvailable(null);
    if (!subdomainNormalized || !isValidSubdomain(subdomainNormalized)) return;
    setCheckingSubdomain(true);
    const timer = setTimeout(() => {
      platformApi.checkSubdomain(subdomainNormalized)
        .then((r) => setSubdomainAvailable(r.available))
        .catch(() => setSubdomainAvailable(null))
        .finally(() => setCheckingSubdomain(false));
    }, 400);
    return () => { clearTimeout(timer); setCheckingSubdomain(false); };
  }, [subdomainNormalized]);

  const loadPlans = useCallback(() => {
    setPlansLoading(true);
    platformApi.getPlanCatalog(true).then(setPlans).catch(() => setPlans([])).finally(() => setPlansLoading(false));
  }, []);
  useEffect(() => { loadPlans(); }, [loadPlans]);

  // Pick the first plan once the catalog loads.
  useEffect(() => {
    if (plans.length > 0 && !plans.some((p) => p.planKey === planKey)) setPlanKey(plans[0].planKey);
  }, [plans, planKey]);

  const selectedPlan = plans.find((p) => p.planKey === planKey);

  const perLocation = !!priceMeta(selectedPlan)?.perLocation;
  const locationCount = Number(locations);
  const locationsValid = Number.isInteger(locationCount) && locationCount >= 1 && locationCount <= 500;

  // Catalog pricing: amount and currency always follow the selected plan and cycle (locked).
  useEffect(() => {
    if (customPricing || !selectedPlan) return;
    const price = catalogPrice(selectedPlan, billingCycle);
    const count = perLocation ? (locationsValid ? locationCount : 1) : 1;
    setBillingAmount(price != null ? String(Math.round(price * count * 100) / 100) : "");
    setCurrency(priceMeta(selectedPlan)?.currency ?? "GBP");
  }, [customPricing, selectedPlan, billingCycle, perLocation, locationCount, locationsValid]);

  function onNameChange(v: string) {
    setName(v);
    if (!subdomainTouched) setTenantSubdomain(slugify(v));
  }
  function onEmailChange(v: string) {
    setEmail(v);
    if (!adminEmailTouched) setFirstAdminEmail(v);
  }

  const subdomainPreview = subdomainNormalized ? `${subdomainNormalized}.${PREVIEW_DOMAIN}` : "";
  const dbNamePreview = subdomainNormalized ? `tenant_${subdomainNormalized}` : "";
  const subdomainError = tenantSubdomain.trim() !== "" && !isValidSubdomain(tenantSubdomain)
    ? "3-30 characters: lowercase letters, numbers and hyphens, not starting or ending with a hyphen"
    : subdomainAvailable === false ? "This subdomain is already taken" : "";
  const sym = symbolFor(currency);
  const pm = priceMeta(selectedPlan);
  const yearlyIsDerived = !customPricing && billingCycle === "yearly" && pm?.yearly == null && pm?.monthly != null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const sub = tenantSubdomain.trim().toLowerCase();
    if (!name.trim()) { setError("Business name is required."); return; }
    if (!sub) { setError("Subdomain is required."); return; }
    if (!isValidSubdomain(sub)) { setError("Invalid subdomain format."); return; }
    if (subdomainAvailable === false) { setError("Subdomain is already taken."); return; }
    if (!selectedPlan) { setError("Choose a plan."); return; }
    if (perLocation && !locationsValid) { setError("Locations must be a whole number from 1 to 500."); return; }
    if (createFirstAdmin) {
      if (!firstAdminEmail.trim()) { setError("Admin login email is required."); return; }
      if (!isValidFirstAdminPassword(firstAdminPassword)) { setError("Password: min 10 chars, 1 upper, 1 lower, 1 number."); return; }
    }
    setSaving(true);
    try {
      const contactEmail = email.trim();
      const body: Parameters<typeof platformApi.createTenant>[0] = {
        tenantSubdomain: sub,
        name: name.trim(),
        companyName: companyName.trim() || name.trim(),
        contactEmail: contactEmail || undefined,
        contactPhone: phone.trim() || undefined,
        billingAddress: billingAddress.trim() || undefined,
        billingEmail: billingEmail.trim() || contactEmail || undefined,
        billingAmount: billingAmount === "" ? undefined : Number(billingAmount),
        billingCycle,
        currency: currency.trim() || "GBP",
        planKey: selectedPlan.planKey,
        locations: perLocation ? locationCount : undefined,
      };
      if (createFirstAdmin) {
        body.createFirstAdmin = true;
        body.firstAdmin = { email: firstAdminEmail.trim().toLowerCase(), password: firstAdminPassword, name: firstAdminName.trim() || undefined };
      }
      const result = await platformApi.createTenant(body);
      setCreatedPassword(createFirstAdmin ? firstAdminPassword : "");
      setCreatedResult(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create tenant");
    } finally {
      setSaving(false);
    }
  }

  if (createdResult) {
    // Nothing to configure: the shop is live at its subdomain as soon as it is created.
    const loginUrl = createdResult.loginUrl || createdResult.tenantUrl;
    return (
      <div className="max-w-2xl mx-auto">
        <div className="bg-white rounded-xl border border-green-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-green-100 bg-gradient-to-r from-green-50/80 to-white">
            <div className="flex items-center gap-2">
              <span className="inline-flex w-8 h-8 items-center justify-center rounded-full bg-green-100 text-green-600"><Check className="h-4 w-4" /></span>
              <h2 className="text-lg font-semibold text-green-900">Tenant Created</h2>
            </div>
          </div>
          <div className="p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div><p className="text-xs font-medium text-gray-500">Tenant ID</p><p className="font-mono text-sm font-medium text-gray-900">{createdResult.tenantId}</p></div>
              <div><p className="text-xs font-medium text-gray-500">Status</p><p className="text-sm font-medium text-green-700">{createdResult.status}</p></div>
              {createdResult.tenantUrl && <div className="sm:col-span-2"><p className="text-xs font-medium text-gray-500">URL</p><p className="font-mono text-sm text-gray-900">{createdResult.tenantUrl}</p></div>}
              <div><p className="text-xs font-medium text-gray-500">Database</p><p className="font-mono text-sm text-gray-900">{createdResult.tenantDbName}</p></div>
              <div><p className="text-xs font-medium text-gray-500">Plan</p><p className="text-sm font-medium text-gray-900 capitalize">{createdResult.planKey}</p></div>
            </div>
            {createdResult.createdFirstAdmin && <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg p-3">First admin user created in tenant DB.</p>}
            {createdResult.firstAdminEmail ? (
              <LoginDetails url={loginUrl} email={createdResult.firstAdminEmail} password={createdPassword} />
            ) : (
              <p className="text-sm text-gray-600">Shop URL: <span className="font-mono">{loginUrl}</span>. Create an admin account from Manage Tenant to give the customer a login.</p>
            )}
            <p className="text-xs text-gray-400">No DNS, Coolify or env changes needed. The shop is live now.</p>
            <div className="flex items-center gap-3 pt-2">
              <Link href={`/platform/tenants/${encodeURIComponent(createdResult.tenantId)}`} className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-orange-500 to-orange-600 text-white rounded-lg hover:from-orange-600 hover:to-orange-700 font-medium shadow-sm text-sm">
                Manage Tenant
              </Link>
              <Link href="/platform/tenants" className="px-4 py-2 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 text-sm font-medium">
                Back to Tenants
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} autoComplete="off" className="max-w-6xl mx-auto">
      {/* Header: title on the left, actions on the right (sticky so Create is always in reach) */}
      <div className="sticky -top-6 z-10 -mx-6 -mt-6 mb-4 px-6 py-3 bg-gray-50/95 backdrop-blur border-b border-gray-200 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/platform/tenants" aria-label="Back to Tenants" className="p-1.5 rounded-lg text-gray-500 hover:text-orange-600 hover:bg-white"><ArrowLeft className="h-4 w-4" /></Link>
          <span className="hidden sm:inline-flex w-8 h-8 items-center justify-center rounded-lg bg-gradient-to-br from-orange-400 to-orange-600 text-white shadow-sm"><UserPlus className="h-4 w-4" /></span>
          <div className="min-w-0">
            <h1 className="text-lg font-semibold text-gray-900 leading-tight">Add Tenant</h1>
            <p className="hidden md:block text-xs text-gray-500 truncate">The shop goes live at its subdomain as soon as you create it.</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link href="/platform/tenants" className="hidden sm:inline-block px-3 py-2 border border-gray-300 rounded-lg text-gray-600 hover:bg-white text-sm font-medium">Cancel</Link>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-5 py-2 bg-gradient-to-r from-orange-500 to-orange-600 text-white rounded-lg hover:from-orange-600 hover:to-orange-700 disabled:opacity-50 font-medium shadow-sm text-sm">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Create Tenant
          </button>
        </div>
      </div>

      {error && <div className="mb-3 p-2.5 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Left: who the customer is */}
        <Section icon={<Building2 className="h-3.5 w-3.5" />} title="Business & contact">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={label}>Business name <span className="text-red-500">*</span></label>
              <input value={name} onChange={(e) => onNameChange(e.target.value)} className={input} placeholder="Acme Phone Repairs" autoFocus />
            </div>
            <div>
              <label className={label}>Legal company name</label>
              <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} className={input} placeholder={name.trim() || "Same as business name"} />
            </div>
          </div>
          <div>
            <label className={label}>Shop address (subdomain) <span className="text-red-500">*</span></label>
            <div className={`flex rounded-lg border bg-gray-50 focus-within:ring-2 focus-within:ring-orange-500 ${subdomainError ? "border-red-400" : subdomainAvailable === true ? "border-green-500" : "border-gray-300"}`}>
              <span className="pl-3 shrink-0 flex items-center text-sm text-gray-400 select-none">https://</span>
              <input value={tenantSubdomain} onChange={(e) => { setSubdomainTouched(true); setTenantSubdomain(e.target.value.replace(/\s/g, "").toLowerCase()); }}
                className="flex-1 min-w-0 !border-0 !shadow-none !bg-transparent px-1 py-1.5 text-sm font-mono focus:ring-0" placeholder="acme" />
              <span className="pr-3 shrink-0 flex items-center text-sm text-gray-500 font-mono select-none">.{PREVIEW_DOMAIN}</span>
              {subdomainNormalized && isValidSubdomain(subdomainNormalized) && (
                <span className="w-12 shrink-0 flex items-center justify-center border-l border-gray-200 text-xs">
                  {checkingSubdomain ? <Loader2 className="h-4 w-4 animate-spin text-gray-400" /> : subdomainAvailable === true ? <Check className="h-4 w-4 text-green-600" /> : subdomainAvailable === false ? <span className="text-red-600 font-medium">Taken</span> : null}
                </span>
              )}
            </div>
            {subdomainError ? (
              <p className="mt-1 text-xs text-red-600">{subdomainError}</p>
            ) : subdomainPreview ? (
              <p className="mt-1 text-xs text-gray-500 flex flex-wrap gap-x-4">
                <span>{subdomainAvailable === true ? <span className="text-green-700">Available:</span> : "Shop URL:"} <span className="font-mono text-gray-700">{subdomainPreview}</span></span>
                <span><Database className="h-3 w-3 inline mr-0.5 -mt-0.5" /><span className="font-mono text-gray-700">{dbNamePreview}</span></span>
              </p>
            ) : (
              <p className="mt-1 text-xs text-gray-400 truncate">Filled in from the business name. You can edit it.</p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className={label}>Contact email</label><input type="email" value={email} onChange={(e) => onEmailChange(e.target.value)} className={input} placeholder="owner@acme.com" /></div>
            <div><label className={label}>Phone</label><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={input} placeholder="+44 7700 900000" /></div>
            <div><label className={label}>Billing email</label><input type="email" value={billingEmail} onChange={(e) => setBillingEmail(e.target.value)} className={input} placeholder={email.trim() || "Same as contact email"} /></div>
            <div><label className={label}>Billing address</label><input value={billingAddress} onChange={(e) => setBillingAddress(e.target.value)} className={input} placeholder="Street, city, postcode" /></div>
          </div>
        </Section>

        {/* Right: what they buy and how they log in */}
        <div className="space-y-4">
          <Section icon={<CreditCard className="h-3.5 w-3.5" />} title="Plan & pricing"
            right={
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 cursor-pointer">
                <input type="checkbox" checked={customPricing} onChange={(e) => setCustomPricing(e.target.checked)} className="rounded border-gray-300 h-3.5 w-3.5" />
                <Pencil className="h-3 w-3" /> Custom price
              </label>
            }>
            {plansLoading ? (
              <div className="text-sm text-gray-400 flex items-center gap-2 py-3"><Loader2 className="h-4 w-4 animate-spin" /> Loading plans...</div>
            ) : plans.length === 0 ? (
              <p className="text-sm text-gray-500">No active plans. <Link href="/platform/plan-catalog" className="text-orange-600 hover:underline">Add one in the plan catalog</Link>.</p>
            ) : (
              <div role="radiogroup" aria-label="Plan" className="grid grid-cols-3 gap-2">
                {plans.map((p) => {
                  const active = p.planKey === planKey;
                  const ppm = priceMeta(p);
                  const price = catalogPrice(p, billingCycle);
                  return (
                    <button type="button" role="radio" aria-checked={active} key={p.planKey} onClick={() => setPlanKey(p.planKey)}
                      className={`text-left rounded-lg border px-3 py-2 transition-colors ${active ? "border-orange-500 bg-orange-50 ring-1 ring-orange-500" : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"}`}>
                      <span className="block text-sm font-semibold text-gray-900 truncate">{p.name}</span>
                      <span className="block text-xs text-gray-500">{price != null ? `${symbolFor(ppm?.currency ?? "GBP")}${price}/${billingCycle === "monthly" ? "mo" : "yr"}${ppm?.perLocation ? " per location" : ""}` : "No price set"}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {perLocation && (
              <div>
                <label htmlFor="locations" className={label}>Locations</label>
                <input id="locations" type="number" min={1} max={500} step={1} value={locations} onChange={(e) => setLocations(e.target.value)} className={input} />
                <p className="text-xs text-gray-400 mt-1">The shop can open this many. To allow more later, change Max Locations and the billing amount on the tenant page.</p>
              </div>
            )}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={label}>Amount</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">{sym}</span>
                  <input type="number" min={0} step={0.01} value={billingAmount} onChange={(e) => setBillingAmount(e.target.value)} disabled={!customPricing}
                    title={customPricing ? undefined : "Set by the plan. Tick Custom price to change it."} className={`${input} pl-7`} placeholder="0" />
                </div>
              </div>
              <div>
                <label className={label}>Currency</label>
                <select value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={!customPricing} className={input}>
                  <option value="GBP">GBP ({"\u00A3"})</option><option value="USD">USD ($)</option><option value="EUR">EUR ({"\u20AC"})</option>
                </select>
              </div>
              <div>
                <label className={label}>Billing cycle</label>
                <select value={billingCycle} onChange={(e) => setBillingCycle(e.target.value as "monthly" | "yearly")} className={input}>
                  <option value="monthly">Monthly</option><option value="yearly">Yearly</option>
                </select>
              </div>
            </div>
            <p className="text-xs text-gray-400 -mt-1">
              {customPricing
                ? "Custom price: the plan still sets features and limits."
                : yearlyIsDerived
                  ? `Price from the plan: 12 \u00D7 ${sym}${pm?.monthly}. Tick Custom price to offer a discount.`
                  : perLocation
                    ? "Price from the plan for each location. Tick Custom price to change it."
                    : "Price comes from the plan. Tick Custom price to change it."}
            </p>
          </Section>

          <Section icon={<ShieldCheck className="h-3.5 w-3.5" />} title="Customer login"
            right={
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 cursor-pointer">
                <input type="checkbox" checked={createFirstAdmin} onChange={(e) => setCreateFirstAdmin(e.target.checked)} className="rounded border-gray-300 h-3.5 w-3.5" />
                Create now
              </label>
            }>
            {createFirstAdmin ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={label}>Login email <span className="text-red-500">*</span></label>
                    <input type="email" name="tenant-admin-email" autoComplete="off" value={firstAdminEmail} onChange={(e) => { setAdminEmailTouched(true); setFirstAdminEmail(e.target.value); }} className={input} placeholder={email.trim() || "admin@acme.com"} />
                  </div>
                  <div>
                    <label className={label}>Name</label>
                    <input name="tenant-admin-name" autoComplete="off" value={firstAdminName} onChange={(e) => setFirstAdminName(e.target.value)} className={input} placeholder="Shop owner" />
                  </div>
                </div>
                <div>
                  <label className={label}>Password <span className="text-red-500">*</span> <span className="text-gray-400 font-normal">10+ chars, upper, lower, number</span></label>
                  <PasswordField compact value={firstAdminPassword} onChange={setFirstAdminPassword} />
                </div>
              </>
            ) : (
              <p className="text-xs text-gray-500">No login will be created. You can add users later from Manage Tenant.</p>
            )}
          </Section>
        </div>
      </div>
    </form>
  );
}
