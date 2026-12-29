// Tegner oppsettet som et A4-bilde. Følger TuneSheet.cs i Windows-programmet.
// Alle mål er i malens koordinater (924 x 1307 = A4) og skaleres til ønsket bredde.
import { info, title, toBitmap } from "./oppsett.js";
import { backFill, findTheme, gradient, headerFill, isLight, withAlpha } from "./temaer.js";

const W = 924, H = 1307, COL_STEP = 46, TOP = 270, BOTTOM = 1238, SECTION_GAP = 37, PANEL_PAD = 15, GROUP_GAP = 0.4;
const MISSING = "–", FLIGHT = "Flight Parameters ", VALUES = "Setup Values ";
export const FULL_WIDTH = 2480;   // A4 ved 300 dpi

// Skriftene finnes ikke på alle enheter; da brukes den neste i listen. Teksten krympes uansett til plassen den har.
const FAMILY = '"Agency FB", "Bahnschrift Condensed", "Avenir Next Condensed", "Arial Narrow", "Roboto Condensed", sans-serif-condensed, sans-serif';
const SCRIPT = '"Freestyle Script", "Segoe Script", "Snell Roundhand", "Dancing Script", cursive';

const short = name => name.replace(/^(Flight Parameters |Setup Values )/, "").toUpperCase();
const clean = v => v.replace(/(\d )us$/, "$1µs");

