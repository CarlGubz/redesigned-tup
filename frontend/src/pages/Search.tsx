import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search as SearchIcon } from "lucide-react";
import { api, qs } from "../lib/api";
import type { Faq, Office, Post, Program } from "../lib/types";
import PostCard from "../components/PostCard";
import { EmptyState, PageHeader, Spinner } from "../components/ui";

interface Results {
  posts: Post[];
  programs: Program[];
  offices: Office[];
  faqs: Faq[];
}

export default function Search() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const [draft, setDraft] = useState(q);
  useEffect(() => setDraft(q), [q]);

  const { data, isFetching } = useQuery({
    queryKey: ["search", q],
    queryFn: () => api<Results>(`/api/search/${qs({ q })}`),
    enabled: q.length >= 2,
  });
  const total = data ? data.posts.length + data.programs.length + data.offices.length + data.faqs.length : 0;

  return (
    <>
      <PageHeader eyebrow="Search" title="Search the university website" />
      <div className="container-page max-w-4xl py-10">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setParams(draft ? { q: draft } : {});
          }}
          className="relative"
        >
          <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-mute" aria-hidden />
          <label htmlFor="site-q" className="sr-only">
            Search
          </label>
          <input
            id="site-q"
            autoFocus
            className="input py-4 pl-12 text-lg"
            placeholder="Try “enrollment”, “scholarship”, “civil engineering”…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        </form>

        {isFetching && <Spinner label="Searching…" />}
        {data && total === 0 && (
          <div className="mt-8">
            <EmptyState title={`No results for “${q}”`}>Try fewer words, or ask the chat assistant.</EmptyState>
          </div>
        )}
        {data && total > 0 && (
          <div className="mt-10 space-y-12">
            {data.programs.length > 0 && (
              <section>
                <h2 className="text-2xl">Programs</h2>
                <ul className="card mt-4 divide-y divide-stone-100">
                  {data.programs.map((p) => (
                    <li key={p.id}>
                      <Link to={`/academics`} className="block p-4 hover:bg-stone-50">
                        <span className="font-semibold">{p.name}</span>
                        <span className="ml-2 text-sm text-ink-mute">
                          {p.code} · {p.college_acronym}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {data.faqs.length > 0 && (
              <section>
                <h2 className="text-2xl">FAQs</h2>
                <ul className="card mt-4 divide-y divide-stone-100">
                  {data.faqs.map((f) => (
                    <li key={f.id}>
                      <Link to={`/faqs#faq-${f.id}`} className="block p-4 font-semibold hover:bg-stone-50">
                        {f.question}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {data.offices.length > 0 && (
              <section>
                <h2 className="text-2xl">Offices</h2>
                <ul className="card mt-4 divide-y divide-stone-100">
                  {data.offices.map((o) => (
                    <li key={o.id}>
                      <Link to="/offices" className="block p-4 hover:bg-stone-50">
                        <span className="font-semibold">{o.name}</span>
                        <span className="block text-sm text-ink-mute">{o.description}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {data.posts.length > 0 && (
              <section>
                <h2 className="text-2xl">News & announcements</h2>
                <div className="mt-4 grid gap-6 sm:grid-cols-2">
                  {data.posts.map((p) => (
                    <PostCard key={p.id} post={p} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </>
  );
}
