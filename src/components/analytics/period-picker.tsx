import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { periodQuery, recentPeriod, type Period } from "@/lib/analytics/metrics";

export function PeriodPicker({ period, options, action = "/analytics" }: {
  period: Period;
  options: { id: string; name: string }[];
  action?: string;
}) {
  return (
    <div className="card card-pad space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold"><CalendarDays size={16} /> Date range · UTC</div>
        <div className="flex flex-wrap gap-1">
          {[7, 14, 30, 90].map((days) => {
            const range = { ...recentPeriod(days), automation: period.automation };
            const active = range.from === period.from && range.to === period.to;
            return <Link key={days} prefetch={false} href={`${action}?${periodQuery(range)}`}
              aria-current={active ? "page" : undefined}
              className={`btn-ghost btn-sm whitespace-nowrap px-1.5 sm:px-3 ${active ? "bg-[var(--accent-soft)] text-[var(--accent)]" : ""}`}>{days} days</Link>;
          })}
        </div>
      </div>
      <form key={periodQuery(period)} action={action} className="grid grid-cols-2 items-end gap-3 md:grid-cols-[1fr_1fr_minmax(0,1.4fr)_auto]">
        <label className="min-w-0"><span className="label">From</span><input name="from" type="date" className="input min-w-0 px-2" max={recentPeriod().to} required defaultValue={period.from} /></label>
        <label className="min-w-0"><span className="label">Through</span><input name="to" type="date" className="input min-w-0 px-2" max={recentPeriod().to} required defaultValue={period.to} /></label>
        <label className="col-span-2 min-w-0 md:col-span-1"><span className="label">Automation</span>
          <select className="input" name="automation" defaultValue={period.automation}>
            <option value="">All automations</option>
            {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <button className="btn-primary col-span-2 h-11 md:col-span-1" type="submit">Apply filters</button>
      </form>
    </div>
  );
}
