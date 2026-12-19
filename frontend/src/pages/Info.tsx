import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CheckCircle2, ExternalLink, FileText, Globe, Mail, MapPin, Phone } from "lucide-react";
import { api, qs } from "../lib/api";
import type { Campus, EventItem, Opportunity, Paginated, Term } from "../lib/types";
import { formatDate, formatPeso, formatRange } from "../lib/format";
import { Badge, ButtonLink, EmptyState, PageHeader, Spinner } from "../components/ui";

/* ------------------------------------------------------------------ */
/* About — static copy: replace with the university's official text.  */
/* ------------------------------------------------------------------ */
export function About() {
  const values = [
    ["Excellence", "High standards in instruction, research, extension and production."],
    ["Integrity", "Honesty, transparency and accountability in all we do."],
    ["Service", "Commitment to students, industry, community and nation."],
    ["Innovation", "Technology-driven solutions to real problems."],
  ];
  return (
    <>
      <PageHeader eyebrow="About TUP" title="A university built on technology and service">
        The Technological University of the Philippines is a state university with campuses in Manila, Cavite, Taguig and Visayas.
      </PageHeader>
      <div className="container-page grid gap-10 py-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-12">
          <section aria-labelledby="mandate">
            <h2 id="mandate" className="text-3xl">
              Our mandate
            </h2>
            <p className="mt-4 text-lg text-ink-soft">
              TUP provides higher and advanced vocational, technical, industrial and technological instruction and training in industrial
              education, engineering, architecture, fine arts and applied sciences, and promotes research and extension services.
            </p>
            <p className="mt-3 text-sm text-ink-mute">Editors: replace this section with the official mandate text.</p>
          </section>
          <section className="grid gap-6 md:grid-cols-2">
            <div className="card p-6">
              <p className="eyebrow">Vision</p>
              <p className="mt-3 text-lg">A premier state university with recognized excellence in engineering and technology education.</p>
            </div>
            <div className="card p-6">
              <p className="eyebrow">Mission</p>
              <p className="mt-3 text-lg">To produce competent and globally competitive graduates through quality instruction, research and extension.</p>
            </div>
          </section>
          <section aria-labelledby="values">
            <h2 id="values" className="text-3xl">
              Core values
            </h2>
            <dl className="mt-6 grid gap-4 sm:grid-cols-2">
              {values.map(([t, d]) => (
                <div key={t} className="flex gap-3">
                  <CheckCircle2 className="mt-1 h-5 w-5 shrink-0 text-brand-700" aria-hidden />
                  <div>
                    <dt className="font-semibold">{t}</dt>
                    <dd className="text-ink-soft">{d}</dd>
                  </div>
                </div>
              ))}
            </dl>
          </section>
          <section className="grid gap-4 md:grid-cols-3">
            {[
              ["transparency", "Transparency Seal", "Budget, financial and procurement reports required of government agencies."],
              ["foi", "Freedom of Information", "How to request public records from the university, and our data privacy notice."],
              ["charter", "Citizen's Charter", "Service standards, steps and processing times for each frontline service."],
            ].map(([id, t, d]) => (
              <div key={id} id={id} className="card scroll-mt-28 p-5">
                <FileText className="h-5 w-5 text-brand-700" aria-hidden />
                <p className="mt-3 font-semibold">{t}</p>
                <p className="mt-1 text-sm text-ink-soft">{d}</p>
              </div>
            ))}
          </section>
        </div>
        <aside className="card h-fit p-6">
          <p className="font-display text-lg font-semibold">Quick facts</p>
          <ul className="mt-4 space-y-3 text-ink-soft">
            <li>4 campuses nationwide</li>
            <li>6 colleges plus graduate school and ETEEAP</li>
            <li>Free tuition for qualified undergraduates under RA 10931</li>
          </ul>
          <ButtonLink to="/campuses" variant="secondary" className="mt-6 w-full">
            See campuses
          </ButtonLink>
        </aside>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
export function Admissions() {
  const term = useQuery({
    queryKey: ["term", "active", "fees"],
    queryFn: () => api<Term & { fees: { name: string; amount: string; applies_to: string; covered_by_free_tuition: boolean }[] }>("/api/enrollment/terms/active/"),
    retry: false,
  });

  const steps = [
    ["Create your portal account", "One account for enrollment, your dashboard and the help desk."],
    ["Start an enrollment application", "Choose your campus, program and student type."],
    ["Fill in your details", "Personal information, guardian and last school attended."],
    ["Pick subjects & sections", "See schedules and live seat availability."],
    ["Upload requirements", "PDF, JPG or PNG — clear scans or phone photos are fine."],
    ["Submit and track", "The Registrar reviews your application. Follow each status on your dashboard."],
  ];
  const reqs = [
    ["Freshmen", ["Notice of admission / admission test result", "Form 138 (report card)", "PSA birth certificate", "Certificate of good moral character", "2x2 ID photo"]],
    ["Transferees", ["Transcript of records or copy of grades", "Honorable dismissal", "PSA birth certificate", "Certificate of good moral character", "2x2 ID photo"]],
    ["Graduate school", ["Transcript of records", "PSA birth certificate", "2x2 ID photo"]],
    ["Continuing students", ["No uploads needed — just pick your subjects"]],
  ] as const;

  return (
    <>
      <PageHeader eyebrow="Admissions" title="Join TUP">
        Admission and enrollment now happen in one place. No separate website, no long lines.
      </PageHeader>
      <div className="container-page space-y-16 py-12">
        <section aria-labelledby="steps">
          <h2 id="steps" className="text-3xl">
            How online enrollment works
          </h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {steps.map(([t, d], i) => (
              <li key={t} className="card flex gap-4 p-5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-700 font-bold text-white">{i + 1}</span>
                <div>
                  <p className="font-semibold">{t}</p>
                  <p className="mt-1 text-sm text-ink-soft">{d}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink to="/enroll">Start enrollment</ButtonLink>
            <ButtonLink to="/register" variant="secondary">
              Create an account
            </ButtonLink>
          </div>
        </section>

        <section aria-labelledby="requirements">
          <h2 id="requirements" className="text-3xl">
            Requirements by student type
          </h2>
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {reqs.map(([who, items]) => (
              <div key={who} className="card p-6">
                <p className="font-display text-xl font-semibold">{who}</p>
                <ul className="mt-3 space-y-2">
                  {items.map((i) => (
                    <li key={i} className="flex gap-2 text-ink-soft">
                      <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-emerald-600" aria-hidden /> {i}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section id="tuition" aria-labelledby="tuition-h" className="scroll-mt-28">
          <h2 id="tuition-h" className="text-3xl">
            Tuition & fees
          </h2>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="card p-6">
              <Badge tone="green">Free higher education</Badge>
              <p className="mt-3 text-lg">
                Qualified undergraduate students are covered by <strong>RA 10931</strong>, the Universal Access to Quality Tertiary Education
                Act, which covers tuition and miscellaneous fees.
              </p>
              <p className="mt-3 text-ink-soft">Your exact assessment is computed automatically when you pick your subjects.</p>
            </div>
            <div className="card p-6">
              <p className="font-display text-xl font-semibold">{term.data ? term.data.label : "Current term"} rates</p>
              {term.isLoading ? (
                <Spinner />
              ) : term.data ? (
                <table className="mt-4 w-full text-left text-[0.95rem]">
                  <tbody className="divide-y divide-stone-100">
                    <tr>
                      <td className="py-2">Tuition per unit</td>
                      <td className="py-2 text-right font-semibold">{formatPeso(term.data.tuition_per_unit)}</td>
                    </tr>
                    {term.data.fees.map((f) => (
                      <tr key={f.name}>
                        <td className="py-2">
                          {f.name}
                          {f.applies_to !== "all" && <span className="ml-1 text-xs text-ink-mute">({f.applies_to} only)</span>}
                        </td>
                        <td className="py-2 text-right font-semibold">{formatPeso(f.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="mt-3 text-ink-mute">Rates will be posted when the next enrollment period opens.</p>
              )}
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
export function Campuses() {
  const { data, isLoading } = useQuery({ queryKey: ["campuses"], queryFn: () => api<Campus[]>("/api/campuses/") });
  return (
    <>
      <PageHeader eyebrow="Campuses" title="One TUP, four campuses" />
      <div className="container-page grid gap-6 py-12 md:grid-cols-2">
        {isLoading && <Spinner />}
        {data?.map((c) => (
          <article key={c.id} className="card p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <h2 className="text-2xl">{c.name}</h2>
              {c.is_main && <Badge tone="maroon">Main campus</Badge>}
            </div>
            {c.description && <p className="mt-3 text-ink-soft">{c.description}</p>}
            <ul className="mt-5 space-y-2.5 text-ink-soft">
              {c.address && (
                <li className="flex gap-2">
                  <MapPin className="mt-1 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                  {c.address}
                </li>
              )}
              {c.email && (
                <li className="flex gap-2">
                  <Mail className="mt-1 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                  <a className="link" href={`mailto:${c.email}`}>
                    {c.email}
                  </a>
                </li>
              )}
              {c.phone && (
                <li className="flex gap-2">
                  <Phone className="mt-1 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                  {c.phone}
                </li>
              )}
              {c.website && (
                <li className="flex gap-2">
                  <Globe className="mt-1 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                  <a className="link" href={c.website} target="_blank" rel="noopener noreferrer">
                    {c.website.replace(/^https?:\/\//, "")}
                  </a>
                </li>
              )}
            </ul>
          </article>
        ))}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
const kindTone = { academic: "maroon", event: "blue", deadline: "gold", holiday: "green" } as const;

export function Calendar() {
  const { data, isLoading } = useQuery({ queryKey: ["events", "all"], queryFn: () => api<EventItem[]>("/api/events/") });
  const byMonth = (data ?? []).reduce<Record<string, EventItem[]>>((acc, e) => {
    const key = new Date(`${e.starts_on}T00:00`).toLocaleString("en-PH", { month: "long", year: "numeric" });
    (acc[key] ??= []).push(e);
    return acc;
  }, {});
  return (
    <>
      <PageHeader eyebrow="Academic calendar" title="Important dates">
        Enrollment periods, start of classes, exams, deadlines and holidays.
      </PageHeader>
      <div className="container-page max-w-4xl space-y-10 py-12">
        {isLoading && <Spinner />}
        {data?.length === 0 && <EmptyState title="No dates posted yet" />}
        {Object.entries(byMonth).map(([month, items]) => (
          <section key={month}>
            <h2 className="text-2xl">{month}</h2>
            <ul className="card mt-4 divide-y divide-stone-100">
              {items.map((e) => (
                <li key={e.id} className="flex flex-col gap-1 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-semibold">{e.title}</p>
                    {e.description && <p className="text-sm text-ink-soft">{e.description}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <Badge tone={kindTone[e.kind]}>{e.kind_label}</Badge>
                    <span className="text-sm font-medium text-ink-soft">{formatRange(e.starts_on, e.ends_on)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
export function Opportunities() {
  const [kind, setKind] = useState<"bid" | "career">("bid");
  const { data, isLoading } = useQuery({
    queryKey: ["opportunities", kind],
    queryFn: () => api<Paginated<Opportunity>>(`/api/opportunities/${qs({ kind })}`),
  });
  return (
    <>
      <PageHeader eyebrow="Procurement & careers" title="Opportunities">
        Bid opportunities posted under RA 9184 and job openings at TUP.
      </PageHeader>
      <div className="container-page max-w-4xl py-12">
        <div role="tablist" className="inline-flex rounded-xl bg-white p-1 ring-1 ring-stone-200">
          {(["bid", "career"] as const).map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={kind === k}
              onClick={() => setKind(k)}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${kind === k ? "bg-brand-700 text-white" : "text-ink-soft"}`}
            >
              {k === "bid" ? "Bid opportunities" : "Careers"}
            </button>
          ))}
        </div>
        <div className="mt-6 space-y-3">
          {isLoading && <Spinner />}
          {data?.results.length === 0 && <EmptyState title="Nothing posted right now" />}
          {data?.results.map((o) => (
            <article key={o.id} className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-semibold">{o.title}</p>
                <p className="mt-1 text-sm text-ink-mute">
                  {o.mode && `${o.mode} · `}Posted {formatDate(o.posted_on)}
                  {o.deadline && ` · Deadline ${formatDate(o.deadline)}`}
                </p>
              </div>
              {o.document_url && (
                <a href={o.document_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
                  View document <ExternalLink className="h-4 w-4" aria-hidden />
                </a>
              )}
            </article>
          ))}
        </div>
      </div>
    </>
  );
}
