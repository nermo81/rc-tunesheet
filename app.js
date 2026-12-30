// Siden: innliming, redigerbar tabell og lagring.
import { SHEET_COLUMNS, tuneSheetLines } from "./innhold.js";
import { info, newSetup, parse, preparePicture, readExcel, starts, writeExcel } from "./oppsett.js";
import { findTheme, paintSample } from "./temaer.js";
import { drawTuneSheet, tuneSheetJpg } from "./tunesheet.js";

const $ = id => document.getElementById(id);
let setup = null, dirty = false, pictureUrl = null;

function el(tag, props = {}, ...children) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

// ---- Hente oppsett ----

// Advarselen før tabellen byttes ut eller tømmes. work kjøres fra klikket på OK, ellers kan nettleseren nekte å åpne filvelgeren.
let afterWarning = null;
function warn(text, work) {
  $("warnText").textContent = text;
  $("warnUnsaved").hidden = !dirty;
  afterWarning = work;
  $("warnDialog").showModal();
}
$("warnOk").addEventListener("click", () => { $("warnDialog").close(); afterWarning(); });
const replaced = by => `The table will be changed. Everything in it, the text at the top and the picture will be replaced with ${by}.`;

function showPasted(s) {
  const model = info(s, "Model");
  show(s, `Pasted: ${model ? model + ", " : ""}${s.rows.filter(r => r.kind !== "G" && !r.extra).length} settings in ${s.rows.filter(r => r.kind === "G").length} groups. Click a name or value to edit it. Yellow fields are filled in by hand.`);
}

$("paste").addEventListener("click", () => warn(replaced("the settings you paste"), () => {
  $("input").value = $("pasteError").textContent = "";
  $("pasteDialog").showModal();
  $("input").focus();
}));
$("input").addEventListener("input", () => { $("pasteError").textContent = ""; });
// Ved feil blir dialogen stående med teksten.
$("pasteOk").addEventListener("click", () => {
  const text = $("input").value;
  if (!text.trim()) { $("pasteError").textContent = "The text box is empty. Paste the settings first."; $("input").focus(); return; }
  try { showPasted(parse(text)); $("pasteDialog").close(); } catch (e) { $("pasteError").textContent = e.message; }
});
// Ctrl + V utenfor et felt virker som knappen.
addEventListener("paste", e => {
  if (e.target.closest?.("input, textarea, dialog")) return;
  const text = e.clipboardData.getData("text/plain");
  if (!text.includes("\n")) return;
  e.preventDefault();
  try { const s = parse(text); warn(replaced("the settings you paste"), () => showPasted(s)); } catch (error) { alert(error.message); }
});

$("open").addEventListener("click", () => warn(replaced("the file you open"), () => $("file").click()));
$("file").addEventListener("change", async e => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    show(await readExcel(await file.arrayBuffer()), "Opened: " + file.name);
  } catch (error) {
    // Ødelagte filer gir tekniske feil fra zip-lesingen.
    alert("Could not open the file.\n\n" + (error.constructor === Error ? error.message : "It is damaged or not an Excel file (.xlsx)."));
  }
});

async function example() {
  const s = await readExcel(await (await fetch("eksempel.xlsx")).arrayBuffer());
  s.info.find(f => f.id === "Date").value = info(newSetup(), "Date");
  return s;
}
const READY = "The table is ready to fill in. You can also copy your setup from vstabi.info and click “Paste settings …”, or open a saved file. Click “Help” to see how.";
// Uten tekst og bilde øverst. Fargevalgene får standardverdien.
function emptySetup() {
  const s = newSetup();
  for (const f of s.info) if (!f.options) f.value = "";
  return s;
}
// Alle radene fra eksempelet uten verdier.
async function emptyRows() {
  const { rows } = await example();
  for (const r of rows) r.values = r.values.map(() => "");
  return rows;
}
$("clear").addEventListener("click", e => warn("The table will be cleared. All values, the text at the top and the picture will be removed.",
  () => busy(e.target, async () => show({ ...emptySetup(), rows: await emptyRows() }, READY))));
$("loadExample").addEventListener("click", e => warn(replaced("example data"),
  () => busy(e.target, async () => show(await example(), "This is example data. Click “Clear all” to remove it, or paste your own setup."))));

// ---- Tabellen ----

function show(s, message) {
  setup = s;
  dirty = false;
  $("fields").replaceChildren(...s.info.map(field), $("sampleBox"));
  showTable();
  $("status").textContent = message;
  for (const id of ["saveExcel", "saveSheet", "preview"]) $(id).disabled = !s.rows.length;
  showPicture();
  updateSample();
  scrollTo(0, 0);
}

// Bygger tabellen på nytt i den valgte visningen. Endringene ligger i oppsettet og blir med.
function showTable() {
  const sheet = $("viewSheet").checked, cols = sheet ? SHEET_COLUMNS : setup.header.length;
  const lines = sheet ? tuneSheetLines(setup) : setup.rows.map(r => ({ name: r.name, row: r, group: r.kind === "G", cells: r.values.map((_, index) => ({ row: r, index })), starts: starts(r, cols) }));
  $("table").replaceChildren(headerRow(sheet, cols), el("tbody", {}, ...lines.map(l => tableRow(l, cols, sheet))));
  document.querySelector(".scroll").scrollTop = 0;
}
for (const id of ["viewSheet", "viewExtended"]) $(id).addEventListener("change", showTable);

function changed() { dirty = true; }

