let allRows = [];
let dt = null;

let currentGroup = null;
let currentChemical = null;

const statusEl = document.getElementById("status");
const viewTitleEl = document.getElementById("viewTitle");
const navTreeEl = document.getElementById("navTree");
const qFilterEl = document.getElementById("qFilter");

function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function doiToUrl(doi) {
  if (!doi) return "";
  const trimmed = String(doi).trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://doi.org/${trimmed}`;
}

function normalizeKey(s) {
  return String(s ?? "").trim();
}

function buildIndex(rows) {
  // groups[group] = Set(chemical)
  const groups = new Map();
  for (const r of rows) {
    const g = normalizeKey(r["Group"]);
    const c = normalizeKey(r["Chemical"]);
    if (!g) continue;
    if (!groups.has(g)) groups.set(g, new Set());
    if (c) groups.get(g).add(c);
  }
  // sort
  const sortedGroups = Array.from(groups.keys()).sort((a,b)=>a.localeCompare(b));
  const result = [];
  for (const g of sortedGroups) {
    const chems = Array.from(groups.get(g)).sort((a,b)=>a.localeCompare(b));
    result.push({ group: g, chemicals: chems });
  }
  return result;
}

function setFromUrlIfPresent() {
  const u = new URL(window.location.href);
  const g = u.searchParams.get("group");
  const c = u.searchParams.get("chemical");
  if (g) currentGroup = g;
  if (c) currentChemical = c;
}

function updateUrl() {
  const u = new URL(window.location.href);
  if (currentGroup) u.searchParams.set("group", currentGroup);
  else u.searchParams.delete("group");
  if (currentChemical) u.searchParams.set("chemical", currentChemical);
  else u.searchParams.delete("chemical");
  window.history.replaceState({}, "", u.toString());
}

function renderNavTree(index) {
  navTreeEl.innerHTML = "";

  for (const item of index) {
    const g = item.group;
    const groupId = `grp_${g.replaceAll(/\W+/g, "_")}`;

    const groupBtn = document.createElement("button");
    groupBtn.className = "nav-item";
    groupBtn.textContent = g;
    groupBtn.setAttribute("data-group", g);
    groupBtn.setAttribute("aria-expanded", "false");

    const sub = document.createElement("div");
    sub.className = "nav-sub";
    sub.id = groupId;
    sub.style.display = "none";

    // chemicals
    for (const chem of item.chemicals) {
      const chemBtn = document.createElement("button");
      chemBtn.className = "nav-item sub";
      chemBtn.textContent = chem;
      chemBtn.setAttribute("data-group", g);
      chemBtn.setAttribute("data-chemical", chem);

      chemBtn.addEventListener("click", () => {
        currentGroup = g;
        currentChemical = chem;
        updateUrl();
        setActiveNav();
        renderTable();
      });

      sub.appendChild(chemBtn);
    }

    groupBtn.addEventListener("click", () => {
      // toggle expand/collapse
      const open = sub.style.display !== "none";
      sub.style.display = open ? "none" : "block";
      groupBtn.setAttribute("aria-expanded", open ? "false" : "true");

      // clicking group alone doesn't filter until user picks a chemical,
      // but we can optionally set group if none chosen:
      currentGroup = g;
      if (!currentChemical) {
        updateUrl();
        setActiveNav();
        // Keep table empty unless a chemical is chosen (your preference).
        renderTable();
      }
    });

    navTreeEl.appendChild(groupBtn);
    navTreeEl.appendChild(sub);
  }
}

function setActiveNav() {
  document.querySelectorAll(".nav-item").forEach(btn => btn.classList.remove("active"));

  // highlight current group + chemical if set
  if (currentGroup) {
    document.querySelectorAll(`.nav-item[data-group="${cssEscape(currentGroup)}"]:not(.sub)`)
      .forEach(btn => btn.classList.add("active"));

    // ensure group expanded so chemical visible
    const groupId = `grp_${currentGroup.replaceAll(/\W+/g, "_")}`;
    const sub = document.getElementById(groupId);
    if (sub) sub.style.display = "block";
  }
  if (currentGroup && currentChemical) {
    document.querySelectorAll(`.nav-item.sub[data-group="${cssEscape(currentGroup)}"][data-chemical="${cssEscape(currentChemical)}"]`)
      .forEach(btn => btn.classList.add("active"));
  }
}

