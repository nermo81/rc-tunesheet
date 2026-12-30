// Oppsettet: tolking av VBar-teksten, og lesing og skriving av Excel.
// Følger Program.cs og SetupFile.cs i Windows-programmet; filene kan brukes i begge.
import { SEE_CURVE, SHEET_COLUMNS, tuneSheetLines } from "./innhold.js";
import { THEMES, FILLS, currentName } from "./temaer.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateText = (y, m, d) => `${d} ${MONTHS[m - 1]} ${y}`;
const allEmpty = list => list.every(v => v.length === 0);

// Felt fra Tune Sheet-malen som VBar-teksten ikke inneholder: gruppe, navn.
const EXTRA_FIELDS = [
  ["Flight Parameters Extended Tail", "Optimizer"],
  ["Flight Parameters Governor", "AR Throttle"],
  ["Setup Values Main Rotor", "Swash Type"],
  ["Setup Values Main Rotor", "Cyclic ° −"],
  ["Setup Values Main Rotor", "Cyclic ° +"],
  ["Setup Values Governor", "Throttle Direction"],
  ["Setup Values Governor", "Governor Mode"]
];

export function newSetup() {
  const now = new Date();
  return {
    info: [
      { id: "Brand", label: "Brand", value: "" },
      { id: "Model", label: "Model", value: "" },
      { id: "Serial", label: "Serial number", value: "" },
      { id: "Owner", label: "Owner", value: "" },
      { id: "Date", label: "Date", value: dateText(now.getFullYear(), now.getMonth() + 1, now.getDate()) },
      { id: "Radio", label: "Radio", value: "VBAR CONTROL EVO+" },
      { id: "Unit", label: "Unit", value: "VBAR EVO" },
      { id: "Theme", label: "Color theme", value: THEMES[0].name, options: THEMES.map(t => t.name) },
      { id: "Fill", label: "Background", value: FILLS[0], options: FILLS }
    ],
    picture: null,   // Uint8Array med PNG eller JPG
    header: ["Setup Values / Parameter", "Bank 1", "Bank 2", "Bank 3", "Bank 4"],
    rows: []
  };
}

export const info = (s, id) => s.info.find(f => f.id === id).value;
const setInfo = (s, id, value) => { s.info.find(f => f.id === id).value = value; };
export const title = s => `${info(s, "Brand")} ${info(s, "Model")}`.trim();

// En rad: kind er "G" (gruppe), "M" (én felles verdi), "S" (to verdier) eller "B" (én per bank).
// group og key er navnene fra VBar og endres ikke når brukeren redigerer name.
const row = (name, kind, values = []) => ({ name, kind, values, group: "", key: name, extra: false, blank: values.map(v => v.length === 0) });

// Kolonnen der hver verdi starter, når tabellen har cols kolonner inkludert navnet.
export function starts(r, cols) {
  if (r.kind === "G") return [];
  if (r.kind === "M") return [1];
  if (r.kind === "S") return [1, 1 + Math.floor(cols / 2)];
  return Array.from({ length: cols - 1 }, (_, i) => i + 1);
}

