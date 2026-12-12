import Link from "next/link";
import { StatusBadge } from "@/components/ui/badge";
import { periodQuery, type Report } from "@/lib/analytics/metrics";
import { eventPageSize, readEventPage } from "@/lib/analytics/report";

const statuses = ["ok", "info", "warning", "error", "skipped"];

export async function EventLog({ report, params }: { report: Report; params: Record<string, string | undefined> }) {
  const { period, options, breakdowns } = report;
  const types = breakdowns.filter((item) => item.kind === "type");
  const status = statuses.find((s) => s === params.status) ?? "";
  const type = types.find((item) => item.label === params.type)?.label ?? "";
  const page = /^\d{1,7}$/.test(params.page ?? "") ? Math.max(1, Number(params.page)) : 1;
  const result = await readEventPage(period, page, type, status).catch(() => null);
  const query = new URLSearchParams(periodQuery(period));
  if (status) query.set("status", status);
  if (type) query.set("type", type);
  const href = (p: number) => `/analytics?${query}&page=${p}#events`;
  const names = new Map(options.map((o) => [o.id, o.name]));

  return (
    <section id="events" className="card min-w-0 scroll-mt-24">
      <div className="border-b px-5 py-4 sm:px-6">
        <h2 className="section-title">Event log</h2>
        <p className="muted mt-1 text-sm">Filter the log without changing report totals. Raw payloads and message bodies are excluded.</p>
        <form action="/analytics#events" key={query.toString()} className="mt-4 flex flex-wrap gap-2">
          {Object.entries(period).map(([name, value]) => <input key={name} name={name} type="hidden" value={value} />)}
          <select name="type" aria-label="Event type" className="input max-w-full sm:w-auto" defaultValue={type}>
            <option value="">All event types</option>
            {types.map((row) => <option key={row.label} value={row.label}>{row.label} ({row.n})</option>)}
          </select>
          <select name="status" aria-label="Event status" className="input w-auto" defaultValue={status}>
            <option value="">All statuses</option>
            {statuses.map((s) => <option key={s}>{s}</option>)}
          </select>
          <button className="btn-secondary" type="submit">Filter log</button>
        </form>
      </div>
      {!result ? <p className="muted p-6 text-sm">Event log unavailable. Refresh to try again.</p> : <>
        <div className="overflow-x-auto">
          <table className="table w-full min-w-[760px]">
            <thead><tr><th>Time · UTC</th><th>Status</th><th>Event</th><th>Summary</th><th>Automation</th></tr></thead>
            <tbody>
              {result.events.map((ev) => (
                <tr key={ev.id} className="hover:bg-[var(--bg-muted)]/30">
                  <td className="whitespace-nowrap text-xs">{new Date(ev.created_at).toISOString().slice(0, 19).replace("T", " ")}</td>
                  <td><StatusBadge status={ev.status} /></td>
                  <td className="text-xs">{ev.event_type}</td>
                  <td className="min-w-[220px] break-words">{ev.summary}</td>
                  <td className="text-xs">{ev.automation_name ?? names.get(ev.automation_id) ?? "—"}</td>
                </tr>
              ))}
              {!result.events.length && <tr><td colSpan={5} className="p-10 text-center">No matching events on this page.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t p-4 text-sm">
          <span className="muted">{result.count.toLocaleString()} events · Page {page}</span>
          <div className="flex gap-2">
            {page > 1 && <Link href={href(page - 1)} className="btn-secondary btn-sm">Previous</Link>}
            {page * eventPageSize < result.count && <Link href={href(page + 1)} className="btn-secondary btn-sm">Next</Link>}
          </div>
        </div>
      </>}
    </section>
  );
}
