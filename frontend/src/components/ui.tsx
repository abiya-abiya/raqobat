import clsx from "clsx";
import type { ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { forwardRef } from "react";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

type Variant = "primary" | "confirm" | "outline" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-cobalt text-white hover:bg-cobalt-hover shadow-[inset_0_-1px_0_rgb(0_0_0/0.18)]",
  confirm: "bg-turquoise text-white hover:brightness-110 shadow-[inset_0_-1px_0_rgb(0_0_0/0.18)]",
  outline: "border border-rule-strong bg-sheet text-ink hover:border-ink-faint hover:bg-porcelain/60",
  ghost: "text-ink-soft hover:text-ink hover:bg-ink/5",
  danger: "border border-carmine/30 bg-sheet text-carmine hover:bg-carmine-50",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "sm" | "md";
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "outline", size = "md", loading, icon, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-ctl)] font-medium transition-[background,color,border,filter] duration-150 disabled:cursor-not-allowed disabled:opacity-55",
        size === "sm" ? "h-8 px-3 text-[13.5px]" : "h-10 px-4 text-[14.5px]",
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[13.5px] font-medium text-ink">
        {label}
      </label>
      {children}
      {hint && <p className="text-[12.5px] text-ink-faint">{hint}</p>}
    </div>
  );
}

const control =
  "w-full rounded-[var(--radius-ctl)] border border-rule-strong bg-sheet px-3 text-[14.5px] text-ink placeholder:text-ink-faint/80 transition-colors hover:border-ink-faint focus:border-cobalt focus:outline-none focus:ring-2 focus:ring-cobalt/20";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref,
) {
  return <input ref={ref} className={cn(control, "h-10", className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, ...rest },
  ref,
) {
  return <textarea ref={ref} className={cn(control, "min-h-24 py-2 leading-relaxed", className)} {...rest} />;
});

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        control,
        "h-10 cursor-pointer appearance-none [background-size:16px] [background-position:right_10px_center] [background-repeat:no-repeat] pr-9",
        "[background-image:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2346526b' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")]",
        className,
      )}
      {...rest}
    >
      {children}
    </select>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx("size-4 animate-spin text-ink-faint", className)} aria-label="Yuklanmoqda" />;
}

export function Progress({ value, max, className }: { value: number; max: number; className?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={clsx("h-1.5 overflow-hidden rounded-full bg-cobalt-100", className)}
    >
      <div className="h-full rounded-full bg-cobalt transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx("flex flex-col items-start gap-3 px-8 py-12", className)}>
      {icon && <div className="text-cobalt">{icon}</div>}
      <h3 className="text-[17px] font-semibold">{title}</h3>
      {children && <div className="max-w-[56ch] text-[14.5px] text-ink-soft">{children}</div>}
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  const message = error instanceof Error ? error.message : String(error);
  return (
    <div role="alert" className="rounded-[var(--radius-ctl)] border border-carmine/25 bg-carmine-50 px-3 py-2 text-[13.5px] text-carmine">
      {message}
    </div>
  );
}

export function PageHeader({ title, lead, actions }: { title: string; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
      <div>
        <h1 className="text-[28px] font-semibold leading-tight">{title}</h1>
        {lead && <p className="mt-1.5 max-w-[70ch] text-[15px] text-ink-soft">{lead}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
