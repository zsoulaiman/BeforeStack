import { CalendarDays } from "lucide-react";

type ProjectDates = {
  created_at: string;
  updated_at: string;
  status?: "ongoing" | "closed";
  closed_at?: string;
};

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

function ProjectDate({ label, date }: { label: string; date: string | undefined }) {
  const value = date ? new Date(date) : null;
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-base font-semibold text-slate-900">
        {value && !Number.isNaN(value.getTime()) ? <time dateTime={value.toISOString()}>{dateFormat.format(value)}</time> : "N/A"}
      </dd>
    </div>
  );
}

export default function ProjectDatesCard({ project }: { project: ProjectDates }) {
  const closed = project.status === "closed";

  return (
    <section aria-label="Project dates" className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:col-span-2 lg:col-span-1">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-medium text-slate-700">Project dates</h2>
        <CalendarDays aria-hidden className="hidden h-4 w-4 shrink-0 text-slate-400 sm:block" />
      </div>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,6rem),1fr))] gap-3">
        <ProjectDate label={closed ? "Closed Date" : "Created Date"} date={closed ? project.closed_at : project.created_at} />
        <ProjectDate label="Last Updated" date={project.updated_at || project.created_at} />
      </dl>
    </section>
  );
}
