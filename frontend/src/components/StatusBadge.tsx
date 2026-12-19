import type { AppStatus } from "../lib/types";
import { Badge, type Tone } from "./ui";

const tones: Record<AppStatus, Tone> = {
  draft: "gray",
  submitted: "blue",
  under_review: "blue",
  for_revision: "gold",
  for_payment: "gold",
  enrolled: "green",
  rejected: "red",
  cancelled: "gray",
};

export default function StatusBadge({ status, label }: { status: AppStatus; label: string }) {
  return <Badge tone={tones[status]}>{label}</Badge>;
}
