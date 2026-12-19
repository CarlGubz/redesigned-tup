import { useQuery } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { ArrowLeft, Search } from "lucide-react";
import { api, qs } from "../lib/api";
import type { Paginated, Post, PostCategory } from "../lib/types";
import { formatDate } from "../lib/format";
import PostCard from "../components/PostCard";
import Markdown from "../components/Markdown";
import { Badge, Button, EmptyState, ErrorNote, PageHeader, Spinner } from "../components/ui";

const tabs: { value: "" | PostCategory; label: string }[] = [
  { value: "", label: "All" },
  { value: "news", label: "Headlines" },
  { value: "announcement", label: "Announcements" },
  { value: "advisory", label: "Advisories" },
  { value: "president", label: "Ang Kwento ni Prez" },
];

export function NewsList() {
  const [params, setParams] = useSearchParams();
  const category = (params.get("category") ?? "") as "" | PostCategory;
  const q = params.get("q") ?? "";
  const page = Number(params.get("page") ?? 1);
  const [draft, setDraft] = useState(q);
  useEffect(() => setDraft(q), [q]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["posts", category, q, page],
    queryFn: () => api<Paginated<Post>>(`/api/posts/${qs({ category, q, page })}`),
    placeholderData: (prev) => prev,
  });

  const update = (next: Record<string, string>) => {
    const p = new URLSearchParams(params);
    Object.entries(next).forEach(([k, v]) => (v ? p.set(k, v) : p.delete(k)));
    if (!("page" in next)) p.delete("page");
    setParams(p);
  };

  return (
    <>
      <PageHeader eyebrow="Newsroom" title="News & announcements">
        Official news, advisories and announcements from all TUP campuses.
      </PageHeader>
      <div className="container-page py-10">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div role="tablist" aria-label="Category" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
            {tabs.map((t) => (
              <button
                key={t.value}
                role="tab"
                aria-selected={category === t.value}
                onClick={() => update({ category: t.value })}
                className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${
                  category === t.value ? "bg-brand-700 text-white" : "bg-white text-ink-soft ring-1 ring-stone-200 hover:ring-brand-300"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              update({ q: draft });
            }}
            className="flex w-full max-w-sm items-center gap-2"
          >
            <label htmlFor="news-q" className="sr-only">
              Search news
            </label>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute" aria-hidden />
              <input id="news-q" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Search news" className="input pl-9" />
            </div>
            <Button type="submit" variant="secondary">
              Search
            </Button>
          </form>
        </div>

        <div className="mt-8">
          <ErrorNote error={error} />
          {isLoading ? (
            <Spinner />
          ) : data && data.results.length > 0 ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {data.results.map((p) => (
                <PostCard key={p.id} post={p} />
              ))}
            </div>
          ) : (
            <EmptyState title="No posts found">Try another category or search term.</EmptyState>
          )}
        </div>

        {data && (data.next || data.previous) && (
          <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-3">
            <Button variant="secondary" disabled={!data.previous} onClick={() => update({ page: String(page - 1) })}>
              Previous
            </Button>
            <span className="text-sm text-ink-mute">Page {page}</span>
            <Button variant="secondary" disabled={!data.next} onClick={() => update({ page: String(page + 1) })}>
              Next
            </Button>
          </nav>
        )}
      </div>
    </>
  );
}

export function NewsDetail() {
  const { slug } = useParams();
  const { data: post, isLoading, error } = useQuery({ queryKey: ["post", slug], queryFn: () => api<Post>(`/api/posts/${slug}/`) });
  const related = useQuery({
    queryKey: ["posts", post?.category, "related"],
    queryFn: () => api<Paginated<Post>>(`/api/posts/${qs({ category: post!.category })}`),
    enabled: Boolean(post),
  });

  useEffect(() => {
    if (post) document.title = `${post.title} · TUP`;
    return () => {
      document.title = "Technological University of the Philippines";
    };
  }, [post]);

  if (isLoading) return <Spinner />;
  if (error || !post)
    return (
      <div className="container-page py-16">
        <EmptyState title="This post isn't available">
          <Link to="/news" className="link">
            Back to news
          </Link>
        </EmptyState>
      </div>
    );

  return (
    <article className="container-page py-10">
      <Link to={`/news?category=${post.category}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {post.category_label}
      </Link>
      <div className="mt-6 grid gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-mute">
            <Badge tone="maroon">{post.category_label}</Badge>
            <time dateTime={post.published_at}>{formatDate(post.published_at)}</time>
            {post.campus_name && <span>· {post.campus_name}</span>}
          </div>
          <h1 className="mt-4 text-3xl sm:text-4xl lg:text-[2.75rem]">{post.title}</h1>
          <p className="mt-3 text-ink-mute">By {post.author_name}</p>
          {post.cover && <img src={post.cover} alt="" className="mt-8 w-full rounded-2xl object-cover" />}
          <Markdown className="prose-tup mt-8 text-lg leading-relaxed">{post.body ?? ""}</Markdown>
          {post.tags && (
            <div className="mt-8 flex flex-wrap gap-2">
              {post.tags.split(",").map((t) => (
                <Badge key={t}>{t.trim()}</Badge>
              ))}
            </div>
          )}
        </div>
        <aside aria-label="More posts">
          <div className="card sticky top-28 p-5">
            <p className="font-display text-lg font-semibold">More {post.category_label.toLowerCase()}</p>
            <div className="mt-2 divide-y divide-stone-100">
              {related.data?.results
                .filter((r) => r.id !== post.id)
                .slice(0, 5)
                .map((r) => <PostCard key={r.id} post={r} compact />)}
            </div>
          </div>
        </aside>
      </div>
    </article>
  );
}
