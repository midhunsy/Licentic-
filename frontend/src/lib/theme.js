// Personalization presets: one-click themes, sidebar themes, backgrounds, accents, chart palettes

export const SIDEBAR_THEMES = {
  ocean: { label: "Ocean", gradient: "linear-gradient(180deg, #1B3A5C 0%, #234B73 55%, #16406b 100%)" },
  indigo: { label: "Indigo", gradient: "linear-gradient(180deg, #1e1b4b 0%, #312e81 55%, #3730a3 100%)" },
  emerald: { label: "Emerald", gradient: "linear-gradient(180deg, #022c22 0%, #064e3b 55%, #065f46 100%)" },
  slate: { label: "Slate", gradient: "linear-gradient(180deg, #0f172a 0%, #1e293b 55%, #334155 100%)" },
  rose: { label: "Rose", gradient: "linear-gradient(180deg, #4c0519 0%, #881337 55%, #9f1239 100%)" },
  saffron: { label: "Saffron", gradient: "linear-gradient(180deg, #431407 0%, #9a3412 55%, #c2410c 100%)" },
  midnight: { label: "Midnight", gradient: "linear-gradient(180deg, #020617 0%, #0b1120 55%, #111827 100%)" },
  sky: { label: "Sky", gradient: "linear-gradient(180deg, #0c4a6e 0%, #0369a1 55%, #0284c7 100%)" },
  teal: { label: "Teal", gradient: "linear-gradient(180deg, #042f2e 0%, #115e59 55%, #0f766e 100%)" },
  violet: { label: "Violet", gradient: "linear-gradient(180deg, #2e1065 0%, #5b21b6 55%, #6d28d9 100%)" },
  forest: { label: "Forest", gradient: "linear-gradient(180deg, #052e16 0%, #14532d 55%, #166534 100%)" },
  wine: { label: "Wine", gradient: "linear-gradient(180deg, #3b0764 0%, #701a75 55%, #86198f 100%)" },
  graphite: { label: "Graphite", gradient: "linear-gradient(180deg, #18181b 0%, #27272a 55%, #3f3f46 100%)" },
  sunset: { label: "Sunset", gradient: "linear-gradient(180deg, #7c2d12 0%, #be123c 60%, #db2777 100%)" },
};

// Drawn scenes, as inline SVG (no external images to load or break)
const svg = (body, w = 1600, h = 900) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' preserveAspectRatio='xMidYMax slice'>${body}</svg>`)}")`;
const HILLS = svg("<rect width='1600' height='900' fill='#eef6ff'/><circle cx='1250' cy='230' r='90' fill='#fde68a' opacity='.7'/><path d='M0 560 Q300 420 600 540 T1200 500 T1600 520 V900 H0Z' fill='#c7ddf7'/><path d='M0 650 Q400 520 800 640 T1600 600 V900 H0Z' fill='#a9c9ee'/><path d='M0 760 Q350 660 760 750 T1600 720 V900 H0Z' fill='#8fb6e4'/>");
const SKYLINE = svg("<rect width='1600' height='900' fill='#f3f0ff'/><g fill='#ddd6fe'><rect x='40' y='520' width='90' height='380'/><rect x='150' y='430' width='70' height='470'/><rect x='240' y='580' width='120' height='320'/><rect x='380' y='380' width='80' height='520'/><rect x='480' y='500' width='110' height='400'/><rect x='610' y='450' width='60' height='450'/><rect x='690' y='560' width='140' height='340'/><rect x='850' y='400' width='90' height='500'/><rect x='960' y='520' width='100' height='380'/><rect x='1080' y='360' width='70' height='540'/><rect x='1170' y='470' width='130' height='430'/><rect x='1320' y='540' width='90' height='360'/><rect x='1430' y='420' width='120' height='480'/></g><g fill='#c4b5fd'><rect x='0' y='700' width='1600' height='200'/><rect x='100' y='640' width='80' height='60'/><rect x='520' y='620' width='90' height='80'/><rect x='980' y='650' width='120' height='50'/><rect x='1380' y='630' width='70' height='70'/></g>");
const TOPO = svg("<rect width='1600' height='900' fill='#f8fafc'/><g fill='none' stroke='#dbe4ef' stroke-width='2'><path d='M-50 200 C300 120 500 320 800 240 S1300 120 1700 220'/><path d='M-50 280 C300 200 500 400 800 320 S1300 200 1700 300'/><path d='M-50 360 C300 280 500 480 800 400 S1300 280 1700 380'/><path d='M-50 440 C300 360 500 560 800 480 S1300 360 1700 460'/><path d='M-50 520 C300 440 500 640 800 560 S1300 440 1700 540'/><path d='M-50 600 C300 520 500 720 800 640 S1300 520 1700 620'/><path d='M-50 680 C300 600 500 800 800 720 S1300 600 1700 700'/><path d='M-50 760 C300 680 500 880 800 800 S1300 680 1700 780'/></g>");
const BUBBLES = svg("<rect width='1600' height='900' fill='#f0fdfa'/><g fill='#99f6e4' opacity='.45'><circle cx='180' cy='160' r='120'/><circle cx='1400' cy='120' r='160'/><circle cx='900' cy='780' r='200'/><circle cx='300' cy='720' r='90'/><circle cx='1250' cy='600' r='70'/></g><g fill='#a5f3fc' opacity='.5'><circle cx='620' cy='260' r='60'/><circle cx='1100' cy='330' r='40'/><circle cx='60' cy='460' r='50'/></g>");

