import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { useMemo, useState } from "react";
import { ArrowLeft, Clock, Search } from "lucide-react";
import { api } from "../lib/api";
import type { College, Program } from "../lib/types";
import { Badge, ButtonLink, EmptyState, PageHeader, Spinner } from "../components/ui";

const levelLabel: Record<Program["level"], string> = { undergraduate: "Undergraduate", graduate: "Graduate", eteeap: "ETEEAP" };

function ProgramRow({ p }: { p: Program }) {
  return (
    <li className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-semibold">{p.name}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-mute">
          <span className="font-mono">{p.code}</span>
          <Badge tone={p.level === "graduate" ? "blue" : "maroon"}>{levelLabel[p.level]}</Badge>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden /> {p.duration_years} years
          </span>
        </div>
      </div>
      {p.is_open_for_enrollment ? <Badge tone="green">Open for enrollment</Badge> : <Badge>Not accepting enrollees</Badge>}
    </li>
  );
}

export function Academics() {
  const colleges = useQuery({ queryKey: ["colleges"], queryFn: () => api<College[]>("/api/colleges/") });
  const programs = useQuery({ queryKey: ["programs"], queryFn: () => api<Program[]>("/api/programs/") });
  const [q, setQ] = useState("");
  const [level, setLevel] = useState<"" | Program["level"]>("");

  const filtered = useMemo(() => {
    const term = q.toLowerCase();
    return (programs.data ?? []).filter(
      (p) => (!level || p.level === level) && (!term || p.name.toLowerCase().includes(term) || p.code.toLowerCase().includes(term)),
    );
  }, [programs.data, q, level]);

  return (
    <>
      <PageHeader eyebrow="Academics" title="Colleges & programs">
        Find a program across TUP's colleges. Filter by level or search by name.
      </PageHeader>
      <div className="container-page py-10">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {colleges.data?.map((c) => (
            <Link key={c.id} to={`/academics/${c.slug}`} className="card group overflow-hidden hover:shadow-lift">
              <div className="h-1.5" style={{ backgroundColor: c.accent_color }} />
              <div className="p-5">
                <p className="text-sm font-bold" style={{ color: c.accent_color }}>
                  {c.acronym}
                </p>
                <p className="mt-1 font-display text-xl font-semibold leading-snug group-hover:text-brand-700">{c.name}</p>
                <p className="mt-2 text-sm text-ink-mute">{c.program_count} programs</p>
              </div>
            </Link>
          ))}
        </div>

        <section className="card mt-12 p-6 sm:p-8" aria-labelledby="all-programs">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <h2 id="all-programs" className="text-2xl">
              All programs
            </h2>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" aria-hidden />
                <label htmlFor="prog-q" className="sr-only">
                  Search programs
                </label>
                <input id="prog-q" className="input pl-9 sm:w-72" placeholder="Search programs" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <label htmlFor="prog-level" className="sr-only">
                Level
              </label>
              <select id="prog-level" className="input sm:w-48" value={level} onChange={(e) => setLevel(e.target.value as typeof level)}>
                <option value="">All levels</option>
                <option value="undergraduate">Undergraduate</option>
                <option value="graduate">Graduate</option>
                <option value="eteeap">ETEEAP</option>
              </select>
            </div>
          </div>
          {programs.isLoading ? (
            <Spinner />
          ) : (
            <ul className="mt-4 divide-y divide-stone-100">
              {filtered.map((p) => (
                <ProgramRow key={p.id} p={p} />
              ))}
              {filtered.length === 0 && <li className="py-8 text-center text-ink-mute">No programs match your filters.</li>}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

export function CollegeDetail() {
  const { slug } = useParams();
  const { data: c, isLoading } = useQuery({ queryKey: ["college", slug], queryFn: () => api<College>(`/api/colleges/${slug}/`) });
  if (isLoading) return <Spinner />;
  if (!c)
    return (
      <div className="container-page py-16">
        <EmptyState title="College not found" />
      </div>
    );
  return (
    <>
      <header className="text-white" style={{ backgroundColor: c.accent_color }}>
        <div className="container-page py-12">
          <Link to="/academics" className="inline-flex items-center gap-1.5 text-sm font-semibold text-white/80 hover:text-white">
            <ArrowLeft className="h-4 w-4" aria-hidden /> All colleges
          </Link>
          <p className="mt-6 text-sm font-bold uppercase tracking-widest text-white/80">{c.acronym}</p>
          <h1 className="mt-1 text-4xl text-white sm:text-5xl">{c.name}</h1>
          {c.dean && <p className="mt-3 text-white/85">Dean: {c.dean}</p>}
        </div>
      </header>
      <div className="container-page grid gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section>
          {c.description && <p className="text-lg text-ink-soft">{c.description}</p>}
          <h2 className="mt-8 text-2xl">Programs offered</h2>
          <ul className="card mt-4 divide-y divide-stone-100 px-6">
            {c.programs?.map((p) => (
              <ProgramRow key={p.id} p={p} />
            ))}
          </ul>
        </section>
        <aside className="card h-fit p-6">
          <p className="font-display text-lg font-semibold">Interested?</p>
          <p className="mt-2 text-sm text-ink-soft">Check the admission requirements, then enroll online once you're admitted.</p>
          <div className="mt-4 grid gap-2">
            <ButtonLink to="/admissions">Admission steps</ButtonLink>
            <ButtonLink to="/enroll" variant="secondary">
              Enroll online
            </ButtonLink>
          </div>
          {c.email && (
            <a href={`mailto:${c.email}`} className="link mt-4 inline-block text-sm">
              {c.email}
            </a>
          )}
        </aside>
      </div>
    </>
  );
}
