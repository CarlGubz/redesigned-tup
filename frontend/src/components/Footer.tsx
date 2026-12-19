import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { api } from "../lib/api";
import type { Campus } from "../lib/types";
import { NAV } from "./Header";

export default function Footer() {
  const { data: campuses } = useQuery({ queryKey: ["campuses"], queryFn: () => api<Campus[]>("/api/campuses/") });

  return (
    <footer className="mt-24 bg-brand-900 text-brand-100">
      <div className="container-page grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <p className="font-display text-2xl font-bold text-white">Technological University of the Philippines</p>
          <p className="mt-3 max-w-sm text-brand-200">
            The premier state university for technology education, engineering, industrial education and applied research.
          </p>
          <a
            href="https://www.facebook.com/tupmanilaofficial"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/20"
          >
            Follow TUP on Facebook
          </a>
        </div>

        {NAV.slice(1, 4).map((g) => (
          <nav key={g.label} aria-label={g.label}>
            <p className="text-sm font-bold uppercase tracking-widest text-gold-300">{g.label}</p>
            <ul className="mt-4 space-y-2.5">
              {g.items.map((i) => (
                <li key={i.to}>
                  <Link to={i.to} className="text-brand-100 hover:text-white">
                    {i.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      {campuses && campuses.length > 0 && (
        <div className="border-t border-white/10">
          <div className="container-page grid gap-6 py-8 sm:grid-cols-2 lg:grid-cols-4">
            {campuses.map((c) => (
              <div key={c.id} className="text-sm">
                <p className="font-semibold text-white">{c.name}</p>
                {c.address && <p className="mt-1 text-brand-200">{c.address}</p>}
                {c.email && (
                  <a href={`mailto:${c.email}`} className="mt-1 inline-flex items-center gap-1.5 text-brand-200 hover:text-white">
                    <Mail className="h-3.5 w-3.5" aria-hidden /> {c.email}
                  </a>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-2 py-6 text-sm text-brand-300 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Technological University of the Philippines. All rights reserved.</p>
          <div className="flex gap-4">
            <Link to="/about#foi" className="hover:text-white">
              Data privacy
            </Link>
            <Link to="/contact" className="hover:text-white">
              Contact us
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