export function parse(text) {
  const s = newSetup();
  let headerSeen = false;

  for (const raw of text.split(/\r\n|\r|\n/)) {
    let line = raw.replace(/\u00A0/g, " ");
    if (!line.trim()) continue;
    // Tabulatorer kan ha blitt til mellomrom på veien.
    if (!line.includes("\t")) line = line.trim().replace(/ {2,}/g, "\t");
    const cells = line.split("\t").map(c => c.trim());

    if (!headerSeen && cells.slice(1).some(c => /^Bank \d+$/.test(c))) {
      s.header = cells.filter(c => c);
      headerSeen = true;
      s.rows = [];   // tekst fra nettsiden over tabellen
      continue;
    }
    // Første linje: serienummer, eier, modell.
    if (!headerSeen && /^\d{5,}$/.test(cells[0])) {
      const found = cells.filter(c => c);
      setInfo(s, "Serial", found[0]);
      if (found.length > 1) setInfo(s, "Model", found[found.length - 1]);
      if (found.length > 2) setInfo(s, "Owner", found[1]);
      continue;
    }
    if (!cells[0]) continue;

    const name = cells[0].replace("Colelctive", "Collective");   // skrivefeil på nettsiden
    const banks = s.header.length - 1, values = cells.slice(1);
    if (allEmpty(values)) { s.rows.push(row(name, "G")); continue; }

    // "----- ----- 65 ----- -----" betyr én felles verdi.
    if (allEmpty(values.slice(1))) {
      s.rows.push(row(name, "M", [values[0].replace(/^(-{3,}\s*)+|(\s*-{3,})+$/g, "").trim()]));
      continue;
    }
    if (!allEmpty(values.slice(banks))) throw new Error(`The line “${name}” has more values than there are banks.`);
    s.rows.push(row(name, "B", Array.from({ length: banks }, (_, i) => values[i] ?? "")));
  }

  // Tekst fra nettsiden under tabellen ser ut som grupper uten innhold.
  while (s.rows.length && s.rows[s.rows.length - 1].kind === "G") s.rows.pop();
  if (!s.rows.some(r => r.kind !== "G")) throw new Error("No settings found in the text. Copy the whole table from the website and try again.");
  complete(s);
  return s;
}

// Husker opprinnelige navn og legger de manglende feltene sist i gruppen sin.
function complete(s) {
  let group = "";
  for (const r of s.rows) {
    if (r.kind === "G") group = r.name;
    r.group = group;
    // Center Pulse får en ekstra, valgfri verdi (f.eks. 1500 us og 1520 us).
    if (r.kind === "M" && r.key === "Center Pulse" && r.group !== "Setup Values Tail Rotor" && s.header.length > 2) {
      r.kind = "S";
      r.values = [r.values[0], ""];
    }
    r.blank = r.values.map(v => v.length === 0);
  }
  for (const [g, name] of EXTRA_FIELDS) {
    if (s.rows.some(r => r.group === g && r.key === name)) continue;
    let last = s.rows.map(r => r.group).lastIndexOf(g);
    if (last < 0) last = s.rows.push({ ...row(g, "G"), group: g }) - 1;
    s.rows.splice(last + 1, 0, { ...row(name, "M", [""]), group: g, extra: true, blank: [false] });
  }
}

// ---- Zip ----

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(data) {
  let c = 0xFFFFFFFF;
  for (const b of data) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function zip(files) {
  const parts = [], central = [];
  let offset = 0;
  const block = (size, fill) => { const v = new DataView(new ArrayBuffer(size)); fill(v); return new Uint8Array(v.buffer); };
  for (const [path, content] of files) {
    const data = typeof content === "string" ? new TextEncoder().encode(content) : content, name = new TextEncoder().encode(path), crc = crc32(data);
    // Felles felter i lokal og sentral header, fra «versjon» til «lengde på navn». Ukomprimert.
    const common = (v, at) => {
      v.setUint16(at, 20, true); v.setUint16(at + 2, 0x0800, true); v.setUint16(at + 8, 33, true);
      v.setUint32(at + 10, crc, true); v.setUint32(at + 14, data.length, true); v.setUint32(at + 18, data.length, true); v.setUint16(at + 22, name.length, true);
    };
    const start = offset;
    parts.push(block(30, v => { v.setUint32(0, 0x04034B50, true); common(v, 4); }), name, data);
    central.push(block(46, v => { v.setUint32(0, 0x02014B50, true); v.setUint16(4, 20, true); common(v, 6); v.setUint32(42, start, true); }), name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, p) => n + p.length, 0);
  const end = block(22, v => {
    v.setUint32(0, 0x06054B50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true);
    v.setUint32(12, size, true); v.setUint32(16, offset, true);
  });
  return new Blob([...parts, ...central, end], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

// Gir en funksjon som henter en fil fra zip-arkivet, eller null når den ikke finnes.
function unzip(buffer) {
  const v = new DataView(buffer), bytes = new Uint8Array(buffer), entries = new Map();
  let end = buffer.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054B50) end--;
  if (end < 0) throw new Error("This is not an Excel file (.xlsx).");
  let p = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    const nameLength = v.getUint16(p + 28, true);
    entries.set(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLength)),
      { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) });
    p += 46 + nameLength + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async path => {
    const e = entries.get(path);
    if (!e) return null;
    const from = e.at + 30 + v.getUint16(e.at + 26, true) + v.getUint16(e.at + 28, true), data = bytes.slice(from, from + e.size);
    if (e.method === 0) return data;
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  };
}

