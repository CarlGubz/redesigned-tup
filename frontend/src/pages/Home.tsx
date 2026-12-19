import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import {
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  HandCoins,
  LifeBuoy,
  MapPin,
  Search,
  TriangleAlert,
} from "lucide-react";
import { api, qs } from "../lib/api";
import type { Campus, College, EventItem, Paginated, Post, Stats, Term } from "../lib/types";
import { formatDate, formatRange } from "../lib/format";
import PostCard, { CoverFallback } from "../components/PostCard";
import { ButtonLink, Spinner } from "../components/ui";

const quickLinks = [
  { to: "/enroll", label: "Enroll online", desc: "Freshmen, continuing & transferees", icon: ClipboardCheck },
  { to: "/admissions", label: "Admissions", desc: "Requirements and how to apply", icon: GraduationCap },
  { to: "/admissions#tuition", label: "Tuition & scholarships", desc: "Free higher education & grants", icon: HandCoins },
  { to: "/calendar", label: "Academic calendar", desc: "Enrollment, classes, exams", icon: CalendarDays },
  { to: "/academics", label: "Programs", desc: "Browse all colleges", icon: BookOpenCheck },
  { to: "/contact", label: "Help desk", desc: "Send a concern to any office", icon: LifeBuoy },
];

function SectionTitle({ eyebrow, title, to, cta }: { eyebrow: string; title: string; to?: string; cta?: string }) {
  return (
    <div className="mb-8 flex items-end justify-between gap-4">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="mt-2 text-3xl sm:text-4xl">{title}</h2>
      </div>
      {to && (
        <Link to={to} className="hidden shrink-0 items-center gap-1 font-semibold text-brand-700 hover:gap-2 sm:flex">
          {cta} <ArrowRight className="h-4 w-4 transition-all" aria-hidden />
        </Link>
      )}
    </div>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");

  const featured = useQuery({ queryKey: ["posts", "featured"], queryFn: () => api<Paginated<Post>>(`/api/posts/${qs({ is_featured: true })}`) });
  const news = useQuery({ queryKey: ["posts", "news"], queryFn: () => api<Paginated<Post>>(`/api/posts/${qs({ category: "news" })}`) });
  const advisories = useQuery({
    queryKey: ["posts", "advisories"],
    queryFn: async () => {
      const [a, b] = await Promise.all([
        api<Paginated<Post>>(`/api/posts/${qs({ category: "advisory" })}`),
        api<Paginated<Post>>(`/api/posts/${qs({ category: "announcement" })}`),
      ]);
      return [...a.results, ...b.results].sort((x, y) => Number(y.is_pinned) - Number(x.is_pinned) || y.published_at.localeCompare(x.published_at)).slice(0, 5);
    },
  });
  const events = useQuery({ queryKey: ["events", "upcoming"], queryFn: () => api<EventItem[]>("/api/events/?upcoming=true") });
  const colleges = useQuery({ queryKey: ["colleges"], queryFn: () => api<College[]>("/api/colleges/") });
  const campuses = useQuery({ queryKey: ["campuses"], queryFn: () => api<Campus[]>("/api/campuses/") });
  const stats = useQuery({ queryKey: ["stats"], queryFn: () => api<Stats>("/api/stats/") });
  const term = useQuery({ queryKey: ["term", "active"], queryFn: () => api<Term>("/api/enrollment/terms/active/"), retry: false });

  const hero = featured.data?.results[0];
  const pinned = advisories.data?.find((p) => p.is_pinned);

  return (
    <>
      {/* Pinned advisory banner */}
      {pinned && (
        <div className="bg-gold-400">
          <Link to={`/news/${pinned.slug}`} className="container-page flex items-center gap-3 py-2.5 text-sm font-semibold text-ink">
            <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
            <span className="truncate">{pinned.title}</span>
            <ArrowRight className="ml-auto h-4 w-4 shrink-0" aria-hidden />
          </Link>
        </div>
      )}

      {/* Hero */}
      <section className="relative overflow-hidden bg-brand-800 text-white">
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)", backgroundSize: "22px 22px" }}
          aria-hidden
        />
        <div className="container-page relative grid gap-10 py-14 lg:grid-cols-[1.15fr_1fr] lg:py-20">
          <div className="flex flex-col justify-center">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-gold-300">Excellence · Integrity · Service</p>
            <h1 className="mt-4 font-display text-4xl font-bold leading-[1.1] text-white sm:text-5xl lg:text-6xl">
              Everything TUP, <span className="text-gold-400">in one place.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-brand-100">
              News, advisories, admissions and online enrollment for all four campuses — no more hopping between websites.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                navigate(`/search${qs({ q })}`);
              }}
              className="mt-8 flex max-w-xl items-center gap-2 rounded-2xl bg-white p-2 shadow-lift"
              role="search"
            >
              <Search className="ml-2 h-5 w-5 shrink-0 text-ink-mute" aria-hidden />
              <label htmlFor="hero-search" className="sr-only">
                Search the university website
              </label>
              <input
                id="hero-search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search programs, offices, news…"
                className="min-w-0 flex-1 bg-transparent px-1 py-2 text-base text-ink placeholder:text-stone-400 focus:outline-none"
              />
              <button className="rounded-xl bg-brand-700 px-5 py-2.5 font-semibold text-white hover:bg-brand-800">Search</button>
            </form>

            {term.data && (
              <div className="mt-6 inline-flex max-w-xl flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-white/10 px-4 py-3 text-sm ring-1 ring-white/15">
                <span className={`h-2.5 w-2.5 rounded-full ${term.data.is_enrollment_open ? "bg-emerald-400" : "bg-stone-400"}`} aria-hidden />
                <span className="font-semibold">{term.data.is_enrollment_open ? "Enrollment is open" : "Enrollment is closed"}</span>
                <span className="text-brand-100">
                  {term.data.label} · {formatRange(term.data.enrollment_opens, term.data.enrollment_closes)}
                </span>
                {term.data.is_enrollment_open && (
                  <Link to="/enroll" className="font-semibold text-gold-300 underline underline-offset-4">
                    Enroll now
                  </Link>
                )}
              </div>
            )}
          </div>

          {hero ? (
            <Link to={`/news/${hero.slug}`} className="group overflow-hidden rounded-3xl bg-white text-ink shadow-lift">
              {hero.cover ? (
                <img src={hero.cover} alt="" className="aspect-[16/10] w-full object-cover" />
              ) : (
                <CoverFallback category={hero.category} className="aspect-[16/10] w-full" />
              )}
              <div className="p-6">
                <p className="eyebrow">Featured · {formatDate(hero.published_at)}</p>
                <h2 className="mt-2 text-2xl leading-snug group-hover:text-brand-700">{hero.title}</h2>
                <p className="mt-2 line-clamp-2 text-ink-soft">{hero.excerpt.replace(/[*_#>]/g, "")}</p>
              </div>
            </Link>
          ) : (
            <div className="hidden lg:block" />
          )}
        </div>
      </section>

      {/* Quick links */}
      <section aria-label="Quick links" className="container-page -mt-8 relative z-10">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {quickLinks.map(({ to, label, desc, icon: Icon }) => (
            <Link key={to} to={to} className="card group p-4 transition-all hover:-translate-y-0.5 hover:shadow-lift">
              <Icon className="h-6 w-6 text-brand-700" aria-hidden />
              <p className="mt-3 font-semibold leading-tight text-ink group-hover:text-brand-700">{label}</p>
              <p className="mt-1 text-sm leading-snug text-ink-mute">{desc}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Advisories + calendar */}
      <section className="container-page mt-20 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        <div className="card p-6 sm:p-8">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl">Announcements & advisories</h2>
            <Link to="/news?category=advisory" className="text-sm font-semibold text-brand-700">
              View all
            </Link>
          </div>
          <div className="mt-4 divide-y divide-stone-100">
            {advisories.isLoading && <Spinner />}
            {advisories.data?.map((p) => <PostCard key={p.id} post={p} compact />)}
            {advisories.data?.length === 0 && <p className="py-6 text-ink-mute">No advisories right now.</p>}
          </div>
        </div>
        <div className="card p-6 sm:p-8">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl">Coming up</h2>
            <Link to="/calendar" className="text-sm font-semibold text-brand-700">
              Calendar
            </Link>
          </div>
          <ol className="mt-5 space-y-4">
            {events.data?.slice(0, 5).map((e) => (
              <li key={e.id} className="flex gap-4">
                <div className="w-14 shrink-0 rounded-xl bg-brand-50 py-2 text-center text-brand-700">
                  <p className="text-xs font-bold uppercase">{new Date(`${e.starts_on}T00:00`).toLocaleString("en", { month: "short" })}</p>
                  <p className="font-display text-xl font-bold leading-none">{new Date(`${e.starts_on}T00:00`).getDate()}</p>
                </div>
                <div>
                  <p className="font-semibold leading-snug">{e.title}</p>
                  <p className="text-sm text-ink-mute">{formatRange(e.starts_on, e.ends_on)}</p>
                </div>
              </li>
            ))}
            {events.data?.length === 0 && <p className="text-ink-mute">No upcoming dates.</p>}
          </ol>
        </div>
      </section>

      {/* News */}
      <section className="container-page mt-20">
        <SectionTitle eyebrow="TUP Headlines" title="Latest news" to="/news" cta="All news" />
        {news.isLoading ? (
          <Spinner />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {news.data?.results.slice(0, 6).map((p) => <PostCard key={p.id} post={p} />)}
          </div>
        )}
      </section>

      {/* Stats */}
      {stats.data && (
        <section className="mt-20 bg-white py-14">
          <dl className="container-page flex flex-wrap justify-center gap-x-16 gap-y-8 text-center sm:gap-x-24">
            {[
              ["Campuses", stats.data.campuses],
              ["Colleges", stats.data.colleges],
              ["Degree programs", stats.data.programs],
              [stats.data.enrolled_students ? "Enrolled students" : "Full-time faculty", stats.data.enrolled_students || stats.data.full_time_faculty],
            ]
              .filter(([, v]) => Number(v) > 0)
              .map(([label, value]) => (
                <div key={label as string}>
                  <dt className="text-sm font-semibold uppercase tracking-widest text-ink-mute">{label}</dt>
                  <dd className="mt-2 font-display text-5xl font-bold text-brand-700">{Number(value).toLocaleString()}</dd>
                </div>
              ))}
          </dl>
        </section>
      )}

      {/* Colleges */}
      <section className="container-page mt-20">
        <SectionTitle eyebrow="Academics" title="Our colleges" to="/academics" cta="All programs" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {colleges.data?.map((c) => (
            <Link key={c.id} to={`/academics/${c.slug}`} className="card group flex items-center gap-4 p-5 hover:shadow-lift">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl font-bold text-white" style={{ backgroundColor: c.accent_color }}>
                {c.acronym}
              </span>
              <span className="min-w-0">
                <span className="block font-semibold leading-snug group-hover:text-brand-700">{c.name}</span>
                <span className="text-sm text-ink-mute">{c.program_count} programs</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Campuses */}
      <section className="container-page mt-20">
        <SectionTitle eyebrow="One university" title="Four campuses" to="/campuses" cta="Campus details" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {campuses.data?.map((c) => (
            <div key={c.id} className="card p-5">
              <MapPin className="h-5 w-5 text-brand-700" aria-hidden />
              <p className="mt-3 font-display text-xl font-semibold">{c.name}</p>
              <p className="mt-1 text-sm text-ink-mute">{c.address}</p>
              {c.website && (
                <a href={c.website} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-semibold text-brand-700">
                  Visit campus site
                </a>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="container-page mt-20">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-gradient-to-r from-brand-700 to-brand-900 p-8 text-white sm:p-12 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-3xl text-white">Ready to enroll?</h2>
            <p className="mt-2 max-w-xl text-brand-100">
              Create an account, pick your subjects and upload your requirements online. Track every step from your dashboard.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <ButtonLink to="/enroll" variant="gold">
              Start enrollment
            </ButtonLink>
            <ButtonLink to="/faqs" variant="light">
              Read the FAQs
            </ButtonLink>
          </div>
        </div>
      </section>
    </>
  );
}
