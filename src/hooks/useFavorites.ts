import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "sig-portal:favorites";

function read(validIds: string[]): string[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string" && validIds.includes(id));
  } catch {
    return [];
  }
}

/**
 * Favourite system ids, kept in this browser only (mockup). In the real
 * portal this belongs to the user's EBP profile.
 */
export function useFavorites(validIds: string[]) {
  const [favorites, setFavorites] = useState<string[]>(() => read(validIds));

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      /* storage unavailable (private mode): keep in memory only */
    }
  }, [favorites]);

  const toggle = useCallback((id: string) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id],
    );
  }, []);

  return { favorites, toggle };
}
