import type { HTMLAttributes, Key, ReactNode, Ref } from "react";

type ButtonVariant = "filled" | "tonal" | "elevated" | "outlined" | "text";
type ButtonSize = "extra-small" | "small" | "medium" | "large" | "extra-large";

type CommonProps = Omit<HTMLAttributes<HTMLElement>, "value" | "type" | "defaultValue" | "defaultChecked"> & {
  children?: ReactNode;
  key?: Key;
  slot?: string;
  ref?: Ref<HTMLElement>;
};

interface ButtonProps extends CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: "round" | "square";
  toggle?: boolean;
  selected?: boolean;
  disabled?: boolean;
  disabledInteractive?: boolean;
  type?: "button" | "submit" | "reset";
  name?: string;
  value?: string;
}

interface IconProps extends CommonProps {
  name?: string;
  filled?: boolean;
  variant?: "outlined" | "rounded" | "sharp";
  grade?: "low" | "medium" | "high";
  "optical-size"?: number;
}

interface DrawerContainerProps extends CommonProps {
  start?: boolean;
  end?: boolean;
  "start-mode"?: "push" | "over" | "side";
  "end-mode"?: "push" | "over" | "side";
  "start-divider"?: boolean;
  "end-divider"?: boolean;
}

interface CardProps extends CommonProps {
  variant?: "filled" | "outlined" | "elevated";
  orientation?: "vertical" | "horizontal";
  inline?: boolean;
  actionable?: boolean;
  disabled?: boolean;
}

interface HeadingProps extends CommonProps {
  variant?: "display" | "headline" | "title" | "label";
  size?: "small" | "medium" | "large";
  level?: 1 | 2 | 3 | 4 | 5 | 6;
  emphasized?: boolean;
}

interface FormFieldProps extends CommonProps {
  variant?: "outlined" | "filled";
  "float-label"?: "auto" | "always" | "never";
  "hide-subscript"?: boolean | "auto" | "always" | "never";
  error?: boolean;
}

interface SegmentedButtonProps extends CommonProps {
  multi?: boolean;
  disabled?: boolean;
  name?: string;
  "hide-selection-indicator"?: boolean;
}

interface ButtonSegmentProps extends CommonProps {
  value?: string;
  checked?: boolean;
  disabled?: boolean;
}

interface SwitchProps extends CommonProps {
  checked?: boolean;
  disabled?: boolean;
  icons?: "none" | "selected" | "both";
  name?: string;
  value?: string;
}

interface SliderProps extends CommonProps {
  min?: number;
  max?: number;
  step?: number;
  labelled?: boolean;
  centered?: boolean;
  disabled?: boolean;
}

interface SliderThumbProps extends CommonProps {
  value?: number;
  disabled?: boolean;
}

interface ListProps extends CommonProps {
  variant?: "standard" | "segmented";
}

interface ListItemButtonProps extends CommonProps {
  disabled?: boolean;
  href?: string;
  target?: string;
  rel?: string;
  download?: string;
}

interface DialogProps extends CommonProps {
  open?: boolean;
  dismissible?: boolean;
  alert?: boolean;
  "close-label"?: string;
  "disable-close"?: boolean;
}

interface CalloutProps extends CommonProps {
  variant?: "primary" | "secondary" | "tertiary" | "error" | "surface";
  shape?: "round" | "square";
}

interface SnackbarProps extends CommonProps {
  open?: boolean;
  dismissible?: boolean;
  duration?: number;
  action?: string;
  "close-label"?: string;
}

interface AppBarProps extends CommonProps {
  size?: "small" | "medium" | "large";
  centered?: boolean;
  "scroll-behavior"?: "elevate" | "transparent";
}

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "m3e-app-bar": AppBarProps;
      "m3e-button": ButtonProps;
      "m3e-button-segment": ButtonSegmentProps;
      "m3e-callout": CalloutProps;
      "m3e-card": CardProps;
      "m3e-dialog": DialogProps;
      "m3e-divider": CommonProps;
      "m3e-drawer-container": DrawerContainerProps;
      "m3e-form-field": FormFieldProps;
      "m3e-heading": HeadingProps;
      "m3e-icon": IconProps;
      "m3e-icon-button": ButtonProps & { width?: string };
      "m3e-list": ListProps;
      "m3e-list-item": CommonProps;
      "m3e-list-item-button": ListItemButtonProps;
      "m3e-loading-indicator": CommonProps;
      "m3e-segmented-button": SegmentedButtonProps;
      "m3e-slider": SliderProps;
      "m3e-slider-thumb": SliderThumbProps;
      "m3e-snackbar": SnackbarProps;
      "m3e-switch": SwitchProps;
    }
  }
}
