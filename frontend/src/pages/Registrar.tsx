import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Search, X } from "lucide-react";
import { api, qs } from "../lib/api";
import type { Application, ApplicationListItem, AppStatus, Paginated } from "../lib/types";
import { formatDate, formatPeso } from "../lib/format";
import StatusBadge from "../components/StatusBadge";
import { Badge, Button, EmptyState, ErrorNote, PageHeader, Spinner } from "../components/ui";

const FILTERS: { value: "" | AppStatus; label: string }[] = [
  { value: "submitted", label: "New" },
  { value: "under_review", label: "Under review" },
  { value: "for_revision", label: "Needs revision" },
  { value: "for_payment", label: "For payment" },
  { value: "enrolled", label: "Enrolled" },
  { value: "rejected", label: "Rejected" },
  { value: "", label: "All" },
];

// Mirrors REGISTRAR_TRANSITIONS in backend/apps/enrollment/services.py
const ACTIONS: Partial<Record<AppStatus, { to: AppStatus; label: string; variant: "primary" | "secondary" | "danger" }[]>> = {
  submitted: [
    { to: "under_review", label: "Start review", variant: "primary" },
    { to: "for_revision", label: "Ask for revision", variant: "secondary" },
    { to: "rejected", label: "Reject", variant: "danger" },
  ],
  under_review: [
    { to: "for_payment", label: "Approve → for payment", variant: "primary" },
    { to: "enrolled", label: "Approve → enrolled (nothing to pay)", variant: "secondary" },
    { to: "for_revision", label: "Ask for revision", variant: "secondary" },
    { to: "rejected", label: "Reject", variant: "danger" },
  ],
  for_payment: [
    { to: "enrolled", label: "Confirm payment → enrolled", variant: "primary" },
    { to: "for_revision", label: "Ask for revision", variant: "secondary" },
  ],
};