export const BACKGROUNDS = {
  none: { label: "Plain", css: "#f8fafc" },
  mist: { label: "Mist", css: "linear-gradient(160deg, #f1f5f9 0%, #e0e7ff 50%, #f8fafc 100%)" },
  dawn: { label: "Dawn", css: "linear-gradient(135deg, #fff7ed 0%, #fde68a 45%, #fbcfe8 100%)" },
  aurora: { label: "Aurora", css: "radial-gradient(at 20% 20%, #a7f3d0 0, transparent 50%), radial-gradient(at 80% 0%, #c4b5fd 0, transparent 50%), radial-gradient(at 60% 90%, #bae6fd 0, transparent 50%), #f8fafc" },
  mesh: { label: "Mesh", css: "radial-gradient(at 0% 0%, #dbeafe 0, transparent 45%), radial-gradient(at 100% 0%, #fce7f3 0, transparent 45%), radial-gradient(at 100% 100%, #dcfce7 0, transparent 45%), radial-gradient(at 0% 100%, #fef9c3 0, transparent 45%), #ffffff" },
  lavender: { label: "Lavender", css: "linear-gradient(160deg, #faf5ff 0%, #ede9fe 50%, #f5f3ff 100%)" },
  mint: { label: "Mint", css: "linear-gradient(160deg, #f0fdf4 0%, #dcfce7 50%, #ecfeff 100%)" },
  peach: { label: "Peach", css: "linear-gradient(160deg, #fff1f2 0%, #ffedd5 55%, #fff7ed 100%)" },
  sunset: { label: "Sunset", css: "linear-gradient(180deg, #fff7ed 0%, #ffe4e6 55%, #ede9fe 100%)" },
  mountains: { label: "Sky", css: "linear-gradient(180deg, #e0f2fe 0%, #f0f9ff 40%, #dbeafe 70%, #bfdbfe 100%)" },
  city: { label: "Dusk", css: "linear-gradient(180deg, #ede9fe 0%, #fae8ff 50%, #ffe4e6 100%)" },
  grid: { label: "Grid", css: "linear-gradient(#e2e8f0 1px, transparent 1px) 0 0 / 28px 28px, linear-gradient(90deg, #e2e8f0 1px, transparent 1px) 0 0 / 28px 28px, #f8fafc" },
  dots: { label: "Dots", css: "radial-gradient(#cbd5e1 1.2px, transparent 1.2px) 0 0 / 22px 22px, #f8fafc" },
  waves: { label: "Waves", css: "radial-gradient(circle at 100% 50%, transparent 20%, #e0f2fe 21%, #e0f2fe 34%, transparent 35%, transparent) 0 0 / 60px 80px, radial-gradient(circle at 0% 50%, transparent 20%, #e0f2fe 21%, #e0f2fe 34%, transparent 35%, transparent) 30px 40px / 60px 80px, #f0f9ff" },
  hills: { label: "Hills", css: `${HILLS} center bottom / cover no-repeat fixed, #eef6ff` },
  skyline: { label: "Skyline", css: `${SKYLINE} center bottom / cover no-repeat fixed, #f3f0ff` },
  topography: { label: "Contours", css: `${TOPO} center / cover no-repeat fixed, #f8fafc` },
  bubbles: { label: "Bubbles", css: `${BUBBLES} center / cover no-repeat fixed, #f0fdfa` },
};

export const ACCENTS = ["#2563EB", "#4F46E5", "#7C3AED", "#9333EA", "#C026D3", "#DB2777", "#E11D48", "#DC2626", "#EA580C", "#D97706", "#CA8A04", "#65A30D", "#16A34A", "#059669", "#0D9488", "#0891B2", "#0284C7", "#475569"];

// Chart colour palettes (8 series each); "mono" is generated from the accent
export const PALETTES = {
  vibrant: { label: "Vibrant", colors: ["#2563EB", "#F59E0B", "#10B981", "#EF4444", "#8B5CF6", "#EC4899", "#14B8A6", "#F97316"] },
  pastel: { label: "Pastel", colors: ["#93C5FD", "#FCD34D", "#6EE7B7", "#FCA5A5", "#C4B5FD", "#F9A8D4", "#5EEAD4", "#FDBA74"] },
  ocean: { label: "Ocean", colors: ["#0C4A6E", "#0369A1", "#0EA5E9", "#38BDF8", "#0D9488", "#2DD4BF", "#1E40AF", "#7DD3FC"] },
  sunset: { label: "Sunset", colors: ["#9A3412", "#EA580C", "#F59E0B", "#FCD34D", "#BE123C", "#F43F5E", "#DB2777", "#FB923C"] },
  earth: { label: "Earth", colors: ["#3F6212", "#65A30D", "#A16207", "#CA8A04", "#78350F", "#B45309", "#166534", "#84CC16"] },
  mono: { label: "Accent shades", colors: null },
};

