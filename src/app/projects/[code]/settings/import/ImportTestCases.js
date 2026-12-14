"use client";

import { useMemo, useState } from "react";
import Papa from "papaparse";
import Button from "@/components/Button";
import Badge from "@/components/Badge";
import { downloadFile } from "@/lib/downloadFile";
import { importTestCases } from "@/app/projects/[code]/test-cases/actions";
import { validateRow, MAX_IMPORT_ROWS } from "@/lib/testCaseValidation";
import { csvRowToSteps } from "@/lib/steps";
import { richTextToPlainText } from "@/lib/richText";

const REQUIRED_COLUMNS = ["title"];
const VALID_PRIORITIES = ["low", "medium", "high", "critical"];
const TEMPLATE_COLUMNS = [
  "title",
  "preconditions",
  "steps",
  "priority",
  "modules",
];

export default function ImportTestCases({
  projectCode,
  modules,
  allModulesForWarnings,
}) {
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [importResult, setImportResult] = useState(null);
  const [isImporting, setIsImporting] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);

  const moduleNameSet = new Set(modules.map((m) => m.name.toLowerCase()));
  const archivedModuleNameSet = new Set(
    (allModulesForWarnings || [])
      .filter((m) => m.archived_at)
      .map((m) => m.name.toLowerCase()),
  );

  function handleFileChange(e) {
    const file = e.target.files[0];
    if (!file) return;

    setFileName(file.name);
    setError("");
    setImportResult(null);
    setRows([]);

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const missingColumns = REQUIRED_COLUMNS.filter(
          (col) => !results.meta.fields.includes(col),
        );
        if (missingColumns.length > 0) {
          setError(`Missing expected column(s): ${missingColumns.join(", ")}`);
          return;
        }
        if (results.data.length === 0) {
          setError("This file has a header but no rows.");
          return;
        }
        if (results.data.length > MAX_IMPORT_ROWS) {
          setError(
            `This file has ${results.data.length} rows. Import at most ${MAX_IMPORT_ROWS} at a time by splitting the file.`,
          );
          return;
        }
        setRows(results.data);
      },
      error: () => {
        setError("Could not parse this file. Make sure it is a valid CSV.");
      },
    });
  }

  function handleDownloadTemplate() {
    downloadFile("test-cases-template.csv", `${TEMPLATE_COLUMNS.join(",")}\n`);
  }

  async function handleImport() {
    setIsImporting(true);
    setError("");
    try {
      const result = await importTestCases(rows, projectCode);
      if (result.error) {
        setError(result.error);
        return;
      }
      setImportResult(result);
      setRows([]);
      setFileName("");
      setFileInputKey((k) => k + 1);
    } catch {
      setError(
        "The import did not finish, so its result is unknown. Check the Test Cases list before importing again, to avoid creating duplicates.",
      );
    } finally {
      setIsImporting(false);
    }
  }

  const rowSteps = useMemo(() => rows.map((row) => csvRowToSteps(row)), [rows]);
  const rowErrors = rows.map((row) => validateRow(row));
  const errorCount = rowErrors.filter((errs) => errs.length > 0).length;
  const hasErrors = errorCount > 0;

  const rowWarnings = rows.map((row) => {
    const names = (row.modules || "")
      .split(",")
      .map((n) => n.trim())
      .filter(Boolean);
    return names
      .map((name) => {
        const lower = name.toLowerCase();
        if (archivedModuleNameSet.has(lower))
          return { name, reason: "archived" };
        if (!moduleNameSet.has(lower)) return { name, reason: "not found" };
        return null;
      })
      .filter(Boolean);
  });
  const warningCount = rowWarnings.filter((w) => w.length > 0).length;

  return (
    <div>
      <h2 className="mb-4">Import Test Cases</h2>
      <p className="text-slate-600 mb-2">
        Upload a CSV with a{" "}
        <code className="bg-slate-100 px-1 rounded">title</code> column (the
        only required one). Optional columns:{" "}
        <code className="bg-slate-100 px-1 rounded">preconditions</code>,{" "}
        <code className="bg-slate-100 px-1 rounded">steps</code> (one step per
        line),{" "}
        <code className="bg-slate-100 px-1 rounded">priority</code> and{" "}
        <code className="bg-slate-100 px-1 rounded">modules</code>, which can
        list one or more existing module names, comma-separated.
      </p>
      <p className="text-slate-600 mb-2 text-sm">
        A file exported from this app also has a{" "}
        <code className="bg-slate-100 px-1 rounded">steps_json</code> column,
        which keeps every step&apos;s data, expected result and formatting.
        Older files with{" "}
        <code className="bg-slate-100 px-1 rounded">steps_to_reproduce</code>{" "}
        and{" "}
        <code className="bg-slate-100 px-1 rounded">expected_result</code>{" "}
        columns still import: each line becomes a step, and the expected result
        goes on the last one.
      </p>

      <div className="mb-4">
        <Button onClick={handleDownloadTemplate} variant="secondary" size="sm">
          Download a blank template
        </Button>
      </div>

      <div className="mb-6">
        <input
          key={fileInputKey}
          type="file"
          accept=".csv"
          onChange={handleFileChange}
          className="block text-sm text-slate-600 cursor-pointer
            file:mr-4 file:py-2 file:px-4 file:rounded file:border-0
            file:text-sm file:font-medium file:bg-primary file:text-white
            hover:file:bg-primary-hover file:cursor-pointer"
        />
      </div>

      {error && (
        <p role="alert" className="text-danger text-sm mb-4">
          {error}
        </p>
      )}

      {importResult && (
        <div className="mb-4 space-y-1">
          <p role="status" className="text-success text-sm font-medium">
            Imported {importResult.importedCount} test case
            {importResult.importedCount !== 1 ? "s" : ""}.
          </p>
          {importResult.linkError && (
            <p role="alert" className="text-sm text-danger">
              The test cases were created, but their modules could not be linked
              ({importResult.linkError}). Do not import this file again, or the
              test cases will be duplicated. Assign the modules by editing them.
            </p>
          )}
          {importResult.unmatchedModuleNames.length > 0 && (
            <p className="text-sm text-amber-700">
              These module names did not match anything and were skipped:{" "}
              {importResult.unmatchedModuleNames.join(", ")}
            </p>
          )}
          {importResult.archivedModuleNames.length > 0 && (
            <p className="text-sm text-amber-700">
              These modules are archived, so no links were made:{" "}
              {importResult.archivedModuleNames.join(", ")}
            </p>
          )}
        </div>
      )}

      {rows.length > 0 && (
        <>
          <p className="text-sm mb-2 flex items-center gap-2 flex-wrap">
            Found {rows.length} row{rows.length !== 1 ? "s" : ""} in {fileName}
            {hasErrors && (
              <Badge className="bg-red-100 text-red-700">
                {errorCount} row{errorCount !== 1 ? "s" : ""} need attention
              </Badge>
            )}
            {warningCount > 0 && (
              <Badge className="bg-amber-100 text-amber-700">
                {warningCount} row{warningCount !== 1 ? "s" : ""} with unmatched
                module{warningCount !== 1 ? "s" : ""}
              </Badge>
            )}
          </p>
          <div className="max-h-[60vh] overflow-auto border rounded mb-4">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-100">
                <tr>
                  <th className="text-left p-2">Title</th>
                  <th className="text-left p-2">Preconditions</th>
                  <th className="text-left p-2">Steps</th>
                  <th className="text-left p-2">Priority</th>
                  <th className="text-left p-2">Modules</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr
                    key={i}
                    className={
                      rowErrors[i].length > 0
                        ? "bg-red-50 border-t border-red-200"
                        : rowWarnings[i].length > 0
                          ? "bg-amber-50 border-t border-amber-200"
                          : "border-t"
                    }
                  >
                    <td className="p-2 align-top">
                      {row.title || (
                        <span className="text-slate-400 italic">—</span>
                      )}
                      {rowErrors[i].length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {rowErrors[i].map((err) => (
                            <Badge
                              key={err}
                              className="bg-red-100 text-red-700"
                            >
                              {err}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="p-2 align-top">
                      {row.preconditions || (
                        <span className="text-slate-400 italic">—</span>
                      )}
                    </td>
                    <td className="p-2 align-top">
                      {rowSteps[i].length > 0 ? (
                        <ol className="list-decimal space-y-0.5 pl-4">
                          {rowSteps[i].map((step) => (
                            <li key={step.id}>
                              {richTextToPlainText(step.action)}
                              {step.expected && (
                                <span className="text-slate-500">
                                  {" "}
                                  → {richTextToPlainText(step.expected)}
                                </span>
                              )}
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <span className="text-slate-400 italic">—</span>
                      )}
                    </td>
                    <td className="p-2 align-top">
                      {row.priority || (
                        <span className="text-slate-400 italic">—</span>
                      )}
                      {row.priority &&
                        !VALID_PRIORITIES.includes(
                          row.priority.trim().toLowerCase(),
                        ) && (
                          <div className="mt-1">
                            <Badge className="bg-amber-100 text-amber-700">
                              Invalid — will default to Medium
                            </Badge>
                          </div>
                        )}
                    </td>
                    <td className="p-2 align-top">
                      {row.modules || (
                        <span className="text-slate-400 italic">—</span>
                      )}
                      {rowWarnings[i].length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {rowWarnings[i].map((w) => (
                            <Badge
                              key={w.name}
                              className="bg-amber-100 text-amber-700"
                            >
                              &quot;{w.name}&quot;{" "}
                              {w.reason === "archived"
                                ? "is archived — not linked"
                                : "not found"}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button onClick={handleImport} disabled={hasErrors}
          loading={isImporting}>
            {hasErrors
              ? `Fix ${errorCount} row${errorCount !== 1 ? "s" : ""} to continue`
              : isImporting
                ? "Importing..."
                : `Import ${rows.length} Test Case${rows.length !== 1 ? "s" : ""}`}
          </Button>
        </>
      )}
    </div>
  );
}