export default function Registrar() {
  const [status, setStatus] = useState<"" | AppStatus>("submitted");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);

  const summary = useQuery({ queryKey: ["reg-summary"], queryFn: () => api<Record<AppStatus, number>>("/api/enrollment/applications/summary/") });
  const list = useQuery({
    queryKey: ["reg-list", status, search, page],
    queryFn: () =>
      api<Paginated<ApplicationListItem>>(`/api/enrollment/applications/${qs({ scope: "all", status, search, page, ordering: "submitted_at" })}`),
    placeholderData: (p) => p,
  });

  return (
    <>
      <PageHeader eyebrow="Registrar workspace" title="Enrollment applications">
        Review submissions, verify documents and move students to officially enrolled.
      </PageHeader>
      <div className="container-page py-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="-mx-1 flex gap-1 overflow-x-auto pb-1">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                onClick={() => {
                  setStatus(f.value);
                  setPage(1);
                }}
                aria-pressed={status === f.value}
                className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${
                  status === f.value ? "bg-brand-700 text-white" : "bg-white text-ink-soft ring-1 ring-stone-200"
                }`}
              >
                {f.label}
                {f.value && summary.data && <span className="rounded-full bg-black/10 px-1.5 text-xs">{summary.data[f.value]}</span>}
              </button>
            ))}
          </div>
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" aria-hidden />
            <label htmlFor="reg-search" className="sr-only">
              Search applications
            </label>
            <input
              id="reg-search"
              className="input pl-9"
              placeholder="Reference no., name or email"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>

        <div className="card mt-6 overflow-x-auto">
          {list.isLoading ? (
            <Spinner />
          ) : list.data?.results.length === 0 ? (
            <div className="p-6">
              <EmptyState title="No applications here" />
            </div>
          ) : (
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-stone-50 text-ink-mute">
                <tr>
                  {["Reference", "Student", "Program", "Campus", "Type", "Submitted", "Status"].map((h) => (
                    <th key={h} className="px-4 py-3 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {list.data?.results.map((a) => (
                  <tr key={a.id} className="cursor-pointer hover:bg-brand-50/50" onClick={() => setSelected(a.id)}>
                    <td className="px-4 py-3">
                      <button className="font-mono font-semibold text-brand-700 underline-offset-2 hover:underline">{a.reference_no}</button>
                    </td>
                    <td className="px-4 py-3">
                      <span className="block font-semibold">{a.student_name}</span>
                      <span className="text-ink-mute">{a.student_email}</span>
                    </td>
                    <td className="px-4 py-3">
                      {a.program_code} · Y{a.year_level}
                    </td>
                    <td className="px-4 py-3">{a.campus_name}</td>
                    <td className="px-4 py-3 capitalize">{a.student_type}</td>
                    <td className="px-4 py-3">{formatDate(a.submitted_at)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={a.status} label={a.status_label} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {list.data && (list.data.next || list.data.previous) && (
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" disabled={!list.data.previous} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button variant="secondary" disabled={!list.data.next} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        )}
      </div>
      {selected && <ReviewPanel id={selected} onClose={() => setSelected(null)} />}
    </>
  );
}

function ReviewPanel({ id, onClose }: { id: number; onClose: () => void }) {
  const qc = useQueryClient();
  const [remarks, setRemarks] = useState("");
  const key = ["reg-app", id];
  const { data: app, isLoading } = useQuery({ queryKey: key, queryFn: () => api<Application>(`/api/enrollment/applications/${id}/?scope=all`) });

  const refreshAll = (data: Application) => {
    qc.setQueryData(key, data);
    qc.invalidateQueries({ queryKey: ["reg-list"] });
    qc.invalidateQueries({ queryKey: ["reg-summary"] });
  };
  const transition = useMutation({
    mutationFn: (status: AppStatus) => api<Application>(`/api/enrollment/applications/${id}/transition/`, { method: "POST", body: { status, remarks } }),
    onSuccess: (d) => {
      setRemarks("");
      refreshAll(d);
    },
  });
  const reviewDoc = useMutation({
    mutationFn: ({ docId, review_status, review_note }: { docId: number; review_status: string; review_note?: string }) =>
      api(`/api/enrollment/applications/${id}/documents/${docId}/review/`, { method: "POST", body: { review_status, review_note } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Application review">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div className="absolute right-0 top-0 flex h-full w-full max-w-2xl animate-fade-up flex-col bg-white shadow-lift">
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <div>
            <p className="font-mono text-sm text-ink-mute">{app?.reference_no}</p>
            <p className="text-lg font-semibold">{app?.student.full_name}</p>
          </div>
          <button onClick={onClose} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-stone-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        {isLoading || !app ? (
          <Spinner />
        ) : (
          <div className="flex-1 space-y-8 overflow-y-auto px-6 py-6">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={app.status} label={app.status_label} />
              <Badge>{app.student_type_label}</Badge>
              <Badge>{app.campus_name}</Badge>
            </div>
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {[
                ["Program", `${app.program_name} (Y${app.year_level})`],
                ["Email", app.student.email],
                ["Birth date", formatDate(app.birth_date)],
                ["Sex", app.sex || "—"],
                ["Mobile", app.contact_number || "—"],
                ["Address", app.address || "—"],
                ["Guardian", `${app.guardian_name || "—"} ${app.guardian_contact ? `· ${app.guardian_contact}` : ""}`],
                ["Last school", app.last_school_attended || "—"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="font-semibold text-ink-mute">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>

            <section>
              <h3 className="text-lg">Documents</h3>
              <ul className="mt-3 space-y-2">
                {app.documents.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 ring-1 ring-stone-200">
                    <div className="min-w-0">
                      <a href={d.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 underline">
                        {d.doc_type_label}
                      </a>
                      <span className="ml-2">
                        <Badge tone={d.review_status === "verified" ? "green" : d.review_status === "rejected" ? "red" : "gray"}>{d.review_status}</Badge>
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={() => reviewDoc.mutate({ docId: d.id, review_status: "verified" })}>
                        Verify
                      </Button>
                      <Button
                        variant="danger"
                        className="px-3 py-1.5 text-sm"
                        onClick={() => {
                          const note = prompt("Reason for rejecting this document (shown to the student):") ?? "";
                          if (note) reviewDoc.mutate({ docId: d.id, review_status: "rejected", review_note: note });
                        }}
                      >
                        Reject
                      </Button>
                    </div>
                  </li>
                ))}
                {app.documents.length === 0 && <p className="text-sm text-ink-mute">No documents uploaded.</p>}
              </ul>
            </section>

            <section>
              <h3 className="text-lg">Subjects ({app.assessment.total_units} units)</h3>
              <ul className="mt-3 divide-y divide-stone-100 rounded-xl text-sm ring-1 ring-stone-200">
                {app.selected_sections.map((s) => (
                  <li key={s.id} className="flex justify-between gap-2 px-3 py-2">
                    <span>
                      <span className="font-mono">{s.subject_code}</span> {s.subject_title}
                    </span>
                    <span className="text-ink-mute">
                      {s.code} · {s.schedule}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm">
                Amount due: <strong>{formatPeso(app.assessment.total_due)}</strong>
                {app.assessment.free_tuition_applied && <span className="text-emerald-700"> (RA 10931 applied)</span>}
              </p>
            </section>

            <section>
              <h3 className="text-lg">History</h3>
              <ul className="mt-3 space-y-1.5 text-sm">
                {app.logs.map((l, i) => (
                  <li key={i}>
                    <span className="font-semibold capitalize">{l.to_status.replace(/_/g, " ")}</span>{" "}
                    <span className="text-ink-mute">
                      · {formatDate(l.created_at)} {l.actor_name && `· ${l.actor_name}`} {l.note && `· ${l.note}`}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
        {app && ACTIONS[app.status] && (
          <div className="space-y-3 border-t border-stone-200 bg-paper px-6 py-4">
            <label htmlFor="remarks" className="label">
              Remarks to student <span className="font-normal text-ink-mute">(required when asking for revision or rejecting)</span>
            </label>
            <textarea id="remarks" className="input min-h-[72px]" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
            <ErrorNote error={transition.error} />
            <div className="flex flex-wrap gap-2">
              {ACTIONS[app.status]!.map((a) => (
                <Button key={a.to} variant={a.variant} loading={transition.isPending && transition.variables === a.to} onClick={() => transition.mutate(a.to)}>
                  {a.label}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
