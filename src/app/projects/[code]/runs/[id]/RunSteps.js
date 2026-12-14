import Badge from "@/components/Badge";
import Button from "@/components/Button";
import { StepBody, blockCaption } from "@/components/StepsView";
import { RESOLVED_ACCENT, STATUS_STYLES } from "@/lib/badgeStyles";
import { formatStatusLabel } from "@/lib/formatLabel";
import { stepStatusOf } from "@/lib/stepResults";

const RESULT_BUTTONS = [
  { status: "pass", label: "Pass", variant: "success", ring: "ring-success" },
  { status: "fail", label: "Fail", variant: "danger", ring: "ring-danger" },
  { status: "blocked", label: "Blocked", variant: "warning", ring: "ring-warning" },
  { status: "skipped", label: "Skipped", variant: "skip", ring: "ring-skip" },
];

// The Pass / Fail / Blocked / Skipped buttons, the same for a whole test case
// and for each of its steps: the current result gets a ring.
export function ResultButtons({ status, onPick, label }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {RESULT_BUTTONS.map((button) => (
        <Button
          key={button.status}
          onClick={() => onPick(button.status)}
          variant={button.variant}
          size="sm"
          aria-pressed={status === button.status}
          className={
            status === button.status ? `ring-2 ring-offset-1 dark:ring-offset-[#020617] ${button.ring}` : ""
          }
        >
          {button.label}
        </Button>
      ))}
    </div>
  );
}

// The steps of one test case in a run, each with its own result. `steps` is
// the cleaned list (see visibleSteps) and `stepResults` the saved results,
// keyed by step id. Every step is a small card in the style of the test case
// cards around it (coloured left edge once it has a result, ring while
// hovered) with the same result buttons; clicking the current result again
// clears it. Once the run is finished the result shows as a badge instead.
// Steps that came from a Step Block keep their "From SB-03 ..." caption.
export default function RunSteps({
  steps,
  stepResults,
  isLocked,
  hoveredStepId,
  onHoverStep,
  onStepStatus,
}) {
  return (
    <ol className="space-y-2">
      {steps.map((step, index) => {
        const current = stepStatusOf(stepResults, step.id);
        const isHovered = !isLocked && hoveredStepId === step.id;
        return (
          <li
            key={step.id}
            onMouseEnter={() => onHoverStep?.(step.id)}
            onMouseLeave={() => onHoverStep?.(null)}
            className={`flex flex-col gap-3 rounded-lg border p-3 transition-shadow transition-colors sm:flex-row sm:items-start sm:justify-between ${
              RESOLVED_ACCENT[current] || ""
            } ${isHovered ? "ring-2 ring-primary" : ""}`}
          >
            <div className="flex min-w-0 flex-1 gap-3">
              <span className="w-5 shrink-0 pt-px text-right text-sm text-slate-400">
                {index + 1}
              </span>
              <StepBody step={step} block={blockCaption(steps, index)} />
            </div>

            {isLocked ? (
              current && (
                <Badge className={STATUS_STYLES[current]}>
                  {formatStatusLabel(current)}
                </Badge>
              )
            ) : (
              <ResultButtons
                status={current}
                onPick={(status) => onStepStatus(step.id, status)}
                label={`Result of step ${index + 1}`}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
