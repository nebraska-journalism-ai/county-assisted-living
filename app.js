// County assisted living: a single-page app with no build step.
// Reads data/latest.csv and data/previous.csv (two monthly snapshots of the
// Nebraska DHHS assisted living facility roster) and summarizes them by county.

// All 93 Nebraska counties, so counties with no licensed assisted living show as zero.
const NE_COUNTIES = ["Adams", "Antelope", "Arthur", "Banner", "Blaine", "Boone", "Box Butte", "Boyd", "Brown", "Buffalo", "Burt", "Butler", "Cass", "Cedar", "Chase", "Cherry", "Cheyenne", "Clay", "Colfax", "Cuming", "Custer", "Dakota", "Dawes", "Dawson", "Deuel", "Dixon", "Dodge", "Douglas", "Dundy", "Fillmore", "Franklin", "Frontier", "Furnas", "Gage", "Garden", "Garfield", "Gosper", "Grant", "Greeley", "Hall", "Hamilton", "Harlan", "Hayes", "Hitchcock", "Holt", "Hooker", "Howard", "Jefferson", "Johnson", "Kearney", "Keith", "Keya Paha", "Kimball", "Knox", "Lancaster", "Lincoln", "Logan", "Loup", "Madison", "McPherson", "Merrick", "Morrill", "Nance", "Nemaha", "Nuckolls", "Otoe", "Pawnee", "Perkins", "Phelps", "Pierce", "Platte", "Polk", "Red Willow", "Richardson", "Rock", "Saline", "Sarpy", "Saunders", "Scotts Bluff", "Seward", "Sheridan", "Sherman", "Sioux", "Stanton", "Thayer", "Thomas", "Thurston", "Valley", "Washington", "Wayne", "Webster", "Wheeler", "York"];

const state = { latest: [], previous: [], county: "", search: "", sort: { key: "beds", dir: -1 }, current: null };
const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString("en-US");
const pct = (n) => (isFinite(n) ? Math.round(n * 100) + "%" : "–");

