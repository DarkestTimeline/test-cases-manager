"use client";

import { useState } from "react";
import Button from "@/components/Button";
import { createModuleInline } from "@/app/projects/[code]/modules/actions";
import { MAX_NAME_LENGTH } from "@/lib/limits";

// The "Modules" checkboxes of the test case form, plus a way to create a new
// module on the spot. The checkboxes are ordinary form fields (name="moduleIds")
// that the form's own action reads when the test case is saved. The "new module"
// input has no name, so it is never submitted with the form, and Enter in it
// creates the module instead of saving the test case.
//
// A module created here exists right away, even if the test case is never saved.
export default function ModulePicker({
  projectCode,
  modules,
  selectedIds,
  onCreated,
}) {
  const [checked, setChecked] = useState(() => new Set(selectedIds));
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);

  function toggle(id) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function cancel() {
    setAdding(false);
    setName("");
    setError(null);
  }

  async function create() {
    if (pending || !name.trim()) return;
    setPending(true);
    setError(null);
    const result = await createModuleInline(projectCode, name);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    onCreated(result.item);
    setChecked((prev) => new Set(prev).add(result.item.id));
    setName("");
    setAdding(false);
  }

  return (
    <div>
      <p className="text-sm font-medium mb-1">Modules</p>
      {modules.length > 0 && (
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {modules.map((mod) => (
            <label
              key={mod.id}
              className="flex items-center gap-2 border rounded p-2"
            >
              <input
                type="checkbox"
                name="moduleIds"
                value={mod.id}
                checked={checked.has(mod.id)}
                onChange={() => toggle(mod.id)}
              />
              {mod.name}
            </label>
          ))}
        </div>
      )}

      {adding ? (
        <div className="mt-2">
          <div className="flex items-center gap-2">
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  create();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  cancel();
                }
              }}
              maxLength={MAX_NAME_LENGTH}
              placeholder="New module name"
              aria-label="New module name"
              className="flex-1 border rounded p-2 text-sm"
            />
            <Button
              type="button"
              onClick={create}
              disabled={pending || !name.trim()}
            >
              {pending ? "Adding..." : "Add"}
            </Button>
            <Button type="button" variant="ghost" onClick={cancel}>
              Cancel
            </Button>
          </div>
          {error && (
            <p role="alert" className="mt-1 text-sm text-danger">
              {error}
            </p>
          )}
        </div>
      ) : (
        <div className={modules.length > 0 ? "mt-2" : ""}>
          <Button type="button" variant="ghost" onClick={() => setAdding(true)}>
            + New module
          </Button>
        </div>
      )}
    </div>
  );
}
