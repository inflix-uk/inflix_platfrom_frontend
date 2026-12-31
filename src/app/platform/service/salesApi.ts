/** EposPilot sales API (pos_backend_shop): demo requests and their email alerts. Uses the platform login. */
const SALES_API = (
  process.env.NEXT_PUBLIC_SALES_API_URL ||
  (process.env.NODE_ENV === "production" ? "https://api.epospilot.co.uk" : "http://localhost:5002")
).replace(/\/+$/, "");

export const LEAD_STATUSES = [
  ["new", "New"],
  ["contacted", "Contacted"],
  ["demo_booked", "Demo booked"],
  ["won", "Won"],
  ["lost", "Lost"],
] as const;

export interface Lead {
  _id: string;
  name: string;
  shopName: string;
  phone: string;
  email: string;
  shopCount: string;
  status: string;
  notes: string;
  createdAt: string;
  shop: { tenantId: string; url: string; planKey: string; adminEmail: string } | null;
}

export interface EmailSettings {
  enabled: boolean;
  host: string;
  port: number;
  user: string;
  hasPassword: boolean;
  from: string;
  to: string[];
  /** saved: set here. server: from the sales API's own variables. none: not set up. */
  source: "saved" | "server" | "none";
  /** False until the sales API has the key it encrypts the password with. */
  canSave: boolean;
}

/** Daily totals from the website. bookings are demo requests that were saved. */
export interface VisitorCounts {
  visit: number;
  view: number;
  form_start: number;
  booking: number;
  whatsapp: number;
  call: number;
}

export interface VisitorReport {
  total: VisitorCounts;
  /** The same number of days just before */
  previous: VisitorCounts;
  days: (VisitorCounts & { day: string })[];
  pages: (VisitorCounts & { name: string })[];
  sources: (VisitorCounts & { name: string })[];
  devices: (VisitorCounts & { name: string })[];
}

async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${SALES_API}/api/admin${path}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("platformToken") ?? ""}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error("Couldn't reach the EposPilot sales API. Check that it's running, then try again.");
  }
  const json = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error("Your login has expired. Log out and sign in again.");
  if (res.status === 404 && json.message === "Not found") throw new Error("The EposPilot sales API needs updating before this will work.");
  if (!res.ok) throw new Error(json.message || "Something went wrong. Please try again.");
  return json;
}

export const salesApi = {
  leads: (status: string, page: number) => call<{ data: Lead[]; total: number; pages: number }>(`/leads?status=${status}&page=${page}`),
  updateLead: (id: string, body: { status?: string; notes?: string }) => call<{ data: Lead }>(`/leads/${id}`, "PATCH", body).then((r) => r.data),
  deleteLead: (id: string) => call(`/leads/${id}`, "DELETE"),
  createShop: (id: string, body: { subdomain: string; planKey: string; locations: number; billingCycle: string; adminEmail: string; adminPassword: string }) =>
    call<{ data: Lead }>(`/leads/${id}/create-shop`, "POST", body).then((r) => r.data),
  visitors: (days: number) => call<{ data: VisitorReport }>(`/visitors?days=${days}`).then((r) => r.data),
  emailSettings: () => call<{ data: EmailSettings }>("/email-settings").then((r) => r.data),
  saveEmailSettings: (body: { enabled: boolean; host: string; port: number; user: string; password: string; from: string; to: string }) =>
    call<{ data: EmailSettings }>("/email-settings", "PUT", body).then((r) => r.data),
  sendTestEmail: () => call("/email-settings/test", "POST"),
};
