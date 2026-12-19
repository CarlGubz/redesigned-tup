import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, Check, CheckCircle2, FileUp, Trash2 } from "lucide-react";
import { api, ApiError, qs } from "../lib/api";
import type { Application, ApplicationListItem, Campus, Paginated, Program, Section, Term } from "../lib/types";
import { formatDate, formatPeso, formatRange } from "../lib/format";
import StatusBadge from "../components/StatusBadge";
import { Badge, Button, ButtonLink, EmptyState, ErrorNote, Field, PageHeader, Spinner } from "../components/ui";

const STEPS = ["Program", "Personal info", "Subjects", "Documents", "Review & submit"] as const;
const STUDENT_TYPES = [
  ["freshman", "New student (freshman)"],
  ["continuing", "Continuing student"],
  ["transferee", "Transferee"],
  ["returnee", "Returnee / shiftee"],
  ["graduate", "Graduate school"],
] as const;

const appKey = (id: number) => ["application", id];

/* ----------------------------------------------------------------------- */
export default function Enroll() {
  const term = useQuery({ queryKey: ["term", "active"], queryFn: () => api<Term>("/api/enrollment/terms/active/"), retry: false });
  const mine = useQuery({
    queryKey: ["applications", "mine"],
    queryFn: () => api<Paginated<ApplicationListItem>>("/api/enrollment/applications/"),
  });
  const current = mine.data?.results.find((a) => term.data && a.term_label === term.data.label && a.status !== "cancelled");

  if (term.isLoading || mine.isLoading) return <Spinner />;
  if (!term.data)
    return (
      <Shell>
        <EmptyState title="Enrollment isn't open yet">Watch the announcements for the next enrollment period.</EmptyState>
      </Shell>
    );

  return (
    <Shell term={term.data}>
      {current ? <Wizard id={current.id} term={term.data} /> : term.data.is_enrollment_open ? <StartForm term={term.data} /> : <Closed term={term.data} />}
    </Shell>
  );
}

function Shell({ term, children }: { term?: Term; children: ReactNode }) {
  return (
    <>
      <PageHeader eyebrow="Online enrollment" title={term ? `Enroll for ${term.label}` : "Online enrollment"}>
        {term && (
          <>
            Enrollment period: <strong>{formatRange(term.enrollment_opens, term.enrollment_closes)}</strong>. Your progress is saved as you go.
          </>
        )}
      </PageHeader>
      <div className="container-page py-10">{children}</div>
    </>
  );
}

function Closed({ term }: { term: Term }) {
  return (
    <EmptyState title="Enrollment is closed">
      The enrollment period for {term.label} is {formatRange(term.enrollment_opens, term.enrollment_closes)}.
    </EmptyState>
  );
}

/* ----------------------------------------------------------------------- */
function useLookups() {
  const programs = useQuery({ queryKey: ["programs", "open"], queryFn: () => api<Program[]>("/api/programs/?is_open_for_enrollment=true") });
  const campuses = useQuery({ queryKey: ["campuses"], queryFn: () => api<Campus[]>("/api/campuses/") });
  return { programs: programs.data ?? [], campuses: campuses.data ?? [] };
}

