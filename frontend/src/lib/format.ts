const dateFmt = new Intl.DateTimeFormat("en-PH", { month: "long", day: "numeric", year: "numeric" });
const shortFmt = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" });
const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });

const parse = (d: string) => (d.length === 10 ? new Date(`${d}T00:00:00`) : new Date(d));

export const formatDate = (d?: string | null) => (d ? dateFmt.format(parse(d)) : "—");
export const formatShort = (d?: string | null) => (d ? shortFmt.format(parse(d)) : "—");
export const formatPeso = (n: string | number) => peso.format(Number(n));

export function formatRange(start: string, end?: string | null) {
  if (!end || end === start) return formatDate(start);
  return `${formatShort(start)} – ${formatDate(end)}`;
}

export function timeAgo(d: string) {
  const diff = (Date.now() - new Date(d).getTime()) / 1000;
  if (diff < 3600) return `${Math.max(1, Math.round(diff / 60))} min ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)} h ago`;
  if (diff < 86400 * 7) return `${Math.round(diff / 86400)} d ago`;
  return formatDate(d);
}
