// Innholdet i Tune Sheet: hvilke linjer arket har, og hvilke verdier i tabellen de henter.
// Brukes både av A4-bildet (tunesheet.js) og av fanen "Tune Sheet" i Excel. Følger SheetContent.cs og SheetTab.cs i Windows-programmet.
import { findTheme, isLight } from "./temaer.js";

const FLIGHT = "Flight Parameters ", VALUES = "Setup Values ", SEE_CURVE = "See Collective Curve Values Above";
const PULSE = [" us / ", " / ", " us", " µs"], DIRECTION = ["Normal", "Nor.", "Reverse", "Rev."];
const isNumber = v => /^-?\d{1,15}([.,]\d+)?$/.test(v);
const quote = t => `"${t.replace(/"/g, '""')}"`;

// ---- Verdier ----

// En verdi i arket, satt sammen av én eller flere celler i tabellen (sources: { row, index, curve }).
// replace: fra, til, fra, til ... sign: "", "+", "-°" eller "+°".
const makeValue = (sources, replace, separator = " / ") => ({ sources, replace, separator, missing: "–", sign: "" });

export function valueText(v) {
  const read = c => c.row.values[c.index] === SEE_CURVE && c.curve ? c.curve.values[0] : c.row.values[c.index];
  let t = v.sources.map(read).filter(x => x).join(v.separator);
  if (!t) return v.missing;
  for (let i = 0; i < v.replace.length; i += 2) t = t.replaceAll(v.replace[i], v.replace[i + 1]);
  if (!v.sign) return t;
  if (v.sign === "+") return isNumber(t) && Number(t.replace(",", ".")) > 0 ? "+" + t : t;
  return isNumber(t) ? v.sign[0] + t.replace(/^-/, "") + "°" : (t + "°").replaceAll("°°", "°");
}

// Samme regler som i valueText, som formel mot fanen Setup. Null når verdien ikke finnes i tabellen.
function valueFormula(v, address) {
  if (!v.sources.length) return null;
  const cells = v.sources.map(c => {
    const a = address(c.row, c.index);
    return c.curve ? `IF(${a}=${quote(SEE_CURVE)},${address(c.curve, 0)},${a})` : a;
  });
  let f = cells[0], empty = `${f}=""`;
  if (cells.length > 1) {
    f = `MID(${cells.map(c => `IF(${c}="","",${quote(v.separator)}&${c})`).join("&")},${v.separator.length + 1},300)`;
    empty = `AND(${cells.map(c => `${c}=""`).join(",")})`;
  }
  for (let i = 0; i < v.replace.length; i += 2) f = `SUBSTITUTE(${f},${quote(v.replace[i])},${quote(v.replace[i + 1])})`;
  if (v.sign === "+") f = `IF(AND(ISNUMBER(${f}),${f}>0),"+"&${f},${f})`;
  else if (v.sign) f = `IF(ISNUMBER(${f}),"${v.sign[0]}"&ABS(${f})&"°",SUBSTITUTE(${f}&"°","°°","°"))`;
  return `IF(${empty},${quote(v.missing)},${f})`;
}

// ---- Innholdet ----

