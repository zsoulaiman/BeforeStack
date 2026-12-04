import { ArrowRight, Video } from "lucide-react";

export default function MeetingNotesLink({ href }: { href: string }) {
  return (
    <section className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-center gap-4">
        <div className="rounded-xl bg-violet-50 p-3 text-violet-600">
          <Video className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="font-semibold text-slate-900">Meeting Notes</h2>
          <p className="text-sm text-slate-600">Open your meeting transcripts, summaries, and action items.</p>
        </div>
      </div>
      <a
        href={href}
        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50"
      >
        Open Meeting Notes <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </a>
    </section>
  );
}