function parseCSV(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const header = rows.shift();
  return rows.filter((r) => r.length === header.length).map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

const countyName = (() => {
  const byUpper = new Map(NE_COUNTIES.map((c) => [c.toUpperCase(), c]));
  return (s) => byUpper.get(s.trim().toUpperCase()) || titleCase(s);
})();

function titleCase(s) {
  return s.trim().toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .replace(/\b(Llc|Lp|Llp|Ii|Iii)\b/g, (m) => m.toUpperCase());
}

function clean(rows) {
  return rows.map((r) => {
    const services = (r.services || "").toUpperCase();
    return {
      license: r.license_number.trim(),
      name: titleCase(r.facility_name),
      county: countyName(r.county),
      town: titleCase(r.town),
      licensee: titleCase(r.licensee || ""),
      beds: parseInt(r.total_beds, 10) || 0,
      medicaid: services.includes("MED WVR"),
      memory: services.includes("MEMORY CARE") || services.includes("ALZHEIMER"),
      nursing: services.includes("COMPLEX NURSING"),
      date: r.roster_date,
    };
  });
}

function summarize(rows, keyFn) {
  const out = new Map();
  for (const r of rows) {
    const k = keyFn(r);
    if (!out.has(k)) out.set(k, { facilities: 0, beds: 0, memory: 0, medicaid: 0 });
    const s = out.get(k);
    s.facilities++; s.beds += r.beds;
    if (r.memory) s.memory++;
    if (r.medicaid) s.medicaid++;
  }
  return out;
}

const EMPTY = { facilities: 0, beds: 0, memory: 0, medicaid: 0 };

function table(rowsIn, keyFn, keyLabel, allKeys = []) {
  const now = summarize(rowsIn.latest, keyFn);
  const before = summarize(rowsIn.previous, keyFn);
  const keys = new Set([...allKeys, ...now.keys(), ...before.keys()]);
  return [...keys].map((k) => {
    const n = now.get(k) || EMPTY;
    const b = before.get(k) || EMPTY;
    return {
      [keyLabel]: k,
      facilities: n.facilities,
      beds: n.beds,
      bedChange: n.beds - b.beds,
      memoryCare: n.memory,
      medicaidShare: n.facilities ? n.medicaid / n.facilities : NaN,
    };
  });
}

function signed(n) {
  if (n === 0) return `<span>0</span>`;
  return `<span class="${n > 0 ? "up" : "down"}">${n > 0 ? "+" : "−"}${fmt(Math.abs(n))}</span>`;
}

function statCards(cards) {
  return cards.map(([num, label]) => `<div class="stat"><div class="num">${num}</div><div class="label">${label}</div></div>`).join("");
}

// Opened and closed compare license numbers. A facility with the same name and
// town on both sides was relicensed under a new number, so it is listed apart.
function changes() {
  const before = new Map(state.previous.map((r) => [r.license, r]));
  const now = new Map(state.latest.map((r) => [r.license, r]));
  const key = (r) => `${r.name.toLowerCase()}|${r.town}`;
  const opened = state.latest.filter((r) => !before.has(r.license));
  const closed = state.previous.filter((r) => !now.has(r.license));
  const closedKeys = new Set(closed.map(key));
  const openedKeys = new Set(opened.map(key));
  return {
    opened: opened.filter((r) => !closedKeys.has(key(r))),
    closed: closed.filter((r) => !openedKeys.has(key(r))),
    relicensed: opened.filter((r) => closedKeys.has(key(r))),
  };
}

function renderStatewide() {
  const beds = state.latest.reduce((a, r) => a + r.beds, 0);
  const prevBeds = state.previous.reduce((a, r) => a + r.beds, 0);
  const withAny = new Set(state.latest.map((r) => r.county));
  const none = NE_COUNTIES.length - withAny.size;
  $("statewide").innerHTML = statCards([
    [fmt(state.latest.length), "licensed assisted living facilities"],
    [fmt(beds), "licensed beds statewide"],
    [signed(beds - prevBeds), "change in beds since the last roster"],
    [`${fmt(none)} of ${NE_COUNTIES.length}`, "counties have no licensed assisted living"],
  ]);
}

function sortRows(rows) {
  const { key, dir } = state.sort;
  return rows.sort((a, b) => {
    const x = a[key], y = b[key];
    if (typeof x === "string") return x.localeCompare(y) * dir;
    const nx = isFinite(x) ? x : -1, ny = isFinite(y) ? y : -1;
    return (nx - ny) * dir;
  });
}

const COLS = [
  ["facilities", "Facilities", true],
  ["beds", "Licensed beds", true],
  ["bedChange", "Change in beds", true],
  ["memoryCare", "With memory care", true],
  ["medicaidShare", "Share taking Medicaid waiver", true],
];

function header(cols) {
  return cols.map(([k, label, num]) => {
    const active = state.sort.key === k;
    const aria = active ? ` aria-sort="${state.sort.dir > 0 ? "ascending" : "descending"}"` : "";
    return `<th scope="col" class="${num ? "n" : ""}"${aria}><button type="button" data-sort="${k}">${label}${active ? (state.sort.dir > 0 ? " ▲" : " ▼") : ""}</button></th>`;
  }).join("");
}

function renderTable(rows, keyLabel, caption, linkCounties) {
  const max = Math.max(...rows.map((r) => r.beds), 1);
  const head = header([[keyLabel, keyLabel === "county" ? "County" : "Town", false], ...COLS]);
  const body = sortRows(rows).map((r) => {
    const place = linkCounties
      ? `<button type="button" class="link" data-county="${r[keyLabel]}">${r[keyLabel]}</button>`
      : r[keyLabel];
    return `<tr><th scope="row">${place}</th><td class="n">${fmt(r.facilities)}</td>
      <td class="n">${fmt(r.beds)}<span class="bar" style="width:${Math.round((r.beds / max) * 60)}px" aria-hidden="true"></span></td>
      <td class="n">${signed(r.bedChange)}</td><td class="n">${fmt(r.memoryCare)}</td>
      <td class="n">${pct(r.medicaidShare)}</td></tr>`;
  }).join("");
  return `<div class="table-wrap"><table><caption>${caption}</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function tags(r) {
  return [r.memory && "Memory care", r.medicaid && "Medicaid waiver", r.nursing && "Complex nursing"]
    .filter(Boolean).map((t) => `<span class="tag">${t}</span>`).join("") || `<span class="muted">–</span>`;
}

function facilityRows(rows) {
  return rows.map((r) => ({
    facility: r.name, town: r.town, county: r.county, beds: r.beds,
    memoryCare: r.memory ? "Yes" : "No", medicaidWaiver: r.medicaid ? "Yes" : "No",
    complexNursing: r.nursing ? "Yes" : "No", licensee: r.licensee, license: r.license,
  }));
}

function renderView() {
  const q = state.search.trim().toLowerCase();
  let html = "";
  if (!state.county) {
    let counties = table(state, (r) => r.county, "county", NE_COUNTIES);
    if (q) counties = counties.filter((r) => r.county.toLowerCase().includes(q));
    html += `<h3>Counties</h3>`;
    html += counties.length
      ? renderTable(counties, "county", `${counties.length} counties, including those with no licensed assisted living. Pick a county name for its facilities.`, true)
      : `<p class="note">No county matches “${escapeHtml(state.search)}”.</p>`;
    let towns = [];
    if (q) {
      towns = table(state, (r) => `${r.town}, ${r.county} County`, "town").filter((r) => r.town.toLowerCase().includes(q));
      if (towns.length) html += `<h3>Towns</h3>` + renderTable(towns, "town", `Towns matching “${escapeHtml(state.search)}”.`, false);
    }
    if (!q) {
      const ops = [...summarize(state.latest.filter((r) => r.licensee), (r) => r.licensee)].sort((a, b) => b[1].beds - a[1].beds).slice(0, 10);
      html += `<h3>Largest licensees</h3><div class="table-wrap"><table><caption>The 10 licensees with the most beds statewide. A licensee is the organization that holds the state license; related companies can hold licenses under different names, and ${fmt(state.latest.filter((r) => !r.licensee).length)} facilities have no licensee in the parsed roster.</caption>
        <thead><tr><th scope="col">Licensee</th><th scope="col" class="n">Facilities</th><th scope="col" class="n">Licensed beds</th></tr></thead><tbody>
        ${ops.map(([k, v]) => `<tr><th scope="row">${escapeHtml(k)}</th><td class="n">${fmt(v.facilities)}</td><td class="n">${fmt(v.beds)}</td></tr>`).join("")}
        </tbody></table></div>`;
    }
    state.current = counties.concat(towns);
  } else {
    const c = state.county;
    const sub = { latest: state.latest.filter((r) => r.county === c), previous: state.previous.filter((r) => r.county === c) };
    const t = table(sub, () => c, "county", [c])[0];
    html += `<p><button type="button" class="link" data-county="">← All counties</button></p>`;
    html += `<h3>${c} County</h3><div class="stats">${statCards([
      [fmt(t.facilities), "licensed facilities"],
      [fmt(t.beds), "licensed beds"],
      [signed(t.bedChange), "change in beds since the last roster"],
      [fmt(t.memoryCare), "facilities with memory care"],
    ])}</div>`;
    if (!sub.latest.length) {
      html += `<p class="note">${c} County has no licensed assisted living facility on the newest roster.</p>`;
    } else {
      let fac = [...sub.latest].sort((a, b) => b.beds - a.beds);
      if (q) fac = fac.filter((r) => (r.name + " " + r.town + " " + r.licensee).toLowerCase().includes(q));
      html += `<div class="table-wrap"><table><caption>Licensed assisted living facilities in ${c} County, largest first.</caption>
        <thead><tr><th scope="col">Facility</th><th scope="col">Town</th><th scope="col" class="n">Beds</th><th scope="col">Services</th><th scope="col">Licensee</th></tr></thead><tbody>
        ${fac.map((r) => `<tr><th scope="row">${escapeHtml(r.name)}</th><td>${r.town}</td><td class="n">${fmt(r.beds)}</td><td>${tags(r)}</td><td>${r.licensee ? escapeHtml(r.licensee) : `<span class="muted">Not listed</span>`}</td></tr>`).join("")}
        </tbody></table></div>`;
      state.current = facilityRows(fac);
    }
    const { opened, closed, relicensed } = changes();
    const list = (rows) => rows.length
      ? `<ul>${rows.map((r) => `<li>${escapeHtml(r.name)}, ${r.town} (${fmt(r.beds)} beds)</li>`).join("")}</ul>`
      : `<p class="note">None.</p>`;
    html += `<h3>Since the last roster</h3><div class="changes">
      <div><h4>Opened</h4>${list(opened.filter((r) => r.county === c))}</div>
      <div><h4>Closed or no longer listed</h4>${list(closed.filter((r) => r.county === c))}</div></div>`;
    const re = relicensed.filter((r) => r.county === c);
    if (re.length) html += `<p class="note">Relicensed under a new license number: ${re.map((r) => escapeHtml(r.name)).join(", ")}.</p>`;
    if (!sub.latest.length) state.current = [t];
  }
  $("view").innerHTML = html;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function toCSV(rows) {
  if (!rows || !rows.length) return "";
  const keys = Object.keys(rows[0]);
  const esc = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const val = (k, v) => (k === "medicaidShare" ? (isFinite(v) ? v.toFixed(3) : "") : v);
  return [keys.join(","), ...rows.map((r) => keys.map((k) => esc(val(k, r[k]))).join(","))].join("\n");
}

function download() {
  const blob = new Blob([toCSV(state.current)], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = state.county ? `assisted-living-${state.county.toLowerCase().replace(/\s+/g, "-")}-county.csv` : "assisted-living-by-county.csv";
  a.click();
  URL.revokeObjectURL(a.href);
}

function setCounty(c) {
  state.county = c;
  $("county").value = c;
  history.replaceState(null, "", c ? `#county=${encodeURIComponent(c)}` : location.pathname);
  renderView();
}

async function init() {
  const [a, b] = await Promise.all(["data/latest.csv", "data/previous.csv"].map((u) => fetch(u).then((r) => r.text())));
  state.latest = clean(parseCSV(a));
  state.previous = clean(parseCSV(b));

  $("county").insertAdjacentHTML("beforeend", NE_COUNTIES.map((c) => `<option>${c}</option>`).join(""));
  const asOf = state.latest[0]?.date, before = state.previous[0]?.date;
  $("asof").textContent = `Newest roster downloaded ${asOf}; changes compare it with the roster downloaded ${before}.`;

  $("county").addEventListener("change", (e) => setCounty(e.target.value));
  $("search").addEventListener("input", (e) => { state.search = e.target.value; renderView(); });
  $("dl-view").addEventListener("click", download);
  $("view").addEventListener("click", (e) => {
    const s = e.target.closest("[data-sort]");
    if (s) {
      const k = s.dataset.sort;
      state.sort = { key: k, dir: state.sort.key === k ? -state.sort.dir : (k === "county" || k === "town" ? 1 : -1) };
      renderView();
      return;
    }
    const c = e.target.closest("[data-county]");
    if (c) { state.search = ""; $("search").value = ""; setCounty(c.dataset.county); }
  });

  renderStatewide();
  const m = location.hash.match(/county=([^&]+)/);
  const fromHash = m ? decodeURIComponent(m[1]) : "";
  setCounty(NE_COUNTIES.includes(fromHash) ? fromHash : "");
}

init().catch((err) => {
  $("view").innerHTML = `<p class="note">The data didn't load. ${escapeHtml(String(err))}</p>`;
});
