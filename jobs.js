// Saved jobs page: reads the records the job card saves (chrome.storage.local "jobs"),
// and lets you search, filter, sort, remove, export (CSV / JSON) and import (JSON).

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

let jobs = {};
let sort = { key: "ctc", dir: -1 }; // highest pay first

// 1199999 -> "₹11.99 L" (cut, never rounded up); other currencies -> "USD 120K"
function money(n, cur = "INR") {
  if (n == null) return "—";
  const fmt = (v, unit) => `${Math.floor(v * 100 + 1e-9) / 100} ${unit}`;
  if (/^inr$/i.test(cur)) return "₹" + (n >= 1e7 ? fmt(n / 1e7, "Cr") : n >= 1e5 ? fmt(n / 1e5, "L") : n >= 1e3 ? fmt(n / 1e3, "K") : n);
  return `${cur} ${n >= 1e6 ? fmt(n / 1e6, "M") : n >= 1e3 ? fmt(n / 1e3, "K") : n}`;
}
const hasBond = (j) => !!j.bond && !/^\s*(no|nil|none|na|n\/a|-)\s*$/i.test(j.bond);
const date = (t) => (t ? new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—");

// Value used for sorting each column. Missing numbers always sort last.
const sortVal = {
  eligible: (j) => (j.eligible ? 1 : 0),
  steps: (j) => j.steps?.length ?? 0,
  bond: (j) => (hasBond(j) ? 1 : 0),
};

function filtered() {
  const q = $("q").value.trim().toLowerCase();
  const type = $("f-type").value;
  const minCtc = parseFloat($("f-minctc").value);
  return Object.values(jobs).filter((j) =>
    (!q || [j.company, j.role, j.type, j.location, j.status, j.category].join(" ").toLowerCase().includes(q)) &&
    (!$("f-eligible").checked || j.eligible) &&
    (!$("f-open").checked || j.open) &&
    (!$("f-nobond").checked || !hasBond(j)) &&
    (!type || j.type === type) &&
    (isNaN(minCtc) || (j.ctc ?? 0) >= minCtc * 1e5) // LPA -> rupees
  );
}

function sorted(list) {
  const get = sortVal[sort.key] || ((j) => j[sort.key]);
  return list.sort((a, b) => {
    const x = get(a), y = get(b);
    if (x == null || x === "") return 1;
    if (y == null || y === "") return -1;
    return (typeof x === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * sort.dir;
  });
}

function render() {
  // Type filter options come from the saved data.
  const types = [...new Set(Object.values(jobs).map((j) => j.type).filter(Boolean))].sort();
  const sel = $("f-type"), cur = sel.value;
  sel.innerHTML = `<option value="">All</option>` + types.map((t) => `<option>${esc(t)}</option>`).join("");
  sel.value = types.includes(cur) ? cur : "";

  const list = sorted(filtered());
  const total = Object.keys(jobs).length;
  $("count").textContent = total ? `${list.length} of ${total}` : "";
  $("empty").hidden = list.length > 0;
  $("empty").textContent = total
    ? "No jobs match these filters."
    : "No saved jobs yet. Open a job on the placement portal and click “☆ Save job” on its summary card.";

  $("rows").innerHTML = list.map((j) => `
    <tr>
      <td class="company">${esc(j.company || "—")}</td>
      <td class="role"><a href="${esc(/^https:\/\//.test(j.url) ? j.url : "#")}" target="_blank" rel="noopener">${esc(j.role || "—")}</a>${j.category ? `<div class="sub">${esc(j.category)}</div>` : ""}</td>
      <td>${esc(j.type || "—")}</td>
      <td><span class="pill ${j.open ? "yes" : "neutral"}">${esc(j.status || "—")}</span></td>
      <td><span class="pill ${j.eligible ? "yes" : "no"}">${j.eligible ? "Yes" : j.deptListed ? "No" : "No (dept)"}</span></td>
      <td class="num">${esc(money(j.base, j.currency))}</td>
      <td class="num">${esc(money(j.ctc, j.currency))}</td>
      <td class="num">${j.cpi ?? "—"}</td>
      <td>${esc(j.location || "—")}${j.accommodation ? `<div class="sub">Stay: ${esc(j.accommodation)}</div>` : ""}</td>
      <td class="${hasBond(j) ? "warn" : ""}">${esc(j.bond || "—")}</td>
      <td>${j.steps?.length ? `<ol class="steps">${j.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>` : "—"}</td>
      <td title="Last updated ${esc(new Date(j.updatedAt || j.savedAt).toLocaleString("en-IN"))}">${date(j.savedAt)}</td>
      <td><button class="remove" data-id="${esc(j.id)}" aria-label="Remove ${esc(j.company)} ${esc(j.role)}">Remove</button></td>
    </tr>`).join("");

  document.querySelectorAll("th[data-key]").forEach((th) => {
    const on = th.dataset.key === sort.key;
    th.querySelector(".arrow").textContent = on ? (sort.dir > 0 ? "▲" : "▼") : "";
    th.setAttribute("aria-sort", on ? (sort.dir > 0 ? "ascending" : "descending") : "none");
  });
}

// ---- Sorting: click a header; click again to reverse ----
document.querySelectorAll("th[data-key]").forEach((th) => {
  th.tabIndex = 0;
  const go = () => {
    const key = th.dataset.key;
    sort = { key, dir: sort.key === key ? -sort.dir : ["base", "ctc", "savedAt", "eligible"].includes(key) ? -1 : 1 };
    render();
  };
  th.addEventListener("click", go);
  th.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
});

// ---- Filters ----
["q", "f-eligible", "f-open", "f-nobond", "f-type", "f-minctc"].forEach((id) => $(id).addEventListener("input", render));
$("reset").addEventListener("click", () => {
  $("q").value = $("f-type").value = $("f-minctc").value = "";
  ["f-eligible", "f-open", "f-nobond"].forEach((id) => ($(id).checked = false));
  render();
});

// ---- Remove ----
$("rows").addEventListener("click", async (e) => {
  const id = e.target.closest("button.remove")?.dataset.id;
  if (!id) return;
  const j = jobs[id];
  if (!confirm(`Remove ${j.company} — ${j.role} from saved jobs?`)) return;
  delete jobs[id];
  await chrome.storage.local.set({ jobs });
});

// ---- Export / import ----
function download(name, text, type) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const stamp = () => new Date().toISOString().slice(0, 10);

$("export-json").addEventListener("click", () =>
  download(`saved-jobs-${stamp()}.json`, JSON.stringify(Object.values(jobs), null, 2), "application/json"));

// Exports the rows currently shown (after filters and sorting), one row per job.
$("export-csv").addEventListener("click", () => {
  const cols = ["company", "role", "type", "status", "eligible", "base", "ctc", "currency", "category", "cpi",
                "bonus", "location", "accommodation", "bond", "steps", "url", "savedAt"];
  const cell = (v) => {
    const s = Array.isArray(v) ? v.join(" → ") : typeof v === "number" && v > 1e12 ? new Date(v).toISOString() : String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [cols.join(","), ...sorted(filtered()).map((j) => cols.map((c) => cell(j[c])).join(","))].join("\n");
  download(`saved-jobs-${stamp()}.csv`, "﻿" + csv, "text/csv"); // BOM so Excel reads ₹ correctly
});

// Import merges by job id; an imported record replaces an existing one with the same id.
$("import").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const list = Array.isArray(data) ? data : Object.values(data);
    const valid = list.filter((j) => j && typeof j.id === "string");
    if (!valid.length) throw new Error("no jobs in file");
    for (const j of valid) jobs[j.id] = j;
    await chrome.storage.local.set({ jobs });
    alert(`Imported ${valid.length} job${valid.length === 1 ? "" : "s"}.`);
  } catch (err) {
    alert(`Couldn't import: ${err.message}. Use a file made with “Export JSON”.`);
  }
});

// ---- Load, and stay in sync when a job is saved in another tab ----
chrome.storage.local.get("jobs").then((r) => { jobs = r.jobs || {}; render(); });
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.jobs) { jobs = changes.jobs.newValue || {}; render(); }
});
