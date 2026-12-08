import type { ReactNode } from "react";

type Props = {
  title: string;
  /** Supporting line under the title, for context that is not an action. */
  subtitle?: string;
  /** Render the title as a plain label instead of a level-2 heading. */
  heading?: boolean;
  /** Neutral supporting content at the trailing edge, such as a count. */
  trailing?: ReactNode;
  children?: ReactNode;
};

/**
 * Shared card header: one title size, an optional supporting line, and the
 * card's actions grouped at the trailing edge.
 */
export function PanelHeader({ title, subtitle, heading = true, trailing, children }: Props) {
  return (
    <div slot="header" className="panel-header">
      <div className="panel-heading">
        {heading ? (
          <m3e-heading variant="title" size="medium" level={2}>
            {title}
          </m3e-heading>
        ) : (
          <span className="panel-title">{title}</span>
        )}
        {subtitle ? <p className="supporting-text">{subtitle}</p> : null}
      </div>
      {children ? <div className="button-row">{children}</div> : null}
      {trailing ? <span className="supporting-text">{trailing}</span> : null}
    </div>
  );
}
