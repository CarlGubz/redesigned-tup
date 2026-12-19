import ReactMarkdown from "react-markdown";
import { Link } from "react-router-dom";

/** Renders trusted-format Markdown (no raw HTML). Internal links use the SPA router. */
export default function Markdown({ children, className = "prose-tup", onNavigate }: { children: string; className?: string; onNavigate?: () => void }) {
  return (
    <div className={className}>
      <ReactMarkdown
        components={{
          a: ({ href = "", children: kids }) =>
            href.startsWith("/") ? (
              <Link to={href} onClick={onNavigate}>
                {kids}
              </Link>
            ) : (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {kids}
              </a>
            ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
