// interactive: the card is a link, so it lifts a little under the pointer.
export default function Card({ className = "", interactive = false, children }) {
  return (
    <div
      className={`bg-white border border-slate-200 rounded-lg p-4 shadow-sm ${
        interactive ? "lift " : ""
      }${className}`}
    >
      {children}
    </div>
  );
}
