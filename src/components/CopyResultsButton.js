"use client";

import { useEffect, useRef, useState } from "react";
import Button from "./Button";
import Modal from "./Modal";
import { CheckIcon, CopyIcon } from "./icons";

// Copies the results as formatted HTML (with a plain-text version alongside, for
// editors that cannot show formatting). Older browsers without ClipboardItem
// copy a temporary, selected copy of the formatted text instead.
async function copyFormatted(html, plainText) {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([plainText], { type: "text/plain" }),
      }),
    ]);
    return;
  }
  const box = document.createElement("div");
  box.contentEditable = "true";
  box.innerHTML = html;
  box.style.position = "fixed";
  box.style.left = "-9999px";
  document.body.appendChild(box);
  const selection = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(box);
  selection.removeAllRanges();
  selection.addRange(range);
  const copied = document.execCommand("copy");
  selection.removeAllRanges();
  box.remove();
  if (!copied) throw new Error("copy was refused");
}

// Two ways to copy the results of a run: as plain text, or formatted. If the
// browser refuses (for example on a page that is not served over HTTPS), the
// text is shown in a box instead, so it can still be selected and copied by hand.
export default function CopyResultsButton({ plainText, html }) {
  const [copied, setCopied] = useState(null); // "plain" | "formatted" | null
  const [manual, setManual] = useState(null); // "plain" | "formatted" | null
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy(kind) {
    try {
      if (kind === "plain") await navigator.clipboard.writeText(plainText);
      else await copyFormatted(html, plainText);
      setCopied(kind);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(null), 2500);
    } catch {
      setManual(kind);
    }
  }

  const buttons = [
    ["plain", "Copy plain text"],
    ["formatted", "Copy formatted text"],
  ];

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {buttons.map(([kind, label]) => (
          <Button
            key={kind}
            type="button"
            variant="secondary"
            onClick={() => copy(kind)}
            // A fixed width, so the buttons do not move when "Copy ..." turns
            // into "Copied" (and back).
            style={{ minWidth: 208, justifyContent: "center" }}
          >
            {copied === kind ? (
              <CheckIcon size={16} className="mr-1.5" />
            ) : (
              <CopyIcon size={16} className="mr-1.5" />
            )}
            {copied === kind ? "Copied" : label}
          </Button>
        ))}
      </div>
      <span className="sr-only" role="status">
        {copied ? "Results copied to the clipboard" : ""}
      </span>

      {manual && (
        <Modal label="Copy results" size="lg" onClose={() => setManual(null)}>
          <h2 className="text-lg font-semibold">Copy results</h2>
          <p className="mb-3 text-sm text-slate-500">
            Your browser did not allow copying automatically. Select the text
            below and copy it (Ctrl+C).
          </p>
          {manual === "formatted" ? (
            <div
              aria-label="Results text"
              className="max-h-80 overflow-y-auto rounded border p-3 text-sm"
              // Built by lib/resultsText.js, which escapes all of the text.
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ) : (
            <textarea
              readOnly
              value={plainText}
              rows={14}
              onFocus={(e) => e.target.select()}
              aria-label="Results text"
              className="w-full rounded border p-2 font-mono text-sm"
            />
          )}
          <div className="mt-4 flex justify-end">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setManual(null)}
            >
              Close
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
