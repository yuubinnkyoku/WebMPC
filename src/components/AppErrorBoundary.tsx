import { Component, type ErrorInfo, type ReactNode } from "react";
import { t } from "../i18n/translate";
import { SETTINGS_STORAGE_KEY } from "../store/useAppStore";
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

  /**
   * A record written by another version can crash the tree on every render, so
   * "reload" alone trapped the user on this screen. These two actions give a
   * way out without a second tab or dev tools: drop the selection first (the
   * usual trigger), and reset the local data as the last resort.
   */
  private clearSelectionAndReload = () => {
    try {
      const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { state?: Record<string, unknown> };
        if (parsed.state) {
          delete parsed.state.currentProjectId;
          window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(parsed));
        }
      }
    } catch (error) {
      console.error("WebMPC could not clear the open project", error);
    }
    window.location.reload();
  };

  private resetLocalData = () => {
    if (!window.confirm(t("app.crashResetConfirm"))) return;
    const finish = () => window.location.reload();
    try {
      const request = window.indexedDB.deleteDatabase("webmpc");
      request.onsuccess = finish;
      request.onerror = finish;
      request.onblocked = finish;
    } catch (error) {
      console.error("WebMPC could not reset the local database", error);
      finish();
    }
  };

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
            <m3e-button variant="tonal" onClick={this.clearSelectionAndReload}>
              {t("app.crashClearSelection")}
            </m3e-button>
            <m3e-button variant="text" onClick={this.resetLocalData}>
              {t("app.crashReset")}
            </m3e-button>
            <p className="supporting-text">{t("app.crashResetHint")}</p>
          </div>
        </m3e-card>
      </main>
    );
  }
}
