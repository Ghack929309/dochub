import moment from "moment";

export function formatDateTime(
  value: string | Date | null | undefined,
): string {
  if (!value) return "—";

  const parsed = moment(value);
  if (!parsed.isValid()) return "—";

  return parsed.format("MMM D, YYYY h:mm A");
}
