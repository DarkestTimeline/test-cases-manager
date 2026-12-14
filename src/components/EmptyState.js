// A friendly placeholder for a list with nothing in it.
export default function EmptyState({ icon: Icon, title, children }) {
  return (
    <div className="rounded-lg border border-dashed px-6 py-12 text-center">
      {Icon && (
        <div className="float mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary-light text-primary">
          <Icon size={24} />
        </div>
      )}
      <p className="font-medium text-slate-700">{title}</p>
      {children && (
        <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
          {children}
        </p>
      )}
    </div>
  );
}
