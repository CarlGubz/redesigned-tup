import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, LogOut, Menu, Search, UserRound, X } from "lucide-react";
import { useAuth } from "../lib/auth";

interface NavGroup {
  label: string;
  items: { label: string; to: string; desc?: string }[];
}

export const NAV: NavGroup[] = [
  {
    label: "About",
    items: [
      { label: "About TUP", to: "/about", desc: "Mandate, vision, mission and core values" },
      { label: "Campuses", to: "/campuses", desc: "Manila, Cavite, Taguig and Visayas" },
      { label: "Offices & administration", to: "/offices", desc: "Who to contact for what" },
    ],
  },
  {
    label: "Admissions",
    items: [
      { label: "How to apply", to: "/admissions", desc: "Steps for freshmen, transferees and graduate students" },
      { label: "Enroll online", to: "/enroll", desc: "Complete your enrollment without lining up" },
      { label: "Tuition & free higher education", to: "/admissions#tuition" },
      { label: "FAQs", to: "/faqs" },
    ],
  },
  {
    label: "Academics",
    items: [
      { label: "Colleges & programs", to: "/academics", desc: "Six colleges, undergraduate and graduate programs" },
      { label: "Academic calendar", to: "/calendar" },
    ],
  },
  {
    label: "News",
    items: [
      { label: "Headlines", to: "/news?category=news" },
      { label: "Announcements", to: "/news?category=announcement" },
      { label: "Advisories", to: "/news?category=advisory" },
      { label: "Ang Kwento ni Prez", to: "/news?category=president" },
    ],
  },
  {
    label: "Services",
    items: [
      { label: "Help desk", to: "/contact", desc: "Send a concern to any office and track it" },
      { label: "Student dashboard", to: "/dashboard" },
      { label: "Bids & careers", to: "/opportunities", desc: "Procurement and job openings" },
    ],
  },
];

function Dropdown({ group, open, onToggle, onClose }: { group: NavGroup; open: boolean; onToggle: () => void; onClose: () => void }) {
  const id = `menu-${group.label.toLowerCase()}`;
  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className={`flex items-center gap-1 rounded-lg px-3 py-2 text-[0.95rem] font-semibold transition-colors ${
          open ? "bg-brand-50 text-brand-700" : "text-ink-soft hover:text-brand-700"
        }`}
      >
        {group.label}
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <div id={id} className="absolute left-0 top-full z-50 mt-2 w-80 animate-fade-up rounded-2xl bg-white p-2 shadow-lift ring-1 ring-stone-200">
          {group.items.map((item) => (
            <Link key={item.to} to={item.to} onClick={onClose} className="block rounded-xl px-3 py-2.5 hover:bg-stone-50">
              <span className="font-semibold text-ink">{item.label}</span>
              {item.desc && <span className="mt-0.5 block text-sm text-ink-mute">{item.desc}</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Header() {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setOpenMenu(null);
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (setOpenMenu(null), setMobileOpen(false));
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
  }, [mobileOpen]);

  return (
    <>
      {/* Government utility bar */}
      <div className="bg-ink text-stone-300">
        <div className="container-page flex h-9 items-center justify-between text-xs">
          <div className="flex items-center gap-4">
            <a href="https://www.gov.ph" target="_blank" rel="noopener noreferrer" className="font-bold tracking-wide text-white">
              GOVPH
            </a>
            <a href="https://ched.gov.ph" target="_blank" rel="noopener noreferrer" className="hidden hover:text-white sm:inline">
              CHED
            </a>
            <Link to="/about#transparency" className="hidden hover:text-white md:inline">
              Transparency Seal
            </Link>
            <Link to="/about#foi" className="hidden hover:text-white md:inline">
              Freedom of Information
            </Link>
            <Link to="/about#charter" className="hidden hover:text-white lg:inline">
              Citizen's Charter
            </Link>
          </div>
          <div className="flex items-center gap-4">
            <Link to="/opportunities" className="hover:text-white">
              Careers
            </Link>
            <Link to="/contact" className="hover:text-white">
              Help desk
            </Link>
          </div>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="container-page flex h-[72px] items-center justify-between gap-4" ref={navRef}>
          <Link to="/" className="flex shrink-0 items-center gap-3" aria-label="TUP home">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-700 font-display text-2xl font-bold text-gold-400">T</span>
            <span className="leading-tight">
              <span className="block font-display text-lg font-bold text-brand-700 sm:text-xl">Technological University</span>
              <span className="block text-xs font-semibold uppercase tracking-[0.2em] text-ink-mute">of the Philippines</span>
            </span>
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-0.5 xl:flex">
            {NAV.map((g) => (
              <Dropdown
                key={g.label}
                group={g}
                open={openMenu === g.label}
                onToggle={() => setOpenMenu((m) => (m === g.label ? null : g.label))}
                onClose={() => setOpenMenu(null)}
              />
            ))}
          </nav>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => navigate("/search")}
              className="grid h-10 w-10 place-items-center rounded-xl text-ink-soft hover:bg-stone-100"
              aria-label="Search the site"
            >
              <Search className="h-5 w-5" />
            </button>
            {user ? (
              <div className="hidden items-center gap-1.5 sm:flex">
                <Link to="/dashboard" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold hover:bg-stone-100">
                  <UserRound className="h-4 w-4" aria-hidden />
                  {user.first_name || "My account"}
                </Link>
                <button onClick={logout} className="grid h-10 w-10 place-items-center rounded-xl text-ink-soft hover:bg-stone-100" aria-label="Sign out">
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Link to="/login" className="hidden rounded-xl px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-stone-100 sm:block">
                Sign in
              </Link>
            )}
            <Link to="/enroll" className="hidden rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-800 md:block">
              Enroll online
            </Link>
            <button
              type="button"
              className="grid h-10 w-10 place-items-center rounded-xl text-ink hover:bg-stone-100 xl:hidden"
              aria-label="Open menu"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-6 w-6" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 xl:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setMobileOpen(false)} />
          <div className="absolute right-0 top-0 flex h-full w-full max-w-sm animate-fade-up flex-col bg-white shadow-lift">
            <div className="flex h-[72px] items-center justify-between border-b border-stone-200 px-5">
              <span className="font-display text-lg font-bold text-brand-700">Menu</span>
              <button className="grid h-10 w-10 place-items-center rounded-xl hover:bg-stone-100" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                <X className="h-6 w-6" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              {NAV.map((g) => (
                <details key={g.label} className="group border-b border-stone-100 last:border-0">
                  <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl px-3 py-3.5 text-lg font-semibold">
                    {g.label}
                    <ChevronDown className="h-5 w-5 transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <div className="pb-2 pl-3">
                    {g.items.map((i) => (
                      <NavLink key={i.to} to={i.to} className="block rounded-lg px-3 py-2.5 text-ink-soft hover:bg-stone-50">
                        {i.label}
                      </NavLink>
                    ))}
                  </div>
                </details>
              ))}
            </div>
            <div className="grid gap-2 border-t border-stone-200 p-4">
              <Link to="/enroll" className="rounded-xl bg-brand-700 px-4 py-3 text-center font-semibold text-white">
                Enroll online
              </Link>
              {user ? (
                <button onClick={logout} className="rounded-xl px-4 py-3 font-semibold ring-1 ring-stone-300">
                  Sign out
                </button>
              ) : (
                <Link to="/login" className="rounded-xl px-4 py-3 text-center font-semibold ring-1 ring-stone-300">
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
