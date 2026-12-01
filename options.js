// Roll-number list for highlight.js and the alerts in background.js.
// Stored in chrome.storage.local as "rolls": [{ roll: "23M0123", label: "Me" }]. Local only, not synced.

const $ = (id) => document.getElementById(id);
let rolls = [];

async function save(msg) {
  await chrome.storage.local.set({ rolls });
  $("status").textContent = msg;
  clearTimeout(save.t);
  save.t = setTimeout(() => ($("status").textContent = ""), 2000);
}

function render() {
  const list = $("list");
  list.replaceChildren();
  if (!rolls.length) {
    list.innerHTML = `<p class="empty">No roll numbers yet. Add yours above.</p>`;
    return;
  }
  rolls.forEach((r, i) => {
    const row = document.createElement("div");
    row.className = "row";
    const roll = document.createElement("span");
    roll.className = "roll";
    roll.textContent = r.roll;
    const label = document.createElement("input");
    label.value = r.label || "";
    label.placeholder = "Label";
    label.setAttribute("aria-label", `Label for ${r.roll}`);
    label.addEventListener("change", () => { rolls[i].label = label.value.trim(); save("Saved."); });
    const del = document.createElement("button");
    del.textContent = "Remove";
    del.setAttribute("aria-label", `Remove ${r.roll}`);
    del.addEventListener("click", () => { rolls.splice(i, 1); render(); save(`Removed ${r.roll}.`); });
    row.append(roll, label, del);
    list.append(row);
  });
}

$("add").addEventListener("submit", (e) => {
  e.preventDefault();
  const roll = $("roll").value.trim().toUpperCase();
  const label = $("label").value.trim();
  $("error").textContent =
    !/^[A-Z0-9]+$/.test(roll) ? "Use letters and digits only, e.g. 23M0123." :
    rolls.some((r) => r.roll === roll) ? `${roll} is already in the list.` : "";
  if ($("error").textContent) return $("roll").focus();
  rolls.push({ roll, label });
  $("roll").value = $("label").value = "";
  $("roll").focus();
  render();
  save(`Added ${roll}.`);
});

chrome.storage.local.get("rolls").then((r) => { rolls = r.rolls || []; render(); });
