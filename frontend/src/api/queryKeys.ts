export const queryKeys = {
  me: ["me"] as const,
  entries: (category = "all", q = "") => ["entries", { category, q }] as const,
  entriesSummary: ["entries", "summary"] as const,
  briefingToday: ["briefings", "today"] as const,
  householdLookup: (code: string) => ["household", "lookup", code] as const,
};

