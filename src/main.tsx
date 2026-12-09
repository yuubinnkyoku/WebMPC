import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { AppErrorBoundary } from "./components/AppErrorBoundary";
import { resolveLocale, setActiveLocale } from "./i18n/translate";
import "./m3e/elements";
import "./m3e/icons";
import { useAppStore } from "./store/useAppStore";
import "./styles/material-tokens.css";
import "./styles/app.css";

const locale = resolveLocale(useAppStore.getState().settings.language);
setActiveLocale(locale);
document.documentElement.lang = locale;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>
);