export async function drawTuneSheet(s, canvas, width = FULL_WIDTH) {
  const photo = s.picture ? await toBitmap(s.picture) : null;
  canvas.width = width;
  canvas.height = Math.round(width * 3508 / 2480);
  const g = canvas.getContext("2d"), theme = findTheme(info(s, "Theme")), fill = info(s, "Fill");
  g.scale(canvas.width / W, canvas.height / H);
  g.imageSmoothingQuality = "high";

  // ---- Data ----
  const find = (group, key) => s.rows.find(r => r.kind !== "G" && r.group === group && r.key === key);
  let groups = [];
  for (const r of s.rows) {
    if (r.kind === "G" || !groups.length) groups.push({ key: r.group, name: r.kind === "G" ? r.name : "", rows: [] });
    // Turtallet vises i boksene øverst.
    if (r.kind !== "G" && !(r.group === FLIGHT + "Governor" && r.key === "Headspeed")) groups[groups.length - 1].rows.push(r);
  }
  groups = groups.filter(x => x.rows.length);

  const take = (...keys) => {
    const found = keys.flatMap(k => groups.filter(x => x.key === k));
    groups = groups.filter(x => !found.includes(x));
    return found;
  };
  const units = list => list.reduce((n, x) => n + 1 + x.rows.length, 0) + Math.max(0, list.length - 1) * GROUP_GAP;
  // Tomme felt vises med strek, unntatt celler som er tomme på nettsiden også.
  const cell = (r, i) => {
    if (r.kind === "M") i = 0;
    if (i >= r.values.length) return "";
    return r.values[i] ? clean(r.values[i]) : r.blank[i] ? "" : MISSING;
  };
  // Nettsiden viser "See Collective Curve Values Above"; da vises endepunktet på kurven.
  const display = r => {
    if (r.values[0] !== "See Collective Curve Values Above") return cell(r, 0);
    const curve = find(FLIGHT + "Collective", r.key === "Collective Minimum" ? "Collective Curve 1" : "Collective Curve 5");
    return curve ? cell(curve, 0) : r.values[0];
  };

  // ---- Tegning ----
  let pitch, size, left, right, y;   // linjehøyde, skriftstørrelse og gjeldende panel

  // align: 0 = venstre, 1 = høyre, 2 = midtstilt. Krymper til maxWidth.
  const text = (t, x, baseline, px, style, color, align = 0, maxWidth = 0, family = FAMILY) => {
    if (!t) return 0;
    const set = () => { g.font = `${style} ${px}px ${family}`; return g.measureText(t).width; };
    let w = set();
    if (maxWidth > 0 && w > maxWidth) { px *= maxWidth / w; w = set(); }
    g.fillStyle = color;
    g.fillText(t, x - (align === 1 ? w : align === 2 ? w / 2 : 0), baseline);
    return w;
  };
  const round = (x, top, w, h, r) => {
    const p = new Path2D();
    p.moveTo(x + r, top);
    p.arcTo(x + w, top, x + w, top + h, r);
    p.arcTo(x + w, top + h, x, top + h, r);
    p.arcTo(x, top + h, x, top, r);
    p.arcTo(x, top, x + w, top, r);
    p.closePath();
    return p;
  };
  const fillPath = (p, color) => { g.fillStyle = color; g.fill(p); };
  const stroke = (x1, y1, x2, y2, color, width) => {
    g.strokeStyle = color; g.lineWidth = width;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  };

  const heading = (t, extra, x, lineEnd, top) => {
    const baseline = top + 17;
    x += 7;
    text(t, x + 1.2, baseline + 1.4, 20, "bold", isLight(theme.heading) ? "rgba(0,0,0,.47)" : "rgba(255,255,255,.59)");
    let end = x + text(t, x, baseline, 20, "bold", theme.heading);
    if (extra && extra !== MISSING) end += 9 + text(extra, end + 9, baseline, 18, "bold", theme.extra);
    stroke(end + 13, top + 11, lineEnd, top + 11, withAlpha(theme.extra, 110), 1.2);
    stroke(end + 13, top + 12.2, lineEnd, top + 12.2, withAlpha("#FFFFFF", isLight(theme.panel) ? 150 : 25), 1);
  };
  const panel = (x, top, w, h) => {
    for (let i = 6; i >= 1; i--) fillPath(round(x - i * 0.4 + 1, top + 3, w + i * 0.8 - 1, h + i * 0.8, 11 + i * 0.4), "rgba(0,0,0,.094)");
    fillPath(round(x, top, w, h, 11), theme.panel);
    left = x + 18; right = x + w - 18;
  };
  const badge = (t, x, w, color) => {
    if (!t) return;
    const p = round(x, 83, w, 25, 4);
    fillPath(p, color);
    g.strokeStyle = "#8C8C8C"; g.lineWidth = 0.8; g.stroke(p);
    text(t, x + w / 2, 103, 20, "normal", isLight(color) || color === theme.badgeActive ? "#000" : "#FFF", 2, w - 12);
  };
  const line = () => { stroke(left - 8, y + pitch * 0.2, right + 5, y + pitch * 0.2, theme.rule, 0.8); y += pitch; };
  // Rødt markerer verdier som varierer mellom bankene.
  const columns = (label, v, markDifferences) => {
    const color = markDifferences && new Set(v).size > 1 ? theme.accent : theme.text, used = v.length - Math.max(0, v.findIndex(t => t));
    text(label, left, y, size, "bold", theme.label, 0, right - left - (v.some(t => t) ? used : 0) * COL_STEP + 1);
    v.forEach((t, i) => {
      const x = right - (2 - i) * COL_STEP;
      text(t, x, y, size, "bold", color, 1, COL_STEP - 4);
      if (i < 2 && t) stroke(x + 3, y - pitch * 0.75, x + 3, y + pitch * 0.2, theme.rule, 0.8);
    });
    line();
  };
  const single = (label, value) => {
    const w = text(label, left, y, size, "bold", theme.label, 0, (right - left) * 0.7);
    text(value, right, y, size, "bold", theme.text, 1, right - left - w - 10);
    line();
  };
  const groupPanel = (list, x, w, top, height, headingText) => {
    panel(x, top, w, height * pitch + PANEL_PAD);
    y = top + 4 + pitch;
    list.forEach((group, n) => {
      const flight = group.key.startsWith(FLIGHT);
      if (n) y += pitch * GROUP_GAP;
      // Unngå samme overskrift både over og i panelet.
      let name = short(group.name);
      if (name === headingText) name = group.name.startsWith(FLIGHT) ? FLIGHT.trim().toUpperCase() : "";
      const banks = !n && flight && group.rows.some(r => r.kind !== "M");
      text(name, left, y, size, "normal", theme.text, 0, right - left - (banks ? 3 * COL_STEP : 0));
      if (banks) for (let i = 0; i < 3; i++) text(`B${i + 1}`, right - (2 - i) * COL_STEP, y, size, "italic bold", theme.text, 1);
      y += pitch;
      for (const r of group.rows) {
        if (r.kind === "M" || r.kind === "S" && !r.values[1]) single(r.name, display(r));
        else if (r.kind === "S") columns(r.name, ["", cell(r, 0), cell(r, 1)], false);
        else columns(r.name, [cell(r, 0), cell(r, 1), cell(r, 2)], flight);
      }
    });
  };

  // Bakgrunn og toppfelt
  g.fillStyle = backFill(g, theme, fill, -1, -1, W + 2, H + 2);
  g.fillRect(0, 0, W, H);
  const header = new Path2D("M-3 -3 H927 V126 H20 L-3 103 Z");
  fillPath(header, headerFill(g, theme, fill, -4, -4, W + 8, 134));
  g.strokeStyle = theme.headerLine; g.lineWidth = 2.3; g.stroke(header);
  if (photo) drawPhoto(g, photo, theme, round);
  text((title(s) || "VBar").replace(/_/g, " "), W / 2 + 3, 58, 37, "bold", "#FFF", 2, 560);
  badge("TUNE SHEET", 374, 101, theme.badgeActive);
  badge(info(s, "Radio"), 491, 165, theme.badge);
  badge(info(s, "Unit"), 670, 101, theme.badge);
  text(info(s, "Date"), 861, 105, 15.5, "normal", "#FFF", 1);

  // Turtall
  const speed = find(FLIGHT + "Governor", "Headspeed");
  heading(speed ? speed.name.toUpperCase() : "HEADSPEED", find(VALUES + "Governor", "Governor Type")?.values[0], 57, 860, 144);
  for (let i = 0; i < 3; i++) {
    panel(59 + i * 269.5, 168, 265, 56);
    text((s.header[i + 1] || "").toUpperCase(), left, 215, 19, "normal", theme.text, 0, 90);
    const unit = text("rpm", right, 215, 18, "normal", theme.text, 1);
    text(speed ? cell(speed, i) : MISSING, right - unit - 5, 214, 41, "italic bold", theme.text, 1, 105);
  }

  // Grupper som naturlig hører sammen, i hvert sitt panel.
  const cyclic = take(FLIGHT + "Cyclic", FLIGHT + "Extended Cyclic"), tail = take(FLIGHT + "Tail", FLIGHT + "Extended Tail");
  const collective = take(FLIGHT + "Collective", FLIGHT + "Rescue"), governor = take(FLIGHT + "Governor", FLIGHT + "Extended Governor");
  const lower = [
    take(VALUES + "Main Rotor", VALUES + "Basic Model", "Firmware VBar"),
    take(VALUES + "Extended Main Rotor", VALUES + "Tail Rotor", VALUES + "Others"),
    take(VALUES + "Governor", FLIGHT + "Autotrim", FLIGHT + "Extended Autotrim")
  ];
  // Ukjente grupper (f.eks. fra nyere firmware) legges i den korteste kolonnen.
  for (const rest of groups) lower.reduce((a, b) => units(b) < units(a) ? b : a).push(rest);

  const u1 = Math.max(units(cyclic), units(tail)), u2 = Math.max(units(collective), units(governor)), u3 = Math.max(...lower.map(units));
  pitch = Math.min(18.5, (BOTTOM - TOP - 2 * SECTION_GAP - 3 * PANEL_PAD) / (u1 + u2 + u3));
  size = pitch * 0.9;

  let top = TOP;
  const first = list => list.length ? short(list[0].name) : "";
  // To paneler side om side.
  const pair = (a, ha, b, height) => {
    heading(ha, "", 57, 444, top - 24);
    heading(first(b), "", 466, 860, top - 24);
    groupPanel(a, 55, 402, top, height, ha);
    groupPanel(b, 464, 402, top, height, first(b));
    top += height * pitch + PANEL_PAD + SECTION_GAP;
  };
  pair(cyclic, first(cyclic), tail, u1);
  pair(collective, collective.map(x => short(x.name)).join(" & "), governor, u2);
  heading("SETUP", "", 57, 860, top - 24);
  lower.forEach((list, i) => groupPanel(list, 55 + i * 273, 266, top, u3, ""));

  // Signatur
  const owner = info(s, "Owner");
  if (owner) {
    g.save();
    g.translate(850, 1291);
    g.rotate(-4 * Math.PI / 180);
    text(owner, 1.5, 1.5, 25, "normal", "rgba(0,0,0,.24)", 1, 300, SCRIPT);
    const w = text(owner, 0, 0, 25, "normal", theme.extra, 1, 300, SCRIPT);
    text("Setup by", -w, -22, 15, "bold", theme.setupBy);
    g.restore();
  }
}