function field(f) {
  const box = f.options ? el("select", {}, ...f.options.map(o => el("option", { value: o, textContent: o }))) : el("input", { type: "text" });
  box.value = f.value;
  box.addEventListener("input", () => { f.value = box.value.trim(); changed(); if (f.options) updateSample(); });
  return el("label", {}, f.label, box);
}

// hint: fast hjelpetekst ved peking. Ellers vises hele verdien.
function cellInput(value, label, store, hint) {
  const box = el("input", { type: "text", value, autocomplete: "off", spellcheck: false, title: hint ?? value });
  box.setAttribute("aria-label", label);
  box.addEventListener("input", () => { box.title = hint ?? box.value; store(box.value.trim()); changed(); });
  // Enter går til samme kolonne i neste rad.
  box.addEventListener("keydown", e => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const cell = box.parentElement, next = cell.parentElement.nextElementSibling;
    if (next) next.cells[Math.min(cell.cellIndex, next.cells.length - 1)].firstChild.focus();
  });
  return box;
}

function fixedInput(value, label) {
  const box = cellInput(value, label, () => {});
  box.readOnly = true;
  return box;
}

function headerRow(sheet, cols) {
  return el("thead", {}, el("tr", {}, ...Array.from({ length: cols }, (_, i) => el("th", {}, sheet && !i ? fixedInput("Tune Sheet", "Heading 1")
    : i < setup.header.length ? cellInput(setup.header[i], `Heading ${i + 1}`, v => { setup.header[i] = v; }) : fixedInput("", `Heading ${i + 1}`)))));
}

function tableRow({ name, row, group, cells, starts: at }, cols, sheet) {
  const nameBox = row ? cellInput(name, "Name", v => { row.name = v; }) : fixedInput(name, "Name");
  if (group) return el("tr", { className: "group" }, el("td", { colSpan: cols }, nameBox));
  return el("tr", {}, el("td", {}, nameBox), ...cells.map((c, i) => {
    const td = el("td", { colSpan: (at[i + 1] ?? cols) - at[i] });
    if (!c) { td.append(fixedInput("–", name)); return td; }
    // Gult: felt som ikke finnes i VBar-teksten og ikke er fylt ut ennå.
    const mark = () => td.classList.toggle("fill", c.row.extra && !c.row.values[c.index]);
    // Navnet fra nettsiden forteller hva hver del av en sammensatt linje er.
    const part = sheet && !row;
    td.append(cellInput(c.row.values[c.index], part ? `${name}: ${c.row.name}` : name, v => { c.row.values[c.index] = v; mark(); }, part ? c.row.name : undefined));
    mark();
    return td;
  }));
}

// ---- Bilde og tema ----

function showPicture() {
  if (pictureUrl) URL.revokeObjectURL(pictureUrl);
  pictureUrl = setup.picture ? URL.createObjectURL(new Blob([setup.picture])) : null;
  $("picture").hidden = !pictureUrl;
  if (pictureUrl) $("picture").src = pictureUrl;
  $("removePicture").disabled = !pictureUrl;
}

const updateSample = () => paintSample($("sample"), findTheme(info(setup, "Theme")), info(setup, "Fill"));

$("choosePicture").addEventListener("click", () => $("pictureFile").click());
$("pictureFile").addEventListener("change", async e => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try { setup.picture = await preparePicture(file); changed(); showPicture(); }
  catch { alert("Could not read the picture. Try a JPG or PNG file."); }
});
$("removePicture").addEventListener("click", () => { setup.picture = null; changed(); showPicture(); });

// ---- Lagring ----

function download(blob, suffix) {
  const name = (info(setup, "Model") || "VBar").replace(/[\\/:*?"<>|]/g, "_") + suffix, url = URL.createObjectURL(blob);
  const a = el("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  $("status").textContent = `Downloaded: ${name}`;
}

async function busy(button, work) {
  button.disabled = true;
  try { await work(); }
  catch (e) { console.error(e); alert("Something went wrong.\n\n" + e.message); }
  finally { button.disabled = false; }
}

$("saveExcel").addEventListener("click", e => busy(e.target, async () => { download(await writeExcel(setup), "_setup.xlsx"); dirty = false; }));
const saveSheet = e => busy(e.target, async () => download(await tuneSheetJpg(setup), "_Tune_Sheet.jpg"));
$("saveSheet").addEventListener("click", saveSheet);
$("saveSheet2").addEventListener("click", saveSheet);
$("preview").addEventListener("click", e => busy(e.target, async () => { await drawTuneSheet(setup, $("sheet"), 1386); $("sheetDialog").showModal(); }));

addEventListener("beforeunload", e => { if (dirty) e.preventDefault(); });

// ---- Hjelp ----

const openHelp = () => { if (!$("helpDialog").open) $("helpDialog").showModal(); };
$("help").addEventListener("click", openHelp);
addEventListener("keydown", e => { if (e.key === "F1") { e.preventDefault(); openHelp(); } });
for (const d of document.querySelectorAll("dialog")) {
  d.querySelector(".close").addEventListener("click", () => d.close());
  d.addEventListener("click", e => { if (e.target === d) d.close(); });   // klikk utenfor
}

// Feltene øverst vises med en gang, og radene når de er hentet, hvis ikke et annet oppsett er åpnet i mellomtiden.
const first = emptySetup();
show(first, "Loading the table …");
emptyRows().then(rows => { if (setup === first) { first.rows = rows; show(first, READY); } })
  .catch(() => { if (setup === first) $("status").textContent = "Could not load the empty table. Reload the page, paste your settings, or open a saved file."; });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => { /* siden virker også uten */ });
