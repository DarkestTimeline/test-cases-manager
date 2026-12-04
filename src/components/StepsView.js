import RichTextView from "@/components/RichTextView";
import { formatId } from "@/lib/displayId";
import { cleanSteps, isBlockRef, normalizeSteps } from "@/lib/steps";

// The content of one step: action, data and expected result, with a small
// "From SB-01 ..." caption above it when `block` is given (the first step of
// each Step Block in a run snapshot). Also used by the run screen, which adds
// its own result buttons around it.
export function StepBody({ step, block = null }) {
  return (
    <div className="min-w-0 flex-1 space-y-1.5 text-sm">
      {block && (
        <p className="text-xs text-slate-500">
          From{" "}
          <span className="font-medium">
            {block.seq_number ? `${formatId("SB", block.seq_number)} ` : ""}
            {block.title}
          </span>
        </p>
      )}
      <RichTextView value={step.action} />
      {step.data && (
        <div>
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Data
          </span>
          <RichTextView value={step.data} className="text-slate-600" />
        </div>
      )}
      {step.expected && (
        <div>
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Expected result
          </span>
          <RichTextView value={step.expected} className="text-slate-600" />
        </div>
      )}
    </div>
  );
}

// The steps a run shows: plain steps only (runs store expanded steps, so
// references have no content here), without empty rows.
export function visibleSteps(steps) {
  return normalizeSteps(cleanSteps(steps)).filter((step) => !isBlockRef(step));
}

// Where a step starts a new Step Block in a list (for the "From ..." caption).
export function blockCaption(list, index) {
  const block = list[index].from_block;
  return block && block.id !== list[index - 1]?.from_block?.id ? block : null;
}

// Read-only numbered list of a test case's steps (action, data, expected
// result). Steps that came from a Step Block (run snapshots) get a small
// "From SB-01 ..." caption above the first step of each block. No hooks, so
// it works in server and client components.
export default function StepsView({ steps }) {
  const list = visibleSteps(steps);
  if (list.length === 0) return null;

  return (
    <ol className="space-y-3">
      {list.map((step, index) => (
        <li key={step.id} className="flex gap-3">
          <span className="w-5 shrink-0 pt-px text-right text-sm text-slate-400">
            {index + 1}
          </span>
          <StepBody step={step} block={blockCaption(list, index)} />
        </li>
      ))}
    </ol>
  );
}
