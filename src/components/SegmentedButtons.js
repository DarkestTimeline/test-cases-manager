"use client";

// The button flavour of SegmentedControl: switches a view on the page instead
// of navigating, with the same look.
export default function SegmentedButtons({ options, value, onChange, label }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex max-w-full overflow-x-auto rounded-lg bg-slate-100 p-0.5 border"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`px-2.5 sm:px-3 py-1.5 text-sm font-medium rounded-md whitespace-nowrap transition-colors ${
            value === option.value
              ? "bg-white text-primary shadow-sm"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
