import { createSuite } from "../actions";
import NewCollectionForm from "@/components/NewCollectionForm";
import BackLink from "@/components/BackLink";
import { createClient } from "@/lib/supabase/server";
import { loadPickerCases } from "@/lib/pickerCases";
import { PAGE } from "@/lib/pageWidths";
import { getProject } from "@/lib/project";

export default async function NewSuite({ params }) {
  const { code } = await params;
  const project = await getProject(code);
  const supabase = await createClient();
  const cases = await loadPickerCases(supabase, project.id);

  return (
    <main className={PAGE.wide}>
      <BackLink href={`/projects/${project.code}/suites`} label="Suites" />
      <h1 className="mb-6">New Suite</h1>
      <NewCollectionForm
        action={createSuite}
        hiddenFields={{ projectCode: project.code }}
        initialValues={{ name: "", description: "" }}
        submitLabel="Create Suite"
        pendingLabel="Creating..."
        cancelHref={`/projects/${project.code}/suites`}
        cases={cases}
        casePrefix={project.code}
        noun="suite"
        grouped={true}
        emptyText="Start with whole modules, or pick individual test cases. You can also add them later."
      />
    </main>
  );
}