// ---- Skriving av Excel ----

const NS = {
  main: "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
  rel: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  pack: "http://schemas.openxmlformats.org/package/2006/relationships",
  draw: "http://schemas.openxmlformats.org/drawingml/2006/main"
};
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const FIRST_ROW = 5;   // raden etter kolonneoverskriftene
const STYLE = { title: 1, sub: 2, headLeft: 3, head: 4, group: 5, param: 6, value: 7 };

const escapeXml = t => t.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "").replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`);
const isPng = data => data[0] === 0x89 && data[1] === 0x50;

function colName(index) {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name;
  return name;
}

// Den skjulte kolonnen etter tabellen forteller hva hver rad er.
const joinTag = (...parts) => parts.map(encodeURIComponent).join("|");
const rowTag = r => r.kind === "G" ? joinTag("GROUP", r.group)
  : joinTag("ROW", r.group, r.key, r.kind, r.extra ? "1" : "0", r.blank.map(b => b ? "1" : "0").join(""), ...r.values);
function splitTag(tag) {
  try { return tag.split("|").map(decodeURIComponent); } catch { return [""]; }
}

const STYLES = (() => {
  const font = (inner, size = 11) => `<font>${inner.includes("<b/>") ? "<b/>" : ""}<sz val="${size}"/>${inner.replace("<b/>", "")}<name val="Calibri"/></font>`;
  const fill = rgb => `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/></patternFill></fill>`;
  const side = n => `<${n} style="thin"><color rgb="FFCFD6DE"/></${n}>`;
  const xf = (f, b, border, center) => `<xf numFmtId="0" fontId="${f}" fillId="${b}" borderId="${border}" xfId="0" applyFont="1" applyFill="1" applyBorder="1"` + (center ? ' applyAlignment="1"><alignment horizontal="center"/></xf>' : "/>");
  return `${XML}<styleSheet xmlns="${NS.main}"><fonts count="5">${font("")}${font("<b/>", 16)}${font('<color rgb="FF55606D"/>')}${font('<b/><color rgb="FFFFFFFF"/>')}${font("<b/>")}</fonts>` +
    `<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill("FF24384D")}${fill("FFE4EBF2")}</fills>` +
    `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${["left", "right", "top", "bottom"].map(side).join("")}<diagonal/></border></borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8">` +
    xf(0, 0, 0) + xf(1, 0, 0) + xf(2, 0, 0) + xf(3, 2, 1) + xf(3, 2, 1, true) + xf(4, 3, 1) + xf(0, 0, 1) + xf(0, 0, 1, true) + "</cellXfs></styleSheet>";
})();

