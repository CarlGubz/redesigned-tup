import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, ClipboardList, LifeBuoy, ShieldCheck } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import type { Application, ApplicationListItem, Paginated } from "../lib/types";
import { formatDate } from "../lib/format";
import StatusBadge from "../components/StatusBadge";
import { Badge, Button, ButtonLink, EmptyState, ErrorNote, Spinner } from "../components/ui";
import { Submitted } from "./Enroll";

interface Concern {
  id: number;
  reference_no: string;
  subject: string;
  office_name: string | null;
  status: string;
  created_at: string;
}

export default function Dashboard() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const apps = useQuery({ queryKey: ["applications", "mine"], queryFn: () => api<Paginated<ApplicationListItem>>("/api/enrollment/applications/") });
  const latestId = apps.data?.results[0]?.id;
  const latest = useQuery({
    queryKey: ["application", latestId],
    queryFn: () => api<Application>(`/api/enrollment/applications/${latestId}/`),
    enabled: Boolean(latestId),
  });
  const concerns = useQuery({ queryKey: ["concerns", "mine"], queryFn: () => api<Paginated<Concern>>("/api/concerns/") });

  const cancel = useMutation({
    mutationFn: (id: number) => api<Application>(`/api/enrollment/applications/${id}/cancel/`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["application"] }).then(() => qc.invalidateQueries({ queryKey: ["applications"] })),
  });

  if (!user) return null;
  const app = latest.data;

  return (
    <>
      <header className="border-b border-stone-200 bg-white">
        <div className="container-page flex flex-col gap-4 py-10 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">My TUP</p>
            <h1 className="mt-2 text-3xl sm:text-4xl">Mabuhay, {user.first_name || "student"}!</h1>
            <p className="mt-2 text-ink-soft">
              {user.email}
              {user.student_number && (
                <>
                  {" "}
                  · Student no. <span className="font-mono font-semibold text-ink">{user.student_number}</span>
                </>
              )}
            </p>
          </div>
          {user.is_registrar && (
            <ButtonLink to="/registrar" variant="secondary">
              <ShieldCheck className="h-4 w-4" aria-hidden /> Registrar workspace
            </ButtonLink>
          )}
        </div>
      </header>

      <div className="container-page grid gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="enrollment-h">
          {params.get("submitted") && (
            <div className="mb-6 flex items-start gap-3 rounded-2xl bg-emerald-50 p-4 text-emerald-900 ring-1 ring-emerald-200" role="status">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              <p>
                <strong>Application submitted.</strong> The Registrar will review it. You'll see every update here.
              </p>
            </div>
          )}
          <h2 id="enrollment-h" className="mb-4 text-2xl">
            Enrollment
          </h2>
          {apps.isLoading || latest.isLoading ? (
            <Spinner />
          ) : !app ? (
            <EmptyState title="You haven't started an enrollment yet">
              <ButtonLink to="/enroll" className="mt-4">
                Start enrollment
              </ButtonLink>
            </EmptyState>
          ) : app.is_editable ? (
            <div className="card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-sm text-ink-mute">{app.reference_no}</p>
                  <p className="mt-1 text-xl font-semibold">{app.program_name}</p>
                </div>
                <StatusBadge status={app.status} label={app.status_label} />
              </div>
              {app.missing_requirements.length > 0 && (
                <p className="mt-4 text-ink-soft">{app.missing_requirements.length} item(s) left before you can submit.</p>
              )}
              <div className="mt-5 flex flex-wrap gap-3">
                <ButtonLink to="/enroll">Continue enrollment</ButtonLink>
                <Button variant="danger" loading={cancel.isPending} onClick={() => confirm("Cancel this application?") && cancel.mutate(app.id)}>
                  Cancel application
                </Button>
              </div>
            </div>
          ) : (
            <>
              <Submitted app={app} />
              {app.status === "submitted" && (
                <Button variant="danger" className="mt-4" loading={cancel.isPending} onClick={() => confirm("Withdraw your submitted application?") && cancel.mutate(app.id)}>
                  Withdraw application
                </Button>
              )}
            </>
          )}
          <ErrorNote error={cancel.error} />

          {apps.data && apps.data.results.length > 1 && (
            <div className="mt-10">
              <h3 className="text-xl">History</h3>
              <ul className="card mt-3 divide-y divide-stone-100">
                {apps.data.results.slice(1).map((a) => (
                  <li key={a.id} className="flex items-center justify-between p-4">
                    <span>
                      {a.term_label} · {a.program_code}
                    </span>
                    <StatusBadge status={a.status} label={a.status_label} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <aside className="space-y-6">
          <div className="card p-6">
            <div className="flex items-center gap-2">
              <LifeBuoy className="h-5 w-5 text-brand-700" aria-hidden />
              <h2 className="text-xl">My concerns</h2>
            </div>
            <ul className="mt-4 space-y-3">
              {concerns.data?.results.map((c) => (
                <li key={c.id} className="text-sm">
                  <p className="font-semibold">{c.subject}</p>
                  <p className="text-ink-mute">
                    <span className="font-mono">{c.reference_no}</span> · {formatDate(c.created_at)}
                  </p>
                  <Badge tone={c.status === "resolved" ? "green" : "blue"}>{c.status.replace("_", " ")}</Badge>
                </li>
              ))}
              {concerns.data?.results.length === 0 && <p className="text-sm text-ink-mute">No concerns filed.</p>}
            </ul>
            <Link to="/contact" className="link mt-4 inline-block text-sm">
              Send a new concern
            </Link>
          </div>
          <div className="card p-6">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-brand-700" aria-hidden />
              <h2 className="text-xl">Shortcuts</h2>
            </div>
            <ul className="mt-3 space-y-2">
              {[
                ["/calendar", "Academic calendar"],
                ["/news?category=advisory", "Advisories"],
                ["/admissions#tuition", "Tuition & fees"],
                ["/faqs", "FAQs"],
              ].map(([to, l]) => (
                <li key={to}>
                  <Link to={to} className="link text-sm">
                    {l}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </>
  );
}
