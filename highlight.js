(() => { // own scope: all content scripts share one global namespace
// Highlights your roll numbers (set on the extension's Options page) on the placement blog:
//   - each match is marked in the text (label on hover)
//   - posts containing one get a coloured border and a badge saying whose number it is
//   - a box above the A−/A+ buttons lists what was found and jumps from match to match
// Re-runs instantly when the list changes.

// Whole-word, case-insensitive: 23M0123 doesn't match inside 23M01234. Same rule as background.js.
function rollRegex(rolls) {
  const alts = rolls.map((r) => String(r.roll).replace(/[^A-Za-z0-9]/g, "")).filter(Boolean);
  return alts.length ? new RegExp(`(?<![A-Za-z0-9])(${alts.join("|")})(?![A-Za-z0-9])`, "gi") : null;
}
const name = (r) => (r.label ? `${r.label} (${r.roll})` : r.roll);

let marks = [], current = -1;

function clear() {
  document.querySelectorAll("mark.pb-roll").forEach((m) => m.replaceWith(m.textContent));
  document.querySelectorAll(".pb-roll-badge, #pb-rolls").forEach((el) => el.remove());
  document.querySelectorAll("article.pb-hit").forEach((a) => a.classList.remove("pb-hit"));
  document.body.normalize(); // re-join the text nodes split by the marks
  marks = []; current = -1;
}

function run(rolls) {
  clear();
  if (!rolls.length) return;
  const re = rollRegex(rolls);
  const byRoll = Object.fromEntries(rolls.map((r) => [r.roll, r]));
  const root = document.querySelector("main, #primary, .site-main") || document.body;

  // Collect text nodes first, then wrap: changing the DOM mid-walk would confuse the walker.
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => n.parentElement.closest("script, style, textarea, input, #pb-controls")
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const nodes = [];
  while (walker.nextNode()) if (re.test(walker.currentNode.data)) nodes.push(walker.currentNode), (re.lastIndex = 0);
  re.lastIndex = 0;

  const perPost = new Map(); // article (or root) -> Set of rolls
  for (const node of nodes) {
    const frag = document.createDocumentFragment();
    let last = 0;
    for (const m of node.data.matchAll(re)) {
      const r = byRoll[m[1].toUpperCase()];
      frag.append(node.data.slice(last, m.index));
      const mark = document.createElement("mark");
      mark.className = "pb-roll";
      mark.textContent = m[0];
      mark.title = name(r);
      frag.append(mark);
      last = m.index + m[0].length;
      const post = node.parentElement.closest("article") || root;
      if (!perPost.has(post)) perPost.set(post, new Set());
      perPost.get(post).add(r.roll);
    }
    frag.append(node.data.slice(last));
    node.replaceWith(frag);
  }
  marks = [...document.querySelectorAll("mark.pb-roll")];

  // Mark the posts.
  for (const [post, found] of perPost) {
    if (post.tagName !== "ARTICLE") continue;
    post.classList.add("pb-hit");
    const badge = document.createElement("div");
    badge.className = "pb-roll-badge";
    badge.textContent = "⭐ " + rolls.filter((r) => found.has(r.roll)).map(name).join(", "); // in your list's order
    post.prepend(badge);
  }

  // Summary box.
  const box = document.createElement("div");
  box.id = "pb-rolls";
  box.setAttribute("role", "status");
  const counts = rolls.map((r) => [r, [...perPost.values()].filter((s) => s.has(r.roll)).length]).filter(([, n]) => n);
  const summary = document.createElement("div");
  summary.className = "pb-rolls-text";
  summary.textContent = counts.length
    ? counts.map(([r, n]) => `${name(r)}: ${n} post${n === 1 ? "" : "s"}`).join(" · ")
    : "None of your roll numbers on this page";
  box.append(summary);

  const btns = document.createElement("div");
  btns.className = "pb-rolls-btns";
  const pos = document.createElement("span");
  const btn = (label, title, onClick) => {
    const b = document.createElement("button");
    b.textContent = label; b.title = title; b.setAttribute("aria-label", title);
    b.addEventListener("click", onClick);
    return b;
  };
  const go = (step) => {
    marks[current]?.classList.remove("pb-current");
    current = (current + step + marks.length) % marks.length;
    marks[current].classList.add("pb-current");
    marks[current].scrollIntoView({ behavior: "smooth", block: "center" });
    pos.textContent = `${current + 1}/${marks.length}`;
  };
  if (marks.length) {
    pos.textContent = `${marks.length} match${marks.length === 1 ? "" : "es"}`;
    btns.append(btn("◀", "Previous match", () => go(-1)), pos, btn("▶", "Next match", () => go(1)));
  }
  btns.append(btn("✎ Edit", "Edit roll numbers", () => {
    try { chrome.runtime.sendMessage({ openOptions: true }); } catch { alert("Extension was reloaded — refresh this page."); }
  }));
  box.append(btns);
  document.body.append(box);
}

const style = document.createElement("style");
// Ids and !important beat reader.js's dark theme, which makes every element transparent.
style.textContent = `
  html body mark.pb-roll {
    background-color: #ffe066 !important; color: #1f2328 !important;
    padding: 0 3px; border-radius: 3px; font-weight: 700 !important;
  }
  html body mark.pb-roll.pb-current { outline: 3px solid #fd7e14; outline-offset: 1px; }
  html body article.post.pb-hit, html body article.pb-hit { border: 2px solid #e8a400 !important; }
  html body div.pb-roll-badge {
    display: inline-block; margin: 0 0 0.6em; padding: 3px 12px; border-radius: 999px;
    background-color: #fff3bf !important; color: #7a4b00 !important; font: 700 15px system-ui, sans-serif;
  }
  html body #pb-rolls {
    position: fixed; right: 16px; bottom: 68px; z-index: 2147483647; max-width: min(420px, calc(100vw - 32px));
    padding: 8px 12px; border-radius: 10px; border: 1px solid #e8a400 !important;
    background-color: #fff8db !important; color: #1f2328 !important;
    font: 600 14px/1.4 system-ui, sans-serif; box-shadow: 0 4px 14px rgba(0,0,0,.2) !important;
  }
  html body #pb-rolls * { color: #1f2328 !important; }
  html body #pb-rolls .pb-rolls-btns { display: flex; align-items: center; gap: 6px; margin-top: 6px; }
  html body #pb-rolls .pb-rolls-btns span { min-width: 5.5em; text-align: center; font-weight: 500; }
  html body #pb-rolls button {
    min-width: 34px; height: 30px; border-radius: 6px; cursor: pointer; font: 600 14px system-ui, sans-serif;
    border: 1px solid #b08800 !important; background-color: #fff !important; padding: 0 8px;
  }
  html body #pb-rolls button:last-child { margin-left: auto; }
  html body #pb-rolls button:focus-visible { outline: 3px solid #4a90e2; outline-offset: 2px; }
`;
document.documentElement.append(style);

const load = () => chrome.storage.local.get("rolls").then((r) => run(r.rolls || []));
load();
chrome.storage.onChanged.addListener((c, area) => { if (area === "local" && c.rolls) load(); });
})();
