"use client";

import { useState } from "react";
import CasePicker from "./CasePicker";
import NameDescriptionForm from "./NameDescriptionForm";

// The "new module" / "new suite" form: name, description and, optionally, the
// test cases to start with. The selection is kept here (above the form) so it
// is still there after an error.
export default function NewCollectionForm({
  cases,
  casePrefix,
  noun,
  grouped = false,
  emptyText,
  ...formProps
}) {
  const [ids, setIds] = useState([]);
  return (
    <NameDescriptionForm {...formProps}>
      <CasePicker
        cases={cases}
        casePrefix={casePrefix}
        ids={ids}
        onChange={setIds}
        noun={noun}
        grouped={grouped}
        emptyText={emptyText}
      />
    </NameDescriptionForm>
  );
}
