import type { IdeaStatus } from "../../model/schema";
import { STATUS_LABELS } from "../format";

export function StatusBadge({ status }: { status: IdeaStatus }) {
  return <span className={`badge badge-${status}`}>{STATUS_LABELS[status]}</span>;
}
