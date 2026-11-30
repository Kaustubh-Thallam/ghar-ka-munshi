import { format, isToday, isTomorrow, isYesterday, parseISO } from "date-fns";
import { useT } from "@/lib/i18n";
import { formatRelativeTime } from "@/lib/format";

interface DateLabelProps {
  date: string;
  relativeIso?: string;
  prefix?: string;
  className?: string;
}

export function DateLabel({ date, relativeIso, prefix, className = "" }: DateLabelProps) {
  const { t } = useT();
  let formatted = date;
  try {
    const parsed = parseISO(date);
    if (isToday(parsed)) formatted = t("dateToday");
    else if (isTomorrow(parsed)) formatted = t("dateTomorrow");
    else if (isYesterday(parsed)) formatted = t("dateYesterday");
    else formatted = format(parsed, "d MMM");
  } catch {
    formatted = date;
  }

  return (
    <span className={`inline-flex items-center gap-1 text-xs text-deep-brown-500 ${className}`}>
      {prefix && <span>{prefix}</span>}
      <span>{formatted}</span>
      {relativeIso && <span className="text-deep-brown-300">• {formatRelativeTime(relativeIso)}</span>}
    </span>
  );
}

