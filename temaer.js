// Fargetemaer for Tune Sheet. Samme liste som i Themes.cs.

export const FILLS = ["Diagonal gradient", "Vertical gradient", "Horizontal gradient", "Solid"];

// header1, header2, linje | bakgrunn x 4 | panel, tekst, navn, streker, uthevet | overskrift, tillegg | merke, aktivt merke | setup by
export const THEMES = [
  ["Classic gray", "262626 5C5C5C D9D9D9 | 969696 DADADA C8C8C8 C0C0C0 | F2F2F2 111111 767676 DEDEDE EE1111 | FFFFFF 464646 | 404040 7F7F7F | EE1111"],
  ["Midnight blue", "0A1A33 1F4F8F BFD3EA | 8FAFD4 DCE8F5 C3D6EB AFC8E3 | F6F9FD 0E1B2E 56697F D9E3EE D3212C | 12315C 35557F | 1B3A66 7FA6D6 | C4101C"],
  ["Forest green", "0F2A1C 2F6B45 C5DCCB | 94BA9F E1EEE3 C9DFCE B5D1BC | F6FAF6 11211A 566B5D D8E5DB C8321A | 17452B 3A6349 | 1E4A31 86B896 | BD1010"],
  ["Ocean teal", "06303A 0F7C86 BCE3E5 | 7CC4C8 DDF2F2 BDE2E3 A3D5D8 | F5FBFB 0B2529 4D6A6E D3E6E7 D6331F | 0A4A55 2C666F | 0C4C57 6CC0C6 | BD1010"],
  ["Sunset", "4A1735 C4512D F7D3BC | F2A97E FCE6D4 F8D3C0 F3C1B8 | FFF9F5 2D1420 7A5A5E F0DFD6 C81E3A | 6B2140 8A4A3C | 6A2438 F0A070 | B00A18"],
  ["Sand and copper", "3A2A1E 8C5A34 E6D3BC | CDB08C F3E9DB E5D5BF D9C4A8 | FCF9F4 2A1E14 756350 E8DDCD B8401A | 5A3A1F 7A5A3C | 553A25 C99B6B | B51212"],
  ["Ice blue", "33475B 6E8CA8 FFFFFF | C3D7E6 F7FBFE E6F0F7 D8E7F1 | FFFFFF 1A2733 607282 DFE8EF D8262B | 2F4A63 55708A | 3F566D A9C6DC | D01018"],
  ["Carbon and red", "0B0B0B 6A1218 A32028 | 141414 3B3B3B 2A2A2A 2B1012 | 262626 F5F5F5 AFAFAF 3D3D3D FF6A5E | FFFFFF C9C9C9 | 2A2A2A C23A40 | FF6A5E"],
  ["Purple night", "150F2B 5A3A9A 9A82D6 | 1C1536 4A3A7C 35295E 2A1F4C | 241B42 F4F1FC B4A8D4 3D3162 FF9466 | FFFFFF CFC4EE | 2F2458 9C82E0 | FF7A78"],
  ["Neon green", "050805 1C4A1E 7CE04A | 0B0F0B 24382A 18261C 101A13 | 151D17 F1F8F1 A2B5A5 2C3A2F 8CF04E | FFFFFF 9FD98A | 14261A 6CC93F | FF6A5E"]
].map(([name, colors]) => {
  const c = colors.match(/[0-9A-F]{6}/g).map(h => "#" + h);
  return {
    name, header1: c[0], header2: c[1], headerLine: c[2], back: c.slice(3, 7), panel: c[7], text: c[8], label: c[9], rule: c[10], accent: c[11],
    heading: c[12], extra: c[13], badge: c[14], badgeActive: c[15], setupBy: c[16]
  };
});

// Navnene i filer lagret før appen ble engelsk, i samme rekkefølge som THEMES og FILLS.
const OLD_NAMES = ["Klassisk grå", "Midnattsblå", "Skogsgrønn", "Hav og turkis", "Solnedgang", "Sand og kobber", "Isblå", "Karbon og rød", "Lilla natt", "Neon grønn"];
const OLD_FILLS = ["Gradert diagonalt", "Gradert loddrett", "Gradert vannrett", "Ensfarget"];
export const currentName = name => THEMES[OLD_NAMES.indexOf(name)]?.name ?? FILLS[OLD_FILLS.indexOf(name)] ?? name;

export const findTheme = name => THEMES.find(t => t.name === name) || THEMES[0];

const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const isLight = hex => { const [r, g, b] = channels(hex); return r * 0.299 + g * 0.587 + b * 0.114 > 140; };
export const withAlpha = (hex, alpha) => `rgba(${channels(hex).join(",")},${alpha / 255})`;

// Fargeovergang på tvers av rektangelet: hjørnene lengst fra hverandre i retningen får første og siste farge.
export function gradient(g, x, y, w, h, angle, stops) {
  const a = angle * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2, cx = x + w / 2, cy = y + h / 2;
  const result = g.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half);
  for (const [at, color] of stops) result.addColorStop(at, color);
  return result;
}

const angleOf = fill => fill === FILLS[1] ? 90 : fill === FILLS[2] ? 0 : 60;

export const headerFill = (g, t, fill, x, y, w, h) =>
  fill === FILLS[3] ? t.header1 : gradient(g, x, y, w, h, angleOf(fill), [[0, t.header1], [1, t.header2]]);

export const backFill = (g, t, fill, x, y, w, h) =>
  fill === FILLS[3] ? t.back[2] : gradient(g, x, y, w, h, angleOf(fill), [0, 0.35, 0.7, 1].map((at, i) => [at, t.back[i]]));

// Liten prøve av temaet til siden.
export function paintSample(canvas, t, fill) {
  const g = canvas.getContext("2d"), w = canvas.width, h = canvas.height, head = Math.floor(h * 2 / 5);
  g.fillStyle = backFill(g, t, fill, 0, 0, w, h); g.fillRect(0, 0, w, h);
  g.fillStyle = headerFill(g, t, fill, 0, 0, w, head); g.fillRect(0, 0, w, head);
  const x = w / 8, pw = w * 3 / 4, top = head + 6, ph = h - top - 6, bar = pw / 5, y = top + ph / 2 - 4;
  g.fillStyle = t.panel; g.fillRect(x, top, pw, ph);
  g.fillStyle = t.label; g.fillRect(x + 12, y, bar, 8);
  g.fillStyle = t.text; g.fillRect(x + 24 + bar * 2, y, bar, 8);
  g.fillStyle = t.accent; g.fillRect(x + pw - 12 - bar, y, bar, 8);
}
