interface AuthorChipProps {
  name: string;
  compact?: boolean;
}

export function AuthorChip({ name, compact = false }: AuthorChipProps) {
  const initial = (name.trim()[0] || "F").toUpperCase();
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-deep-brown-600">
      <span className="w-5 h-5 rounded-full bg-gradient-to-br from-saffron-500 to-amber-500 text-white text-[10px] font-bold inline-flex items-center justify-center shadow-sm">
        {initial}
      </span>
      <span>{compact ? name : `Added by ${name}`}</span>
    </span>
  );
}

