import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { ChevronDown, Search } from "lucide-react";
import { api } from "../lib/api";
import type { Faq } from "../lib/types";
import Markdown from "../components/Markdown";
import { ButtonLink, EmptyState, PageHeader, Spinner } from "../components/ui";

export default function Faqs() {
  const { data, isLoading } = useQuery({ queryKey: ["faqs"], queryFn: () => api<Faq[]>("/api/faqs/") });
  const { hash } = useLocation();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");

  const categories = useMemo(() => {
    const m = new Map<string, string>();
    data?.forEach((f) => m.set(f.category, f.category_label));
    return [...m.entries()];
  }, [data]);

  const filtered = (data ?? []).filter(
    (f) => (!cat || f.category === cat) && (!q || `${f.question} ${f.answer}`.toLowerCase().includes(q.toLowerCase())),
  );

  return (
    <>
      <PageHeader eyebrow="Help" title="Frequently asked questions">
        Can't find your answer? Ask the chat assistant in the corner or send a concern to the right office.
      </PageHeader>
      <div className="container-page grid gap-10 py-12 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="FAQ categories" className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible">
          {[["", "All topics"], ...categories].map(([value, label]) => (
            <button
              key={value}
              onClick={() => setCat(value)}
              aria-pressed={cat === value}
              className={`whitespace-nowrap rounded-xl px-4 py-2.5 text-left font-semibold ${
                cat === value ? "bg-brand-700 text-white" : "text-ink-soft hover:bg-white"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
        <div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-mute" aria-hidden />
            <label htmlFor="faq-q" className="sr-only">
              Search FAQs
            </label>
            <input id="faq-q" className="input py-3 pl-11" placeholder="Search questions…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="mt-6 space-y-3">
            {isLoading && <Spinner />}
            {!isLoading && filtered.length === 0 && (
              <EmptyState title="No matching questions">
                <ButtonLink to="/contact" variant="secondary" className="mt-4">
                  Ask the help desk
                </ButtonLink>
              </EmptyState>
            )}
            {filtered.map((f) => (
              <details key={f.id} id={`faq-${f.id}`} open={hash === `#faq-${f.id}`} className="card group scroll-mt-28">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4 p-5 text-lg font-semibold">
                  {f.question}
                  <ChevronDown className="mt-1 h-5 w-5 shrink-0 text-brand-700 transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <div className="px-5 pb-5">
                  <Markdown>{f.answer}</Markdown>
                </div>
              </details>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
