import { SearchIcon } from "./icons";

// A search box with the magnifier inside it. The icon's position and the input's
// left padding are inline styles on purpose: they must be right even when the
// stylesheet has not picked up a brand-new class name yet.
export default function SearchInput({
  className = "",
  style,
  ariaLabel,
  ...inputProps
}) {
  return (
    <div className={className} style={{ position: "relative", ...style }}>
      <SearchIcon
        size={16}
        aria-hidden="true"
        className="text-slate-400"
        style={{
          position: "absolute",
          left: 12,
          top: "50%",
          transform: "translateY(-50%)",
          pointerEvents: "none",
        }}
      />
      <input
        type="search"
        aria-label={ariaLabel}
        className="w-full rounded border p-2 text-sm"
        style={{ paddingLeft: 36 }}
        {...inputProps}
      />
    </div>
  );
}
