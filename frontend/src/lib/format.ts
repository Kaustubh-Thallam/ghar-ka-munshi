import { format, isToday, isTomorrow, isYesterday, parseISO, differenceInCalendarDays, formatDistanceToNow } from "date-fns";

/**
 * Formats integer paise (amountMinor) into Indian rupee grouping (e.g. ₹1,00,000).
 */
export function formatRupees(amountMinor: number): string {
  const hasPaise = amountMinor % 100 !== 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: hasPaise ? 2 : 0,
    minimumFractionDigits: hasPaise ? 2 : 0,
  }).format(amountMinor / 100);
}

/**
 * Parses a local YYYY-MM-DD string safely via date-fns parseISO.
 */
export function parseLocalDate(dateStr: string): Date {
  return parseISO(dateStr);
}

/**
 * Formats a YYYY-MM-DD date string into friendly labels: Today, Tomorrow, Yesterday, or "15 Dec".
 */
export function formatDateLabel(dateStr: string): string {
  try {
    const date = parseLocalDate(dateStr);
    if (isToday(date)) return "Today";
    if (isTomorrow(date)) return "Tomorrow";
    if (isYesterday(date)) return "Yesterday";
    return format(date, "d MMM");
  } catch {
    return dateStr;
  }
}

export function formatRelativeTime(isoDateStr: string): string {
  try {
    return formatDistanceToNow(parseISO(isoDateStr), { addSuffix: true });
  } catch {
    return "";
  }
}

export type DateGroupLabel = "Upcoming" | "Today" | "Yesterday" | "This Week" | "Earlier";

export function formatDateGroup(dateStr: string): DateGroupLabel {
  try {
    const date = parseLocalDate(dateStr);
    if (isToday(date)) return "Today";
    if (isYesterday(date)) return "Yesterday";
    const diff = differenceInCalendarDays(new Date(), date);
    if (diff < 0) return "Upcoming";
    if (diff >= 0 && diff <= 7) return "This Week";
    return "Earlier";
  } catch {
    return "Earlier";
  }
}

export function getEntryCategoryTab(type: string): string {
  switch (type) {
    case "money_lent":
    case "money_borrowed":
    case "money_repayment":
      return "money";
    case "bill_due":
    case "bill_paid":
      return "bills";
    case "gas_booked":
    case "gas_delivered":
    case "service_visit":
      return "supplies";
    case "health_note":
      return "health";
    case "document_location":
      return "documents";
    default:
      return "notes";
  }
}

