import Link from "next/link";
import Card from "./Card";
import CountUp from "./CountUp";

// Pass `href` to make the whole card a link (used for overview shortcuts).
export default function StatCard({
  label,
  value,
  sublabel,
  valueColor,
  href,
}) {
  const card = (
    <Card interactive={Boolean(href)} className="text-center">
      <p
        className="text-3xl font-bold tabular-nums text-primary"
        style={valueColor ? { color: valueColor } : undefined}
      >
        <CountUp value={value} />
      </p>
      <p className="text-sm text-slate-700 mt-1">{label}</p>
      {sublabel && <p className="text-xs text-slate-400 mt-0.5">{sublabel}</p>}
    </Card>
  );

  if (!href) return card;

  return (
    <Link href={href} className="block rounded-lg">
      {card}
    </Link>
  );
}