// Linjer: { label, values, banks, options }. values har én verdi, eller tre i hver sin kolonne (null = tom kolonne).
// banks: verdiene gjelder bank 1-3, og ulike verdier utheves. options: mulige valg; de som ikke er valgt, strykes over.
export function sheetContent(s) {
  const find = (group, key) => s.rows.find(r => r.kind !== "G" && r.group === group && r.key === key);
  // Et navn brukeren selv har endret i tabellen, går foran malens navn.
  const named = (label, group, key) => { const r = find(group, key); return r && r.name && r.name !== r.key ? r.name : label; };
  const value = (group, key, index = 0, ...replace) => {
    const r = find(group, key), v = makeValue([], replace);
    if (!r || index >= r.values.length) return v;
    v.sources.push({ row: r, index });
    if (r.blank[index]) v.missing = "";   // tom på nettsiden også
    return v;
  };
  // To verdier står i de to midterste bankkolonnene på nettsiden.
  const pair = (group, key, side) => {
    const v = value(group, key, find(group, key)?.kind === "B" ? side + 1 : side);
    v.missing = "–";
    return v;
  };
  const join = (separator, replace, ...parts) => makeValue(parts.flatMap(p => p.sources), replace, separator);
  const line = (label, ...values) => ({ label, values, banks: false, options: null });
  const single = (label, group, key, ...replace) => line(named(label, group, key), value(group, key, 0, ...replace));
  const banks = (label, group, key) => {
    const r = find(group, key);
    const values = [0, 1, 2].map(i => {
      const v = value(group, key, r?.kind === "M" ? 0 : i);
      if (r && !v.sources.length) v.missing = "";   // oppsett med færre enn tre banker
      return v;
    });
    return { ...line(named(label, group, key), ...values), banks: true };
  };
  const block = (title, bankHeads, ...lines) => ({ title, bankHeads, lines });

  const cyclic = FLIGHT + "Cyclic", cyclicExt = FLIGHT + "Extended Cyclic", tail = FLIGHT + "Tail", tailExt = FLIGHT + "Extended Tail";
  const gov = FLIGHT + "Governor", govExt = FLIGHT + "Extended Governor", govValues = VALUES + "Governor";
  const main = VALUES + "Main Rotor", tailValues = VALUES + "Tail Rotor", basic = VALUES + "Basic Model";
  const throttle = "Throttle Limit Motor Off / Full Throttle", limits = "Tail Throw Limits Limit left / right", output = "STICK - CONTROL LOOP - OUTPUT";

  const governorType = value(govValues, "Governor Type", 0, "VBar e-Governor", "VBar Governor");
  governorType.missing = "";
  const min = value(main, "Collective Minimum"), max = value(main, "Collective Maximum");
  for (const c of min.sources) c.curve = find(FLIGHT + "Collective", "Collective Curve 1");
  for (const c of max.sources) c.curve = find(FLIGHT + "Collective", "Collective Curve 5");
  max.sign = "+";
  const minus = value(main, "Cyclic ° −"), plus = value(main, "Cyclic ° +");
  minus.sign = "-°";
  plus.sign = "+°";
  const reverse = { ...banks("Reverse Ch 1 - 3", main, "Servo Direction"), banks: false };
  for (const v of reverse.values) v.replace = DIRECTION;

  return {
    speedTitle: (find(gov, "Headspeed")?.name || "HEADSPEED").toUpperCase(),
    speed: banks("", gov, "Headspeed").values,
    governorType,
    main: block(output, true,
      banks("Exponential", cyclic, "Exponential"),
      banks("Agility", cyclic, "Agility"),
      banks("Stick Direct", cyclic, "Stick Direct"),
      banks("Control Response", cyclic, "Response"),
      banks("Gain", cyclic, "Gain"),
      banks("Integral", cyclic, "Integral"),
      banks("Collect. Balance", cyclic, "Pitch Balance"),
      banks("Stop Support", cyclic, "Stop Support")),
    mainExtended: block("MAIN EXTENDED", false,
      banks("Lightness", cyclicExt, "Lightness"),
      banks("I Discharge", cyclicExt, "Integral Discharge"),
      banks("Pitch Pump", cyclicExt, "Pitchpump"),
      banks("Shiver Filter", cyclicExt, "Shiver Filter"),
      banks("Elev. Precomp.", cyclicExt, "Elev. Precomp."),
      single("Swash Algorithm", cyclicExt, "Swash Algorithm", "Version ", "Optimized Swash V")),
    tail: block(output, true,
      banks("Exponential", tail, "Exponential"),
      banks("Rotation Rate", tail, "Yaw Rate"),
      banks("Control Response", tail, "Response"),
      banks("Gain", tail, "Gain"),
      banks("Proportional", tail, "Proportional"),
      banks("Integral", tail, "Integral"),
      banks("Tail Wag Supr.", tail, "Wag Suppression"),
      banks("Coll. Precomp.", tail, "Collective Precompensation"),
      banks("Cycl. Precomp.", tail, "Cyclic Precompensation")),
    tailExtended: block("TAIL EXTENDED", false,
      banks("I Limiter", tailExt, "I Limit / Preload"),
      banks("I Discharge", tailExt, "I Discharge / Coll. Corr."),
      banks("Differential", tailExt, "Differential"),
      banks("Stop Gain A", tailExt, "Stop Gain A"),
      banks("Stop Gain B", tailExt, "Stop Gain B"),
      banks("Optimizer A", tailExt, "Optimizer A"),
      banks("Optimizer B", tailExt, "Optimizer B"),
      { ...single("Optimizer", tailExt, "Optimizer"), options: ["Not active", "Automatic"] }),
    governor: block("CONTROL LOOP - OUTPUT", true,
      banks("Gain", gov, "Gain"),
      banks("Basic Throttle", gov, "Basic Throttle"),
      banks("Coll. Ad", gov, "Collective Ad"),
      banks("Cyclic Ad", gov, "Cyclic Ad"),
      banks("Integral", govExt, "Integral"),
      banks("Prop. Limit +", govExt, "P Limiter +"),
      banks("Prop. Limit -", govExt, "P Limiter -"),
      banks("Coll. Dynamic", govExt, "Pitch Dynamic")),
    governorSetup: block("GOVERNOR SETUP", false,
      single("Low Throttle Limit", gov, "Minimum Throttle"),
      single("Runup Limit", gov, "Runup Acceleration Limiter"),
      single("AR Throttle", gov, "AR Throttle"),
      line("Output Type", join(" / ", PULSE, value(govValues, "Frequency"), value(govValues, "Center Pulse"), value(govValues, "Center Pulse", 1))),
      line("Output Setup", join(" | ", [], pair(govValues, throttle, 0), pair(govValues, throttle, 1), value(govValues, "Throttle Direction"))),
      line("Gear Ratio", join(" | ", [], value(govValues, "Gear Ratio"), value(govValues, "Motor Pole Pairs"))),
      single("Mode", govValues, "Governor Mode")),
    setupMain: block("MAIN ROTOR", false,
      single("Type", main, "Swash Type", "Rev)", "Rev.)"),
      line("Servos", join(" / ", PULSE, value(main, "Frequency"), value(main, "Center Pulse"), value(main, "Center Pulse", 1))),
      reverse,
      { ...banks("Trims Ch 1 - 3", main, "Swashplate Trim"), banks: false },
      line("Collective", null, min, max),
      line("Cyclic °", null, minus, plus),
      single("Cyclic Calib @ 8°", main, "Cyclic Calibration")),
    setupTail: block("TAIL ROTOR", false,
      line("Servo", join(" / ", PULSE, value(tailValues, "Frequency"), value(tailValues, "Center Pulse"))),
      single("Direction", tailValues, "Servo Direction", ...DIRECTION),
      line("Left Limit", pair(tailValues, limits, 0)),
      line("Right Limit", pair(tailValues, limits, 1))),
    basic: block("BASIC", false,
      single("Sensor", basic, "VBar Orientation", "V ", "Face ", "Wire rear", "Wire Rear", "Wire front", "Wire Front", "Wire left", "Wire Left", "Wire right", "Wire Right", "Wire up", "Wire Up", "Wire down", "Wire Down"),
      single("Rotation", basic, "Rotation Direction", "Counterclockwise", "CCW Main Rotor", "Counter Clockwise", "CCW Main Rotor", "Counter-Clockwise", "CCW Main Rotor", "Clockwise", "CW Main Rotor"))
  };
}