const mix = (hex, toWhite) => {
  const h = hex.replace("#", "");
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return `#${c.map((v) => Math.round(v + (255 - v) * toWhite).toString(16).padStart(2, "0")).join("")}`;
};
export const paletteColors = (name, accent) =>
  name === "mono" ? [0, 0.18, 0.34, 0.48, 0.6, 0.7, 0.78, 0.85].map((t) => mix(accent || "#2563EB", t)) : (PALETTES[name] || PALETTES.vibrant).colors;

// One-click looks: everything at once
export const THEME_PRESETS = [
  { id: "licentic", label: "Licentic Blue", accent: "#2563EB", sidebarTheme: "ocean", background: "mist", cardStyle: "elevated", chartPalette: "vibrant" },
  { id: "himalaya", label: "Himalaya", accent: "#0284C7", sidebarTheme: "sky", background: "hills", cardStyle: "glass", chartPalette: "ocean" },
  { id: "saffron", label: "Saffron Sunrise", accent: "#EA580C", sidebarTheme: "saffron", background: "dawn", cardStyle: "elevated", chartPalette: "sunset" },
  { id: "forest", label: "Emerald Forest", accent: "#059669", sidebarTheme: "forest", background: "mint", cardStyle: "elevated", chartPalette: "earth" },
  { id: "royal", label: "Royal Violet", accent: "#7C3AED", sidebarTheme: "violet", background: "lavender", cardStyle: "glass", chartPalette: "pastel" },
  { id: "city", label: "City Lights", accent: "#9333EA", sidebarTheme: "indigo", background: "skyline", cardStyle: "glass", chartPalette: "vibrant" },
  { id: "breeze", label: "Ocean Breeze", accent: "#0891B2", sidebarTheme: "teal", background: "bubbles", cardStyle: "glass", chartPalette: "ocean" },
  { id: "rose", label: "Rose Garden", accent: "#E11D48", sidebarTheme: "rose", background: "peach", cardStyle: "elevated", chartPalette: "sunset" },
  { id: "midnight", label: "Midnight Pro", accent: "#0EA5E9", sidebarTheme: "midnight", background: "grid", cardStyle: "outlined", chartPalette: "ocean" },
  { id: "minimal", label: "Minimal Graphite", accent: "#475569", sidebarTheme: "graphite", background: "none", cardStyle: "flat", chartPalette: "mono" },
];

export const DEFAULT_PREFS = {
  accent: "#2563EB",
  sidebarTheme: "ocean",
  background: { type: "preset", preset: "none", imageUrl: null, overlay: 0.85, blur: 0 },
  density: "comfortable",
  showGreeting: true,
  widgets: null,
  charts: {},
  cardStyle: "elevated",
  radius: "rounded",
  fontScale: "md",
  chartPalette: "vibrant",
  chartOptions: { legend: true, labels: false, smooth: true, animate: true, grid: true },
  greeting: { style: "gradient", nickname: "", showClock: true, showInsight: true },
  kpis: null,
  range: 6,
};

export const RADIUS_VALUES = { sharp: "0.25rem", rounded: "0.625rem", round: "1.1rem" };
export const FONT_SIZES = { sm: "14px", md: "16px", lg: "17.5px" };

// Page background for the main area; photos get a white wash (and optional blur) so text stays readable
export const backgroundStyle = (bg, uploaded) => {
  const photo = bg?.type === "upload" ? uploaded : bg?.type === "image" ? bg.imageUrl : null;
  if (photo) {
    const wash = Math.min(Math.max(bg.overlay ?? 0.85, 0), 1);
    const src = bg.type === "upload" ? photo : encodeURI(photo);
    return {
      backgroundImage: `linear-gradient(rgba(248,250,252,${wash}), rgba(248,250,252,${wash})), url("${src}")`,
      backgroundSize: "cover",
      backgroundPosition: "center",
      backgroundAttachment: "fixed",
    };
  }
  return { background: (BACKGROUNDS[bg?.preset] || BACKGROUNDS.none).css };
};

// IST greeting and clock, whatever the viewer's own time zone
export const istNow = () => {
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" }).format(now));
  const greeting = hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const date = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
  const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).format(now);
  return { hour, greeting, date, time };
};

// Readable text colour (#fff or near-black) on a hex background
export const contrastText = (hex) => {
  const h = String(hex || "#2563EB").replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? "#0f172a" : "#ffffff";
};

// Shrinks a picked photo to at most 1920 px wide JPEG, so it uploads fast and fits the 1 MB limit
export const resizeImage = (file, maxWidth = 1920, quality = 0.82) =>
  new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error("Pick a JPEG, PNG or WebP image"));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("That file isn't an image we can read"));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        let q = quality;
        let out = canvas.toDataURL("image/jpeg", q);
        while (out.length > 1_400_000 && q > 0.4) {
          q -= 0.1;
          out = canvas.toDataURL("image/jpeg", q);
        }
        resolve(out);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
