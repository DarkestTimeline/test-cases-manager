// The "copy results" content for a run, for pasting into chat or a report. It
// speaks about modules, not individual test cases (their codes mean nothing to
// most readers). One description of the report becomes two things: plain text
// ("* " bullets, no emojis) and formatted HTML (real bullets, emojis, bold
// headings, and a blank line before "Devices").
//
//   Results after testing <suite> with <product> <build>:
//
//   * No issues with <module>
//   * Issues found with <module>
//      * [BUG REPORT LINK]                (one per failed test case)
//   * Skipped testing for <module>: <reason from the notes, or [REASON]>
//
//   Devices
//   * <device> - <OS>
//
// Blocked cases are not mentioned. The [BRACKETED] parts are for the tester to
// fill in after pasting. The formatted version puts an emoji in front of each
// module line (check mark, cross, skip, hourglass; see ICON below).
//
// A run that is not finished says so. In progress: "Results so far ... (testing
// is still in progress: 3 of 5 test cases done)", "No issues so far with X" and
// "Still to test in X". Cancelled: "(testing was cancelled before it finished
// ...)" and "Not tested in X".
import { richTextToPlainText } from "./richText";

export const BUG_LINK_PLACEHOLDER = "[BUG REPORT LINK]";
export const SKIP_REASON_PLACEHOLDER = "[REASON]";

export const ICON = {
  ok: "\u2705", // check mark
  issue: "\u274c", // cross mark
  skipped: "\u23ed\ufe0f", // skip-next
  todo: "\u23f3", // hourglass
};

// The reasons given in the notes of the skipped cases (each reason once). A
// skipped case without a note leaves a [REASON] placeholder to fill in.
function skipReasons(skipped) {
  const reasons = [];
  let missing = false;
  for (const result of skipped) {
    const note = result.notes
      ? richTextToPlainText(result.notes).replace(/\s*\n+\s*/g, " ").trim()
      : "";
    if (!note) missing = true;
    else if (!reasons.includes(note)) reasons.push(note);
  }
  if (missing) reasons.push(SKIP_REASON_PLACEHOLDER);
  return reasons.join("; ");
}

// state: "completed" | "in_progress" | "cancelled"
function moduleItems(name, results, state) {
  const failed = results.filter((r) => r.status === "fail");
  const passed = results.filter((r) => r.status === "pass");
  const skipped = results.filter((r) => r.status === "skipped");
  const pending =
    state === "completed" ? [] : results.filter((r) => r.status === "pending");
  const items = [];

  if (failed.length > 0) {
    // One link per failed case; delete the extra lines if bugs are shared.
    items.push({
      icon: ICON.issue,
      text: `Issues found with ${name}`,
      subs: failed.map(() => BUG_LINK_PLACEHOLDER),
    });
  } else if (passed.length > 0) {
    // "No issues" is only a fact once the whole module has been tested.
    items.push({
      icon: ICON.ok,
      text:
        pending.length > 0
          ? `No issues so far with ${name}`
          : `No issues with ${name}`,
      subs: [],
    });
  }

  if (skipped.length > 0) {
    // A module that was tested in part says "part of"; one skipped entirely
    // does not.
    const tested = failed.length + passed.length > 0;
    items.push({
      icon: ICON.skipped,
      text: `Skipped testing for ${tested ? "part of " : ""}${name}: ${skipReasons(skipped)}`,
      subs: [],
    });
  }

  if (pending.length > 0) {
    items.push({
      icon: ICON.todo,
      text: `${state === "cancelled" ? "Not tested in" : "Still to test in"} ${name}`,
      subs: [],
    });
  }
  return items;
}

function deviceLines(devices, os) {
  if (Array.isArray(devices) && devices.length > 0) {
    return devices.map(
      (device) => `${device.name}${device.os ? ` - ${device.os}` : ""}`,
    );
  }
  // A run without devices (for example a web run) still says what it ran on.
  return os ? [os] : [];
}

// moduleGroups: [{ module: { name }, results }], in the run page's order.
// ungrouped: results of test cases that were in no module.
export function buildResults({
  suiteName,
  productName,
  buildVersion,
  os,
  moduleGroups,
  ungrouped,
  devices,
  state = "completed",
}) {
  const product = [productName, buildVersion].filter(Boolean).join(" ");
  const testing = `${suiteName}${product ? ` with ${product}` : ""}`;

  let heading;
  if (state === "completed") {
    heading = `Results after testing ${testing}:`;
  } else {
    const all = [...moduleGroups.flatMap((group) => group.results), ...ungrouped];
    const done = all.filter((result) => result.status !== "pending").length;
    const why =
      state === "cancelled"
        ? "testing was cancelled before it finished"
        : "testing is still in progress";
    heading = `Results so far from testing ${testing} (${why}: ${done} of ${all.length} test cases done):`;
  }

  const items = [];
  for (const group of moduleGroups) {
    items.push(...moduleItems(group.module.name, group.results, state));
  }
  if (ungrouped.length > 0) {
    items.push(...moduleItems("other test cases", ungrouped, state));
  }
  if (items.length === 0) {
    items.push({
      icon: "",
      text: "No passed, failed or skipped test cases",
      subs: [],
    });
  }

  return { heading, items, devices: deviceLines(devices, os) };
}

// Plain text: "* " bullets, sub-bullets indented by three spaces, no emojis.
export function resultsToPlainText({ heading, items, devices }) {
  const lines = [heading, ""];
  for (const item of items) {
    lines.push(`* ${item.text}`);
    for (const sub of item.subs) lines.push(`   * ${sub}`);
  }
  if (devices.length > 0) {
    lines.push("", "Devices", ...devices.map((device) => `* ${device}`));
  }
  return lines.join("\n");
}

const escapeHtml = (text) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// Formatted: emojis, a bold heading and real (nested) bullet lists, which chat
// tools, documents and email keep when pasted. Bold is a <b> with an inline
// font-weight, which editors honour more reliably than a bare tag, and the
// blank line before "Devices" is a line break at the start of its paragraph.
const BOLD = (text) => `<b style="font-weight:700">${text}</b>`;
export function resultsToHtml({ heading, items, devices }) {
  const list = items
    .map((item) => {
      const subs =
        item.subs.length > 0
          ? `<ul>${item.subs.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>`
          : "";
      return `<li>${item.icon ? `${item.icon} ` : ""}${escapeHtml(item.text)}${subs}</li>`;
    })
    .join("");
  const deviceList =
    devices.length > 0
      ? `<p><br>${BOLD("Devices")}</p><ul>${devices.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul>`
      : "";
  return `<p>${BOLD(escapeHtml(heading))}</p><ul>${list}</ul>${deviceList}`;
}

export const formatResultsText = (options) =>
  resultsToPlainText(buildResults(options));
export const formatResultsHtml = (options) =>
  resultsToHtml(buildResults(options));