// ---- Fanen "Tune Sheet" i Excel ----

// Kolonnegrensene i malens koordinater. To og tre paneler i bredden deler det samme rutenettet.
const X = [0, 55, 160, 183, 229, 275, 321, 328, 366, 411, 457, 464, 548, 594, 601, 729, 775, 821, 867, 922], PITCH = 26;
export const TAB_COLUMNS = X.length - 1;

// Cellene er formler mot fanen Setup, så arket følger med når verdiene endres der.
// Andre argument er hjelpefunksjoner og tall fra oppsett.js. base: antall stiler Setup-fanen bruker; stilene her kommer etter dem.
export function tuneSheetTab(s, { colName, starts, escapeXml, firstRow, base }) {
  const theme = findTheme(s.info.find(f => f.id === "Theme").value), content = sheetContent(s), back = theme.back[2], head = theme.header1;
  const fonts = [], fills = [], borders = [], formats = [], merges = [], marks = [];
  let rows = "", cells = null, row = 0, height = 0;

  const at = x => X.indexOf(x);
  const text = id => s.info.find(f => f.id === id).value;
  const ref = id => `Setup!$B$${firstRow + 1 + s.info.findIndex(f => f.id === id)}`;
  const address = (r, index) => `Setup!$${colName(starts(r, s.header.length)[index])}$${firstRow + 1 + s.info.length + s.rows.indexOf(r)}`;

  const rgb = hex => `rgb="FF${hex.slice(1)}"`;
  const add = (list, xml) => { if (!list.includes(xml)) list.push(xml); return list.indexOf(xml); };
  const style = (size, look, color, fill, align, line) => {
    const font = base.fonts + add(fonts, `<font>${look.includes("b") ? "<b/>" : ""}${look.includes("i") ? "<i/>" : ""}<sz val="${size}"/><color ${rgb(color)}/><name val="Agency FB"/></font>`);
    const bg = base.fills + add(fills, `<fill><patternFill patternType="solid"><fgColor ${rgb(fill)}/></patternFill></fill>`);
    const border = line ? base.borders + add(borders, `<border><left/><right/><top/><bottom style="thin"><color ${rgb(line)}/></bottom><diagonal/></border>`) : 0;
    return base.formats + add(formats, `<xf numFmtId="0" fontId="${font}" fillId="${bg}" borderId="${border}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">` +
      `<alignment horizontal="${align}" vertical="center"${align === "center" ? "" : ' indent="1"'} shrinkToFit="1"/></xf>`);
  };

  const flush = () => {
    if (!cells) return;
    rows += `<row r="${row}" ht="${height * 0.75}" customHeight="1">`;
    cells.forEach(({ style: id, value = "", formula }, i) => {
      const open = `<c r="${colName(i)}${row}" s="${id}"`, number = isNumber(value);
      if (formula) rows += `${open}${number ? "" : ' t="str"'}><f>${escapeXml(formula)}</f><v>${number ? value.replace(",", ".") : escapeXml(value)}</v></c>`;
      else rows += value ? `${open} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>` : open + "/>";
    });
    rows += "</row>";
    cells = null;
  };
  const newRow = (px, fill) => {
    flush();
    row++;
    height = px;
    const id = style(11, "", theme.text, fill, "left");
    cells = Array.from({ length: TAB_COLUMNS }, () => ({ style: id }));
  };
  const panel = (from, to) => { const id = style(11, "", theme.text, theme.panel, "left"); for (let i = at(from); i < at(to); i++) cells[i].style = id; };
  const put = (from, to, id, value, formula = null) => {
    const a = at(from), b = at(to) - 1;
    for (let i = a; i <= b; i++) cells[i].style = id;
    Object.assign(cells[a], { value, formula });
    if (b > a) merges.push(`${colName(a)}${row}:${colName(b)}${row}`);
  };
  const putValue = (from, to, id, v) => put(from, to, id, valueText(v), valueFormula(v, address));
  const heading = (from, to, t) => put(from, to, style(15, "b", theme.extra, back, "left"), t);
  const badge = (from, to, id) => put(from, to, style(14, "", isLight(theme.badge) ? "#000000" : "#FFFFFF", theme.badge, "center"), text(id), `${ref(id)}&""`);

  // Linje i av blokken; -1 er overskriften. singleAt: der verdien starter når linjen bare har én.
  const draw = (block, i, left, singleAt, col) => {
    panel(left, col[3]);
    if (i >= block.lines.length) return;
    if (i < 0) {
      put(left, block.bankHeads ? col[0] : col[3], style(12, "", theme.text, theme.panel, "left"), block.title);
      if (block.bankHeads) for (let b = 0; b < 3; b++) put(col[b], col[b + 1], style(12, "bi", theme.text, theme.panel, "right"), `B${b + 1}`);
      return;
    }
    const { label, values, banks } = block.lines[i];
    const labelStyle = style(13, "b", theme.label, theme.panel, "left", theme.rule), valueStyle = style(13, "b", theme.text, theme.panel, "right", theme.rule);
    if (values.length === 1) {
      put(left, singleAt, labelStyle, label);
      putValue(singleAt, col[3], valueStyle, values[0]);
      return;
    }
    // Tom første kolonne gir mer plass til navnet.
    const first = values[0] ? 0 : 1;
    put(left, col[first], labelStyle, label);
    for (let b = first; b < 3; b++) putValue(col[b], col[b + 1], valueStyle, values[b]);
    if (!banks) return;
    const [a, b, c] = col.map(x => `$${colName(at(x))}$${row}`);
    marks.push(`<conditionalFormatting sqref="${colName(at(col[0]))}${row}:${colName(at(col[3]) - 1)}${row}"><cfRule type="expression" dxfId="0" priority="${marks.length + 1}"><formula>NOT(AND(${a}=${b},${b}=${c}))</formula></cfRule></conditionalFormatting>`);
  };
  const panelRow = px => { newRow(px, back); panel(55, 457); panel(464, 867); };
  // To blokker side om side, linje for linje.
  const pair = (a, b) => {
    for (let i = -1; i < Math.max(a.lines.length, b.lines.length); i++) {
      panelRow(PITCH);
      draw(a, i, 55, 229, [321, 366, 411, 457]);
      draw(b, i, 464, 594, [729, 775, 821, 867]);
    }
  };

  newRow(75, head);
  const name = `TRIM(${ref("Brand")}&" "&${ref("Model")})`, date = ref("Date"), owner = ref("Owner");
  put(328, 729, style(28, "b", "#FFFFFF", head, "center"), `${text("Brand")} ${text("Model")}`.trim().replace(/_/g, " ") || "VBar", `IF(${name}="","VBar",SUBSTITUTE(${name},"_"," "))`);
  newRow(26, head);
  put(366, 457, style(14, "", "#000000", theme.badgeActive, "center"), "TUNE SHEET");
  badge(464, 594, "Radio");
  badge(601, 729, "Unit");
  put(729, 867, style(11, "", "#FFFFFF", head, "right"), text("Date"),
    `IF(ISNUMBER(${date}),DAY(${date})&" "&CHOOSE(MONTH(${date}),"Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec")&" "&YEAR(${date}),${date}&"")`);
  newRow(18, head);
  newRow(10, back);

  newRow(28, back);
  heading(55, 321, content.speedTitle);
  putValue(328, 867, style(13, "b", theme.extra, back, "left"), content.governorType);
  newRow(50, back);
  [[55, 183, 275, 321], [328, 411, 548, 594], [601, 729, 821, 867]].forEach((x, i) => {
    panel(x[0], x[3]);
    const bank = s.header[i + 1];
    put(x[0], x[1], style(14, "", theme.text, theme.panel, "left"), (bank ?? "").toUpperCase(), bank === undefined ? null : `UPPER(Setup!$${colName(i + 1)}$${firstRow - 1})`);
    putValue(x[1], x[2], style(28, "bi", theme.text, theme.panel, "right"), content.speed[i]);
    put(x[2], x[3], style(13, "", theme.text, theme.panel, "left"), "rpm");
  });
  newRow(14, back);

  newRow(28, back);
  heading(55, 457, "MAIN ROTOR");
  heading(464, 867, "TAIL ROTOR");
  pair(content.main, content.tail);
  panelRow(10);
  pair(content.mainExtended, content.tailExtended);
  panelRow(8);
  newRow(14, back);

  newRow(28, back);
  heading(55, 867, "GOVERNOR");
  pair(content.governor, content.governorSetup);
  panelRow(8);
  newRow(14, back);

  newRow(28, back);
  heading(55, 867, "SETUP");
  for (let i = -1; i < Math.max(content.setupMain.lines.length, content.setupTail.lines.length, content.basic.lines.length); i++) {
    newRow(PITCH, back);
    draw(content.setupMain, i, 55, 160, [183, 229, 275, 321]);
    draw(content.setupTail, i, 328, 411, [411, 457, 548, 594]);
    draw(content.basic, i, 601, 729, [729, 775, 821, 867]);
  }
  newRow(8, back);
  panel(55, 321); panel(328, 594); panel(601, 867);

  newRow(34, back);
  put(601, 867, style(13, "bi", theme.setupBy, back, "right"), text("Owner") && `Setup by ${text("Owner")}`, `IF(${owner}="","","Setup by "&${owner})`);
  flush();

  const cols = X.slice(1).map((x, i) => `<col min="${i + 1}" max="${i + 1}" width="${Number(((x - X[i]) / 7).toFixed(3))}" customWidth="1"/>`).join("");
  return {
    rowCount: row,
    fonts: fonts.join(""), fills: fills.join(""), borders: borders.join(""), formats: formats.join(""),
    difference: `<dxfs count="1"><dxf><font><color ${rgb(theme.accent)}/></font></dxf></dxfs>`,
    body: `<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><cols>${cols}</cols><sheetData>${rows}</sheetData>` +
      `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join("")}</mergeCells>${marks.join("")}` +
      '<printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.25" bottom="0.25" header="0" footer="0"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/>' +
      (s.picture ? '<drawing r:id="rId1"/>' : "")
  };
}
