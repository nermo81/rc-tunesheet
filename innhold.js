// Innholdet i Tune Sheet: hvilke linjer arket har, og hvilke verdier i tabellen de henter.
// Brukes av A4-bildet (tunesheet.js), av tabellen på siden (app.js) og av fanen "Tune Sheet" i Excel (oppsett.js). Følger SheetContent.cs i Windows-programmet.

const FLIGHT = "Flight Parameters ", VALUES = "Setup Values ";
export const SEE_CURVE = "See Collective Curve Values Above", SHEET_COLUMNS = 4;   // navn og bank 1-3
const PULSE = [" us / ", " / ", " us", " µs"], DIRECTION = ["Normal", "Nor.", "Reverse", "Rev."];
const isNumber = v => /^-?\d{1,15}([.,]\d+)?$/.test(v);

// ---- Verdier ----

// En verdi i arket, satt sammen av én eller flere celler i tabellen (sources: { row, index, curve }).
// replace: fra, til, fra, til ... sign: "", "+", "-°" eller "+°".
const makeValue = (sources, replace, separator = " / ") => ({ sources, replace, separator, missing: "–", sign: "" });

// Cellen verdien faktisk hentes fra: på kurven når nettsiden bare viser dit. from er da cellen som viste hit.
const actual = c => c.curve && c.row.values[c.index] === SEE_CURVE ? { row: c.curve, index: 0, from: c } : c;

export function valueText(v) {
  let t = v.sources.map(actual).map(c => c.row.values[c.index]).filter(x => x).join(v.separator);
  if (!t) return v.missing;
  for (let i = 0; i < v.replace.length; i += 2) t = t.replaceAll(v.replace[i], v.replace[i + 1]);
  if (!v.sign) return t;
  if (v.sign === "+") return isNumber(t) && Number(t.replace(",", ".")) > 0 ? "+" + t : t;
  return isNumber(t) ? v.sign[0] + t.replace(/^-/, "") + "°" : (t + "°").replaceAll("°°", "°");
}

// ---- Innholdet ----

// Linjer: { label, row, values, banks, options }. row er raden navnet hører til, eller null når linjen er satt sammen av flere. values har én verdi, eller tre i hver sin kolonne (null = tom kolonne).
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
  const line = (label, ...values) => ({ label, row: null, values, banks: false, options: null });
  const single = (label, group, key, ...replace) => ({ ...line(named(label, group, key), value(group, key, 0, ...replace)), row: find(group, key) ?? null });
  const banks = (label, group, key) => {
    const r = find(group, key);
    const values = [0, 1, 2].map(i => {
      const v = value(group, key, r?.kind === "M" ? 0 : i);
      if (r && !v.sources.length) v.missing = "";   // oppsett med færre enn tre banker
      return v;
    });
    return { ...line(named(label, group, key), ...values), row: r ?? null, banks: true };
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

  const speedName = find(gov, "Headspeed")?.name || "Headspeed";
  return {
    speedName, speedTitle: speedName.toUpperCase(),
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

// ---- Den redigerbare tabellen ----

// Linjene i Tune Sheet: { name, row, group, cells, starts }. Sammensatte linjer får ett felt per del.
// cells: { row, index } i oppsettet, eller null når verdien ikke finnes. row er null når navnet ikke kan endres.
export function tuneSheetLines(s) {
  const c = sheetContent(s), list = [];
  const group = (name, lines) => {
    list.push({ name, row: null, group: true, cells: [], starts: [] });
    for (const { label, row = null, values } of lines) {
      const used = values.filter(v => v);
      let cells = (used.length === 1 ? used[0].sources : used.map(v => v.sources[0])).map(x => x ? actual(x) : null);
      // Én felles verdi for alle bankene, eller en verdi som mangler helt.
      if (!cells.length) cells = [null];
      if (cells.every(x => x && x.row === cells[0].row && x.index === cells[0].index)) cells = [cells[0]];
      list.push({ name: label, row, group: false, cells, starts: [[1], [1, 3], [1, 2, 3]][cells.length - 1] });
    }
  };
  group("HEADSPEED", [{ label: c.speedName, values: c.speed }, { label: "Governor Type", values: [c.governorType] }]);
  group("MAIN ROTOR", c.main.lines);
  group("MAIN EXTENDED", c.mainExtended.lines);
  group("TAIL ROTOR", c.tail.lines);
  group("TAIL EXTENDED", c.tailExtended.lines);
  group("GOVERNOR", c.governor.lines);
  group("GOVERNOR SETUP", c.governorSetup.lines);
  group("SETUP – MAIN ROTOR", c.setupMain.lines);
  group("SETUP – TAIL ROTOR", c.setupTail.lines);
  group("SETUP – BASIC", c.basic.lines);
  return list;
}
