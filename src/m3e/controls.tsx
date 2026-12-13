import { useT } from "../i18n/useT";
import { useEffect, useId, useRef } from "react";
import type { KeyboardEvent, RefObject } from "react";
import { useElementEvent } from "./useElementEvent";

type SegmentedElement = HTMLElement & { value: string | readonly string[] | null };
type SegmentElement = HTMLElement & { checked: boolean; value: string };
type SwitchElement = HTMLElement & { checked: boolean };
type SliderThumbElement = HTMLElement & { value: number | null };
type DialogElement = HTMLElement & { open: boolean; hide: (returnValue?: string) => Promise<void> };

export type SelectOption = {
  value: string;
  label: string;
};

type TextFieldProps = {
  label: string;
  /** True when the field holds something other than its default value. */
  modified?: boolean;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "number" | "password" | "email";
  min?: number;
  max?: number;
  step?: number;
  maxLength?: number;
  placeholder?: string;
  autoComplete?: string;
  disabled?: boolean;
  inputRef?: RefObject<HTMLInputElement | null>;
  error?: boolean;
  /** Shown as the form-field hint, or as the error message when `error` is set. */
  supportingText?: string;
  /** Replaces `supportingText` in the error slot, so the hint and the failure differ. */
  errorText?: string;
  onBlur?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
};

export function TextField({ label, modified, value, onChange, type = "text", min, max, step, maxLength, placeholder, autoComplete, disabled, inputRef, error, supportingText, errorText, onBlur, onKeyDown }: TextFieldProps) {
  const id = useId();
  const helper = error && errorText ? errorText : supportingText;

  return (
    <m3e-form-field variant="outlined" error={error}>
      <label slot="label" htmlFor={id}>
        {label}
        {/* A dot, not a sentence: the label already names the field, and the
            marker has to survive a 2-column grid of six of them. Shape carries
            the meaning, so it reads the same in grayscale. */}
        {modified ? <span className="field-modified" aria-hidden="true" /> : null}
      </label>
      <input
        ref={inputRef}
        id={id}
        type={type}
        value={value}
        min={min}
        max={max}
        step={step}
        maxLength={maxLength}
        placeholder={placeholder}
        autoComplete={autoComplete}
        disabled={disabled}
        aria-invalid={error || undefined}
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
      />
      {helper ? <span slot={error ? "error" : "hint"}>{helper}</span> : null}
    </m3e-form-field>
  );
}

type SelectFieldProps = {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  selectRef?: RefObject<HTMLSelectElement | null>;
  /** Fired when the user opens the picker, before a value is chosen. */
  onOpen?: () => void;
};

export function SelectField({ label, value, options, onChange, disabled, selectRef, onOpen }: SelectFieldProps) {
  const id = useId();

  return (
    // A select never carries hint or error text in this app, but the field still
    // reserved the subscript row: 83 px of host around a 56 px box. The focus
    // ring then framed a 27 px empty band instead of the field.
    <m3e-form-field variant="outlined" float-label="always" hide-subscript="always" className="select-field">
      <label slot="label" htmlFor={id}>
        {label}
      </label>
      <select
        ref={selectRef}
        id={id}
        value={value}
        disabled={disabled}
        onPointerDown={(event) => {
          // A right click on a select opens a context menu, not the picker.
          if (event.button === 0) onOpen?.();
        }}
        onKeyDown={(event) => {
          // The keys a closed native select opens on. Everything else (Tab,
          // letters, Escape) leaves the picker closed, and asking then would
          // turn passing through the drawer into a permission prompt.
          if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown" || event.key === "ArrowUp") {
            onOpen?.();
          }
        }}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <m3e-icon slot="suffix" name="arrow_drop_down" className="select-arrow"></m3e-icon>
    </m3e-form-field>
  );
}

type SegmentedControlProps = {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
};

export function SegmentedControl({ label, value, options, onChange, disabled, className }: SegmentedControlProps) {
  const ref = useRef<SegmentedElement | null>(null);

  useElementEvent(ref, "change", (element) => {
    const next = element.value;
    onChange(typeof next === "string" ? next : (next?.[0] ?? ""));
  });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.querySelectorAll("m3e-button-segment").forEach((segment) => {
      const segmentElement = segment as SegmentElement;
      const segmentValue = segmentElement.value || segment.getAttribute("value") || "";
      const shouldCheck = segmentValue === value;
      if (segmentElement.checked !== shouldCheck) segmentElement.checked = shouldCheck;
    });
  }, [value]);

  return (
    <m3e-segmented-button ref={ref} className={className} disabled={disabled} aria-label={label}>
      {options.map((option) => (
        <m3e-button-segment key={option.value} value={option.value} checked={option.value === value}>
          {option.label}
        </m3e-button-segment>
      ))}
    </m3e-segmented-button>
  );
}

type SwitchFieldProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
};

export function SwitchField({ checked, onChange, label, disabled }: SwitchFieldProps) {
  const ref = useRef<SwitchElement | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (element && element.checked !== checked) element.checked = checked;
  }, [checked]);

  useElementEvent(ref, "change", (element) => onChange(element.checked));

  return (
    <label className="switch-row">
      <m3e-switch ref={ref} checked={checked} disabled={disabled} aria-label={label} />
      <span>{label}</span>
    </label>
  );
}

type SliderFieldProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onInput: (value: number) => void;
};

export function SliderField({ label, value, min, max, step, onInput }: SliderFieldProps) {
  const sliderRef = useRef<HTMLElement | null>(null);
  const thumbRef = useRef<SliderThumbElement | null>(null);

  useEffect(() => {
    const thumb = thumbRef.current;
    if (thumb && thumb.value !== value) thumb.value = value;
  }, [value]);

  useElementEvent(sliderRef, "input", () => {
    const next = thumbRef.current?.value;
    if (typeof next === "number") onInput(next);
  });

  return (
    <m3e-slider ref={sliderRef} min={min} max={max} step={step} labelled>
      <m3e-slider-thumb ref={thumbRef} value={value} aria-label={label} />
    </m3e-slider>
  );
}

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

export function ConfirmDialog({ open, title, message, confirmLabel, onConfirm, onCancel }: ConfirmDialogProps) {
  const t = useT();
  const ref = useRef<DialogElement | null>(null);
  const cancelRef = useRef<HTMLElement | null>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (open && !element.open) element.open = true;
    if (!open && element.open) void element.hide();
  }, [open]);

  useEffect(() => {
    restoreFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      const target = restoreFocus.current;
      if (target?.isConnected) target.focus();
    };
  }, []);

  useElementEffectFocus(open, cancelRef);

  useElementEvent(ref, "closed", () => {
    if (open) onCancel();
  });

  return (
    <m3e-dialog ref={ref} dismissible close-label={t("dialog.close")}>
      <span slot="header" className="dialog-title">{title}</span>
      <p className="dialog-message">{message}</p>
      <div slot="actions" className="dialog-actions">
        <m3e-button ref={cancelRef} variant="text" onClick={onCancel}>
          {t("dialog.cancel")}
        </m3e-button>
        <m3e-button variant="text" className="danger-button" onClick={onConfirm}>
          {confirmLabel}
        </m3e-button>
      </div>
    </m3e-dialog>
  );
}

/** Moves focus to the safe action once the dialog has opened. */
function useElementEffectFocus(open: boolean, target: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => target.current?.focus(), 150);
    return () => window.clearTimeout(id);
  }, [open, target]);
}