// Samler radene i et ark. n er neste rad.
function sheetWriter(s, cols) {
  const merges = [];
  let xml = "", n = 1;
  const inline = t => ` t="inlineStr"><is><t xml:space="preserve">${escapeXml(t)}</t></is></c>`;
  const merge = (from, to) => { if (to > from) merges.push(`${colName(from)}${n}:${colName(to)}${n}`); };
  // Celler med formel får verdien som ferdig regnet resultat.
  const add = (cells, first, rest, tag, formulas = []) => {
    xml += `<row r="${n}">`;
    cells.forEach((v, c) => {
      const open = `<c r="${colName(c)}${n}" s="${c ? rest : first}"`, number = c > 0 && /^-?\d{1,15}([.,]\d+)?$/.test(v);
      if (formulas[c]) xml += `${open}${number ? "" : ' t="str"'}><f>${escapeXml(formulas[c])}</f><v>${number ? v.replace(",", ".") : escapeXml(v)}</v></c>`;
      else if (!v) xml += open + "/>";
      else if (number) xml += `${open}><v>${v.replace(",", ".")}</v></c>`;
      else xml += open + inline(v);
    });
    if (tag) xml += `<c r="${colName(cols)}${n}"${inline(tag)}`;
    xml += "</row>";
    n++;
  };
  const line = name => [name, ...Array(cols - 1).fill("")];
  const finish = () => `${XML}<worksheet xmlns="${NS.main}" xmlns:r="${NS.rel}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` +
    `<sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="${FIRST_ROW - 1}" topLeftCell="A${FIRST_ROW}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols><col min="1" max="1" width="42" customWidth="1"/><col min="2" max="${cols}" width="13" customWidth="1"/><col min="${cols + 1}" max="${cols + 1}" width="9" hidden="1" customWidth="1"/></cols>` +
    `<sheetData>${xml}</sheetData><mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>` +
    '<pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>' +
    `${s.picture ? '<drawing r:id="rId1"/>' : ""}</worksheet>`;
  return { add, merge, line, finish, startTable: () => { n = FIRST_ROW - 1; } };
}

const heading = s => title(s) || "VBar setup";
const subtitle = s => [info(s, "Serial"), info(s, "Owner")].filter(v => v).join(" · ");

function sheetXml(s) {
  const cols = s.header.length, { add, merge, line, finish, startTable } = sheetWriter(s, cols);
  add([heading(s)], STYLE.title, STYLE.title);
  add([subtitle(s)], STYLE.sub, STYLE.sub);
  startTable();
  add(s.header, STYLE.headLeft, STYLE.head, `HEAD|${cols}`);
  merge(0, cols - 1);
  add(line("Model"), STYLE.group, STYLE.group, "INFOHEAD");
  for (const f of s.info) {
    const cells = line(f.label);
    cells[1] = f.value;
    merge(1, cols - 1);
    add(cells, STYLE.param, STYLE.value, joinTag("INFO", f.id, f.value));
  }
  for (const r of s.rows) {
    const cells = line(r.name), at = starts(r, cols), group = r.kind === "G";
    if (group) merge(0, cols - 1);
    at.forEach((c, i) => { cells[c] = r.values[i]; merge(c, (at[i + 1] ?? cols) - 1); });
    add(cells, group ? STYLE.group : STYLE.param, group ? STYLE.group : STYLE.value, rowTag(r));
  }
  return finish();
}

// Fanen Tune Sheet: samme linjer som i tabellen på siden, som formler mot fanen Setup. Den følger derfor med når verdiene endres der.
function tuneSheetXml(s, lines) {
  const cols = SHEET_COLUMNS, { add, merge, line, finish, startTable } = sheetWriter(s, cols);
  const linked = a => `IF(${a}="","",${a})`;   // tomme celler skal vises tomme, ikke som 0
  const address = c => `Setup!$${colName(starts(c.row, s.header.length)[c.index])}$${FIRST_ROW + 1 + s.info.length + s.rows.indexOf(c.row)}`;

  add([heading(s)], STYLE.title, STYLE.title, "", ["Setup!$A$1"]);
  add([subtitle(s)], STYLE.sub, STYLE.sub, "", [linked("Setup!$A$2")]);
  startTable();
  const banks = Array.from({ length: cols - 1 }, (_, i) => i + 1);
  add(["Tune Sheet", ...banks.map(i => s.header[i] ?? "")], STYLE.headLeft, STYLE.head, "", [null, ...banks.map(i => i < s.header.length ? linked(`Setup!$${colName(i)}$${FIRST_ROW - 1}`) : null)]);
  for (const l of lines) {
    const cells = line(l.name), formulas = [];
    if (l.group) merge(0, cols - 1);
    l.starts.forEach((at, i) => {
      const c = l.cells[i];
      cells[at] = c ? c.row.values[c.index] : "–";
      if (c) formulas[at] = c.from ? `IF(${address(c.from)}="${SEE_CURVE}",${linked(address(c))},${linked(address(c.from))})` : linked(address(c));
      merge(at, (l.starts[i + 1] ?? cols) - 1);
    });
    add(cells, l.group ? STYLE.group : STYLE.param, l.group ? STYLE.group : STYLE.value, "", formulas);
  }
  return finish();
}

