import Button from "./Button";
import { ArrowLeftIcon } from "./icons";

// A real button (not a text link) so the way out of a page is easy to see.
export default function BackLink({ href, label }) {
  return (
    <div className="mb-4">
      <Button href={href} variant="secondary" size="sm">
        <ArrowLeftIcon size={14} className="mr-1.5" />
        Back to {label}
      </Button>
    </div>
  );
}
