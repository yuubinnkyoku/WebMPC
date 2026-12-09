import { Component, type ErrorInfo, type ReactNode } from "react";
import { t } from "../i18n/translate";
import { removeBootShell } from "../utils/bootShell";

interface Props {
  children: ReactNode;
}

interface State {
  failed: boolean;
}

/**
 * A render failure anywhere in the tree used to leave an empty page, which reads
 * as "my projects are gone". The durable data is in IndexedDB and is untouched by
 * a render crash, so the fallback says that and offers the one action that helps.
 */
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("WebMPC stopped rendering", error, info.componentStack);
    // App never commits on this path, so its mount effect cannot clear the
    // static shell; the fallback would stay hidden behind it.
    removeBootShell();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="crash-shell">
        <m3e-card variant="filled" className="crash-card">
          <div slot="content" className="panel-stack">
            <m3e-heading variant="title" size="large" level={1}>
              {t("app.crashTitle")}
            </m3e-heading>
            <p className="supporting-text">{t("app.crashBody")}</p>
            <m3e-button variant="filled" onClick={() => window.location.reload()}>
              {t("app.crashReload")}
            </m3e-button>
          </div>
        </m3e-card>
      </main>
    );
  }
}
