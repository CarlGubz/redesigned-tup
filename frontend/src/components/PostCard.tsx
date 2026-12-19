import { Link } from "react-router-dom";
import { Megaphone, Newspaper, TriangleAlert, Feather } from "lucide-react";
import type { Post, PostCategory } from "../lib/types";
import { formatDate } from "../lib/format";
import { Badge, type Tone } from "./ui";

const meta: Record<PostCategory, { tone: Tone; icon: typeof Newspaper }> = {
  news: { tone: "maroon", icon: Newspaper },
  announcement: { tone: "blue", icon: Megaphone },
  advisory: { tone: "gold", icon: TriangleAlert },
  president: { tone: "green", icon: Feather },
};

export function CoverFallback({ category, className = "" }: { category: PostCategory; className?: string }) {
  const Icon = meta[category].icon;
  return (
    <div className={`flex items-center justify-center bg-gradient-to-br from-brand-700 via-brand-800 to-brand-900 ${className}`} aria-hidden>
      <Icon className="h-10 w-10 text-gold-300/80" strokeWidth={1.5} />
    </div>
  );
}

export default function PostCard({ post, compact = false }: { post: Post; compact?: boolean }) {
  const m = meta[post.category];
  if (compact) {
    return (
      <Link to={`/news/${post.slug}`} className="group flex gap-4 rounded-xl p-3 -mx-3 hover:bg-stone-50">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm text-ink-mute">
            <Badge tone={m.tone}>{post.category_label}</Badge>
            <time dateTime={post.published_at}>{formatDate(post.published_at)}</time>
          </div>
          <p className="mt-1.5 font-semibold leading-snug text-ink group-hover:text-brand-700">{post.title}</p>
        </div>
      </Link>
    );
  }
  return (
    <article className="card group flex flex-col overflow-hidden transition-shadow hover:shadow-lift">
      <Link to={`/news/${post.slug}`} className="flex flex-1 flex-col">
        {post.cover ? (
          <img src={post.cover} alt="" className="aspect-[16/9] w-full object-cover" loading="lazy" />
        ) : (
          <CoverFallback category={post.category} className="aspect-[16/9] w-full" />
        )}
        <div className="flex flex-1 flex-col p-5">
          <div className="flex items-center gap-2 text-sm text-ink-mute">
            <Badge tone={m.tone}>{post.category_label}</Badge>
            <time dateTime={post.published_at}>{formatDate(post.published_at)}</time>
          </div>
          <h3 className="mt-3 text-xl leading-snug group-hover:text-brand-700">{post.title}</h3>
          <p className="mt-2 line-clamp-3 text-[0.95rem] text-ink-soft">{post.excerpt.replace(/[*_#>]/g, "")}</p>
        </div>
      </Link>
    </article>
  );
}