function cssEscape(s) {
  // simple escape for attribute selectors
  return String(s).replaceAll(/["\\]/g, "\\$&");
}

function applyFilters(rows) {
  if (!currentGroup || !currentChemical) return [];
  const q = (qFilterEl?.value || "").trim().toLowerCase();

  return rows.filter(r => {
    const g = normalizeKey(r["Group"]);
    const c = normalizeKey(r["Chemical"]);
    if (g !== currentGroup) return false;
    if (c !== currentChemical) return false;

    if (!q) return true;
    const hay = [
      r["Title"], r["Author"], r["Journal"], r["Pathway"], r["Article_Type"], r["Article_ID"]
    ].map(x => String(x ?? "").toLowerCase()).join(" | ");
    return hay.includes(q);
  });
}

function renderTable() {
  const filtered = applyFilters(allRows);

  if (!currentGroup || !currentChemical) {
    viewTitleEl.textContent = "Select a Chemical";
    statusEl.textContent = `Loaded: ${allRows.length} rows`;
  } else {
    viewTitleEl.textContent = `${currentGroup} / ${currentChemical}`;
    statusEl.textContent = `Rows: ${filtered.length}`;
  }

  if (dt) {
    dt.destroy();
    dt = null;
  }

  const tbody = document.querySelector("#dataTable tbody");
  tbody.innerHTML = "";

  for (const r of filtered) {
    const doi = normalizeKey(r["Article_ID"]);
    const doiUrl = doiToUrl(doi);

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(r["Group"] || "")}</td>
      <td>${escapeHtml(r["Chemical"] || "")}</td>
      <td>${escapeHtml(r["Article_Type"] || "")}</td>
      <td>${escapeHtml(r["Pathway"] || "")}</td>
      <td>${escapeHtml(r["Title"] || "")}</td>
      <td>${escapeHtml(r["Author"] || "")}</td>
      <td>${doi ? `<a href="${doiUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(doi)}</a>` : ""}</td>
      <td>${escapeHtml(r["Date"] || "")}</td>
      <td>${escapeHtml(r["Year"] || "")}</td>
      <td>${escapeHtml(r["Journal"] || "")}</td>
    `;
    tbody.appendChild(tr);
  }

  dt = new DataTable("#dataTable", {
    pageLength: 20,
    lengthMenu: [20, 50, 100],
    order: [],
    scrollX: true
  });
}

function wireEvents() {
  document.getElementById("clearFilters")?.addEventListener("click", () => {
    qFilterEl.value = "";
    renderTable();
  });
  qFilterEl?.addEventListener("input", () => renderTable());
}

function validateHeaders(rows) {
  const required = ["Group","Chemical","Article_Type","Pathway","Title","Author","Article_ID","Date","Year","Journal"];
  const first = rows[0] || {};
  const missing = required.filter(k => !(k in first));
  return missing;
}

function loadCsv() {
  Papa.parse("data.csv", {
    download: true,
    header: true,
    skipEmptyLines: true,
    complete: (results) => {
      allRows = (results.data || []).filter(r => r && Object.keys(r).length > 0);

      const missing = validateHeaders(allRows);
      if (missing.length) {
        statusEl.textContent = `CSV header missing: ${missing.join(", ")} (check exact names).`;
        return;
      }

      const index = buildIndex(allRows);
      setFromUrlIfPresent();
      renderNavTree(index);
      setActiveNav();
      wireEvents();
      renderTable();

      statusEl.textContent = `Loaded: ${allRows.length} rows`;
    },
    error: (err) => {
      console.error(err);
      statusEl.textContent = "Failed to load data.csv (check file name and encoding).";
    }
  });
}

loadCsv();
