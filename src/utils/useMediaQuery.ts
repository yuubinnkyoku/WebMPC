import { useEffect, useState } from "react";

/**
 * True while the media query matches.
 *
 * The app bar has to choose between a labelled and an icon-only control, and
 * CSS can restyle a control but cannot change its element or its accessible
 * name. The first read is synchronous so the first paint is already correct.
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => (typeof window === "undefined" ? false : window.matchMedia(query).matches));

  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [query]);

  return matches;
}
