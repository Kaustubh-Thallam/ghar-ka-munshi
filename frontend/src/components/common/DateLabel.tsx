import { formatDateLabel, formatRelativeTime } from "@/lib/format";

interface DateLabelProps {
  date: string;
  relativeIso?: string;
  prefix?: string;
  className?: string;
}

export function DateLabel({ date, relativeIso, prefix, className = "" }: DateLabelProps) {
  return (
    <span className={`inline-flex items-center gap-1 text-xs text-deep-brown-500 ${className}`}>
      {prefix && <span>{prefix}</span>}
      <span>{formatDateLabel(date)}</span>
      {relativeIso && <span className="text-deep-brown-300">• {formatRelativeTime(relativeIso)}</span>}
    </span>
  );
}

