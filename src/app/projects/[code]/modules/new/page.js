import { createModule } from "../actions";
import NewCollectionForm from "@/components/NewCollectionForm";
import BackLink from "@/components/BackLink";
import { createClient } from "@/lib/supabase/server";
import { loadPickerCases } from "@/lib/pickerCases";
import { PAGE } from "@/lib/pageWidths";
import { getProject } from "@/lib/project";

export default async function NewModule({ params }) {
  const { code } = await params;
  const project = await getProject(code);
  const supabase = await createClient();
  const cases = await loadPickerCases(supabase, project.id);

  return (
    <main className={PAGE.wide}>
      <BackLink href={`/projects/${project.code}/modules`} label="Modules" />
      <h1 className="mb-6">New Module</h1>
      <NewCollectionForm
        action={createModule}
        hiddenFields={{ projectCode: project.code }}
        initialValues={{ name: "", description: "" }}
        submitLabel="Create Module"
        pendingLabel="Creating..."
        cancelHref={`/projects/${project.code}/modules`}
        cases={cases}
        casePrefix={project.code}
        noun="module"
        grouped={false}
        emptyText="Choose the test cases that belong in this module now, or add them later."
      />
    </main>
  );
}
