import Link from "next/link";
import Spinner from "./Spinner";

const VARIANT_STYLES = {
  primary: "bg-primary text-white hover:bg-primary-hover",
  secondary: "bg-neutral text-neutral-text hover:bg-neutral-hover",
  success: "bg-success text-white hover:bg-success-hover",
  danger: "bg-danger text-white hover:bg-danger-hover",
  dark: "bg-dark text-white hover:bg-dark-hover",
  warning: "bg-warning text-white hover:bg-warning-hover",
  skip: "bg-skip text-white hover:bg-skip-hover",
  ghost: "text-primary hover:underline",
  ghostDanger: "text-danger hover:underline",
  icon: "text-slate-400 hover:text-slate-900",
  iconDanger: "text-slate-400 hover:text-danger",
  dangerIcon: "text-danger hover:bg-danger/10 rounded-md",
  dangerOutline:
    "border border-danger text-danger bg-white hover:bg-danger hover:text-white",
};

const SIZE_STYLES = {
  lg: "px-5 py-2.5 text-sm",
  md: "px-4 py-2 text-sm",
  sm: "px-3 py-1 text-xs",
};

export default function Button({
  variant = "primary",
  size = "md",
  href,
  className = "",
  loading = false,
  disabled = false,
  children,
  ...rest
}) {
  const isGhost =
    variant === "ghost" ||
    variant === "ghostDanger" ||
    variant === "icon" ||
    variant === "iconDanger" ||
    variant === "dangerIcon";
  const shape = isGhost
    ? "inline-flex items-center font-medium"
    : "inline-flex items-center justify-center rounded font-medium";
  const sizing = isGhost ? "text-xs" : SIZE_STYLES[size];
  const isDisabled = disabled || loading;
  // Pressing a button squashes it a little; the colour change is smoothed.
  const feel =
    "transition-[transform,background-color,color,opacity,box-shadow] duration-150 motion-safe:active:scale-[0.97] disabled:active:scale-100";
  const state = loading
    ? "opacity-80 cursor-wait"
    : disabled
      ? "opacity-40 cursor-not-allowed"
      : "";
  const classes =
    `${shape} ${sizing} ${VARIANT_STYLES[variant]} ${feel} ${state} ${className}`.trim();

  if (href) {
    return (
      <Link href={href} className={classes}>
        {children}
      </Link>
    );
  }

  return (
    <button
      className={classes}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && <Spinner size={14} className="mr-2" />}
      {children}
    </button>
  );
}