function ProgramFields({
  value,
  onChange,
}: {
  value: { program: string; campus: string; student_type: string; year_level: string };
  onChange: (k: string, v: string) => void;
}) {
  const { programs, campuses } = useLookups();
  const byCollege = useMemo(() => {
    const m = new Map<string, Program[]>();
    programs.forEach((p) => m.set(p.college_name, [...(m.get(p.college_name) ?? []), p]));
    return [...m.entries()];
  }, [programs]);

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Field label="Campus" htmlFor="campus">
        <select id="campus" className="input" required value={value.campus} onChange={(e) => onChange("campus", e.target.value)}>
          <option value="">Select campus</option>
          {campuses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Student type" htmlFor="stype">
        <select id="stype" className="input" required value={value.student_type} onChange={(e) => onChange("student_type", e.target.value)}>
          <option value="">Select type</option>
          {STUDENT_TYPES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Program" htmlFor="program">
        <select id="program" className="input" required value={value.program} onChange={(e) => onChange("program", e.target.value)}>
          <option value="">Select program</option>
          {byCollege.map(([college, list]) => (
            <optgroup key={college} label={college}>
              {list.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.code})
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </Field>
      <Field label="Year level" htmlFor="year">
        <select id="year" className="input" value={value.year_level} onChange={(e) => onChange("year_level", e.target.value)}>
          {[1, 2, 3, 4, 5].map((y) => (
            <option key={y} value={y}>
              Year {y}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}

function StartForm({ term }: { term: Term }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ program: "", campus: "", student_type: "", year_level: "1" });
  const create = useMutation({
    mutationFn: () =>
      api<Application>("/api/enrollment/applications/", {
        method: "POST",
        body: { ...form, program: Number(form.program), campus: Number(form.campus), year_level: Number(form.year_level), term: term.id },
      }),
    onSuccess: (app) => {
      qc.setQueryData(appKey(app.id), app);
      qc.invalidateQueries({ queryKey: ["applications"] });
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate();
      }}
      className="card mx-auto max-w-3xl space-y-6 p-6 sm:p-8"
    >
      <div>
        <h2 className="text-2xl">Let's get started</h2>
        <p className="mt-1 text-ink-soft">Choose where and what you're enrolling in. You can change this until you submit.</p>
      </div>
      <ProgramFields value={form} onChange={(k, v) => setForm((f) => ({ ...f, [k]: v }))} />
      <ErrorNote error={create.error} />
      <Button type="submit" loading={create.isPending}>
        Start my application
      </Button>
    </form>
  );
}

/* ----------------------------------------------------------------------- */
function Wizard({ id, term }: { id: number; term: Term }) {
  const { data: app, isLoading } = useQuery({ queryKey: appKey(id), queryFn: () => api<Application>(`/api/enrollment/applications/${id}/`) });
  const [step, setStep] = useState(0);

  if (isLoading || !app) return <Spinner />;
  if (!app.is_editable) return <Submitted app={app} />;

  const done = [
    true,
    Boolean(app.birth_date && app.address && app.contact_number && app.guardian_name),
    app.selected_sections.length > 0,
    app.required_documents.every((r) => app.documents.some((d) => d.doc_type === r.doc_type && d.review_status !== "rejected")),
    false,
  ];

  return (
    <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside>
        <div className="card p-4 lg:sticky lg:top-28">
          <div className="mb-3 flex items-center justify-between px-2">
            <span className="font-mono text-sm text-ink-mute">{app.reference_no}</span>
            <StatusBadge status={app.status} label={app.status_label} />
          </div>
          <ol className="flex gap-1 overflow-x-auto lg:flex-col">
            {STEPS.map((s, i) => (
              <li key={s}>
                <button
                  onClick={() => setStep(i)}
                  aria-current={step === i ? "step" : undefined}
                  className={`flex w-full items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-left font-semibold ${
                    step === i ? "bg-brand-50 text-brand-700" : "text-ink-soft hover:bg-stone-50"
                  }`}
                >
                  <span
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm ${
                      done[i] && i !== step ? "bg-emerald-600 text-white" : step === i ? "bg-brand-700 text-white" : "bg-stone-200 text-ink-soft"
                    }`}
                  >
                    {done[i] && i !== step ? <Check className="h-4 w-4" aria-label="done" /> : i + 1}
                  </span>
                  {s}
                </button>
              </li>
            ))}
          </ol>
        </div>
      </aside>

      <div className="min-w-0">
        {app.status === "for_revision" && app.remarks && (
          <div className="mb-6 flex gap-3 rounded-2xl bg-amber-50 p-4 text-amber-900 ring-1 ring-amber-200" role="alert">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            <div>
              <p className="font-semibold">The Registrar asked for changes</p>
              <p className="mt-1">{app.remarks}</p>
            </div>
          </div>
        )}
        {step === 0 && <StepProgram app={app} onNext={() => setStep(1)} />}
        {step === 1 && <StepPersonal app={app} onNext={() => setStep(2)} />}
        {step === 2 && <StepSubjects app={app} term={term} onNext={() => setStep(3)} />}
        {step === 3 && <StepDocuments app={app} onNext={() => setStep(4)} />}
        {step === 4 && <StepReview app={app} goTo={setStep} />}
      </div>
    </div>
  );
}

function useSaveApp(app: Application) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<Record<string, unknown>>) => api<Application>(`/api/enrollment/applications/${app.id}/`, { method: "PATCH", body }),
    onSuccess: (data) => {
      qc.setQueryData(appKey(app.id), data);
      qc.invalidateQueries({ queryKey: ["applications"] });
    },
  });
}

function StepCard({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <section className="card animate-fade-up p-6 sm:p-8">
      <h2 className="text-2xl">{title}</h2>
      {desc && <p className="mt-1 text-ink-soft">{desc}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

function StepProgram({ app, onNext }: { app: Application; onNext: () => void }) {
  const save = useSaveApp(app);
  const [form, setForm] = useState({
    program: String(app.program),
    campus: String(app.campus),
    student_type: app.student_type,
    year_level: String(app.year_level),
  });
  const changedProgram = form.program !== String(app.program);
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      { program: Number(form.program), campus: Number(form.campus), student_type: form.student_type, year_level: Number(form.year_level) },
      { onSuccess: onNext },
    );
  };
  return (
    <StepCard title="Program & campus">
      <form onSubmit={onSubmit} className="space-y-6">
        <ProgramFields value={form} onChange={(k, v) => setForm((f) => ({ ...f, [k]: v }))} />
        {changedProgram && app.selected_sections.length > 0 && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Changing your program will clear the subjects you selected.</p>
        )}
        <ErrorNote error={save.error} />
        <Button type="submit" loading={save.isPending}>
          Save and continue
        </Button>
      </form>
    </StepCard>
  );
}

function StepPersonal({ app, onNext }: { app: Application; onNext: () => void }) {
  const save = useSaveApp(app);
  const [f, setF] = useState({
    middle_name: app.middle_name,
    birth_date: app.birth_date ?? "",
    sex: app.sex,
    address: app.address,
    contact_number: app.contact_number,
    guardian_name: app.guardian_name,
    guardian_contact: app.guardian_contact,
    last_school_attended: app.last_school_attended,
    lrn: app.lrn,
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const needsSchool = ["freshman", "transferee"].includes(app.student_type);

  return (
    <StepCard title="Personal information" desc={`Signed in as ${app.student.full_name} (${app.student.email}).`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({ ...f, birth_date: f.birth_date || null }, { onSuccess: onNext });
        }}
        className="grid gap-5 md:grid-cols-2"
      >
        <Field label="Middle name" htmlFor="mid">
          <input id="mid" className="input" value={f.middle_name} onChange={set("middle_name")} />
        </Field>
        <Field label="Date of birth" htmlFor="dob">
          <input id="dob" type="date" className="input" required value={f.birth_date} onChange={set("birth_date")} />
        </Field>
        <Field label="Sex" htmlFor="sex">
          <select id="sex" className="input" required value={f.sex} onChange={set("sex")}>
            <option value="">Select</option>
            <option value="female">Female</option>
            <option value="male">Male</option>
          </select>
        </Field>
        <Field label="Mobile number" htmlFor="mobile">
          <input id="mobile" type="tel" className="input" required value={f.contact_number} onChange={set("contact_number")} placeholder="09XX XXX XXXX" />
        </Field>
        <div className="md:col-span-2">
          <Field label="Home address" htmlFor="addr">
            <input id="addr" className="input" required value={f.address} onChange={set("address")} autoComplete="street-address" />
          </Field>
        </div>
        <Field label="Parent / guardian name" htmlFor="gname">
          <input id="gname" className="input" required value={f.guardian_name} onChange={set("guardian_name")} />
        </Field>
        <Field label="Parent / guardian mobile" htmlFor="gcontact">
          <input id="gcontact" type="tel" className="input" required value={f.guardian_contact} onChange={set("guardian_contact")} />
        </Field>
        <Field label={`Last school attended${needsSchool ? "" : " (optional)"}`} htmlFor="school">
          <input id="school" className="input" required={needsSchool} value={f.last_school_attended} onChange={set("last_school_attended")} />
        </Field>
        <Field label="LRN (optional)" htmlFor="lrn" hint="12-digit Learner Reference Number from DepEd">
          <input id="lrn" className="input" inputMode="numeric" maxLength={20} value={f.lrn} onChange={set("lrn")} />
        </Field>
        <div className="md:col-span-2">
          <ErrorNote error={save.error} />
          <Button type="submit" loading={save.isPending} className="mt-2">
            Save and continue
          </Button>
        </div>
      </form>
    </StepCard>
  );
}

function StepSubjects({ app, term, onNext }: { app: Application; term: Term; onNext: () => void }) {
  const qc = useQueryClient();
  const sections = useQuery({
    queryKey: ["sections", app.program, app.year_level],
    queryFn: () => api<Section[]>(`/api/enrollment/sections/${qs({ program: app.program, year_level: app.year_level })}`),
  });
  const [picked, setPicked] = useState<Record<string, number | null>>({});
  useEffect(() => {
    setPicked(Object.fromEntries(app.selected_sections.map((s) => [s.subject_code, s.id])));
  }, [app.selected_sections]);

  const bySubject = useMemo(() => {
    const m = new Map<string, Section[]>();
    sections.data?.forEach((s) => m.set(s.subject_code, [...(m.get(s.subject_code) ?? []), s]));
    return [...m.entries()];
  }, [sections.data]);

  const chosen = (sections.data ?? []).filter((s) => picked[s.subject_code] === s.id);
  const units = chosen.reduce((sum, s) => sum + Number(s.units), 0);
  const over = units > Number(term.max_units);

  const save = useMutation({
    mutationFn: () =>
      api<Application>(`/api/enrollment/applications/${app.id}/sections/`, { method: "PUT", body: { section_ids: chosen.map((s) => s.id) } }),
    onSuccess: (data) => {
      qc.setQueryData(appKey(app.id), data);
      onNext();
    },
  });

  const blockFill = (block: string) => {
    const next: Record<string, number | null> = {};
    bySubject.forEach(([code, list]) => {
      const match = list.find((s) => s.code.endsWith(block) && s.seats_left > 0);
      next[code] = match ? match.id : picked[code] ?? null;
    });
    setPicked(next);
  };

  return (
    <StepCard title="Subjects & sections" desc={`Year ${app.year_level} offerings for ${app.program_code}. Pick one section per subject.`}>
      {sections.isLoading ? (
        <Spinner />
      ) : bySubject.length === 0 ? (
        <EmptyState title="No sections posted yet">The Registrar hasn't opened sections for your program and year level. Check back soon.</EmptyState>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-ink-mute">Quick fill:</span>
            {["A", "B"].map((b) => (
              <button key={b} type="button" onClick={() => blockFill(b)} className="rounded-full bg-stone-100 px-3 py-1 font-semibold hover:bg-stone-200">
                Block {b}
              </button>
            ))}
            <button type="button" onClick={() => setPicked({})} className="rounded-full px-3 py-1 font-semibold text-ink-mute hover:bg-stone-100">
              Clear
            </button>
          </div>
          <div className="space-y-3">
            {bySubject.map(([code, list]) => (
              <fieldset key={code} className="rounded-2xl ring-1 ring-stone-200">
                <legend className="sr-only">{code}</legend>
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-stone-100 px-4 py-3">
                  <p>
                    <span className="font-mono font-semibold">{code}</span> <span className="text-ink-soft">{list[0].subject_title}</span>
                  </p>
                  <span className="text-sm text-ink-mute">{list[0].units} units</span>
                </div>
                <div className="grid gap-2 p-3 sm:grid-cols-2">
                  {list.map((s) => {
                    const full = s.seats_left <= 0 && picked[code] !== s.id;
                    return (
                      <label
                        key={s.id}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 ring-1 ${
                          picked[code] === s.id ? "bg-brand-50 ring-brand-300" : "ring-stone-200 hover:ring-brand-200"
                        } ${full ? "cursor-not-allowed opacity-50" : ""}`}
                      >
                        <input
                          type="radio"
                          name={code}
                          className="mt-1 accent-brand-700"
                          disabled={full}
                          checked={picked[code] === s.id}
                          onChange={() => setPicked((p) => ({ ...p, [code]: s.id }))}
                        />
                        <span className="text-sm">
                          <span className="block font-semibold">{s.code}</span>
                          <span className="block text-ink-soft">
                            {s.schedule || "Schedule TBA"} · {s.room || "Room TBA"}
                          </span>
                          <span className={`block ${s.seats_left < 5 ? "text-red-700" : "text-ink-mute"}`}>
                            {full ? "Full" : `${s.seats_left} of ${s.capacity} seats left`}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                {picked[code] && (
                  <div className="px-4 pb-3">
                    <button type="button" className="text-sm font-semibold text-ink-mute hover:text-red-700" onClick={() => setPicked((p) => ({ ...p, [code]: null }))}>
                      Don't take this subject
                    </button>
                  </div>
                )}
              </fieldset>
            ))}
          </div>
          <div className="sticky bottom-0 mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white/95 p-4 ring-1 ring-stone-200 backdrop-blur">
            <p className={over ? "font-semibold text-red-700" : "text-ink-soft"}>
              <strong>{chosen.length}</strong> subjects · <strong>{units}</strong> / {Number(term.max_units)} units
            </p>
            <Button onClick={() => save.mutate()} loading={save.isPending} disabled={over || chosen.length === 0}>
              Save subjects
            </Button>
          </div>
          <div className="mt-3">
            <ErrorNote error={save.error} />
          </div>
        </>
      )}
    </StepCard>
  );
}

function StepDocuments({ app, onNext }: { app: Application; onNext: () => void }) {
  const qc = useQueryClient();
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: appKey(app.id) });

  async function upload(docType: string, file: File) {
    setError(null);
    if (file.size > 5 * 1024 * 1024) return setError(new Error("File is larger than 5 MB. Please compress it or take a smaller photo."));
    const fd = new FormData();
    fd.append("doc_type", docType);
    fd.append("file", file);
    setUploading(docType);
    try {
      await api(`/api/enrollment/applications/${app.id}/documents/`, { method: "POST", body: fd });
      await refresh();
    } catch (e) {
      setError(e);
    } finally {
      setUploading(null);
    }
  }

  async function remove(docId: number) {
    await api(`/api/enrollment/applications/${app.id}/documents/${docId}/`, { method: "DELETE" });
    refresh();
  }

  const rows = app.required_documents.length ? app.required_documents : [];

  return (
    <StepCard title="Upload requirements" desc="PDF, JPG or PNG up to 5 MB each. Clear phone photos are accepted.">
      {rows.length === 0 && <p className="mb-6 rounded-xl bg-emerald-50 px-4 py-3 text-emerald-900">No documents are required for your student type.</p>}
      <ul className="space-y-3">
        {rows.map((r) => {
          const doc = app.documents.find((d) => d.doc_type === r.doc_type);
          return (
            <li key={r.doc_type} className="flex flex-col gap-3 rounded-2xl p-4 ring-1 ring-stone-200 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-semibold">{r.label}</p>
                {doc ? (
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden />
                    <a href={doc.url} target="_blank" rel="noopener noreferrer" className="truncate underline">
                      {doc.original_name || "Uploaded file"}
                    </a>
                    {doc.review_status === "rejected" && <Badge tone="red">Rejected{doc.review_note ? `: ${doc.review_note}` : ""}</Badge>}
                    {doc.review_status === "verified" && <Badge tone="green">Verified</Badge>}
                  </p>
                ) : (
                  <p className="mt-0.5 text-sm text-ink-mute">Not uploaded yet</p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {doc && (
                  <button onClick={() => remove(doc.id)} className="grid h-10 w-10 place-items-center rounded-xl text-ink-mute hover:bg-red-50 hover:text-red-700" aria-label={`Remove ${r.label}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold ring-1 ring-stone-300 hover:bg-stone-50">
                  <FileUp className="h-4 w-4" aria-hidden />
                  {uploading === r.doc_type ? "Uploading…" : doc ? "Replace" : "Upload"}
                  <input
                    type="file"
                    className="sr-only"
                    accept=".pdf,.jpg,.jpeg,.png"
                    disabled={uploading !== null}
                    onChange={(e) => e.target.files?.[0] && upload(r.doc_type, e.target.files[0])}
                  />
                </label>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-4">
        <ErrorNote error={error} />
      </div>
      <Button className="mt-6" onClick={onNext}>
        Continue to review
      </Button>
    </StepCard>
  );
}

function AssessmentTable({ app }: { app: Application }) {
  const a = app.assessment;
  return (
    <table className="w-full text-left text-[0.95rem]">
      <tbody className="divide-y divide-stone-100">
        <tr>
          <td className="py-2">
            Tuition ({a.total_units} units × {formatPeso(Number(a.tuition) / Math.max(Number(a.total_units), 1))})
          </td>
          <td className="py-2 text-right">{formatPeso(a.tuition)}</td>
        </tr>
        {a.fees.map((f) => (
          <tr key={f.name}>
            <td className="py-2">
              {f.name} {f.covered && <span className="text-xs text-emerald-700">(covered)</span>}
            </td>
            <td className="py-2 text-right">{formatPeso(f.amount)}</td>
          </tr>
        ))}
        {a.free_tuition_applied && (
          <tr className="text-emerald-700">
            <td className="py-2">Less: Free Higher Education (RA 10931)</td>
            <td className="py-2 text-right">−{formatPeso(a.subsidy)}</td>
          </tr>
        )}
        <tr className="font-bold">
          <td className="py-3">Amount due</td>
          <td className="py-3 text-right text-lg text-brand-700">{formatPeso(a.total_due)}</td>
        </tr>
      </tbody>
    </table>
  );
}

function StepReview({ app, goTo }: { app: Application; goTo: (n: number) => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [agree, setAgree] = useState(false);
  const submit = useMutation({
    mutationFn: () => api<Application>(`/api/enrollment/applications/${app.id}/submit/`, { method: "POST" }),
    onSuccess: (data) => {
      qc.setQueryData(appKey(app.id), data);
      qc.invalidateQueries({ queryKey: ["applications"] });
      navigate("/dashboard?submitted=1");
    },
  });
  const serverErrors = submit.error instanceof ApiError ? ((submit.error.data as { errors?: string[] })?.errors ?? []) : [];

  return (
    <StepCard title="Review & submit">
      {app.missing_requirements.length > 0 && (
        <div className="mb-6 rounded-2xl bg-amber-50 p-4 text-amber-900 ring-1 ring-amber-200" role="alert">
          <p className="font-semibold">Before you can submit:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {app.missing_requirements.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {[
          ["Program", `${app.program_name} (${app.program_code})`, 0],
          ["Campus", app.campus_name, 0],
          ["Student type", app.student_type_label, 0],
          ["Year level", `Year ${app.year_level}`, 0],
          ["Birth date", formatDate(app.birth_date), 1],
          ["Mobile", app.contact_number || "—", 1],
          ["Address", app.address || "—", 1],
          ["Guardian", app.guardian_name ? `${app.guardian_name} · ${app.guardian_contact}` : "—", 1],
        ].map(([k, v, s]) => (
          <div key={k as string}>
            <dt className="text-sm font-semibold text-ink-mute">{k}</dt>
            <dd className="flex items-baseline justify-between gap-2">
              <span>{v}</span>
              <button className="text-sm font-semibold text-brand-700" onClick={() => goTo(s as number)}>
                Edit
              </button>
            </dd>
          </div>
        ))}
      </dl>

      <h3 className="mt-8 text-xl">Subjects</h3>
      <div className="mt-3 overflow-x-auto rounded-2xl ring-1 ring-stone-200">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="bg-stone-50 text-ink-mute">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Code</th>
              <th className="px-4 py-2.5 font-semibold">Title</th>
              <th className="px-4 py-2.5 font-semibold">Section</th>
              <th className="px-4 py-2.5 font-semibold">Schedule</th>
              <th className="px-4 py-2.5 text-right font-semibold">Units</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {app.selected_sections.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-2.5 font-mono">{s.subject_code}</td>
                <td className="px-4 py-2.5">{s.subject_title}</td>
                <td className="px-4 py-2.5">{s.code}</td>
                <td className="px-4 py-2.5">{s.schedule}</td>
                <td className="px-4 py-2.5 text-right">{s.units}</td>
              </tr>
            ))}
            {app.selected_sections.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-ink-mute">
                  No subjects selected.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <h3 className="mt-8 text-xl">Assessment of fees</h3>
      <div className="mt-3 rounded-2xl p-4 ring-1 ring-stone-200">
        <AssessmentTable app={app} />
      </div>

      <label className="mt-8 flex items-start gap-3">
        <input type="checkbox" className="mt-1.5 h-4 w-4 accent-brand-700" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span className="text-ink-soft">
          I certify that the information and documents I submitted are true and correct, and I consent to TUP processing my personal data for
          enrollment under the Data Privacy Act of 2012.
        </span>
      </label>
      <div className="mt-4">
        {serverErrors.length > 1 ? (
          <ul role="alert" className="list-disc space-y-1 rounded-xl bg-red-50 py-3 pl-8 pr-4 text-sm text-red-800 ring-1 ring-red-200">
            {serverErrors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : (
          <ErrorNote error={submit.error} />
        )}
      </div>
      <Button className="mt-6" onClick={() => submit.mutate()} loading={submit.isPending} disabled={!agree || app.missing_requirements.length > 0}>
        Submit application
      </Button>
    </StepCard>
  );
}

/* ----------------------------------------------------------------------- */
export function Submitted({ app }: { app: Application }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="card p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-sm text-ink-mute">{app.reference_no}</p>
            <h2 className="mt-1 text-2xl">
              {app.program_name} · {app.campus_name}
            </h2>
          </div>
          <StatusBadge status={app.status} label={app.status_label} />
        </div>
        {app.remarks && <p className="mt-4 rounded-xl bg-stone-50 px-4 py-3 text-ink-soft">Registrar: {app.remarks}</p>}
        <ol className="mt-6 space-y-3 border-l-2 border-stone-200 pl-5">
          {app.logs.map((l, i) => (
            <li key={i} className="relative">
              <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full bg-brand-700 ring-4 ring-white" aria-hidden />
              <p className="font-semibold capitalize">{l.to_status.replace(/_/g, " ")}</p>
              <p className="text-sm text-ink-mute">
                {formatDate(l.created_at)}
                {l.note && ` · ${l.note}`}
              </p>
            </li>
          ))}
        </ol>
      </div>
      <div className="card p-6 sm:p-8">
        <h3 className="text-xl">Assessment</h3>
        <div className="mt-3">
          <AssessmentTable app={app} />
        </div>
      </div>
      <div className="flex gap-3">
        <ButtonLink to="/dashboard">Go to dashboard</ButtonLink>
        <Link to="/contact" className="inline-flex items-center px-3 font-semibold text-brand-700">
          Questions? Contact the Registrar
        </Link>
      </div>
    </div>
  );
}