function isTransparent(img) {
  const n = 48, canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const g = canvas.getContext("2d");
  g.drawImage(img, 0, 0, n, n);
  return g.getImageData(0, 0, n, n).data.some((v, i) => i % 4 === 3 && v < 200);
}

// Modellbildet i toppfeltet, med avrundede hjørner i en svak, gjennomsiktig ramme med skygge.
function drawPhoto(g, img, theme, round) {
  const area = { x: 28, y: 12, w: 322, h: 102 };
  // Frittstående motiv med gjennomsiktig bakgrunn tegnes rett på toppfeltet.
  if (isTransparent(img)) {
    const fit = Math.min(area.w / img.width, area.h / img.height), fw = img.width * fit, fh = img.height * fit;
    g.drawImage(img, area.x + (area.w - fw) / 2, area.y + (area.h - fh) / 2, fw, fh);
    return;
  }
  const frame = 2.25, radius = 8;
  const scale = Math.min((area.w - 2 * frame) / img.width, (area.h - 2 * frame) / img.height), w = img.width * scale, h = img.height * scale;
  const x = area.x + (area.w - w) / 2, top = area.y + (area.h - h) / 2, ox = x - frame, oy = top - frame, ow = w + 2 * frame, oh = h + 2 * frame;
  const light = "rgba(255,255,255,.243)", dark = "rgba(0,0,0,.176)";

  g.save();
  const outside = new Path2D();
  outside.rect(-10, -10, W + 20, H + 20);
  outside.addPath(round(ox, oy, ow, oh, radius));
  g.clip(outside, "evenodd");
  g.fillStyle = "rgba(0,0,0,.063)";
  for (let i = 7; i >= 1; i--) g.fill(round(ox - i * 0.5 + 1.5, oy + 2.5, ow + i - 1, oh + i * 0.8, radius + i * 0.5));
  g.restore();

  const edge = (from, to) => gradient(g, ox - 1, oy - 1, ow + 2, oh + 2, 60, [[0, from], [1, to]]);
  g.fillStyle = edge(light, dark); g.fill(round(ox, oy, ow, oh, radius));
  g.fillStyle = "rgba(255,255,255,.078)"; g.fill(round(ox + 0.7, oy + 0.7, ow - 1.4, oh - 1.4, radius - 0.7));
  g.fillStyle = edge(dark, light); g.fill(round(x - 0.6, top - 0.6, w + 1.2, h + 1.2, radius - frame + 0.6));

  const inner = round(x, top, w, h, radius - frame);
  g.save();
  g.clip(inner);
  g.fillStyle = theme.panel; g.fillRect(x, top, w, h);   // bak gjennomsiktige bilder
  g.drawImage(img, x, top, w, h);
  // Svakt gjenskinn øverst gir dybde.
  g.fillStyle = gradient(g, x, top, w, h * 0.45, 90, [[0, "rgba(255,255,255,.18)"], [1, "rgba(255,255,255,0)"]]);
  g.fillRect(x, top, w, h * 0.45);
  g.restore();
  g.strokeStyle = "rgba(0,0,0,.353)"; g.lineWidth = 0.8; g.stroke(inner);
}

export async function tuneSheetJpg(s) {
  const canvas = document.createElement("canvas");
  await drawTuneSheet(s, canvas);
  const blob = await new Promise(done => canvas.toBlob(done, "image/jpeg", 0.95));
  if (!blob) throw new Error("The browser could not create the image.");
  const data = new Uint8Array(await blob.arrayBuffer());
  // Skriv 300 dpi i JFIF-hodet, så arket får A4-størrelse ved utskrift.
  if (String.fromCharCode(...data.subarray(6, 10)) === "JFIF") data.set([1, 300 >> 8, 300 & 255, 300 >> 8, 300 & 255], 13);
  return new Blob([data], { type: "image/jpeg" });
}
