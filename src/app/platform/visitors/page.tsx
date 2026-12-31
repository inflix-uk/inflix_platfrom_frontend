"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChartColumn, Loader2 } from "lucide-react";
import { salesApi, type VisitorCounts, type VisitorReport } from "../service/salesApi";

const RANGES = [7, 30, 90];
const card = "bg-white rounded-xl border border-gray-200 shadow-sm";

const SOURCES: Record<string, string> = {
  direct: "Typed in or unknown",
  "own-site": "Opened from our own site",
  unknown: "Unknown",
  google: "Google",
  "google-ads": "Google Ads",
  bing: "Bing",
  duckduckgo: "DuckDuckGo",
  yahoo: "Yahoo",
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  youtube: "YouTube",
  x: "X",
  chatgpt: "ChatGPT",
};
const DEVICES: Record<string, string> = { phone: "Phone", computer: "Computer or tablet" };

const number = (n: number) => n.toLocaleString("en-GB");
const plural = (n: number, word: string) => `${number(n)} ${word}${n === 1 ? "" : "s"}`;
const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 1000) / 10}%` : "–");
const date = (day: string, weekday = false) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London", ...(weekday ? { weekday: "short" } : {}) });

export default function VisitorsPage() {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<VisitorReport | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    salesApi.visitors(days)
      .then((r) => { if (current) { setReport(r); setError(""); } })
      .catch((e: Error) => { if (current) setError(e.message); });
    return () => { current = false; };
  }, [days]);

  const total = report?.total;
  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2"><ChartColumn className="h-5 w-5" /> Visitors</h1>
          <p className="text-sm text-gray-500 mt-1">
            Visits to epospilot.co.uk, counted without cookies. To leave out your own, press “Don’t count my visits” on the <a href="https://epospilot.co.uk/privacy#cookies-and-tracking" target="_blank" rel="noreferrer" className="text-orange-600 hover:underline">privacy page</a>.
          </p>
        </div>
        <div role="group" aria-label="Days to show" className="inline-flex rounded-lg border border-gray-300 bg-white overflow-hidden">
          {RANGES.map((d) => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}
              className={`px-3 py-2 text-sm font-medium ${days === d ? "bg-orange-500 text-white" : "text-gray-700 hover:bg-gray-50"}`}>{d} days</button>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</p>}
      {!report && !error && <p className="flex items-center gap-2 text-gray-400 text-sm"><Loader2 className="h-4 w-4 animate-spin" /> Loading visitors...</p>}

      {report && total && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Tile name="Visits" value={total.visit} previous={report.previous.visit} />
            <Tile name="Started the demo form" value={total.form_start} previous={report.previous.form_start} note={`${percent(total.form_start, total.visit)} of visits`} />
            <Tile name="Demos booked" value={total.booking} previous={report.previous.booking} note={`${percent(total.booking, total.visit)} of visits`} />
            <Tile name="WhatsApp and call taps" value={total.whatsapp + total.call} previous={report.previous.whatsapp + report.previous.call} note={`${number(total.whatsapp)} WhatsApp, ${plural(total.call, "call")}`} />
          </div>

          <section className={`${card} p-5`}>
            <div className="grid gap-6">
              <DayChart title="Visits each day" word="visit" report={report} field="visit" />
              <DayChart title="Demos booked each day" word="booking" report={report} field="booking" />
            </div>
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-orange-600 hover:underline w-fit">Show as a table</summary>
              <Table first="Day" rows={[...report.days].reverse().map((d) => ({ ...d, name: date(d.day, true) }))} />
            </details>
          </section>

          <section className={`${card} p-5`}>
            <h2 className="font-semibold text-gray-900">Where people came from</h2>
            <p className="text-sm text-gray-500 mt-0.5">To track an advert or post, add ?utm_source=name to its link, such as epospilot.co.uk/?utm_source=leaflet</p>
            <Table first="Source" rows={report.sources.map((s) => ({ ...s, name: SOURCES[s.name] ?? s.name }))} />
          </section>

          <section className={`${card} p-5`}>
            <h2 className="font-semibold text-gray-900">Pages</h2>
            <p className="text-sm text-gray-500 mt-0.5">Forms and bookings count on the page where they happened.</p>
            <Table first="Page" views rows={report.pages.map((p) => ({ ...p, name: p.name === "/" ? "Homepage" : p.name }))} />
          </section>

          <section className={`${card} p-5`}>
            <h2 className="font-semibold text-gray-900">Phone or computer</h2>
            <Table first="Device" rows={report.devices.map((d) => ({ ...d, name: DEVICES[d.name] ?? d.name }))} />
          </section>

          <p className="text-sm text-gray-500">See who booked in <Link href="/platform/demo-requests" className="text-orange-600 hover:underline">Demo Requests</Link>.</p>
        </div>
      )}
    </div>
  );
}

function Tile({ name, value, previous, note }: { name: string; value: number; previous: number; note?: string }) {
  return (
    <div className={`${card} p-4`}>
      <p className="text-sm font-medium text-gray-600">{name}</p>
      <p className="text-3xl font-bold text-gray-900 mt-1">{number(value)}</p>
      {note && <p className="text-sm text-gray-600 mt-0.5">{note}</p>}
      <p className="text-xs text-gray-500 mt-1">{number(previous)} in the period before</p>
    </div>
  );
}

function DayChart({ title, word, report, field }: { title: string; word: string; report: VisitorReport; field: "visit" | "booking" }) {
  const [active, setActive] = useState<number | null>(null);
  const { days } = report;
  const top = Math.max(1, ...days.map((d) => d[field]));
  const shown = active === null ? undefined : days[active];
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="font-semibold text-gray-900">{title}</h2>
        <p className="text-sm text-gray-600 min-h-5">{shown ? `${date(shown.day, true)}: ${plural(shown[field], word)}` : `Most in a day: ${number(Math.max(...days.map((d) => d[field])))}`}</p>
      </div>
      <div role="img" aria-label={`${title}, ${date(days[0].day)} to ${date(days[days.length - 1].day)}. ${plural(report.total[field], word)} in total. The table below has every day.`}
        className="flex h-28 mt-3 border-b border-gray-300" onPointerLeave={() => setActive(null)}>
        {days.map((d, i) => (
          <div key={d.day} className={`flex-1 min-w-0 flex items-end justify-center px-px ${active === i ? "bg-gray-100" : ""}`} onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)}>
            {d[field] > 0 && <div className="w-full max-w-6 rounded-t bg-orange-500" style={{ height: `${Math.max(3, (d[field] / top) * 100)}%` }} />}
          </div>
        ))}
      </div>
      <div className="flex justify-between text-xs text-gray-500 mt-1"><span>{date(days[0].day)}</span><span>Today</span></div>
    </div>
  );
}

function Table({ first, rows, views }: { first: string; rows: (VisitorCounts & { name: string })[]; views?: boolean }) {
  if (!rows.length) return <p className="text-sm text-gray-500 mt-4">Nothing counted yet.</p>;
  const cell = "py-2 pl-3 text-right tabular-nums";
  return (
    <div className="overflow-x-auto mt-3">
      <table className="w-full text-sm text-gray-900">
        <thead>
          <tr className="border-b border-gray-200 text-gray-600">
            <th scope="col" className="py-2 text-left font-medium">{first}</th>
            <th scope="col" className={`${cell} font-medium`}>{views ? "Views" : "Visits"}</th>
            <th scope="col" className={`${cell} font-medium`}>Form starts</th>
            <th scope="col" className={`${cell} font-medium`}>Booked</th>
            <th scope="col" className={`${cell} font-medium`}>WhatsApp / call</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className="border-b border-gray-100 last:border-0">
              <th scope="row" className="py-2 text-left font-normal break-words">{r.name}</th>
              <td className={cell}>{number(views ? r.view : r.visit)}</td>
              <td className={cell}>{number(r.form_start)}</td>
              <td className={`${cell} font-semibold`}>{number(r.booking)}</td>
              <td className={cell}>{number(r.whatsapp + r.call)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