export async function writeExcel(s) {
  const relations = (...list) => `${XML}<Relationships xmlns="${NS.pack}">${list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${NS.rel}/${type}" Target="${target}"/>`).join("")}</Relationships>`;
  const spreadsheet = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const override = (part, type) => `<Override PartName="/xl/${part}" ContentType="${type}+xml"/>`;
  const lines = tuneSheetLines(s), drawingType = "application/vnd.openxmlformats-officedocument.drawing";
  const files = [
    ["[Content_Types].xml", `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>` +
      override("workbook.xml", `${spreadsheet}.sheet.main`) + override("worksheets/sheet1.xml", `${spreadsheet}.worksheet`) + override("worksheets/sheet2.xml", `${spreadsheet}.worksheet`) + override("styles.xml", `${spreadsheet}.styles`) +
      (s.picture ? override("drawings/drawing1.xml", drawingType) + override("drawings/drawing2.xml", drawingType) : "") + "</Types>"],
    ["_rels/.rels", relations(["officeDocument", "xl/workbook.xml"])],
    ["xl/workbook.xml", `${XML}<workbook xmlns="${NS.main}" xmlns:r="${NS.rel}"><sheets><sheet name="Setup" sheetId="1" r:id="rId1"/><sheet name="Tune Sheet" sheetId="2" r:id="rId3"/></sheets><definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">Setup!$A$1:$${colName(s.header.length - 1)}$${FIRST_ROW + s.info.length + s.rows.length}</definedName><definedName name="_xlnm.Print_Area" localSheetId="1">'Tune Sheet'!$A$1:$${colName(SHEET_COLUMNS - 1)}$${FIRST_ROW - 1 + lines.length}</definedName></definedNames></workbook>`],
    ["xl/_rels/workbook.xml.rels", relations(["worksheet", "worksheets/sheet1.xml"], ["styles", "styles.xml"], ["worksheet", "worksheets/sheet2.xml"])],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", sheetXml(s)],
    ["xl/worksheets/sheet2.xml", tuneSheetXml(s, lines)]
  ];
  if (s.picture) {
    const file = `image1.${isPng(s.picture) ? "png" : "jpeg"}`, img = await toBitmap(s.picture);
    files.push([`xl/media/${file}`, s.picture]);
    // Bildet i ark nummer sheet, til høyre for tabellen og utenfor utskriftsområdet. Mål i EMU.
    const addPicture = (sheet, col) => {
      const scale = Math.min(480 / img.width, 320 / img.height) * 9525, cx = Math.floor(img.width * scale), cy = Math.floor(img.height * scale);
      files.push([`xl/worksheets/_rels/sheet${sheet}.xml.rels`, relations(["drawing", `../drawings/drawing${sheet}.xml`])],
      [`xl/drawings/_rels/drawing${sheet}.xml.rels`, relations(["image", `../media/${file}`])],
      [`xl/drawings/drawing${sheet}.xml`, `${XML}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="${NS.draw}"><xdr:oneCellAnchor>` +
        `<xdr:from><xdr:col>${col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>4</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${cx}" cy="${cy}"/>` +
        '<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="Model picture"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>' +
        `<xdr:blipFill><a:blip xmlns:r="${NS.rel}" r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
        `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor></xdr:wsDr>`]);
    };
    addPicture(1, s.header.length + 2);
    addPicture(2, SHEET_COLUMNS + 1);
  }
  return zip(files);
}

// ---- Lesing av Excel, også etter at filen er endret og lagret i Excel ----

export async function readExcel(buffer) {
  const get = unzip(buffer);
  const load = async path => {
    const data = await get(path);
    if (!data) return null;
    const doc = new DOMParser().parseFromString(new TextDecoder().decode(data), "application/xml");
    if (doc.getElementsByTagName("parsererror").length) throw new Error("The Excel file is damaged.");
    return doc;
  };
  const relations = async part => {
    const slash = part.lastIndexOf("/") + 1, folder = part.slice(0, slash), result = new Map();
    const doc = await load(`${folder}_rels/${part.slice(slash)}.rels`);
    for (const e of doc ? doc.getElementsByTagNameNS(NS.pack, "Relationship") : [])
      if (e.getAttribute("TargetMode") !== "External")
        result.set(e.getAttribute("Id"), decodeURIComponent(new URL(e.getAttribute("Target"), `http://x/${folder}`).pathname.slice(1)));
    return result;
  };

  const book = await load("xl/workbook.xml");
  if (!book) throw new Error("This is not an Excel file (.xlsx).");
  const parts = await relations("xl/workbook.xml"), shared = await load("xl/sharedStrings.xml");
  const strings = shared ? [...shared.getElementsByTagNameNS(NS.main, "si")].map(plainText) : [];

  for (const sheet of book.getElementsByTagNameNS(NS.main, "sheet")) {
    const part = parts.get(sheet.getAttributeNS(NS.rel, "id")), doc = part && await load(part);
    const s = doc && readSheet(doc, strings);
    if (!s) continue;
    for (const drawing of (await relations(part)).values()) {
      if (!/^xl\/drawings\/.*\.xml$/.test(drawing)) continue;
      const images = await relations(drawing), d = await load(drawing);
      for (const blip of d ? d.getElementsByTagNameNS(NS.draw, "blip") : []) {
        const data = await get(images.get(blip.getAttributeNS(NS.rel, "embed")));
        if (!data || s.picture) continue;
        try { s.picture = await preparePicture(new Blob([data])); } catch { /* ikke et bildeformat vi kan vise */ }
      }
    }
    return s;
  }
  throw new Error("The file was not created with RC TuneSheet, or the hidden column has been deleted.");
}

const plainText = e => [...e.getElementsByTagNameNS(NS.main, "t")].filter(t => t.parentNode.localName !== "rPh").map(t => t.textContent).join("");

function readSheet(doc, strings) {
  let s = null, cols = 0, tagCol = -1, group = "";
  for (const line of doc.getElementsByTagNameNS(NS.main, "row")) {
    const cells = new Map();
    let next = 0;
    for (const c of line.getElementsByTagNameNS(NS.main, "c")) {
      const letters = /^[A-Z]+/i.exec(c.getAttribute("r") || "");
      const col = letters ? [...letters[0].toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1 : next;
      next = col + 1;
      cells.set(col, readCell(c, strings));
    }
    // original: teksten slik den var da filen ble lagret. Beholdes når tallet er uendret, så "-12,9" ikke blir "-12.9".
    const text = (col, original = "") => {
      const c = cells.get(col);
      if (!c) return "";
      if (c.number !== undefined && original && Math.abs(Number(original.replace(",", ".")) - c.number) < 1e-9) return original;
      return c.text.trim();
    };

    if (!s) {
      // Overskriftsraden er merket med HEAD og antall kolonner.
      for (const [col, c] of cells) {
        if (!c.text.startsWith("HEAD|")) continue;
        tagCol = col;
        cols = Number(c.text.slice(5));
        if (!Number.isInteger(cols) || cols < 2 || cols > tagCol) return null;
        s = newSetup();
        s.header = Array.from({ length: cols }, (_, i) => text(i));
        break;
      }
      continue;
    }

    const tag = splitTag(text(tagCol)), name = text(0);
    if (tag[0] === "INFOHEAD") continue;
    if (tag[0] === "INFO" && tag.length === 3) {
      const f = s.info.find(x => x.id === tag[1]), c = cells.get(1);
      if (!f) continue;
      f.value = text(1, tag[2]);
      // En dato som er skrevet inn på nytt i Excel, lagres der som et tall.
      if (f.id === "Date" && c && c.number > 0 && c.number < 2900000) {
        const d = new Date(Date.UTC(1899, 11, 30) + c.number * 864e5);
        f.value = dateText(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
      }
      // Filer lagret før appen ble engelsk har norske temanavn og dato som 29.12.2026.
      const old = f.id === "Date" && /^(\d\d)\.(0[1-9]|1[0-2])\.(\d{4})$/.exec(f.value);
      if (old) f.value = dateText(old[3], Number(old[2]), Number(old[1]));
      if (f.options) f.value = currentName(f.value);
      if (f.options && !f.options.includes(f.value)) f.value = f.options[0];
      continue;
    }
    if (tag[0] === "GROUP" && tag.length === 2) {
      group = tag[1];
      s.rows.push({ ...row(name, "G"), group, key: group });
      continue;
    }
    if (tag[0] === "ROW" && tag.length > 6) {
      const r = { ...row(name, "MS".includes(tag[3]) ? tag[3] : "B"), group: tag[1], key: tag[2], extra: tag[4] === "1" }, at = starts(r, cols);
      r.values = at.map((c, i) => text(c, tag[6 + i]));
      r.blank = at.map((c, i) => tag[5][i] === "1");
      // Eldre filer har to felt for halens Center Pulse; det tomme feltet fjernes.
      if (r.kind === "S" && r.group === "Setup Values Tail Rotor" && !r.values[1]) {
        r.kind = "M";
        r.values.length = r.blank.length = 1;
      }
      s.rows.push(r);
      continue;
    }

    // Rad som brukeren selv har lagt til i Excel.
    if (!name) continue;
    const values = Array.from({ length: cols - 1 }, (_, i) => text(i + 1));
    if (allEmpty(values)) { group = name; s.rows.push({ ...row(name, "G"), group }); continue; }
    const merged = allEmpty(values.slice(1));
    s.rows.push({ ...row(name, merged ? "M" : "B", merged ? values.slice(0, 1) : values), group });
  }
  return s;
}

function readCell(c, strings) {
  const child = n => [...c.children].find(e => e.localName === n), type = c.getAttribute("t") || "n", v = child("v")?.textContent ?? "";
  if (type === "inlineStr") return { text: child("is") ? plainText(child("is")) : "" };
  if (type === "s") return { text: strings[Number(v)] ?? "" };
  if (type === "n" && v !== "" && Number.isFinite(Number(v))) return { number: Number(v), text: String(Number(Number(v).toPrecision(15))) };
  return { text: v };
}

// ---- Modellbilde ----

export const toBitmap = data => createImageBitmap(new Blob([data], { type: isPng(data) ? "image/png" : "image/jpeg" }));

// Retter opp mobilbilder, krymper store bilder og lagrer som PNG (med gjennomsiktighet) eller JPG.
export async function preparePicture(blob) {
  const img = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const scale = Math.min(1, 1400 / Math.max(img.width, img.height)), canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(img.width * scale));
  canvas.height = Math.max(1, Math.floor(img.height * scale));
  const g = canvas.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, canvas.width, canvas.height);
  const pixels = g.getImageData(0, 0, canvas.width, canvas.height).data;
  let alpha = false;
  for (let i = 3; i < pixels.length && !alpha; i += 4) alpha = pixels[i] < 255;
  const result = await new Promise(done => canvas.toBlob(done, alpha ? "image/png" : "image/jpeg", 0.93));
  return new Uint8Array(await result.arrayBuffer());
}
