import { useEffect, useMemo } from "react";
import { useAppStore } from "../store/useAppStore";
import { resolveLocale, setActiveLocale, translate, type Translate } from "./translate";

/**
 * Bound translator for components. Keeps the module-level locale used by
 * services and formatters in sync with the persisted language preference.
 */
export function useT(): Translate {
  const language = useAppStore((state) => state.settings.language);
  const locale = resolveLocale(language);

  useEffect(() => {
    setActiveLocale(locale);
    if (typeof document === "undefined") return;
    document.documentElement.lang = locale;
    document.title = translate(locale, "app.title");
    // Link previews and browser translation read the served meta tag, so it
    // has to follow the language too, not just the in-app copy.
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute("content", translate(locale, "app.description"));
  }, [locale]);

  return useMemo<Translate>(
    () => (key, params) => translate(locale, key, params),
    [locale]
  );
}
