/**
 * Per-user dashboard personalization, stored server-side so it follows the user
 * across devices: accent colour, sidebar theme, background, density, widget order
 * and visibility, chart types. Every field is validated; unknown fields are dropped.
 */
import mongoose from "mongoose";
import User from "../models/user.model.js";
import ApiError from "../utils/ApiError.js";
import catchAsync from "../utils/catchAsync.js";
import { recordAudit } from "../services/audit.service.js";
import { toStateCode, stateName, zoneOf } from "../utils/zones.js";

const HEX = /^#[0-9a-fA-F]{6}$/;
const SIDEBAR_THEMES = ["ocean", "indigo", "emerald", "slate", "rose", "saffron", "midnight", "sky", "teal", "violet", "forest", "wine", "graphite", "sunset"];
const BACKGROUND_PRESETS = ["none", "dawn", "mist", "aurora", "grid", "waves", "mountains", "city", "dots", "mesh", "lavender", "mint", "peach", "hills", "skyline", "topography", "bubbles", "sunset"];
const WIDGET_ID = /^[a-z][a-z0-9-]{1,40}$/;
const CHART_TYPES = ["bar", "hbar", "pie", "donut", "line", "area"];
const WIDGET_SIZES = { s: "s", m: "m", l: "l", xl: "xl", small: "s", medium: "m", large: "xl" };
const CARD_STYLES = ["elevated", "flat", "glass", "outlined"];
const RADII = ["sharp", "rounded", "round"];
const FONT_SCALES = ["sm", "md", "lg"];
const DENSITIES = ["compact", "comfortable", "spacious"];
const PALETTES = ["vibrant", "pastel", "ocean", "sunset", "earth", "mono"];
const GREETING_STYLES = ["gradient", "solid", "glass", "minimal", "image"];
const KPI_IDS = ["active", "customers", "expiring", "stock", "revenue", "new", "utilization"];
const MAX_UPLOAD = 1_500_000; // characters of a base64 data URL (~1.1 MB image)

export const DEFAULT_PREFERENCES = {
  accent: "#2563EB",
  sidebarTheme: "ocean",
  background: { type: "preset", preset: "none", imageUrl: null, overlay: 0.85, blur: 0 },
  density: "comfortable",
  showGreeting: true,
  widgets: null, // null = the role's default layout
  charts: {},
  cardStyle: "elevated",
  radius: "rounded",
  fontScale: "md",
  chartPalette: "vibrant",
  chartOptions: { legend: true, labels: false, smooth: true, animate: true, grid: true },
  greeting: { style: "gradient", nickname: "", showClock: true, showInsight: true },
  kpis: null, // null = every KPI the role can see
  range: 6,
};

const oneOf = (value, list, name) => {
  if (!list.includes(value)) throw new ApiError(400, `${name} must be one of ${list.join(", ")}`);
  return value;
};

const clean = (input = {}) => {
  const out = {};
  if (input.accent !== undefined) {
    if (!HEX.test(String(input.accent))) throw new ApiError(400, "accent must be a colour like #2563EB");
    out.accent = String(input.accent).toUpperCase();
  }
  if (input.sidebarTheme !== undefined) out.sidebarTheme = oneOf(input.sidebarTheme, SIDEBAR_THEMES, "sidebarTheme");
  if (input.background !== undefined) {
    const b = input.background || {};
    const type = ["image", "upload"].includes(b.type) ? b.type : "preset";
    const bg = { type, preset: "none", imageUrl: null, overlay: 0.85, blur: 0 };
    if (type === "preset") {
      if (b.preset !== undefined && !BACKGROUND_PRESETS.includes(b.preset)) throw new ApiError(400, "Unknown background preset");
      bg.preset = b.preset || "none";
    } else if (type === "image") {
      let url;
      try {
        url = new URL(String(b.imageUrl || ""));
      } catch {
        throw new ApiError(400, "Background image must be a full https:// URL");
      }
      if (url.protocol !== "https:" || String(b.imageUrl).length > 500) throw new ApiError(400, "Background image must be an https:// URL (up to 500 characters)");
      bg.imageUrl = url.toString();
    } // "upload": the picture itself is stored separately (PUT /api/user/me/background)
    if (b.overlay !== undefined) {
      const o = Number(b.overlay);
      if (!Number.isFinite(o) || o < 0 || o > 1) throw new ApiError(400, "overlay must be between 0 and 1");
      bg.overlay = Math.round(o * 100) / 100;
    }
    if (b.blur !== undefined) {
      const blur = Number(b.blur);
      if (!Number.isFinite(blur) || blur < 0 || blur > 20) throw new ApiError(400, "blur must be between 0 and 20");
      bg.blur = Math.round(blur);
    }
    out.background = bg;
  }
  if (input.density !== undefined) out.density = oneOf(input.density, DENSITIES, "density");
  if (input.showGreeting !== undefined) out.showGreeting = !!input.showGreeting;
  if (input.widgets !== undefined) {
    if (input.widgets === null) out.widgets = null;
    else {
      if (!Array.isArray(input.widgets) || input.widgets.length > 40) throw new ApiError(400, "widgets must be a list (up to 40)");
      const seen = new Set();
      out.widgets = input.widgets.map((w) => {
        if (!w || !WIDGET_ID.test(String(w.id)) || seen.has(w.id)) throw new ApiError(400, "Each widget needs a unique id");
        seen.add(w.id);
        const size = WIDGET_SIZES[w.size];
        return { id: String(w.id), visible: w.visible !== false, ...(size ? { size } : {}) };
      });
    }
  }
  if (input.charts !== undefined) {
    if (!input.charts || typeof input.charts !== "object" || Array.isArray(input.charts)) throw new ApiError(400, "charts must be an object");
    const charts = {};
    for (const [id, type] of Object.entries(input.charts).slice(0, 40)) {
      if (!WIDGET_ID.test(id) || !CHART_TYPES.includes(type)) throw new ApiError(400, `Invalid chart setting for ${id}`);
      charts[id] = type;
    }
    out.charts = charts;
  }
  if (input.cardStyle !== undefined) out.cardStyle = oneOf(input.cardStyle, CARD_STYLES, "cardStyle");
  if (input.radius !== undefined) out.radius = oneOf(input.radius, RADII, "radius");
  if (input.fontScale !== undefined) out.fontScale = oneOf(input.fontScale, FONT_SCALES, "fontScale");
  if (input.chartPalette !== undefined) out.chartPalette = oneOf(input.chartPalette, PALETTES, "chartPalette");
  if (input.chartOptions !== undefined) {
    const o = input.chartOptions || {};
    out.chartOptions = Object.fromEntries(["legend", "labels", "smooth", "animate", "grid"].map((k) => [k, o[k] === undefined ? DEFAULT_PREFERENCES.chartOptions[k] : !!o[k]]));
  }
  if (input.greeting !== undefined) {
    const g = input.greeting || {};
    const nickname = String(g.nickname ?? "").trim();
    if (nickname.length > 40) throw new ApiError(400, "nickname can be up to 40 characters");
    out.greeting = {
      style: g.style === undefined ? "gradient" : oneOf(g.style, GREETING_STYLES, "greeting style"),
      nickname,
      showClock: g.showClock !== false,
      showInsight: g.showInsight !== false,
    };
  }
  if (input.kpis !== undefined) {
    if (input.kpis === null) out.kpis = null;
    else {
      if (!Array.isArray(input.kpis) || input.kpis.some((k) => !KPI_IDS.includes(k))) throw new ApiError(400, `kpis must be a list of ${KPI_IDS.join(", ")}`);
      out.kpis = [...new Set(input.kpis)];
    }
  }
  if (input.range !== undefined) {
    const r = Number(input.range);
    if (![3, 6, 12].includes(r)) throw new ApiError(400, "range must be 3, 6 or 12 months");
    out.range = r;
  }
  return out;
};
// GET /api/user/me/preferences
export const getPreferences = catchAsync(async (req, res) => {
  const user = await User.findById(req.user.userid).select("preferences stateCode").lean();
  res.status(200).json({
    success: true,
    preferences: { ...DEFAULT_PREFERENCES, ...(user?.preferences || {}) },
    location: user?.stateCode ? { stateCode: user.stateCode, state: stateName(user.stateCode), zone: zoneOf(user.stateCode) } : null,
    options: { sidebarThemes: SIDEBAR_THEMES, backgrounds: BACKGROUND_PRESETS, chartTypes: CHART_TYPES, cardStyles: CARD_STYLES, palettes: PALETTES },
  });
});

// PUT /api/user/me/preferences  (partial updates; { reset: true } restores the defaults)
export const updatePreferences = catchAsync(async (req, res) => {
  const user = await User.findById(req.user.userid).select("preferences").lean();
  if (!user) throw new ApiError(404, "User not found");
  const next = req.body?.reset ? { ...DEFAULT_PREFERENCES } : { ...DEFAULT_PREFERENCES, ...(user.preferences || {}), ...clean(req.body || {}) };
  if (req.body?.reset) await User.updateOne({ _id: req.user.userid }, { $unset: { backgroundImage: 1 } });
  await User.updateOne({ _id: req.user.userid }, { $set: { preferences: next } });
  res.status(200).json({ success: true, preferences: next });
});

// PUT /api/user/me/background { dataUrl }  — the user's own background photo (resized in the browser)
export const uploadBackground = catchAsync(async (req, res) => {
  const dataUrl = String(req.body?.dataUrl || "");
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) throw new ApiError(400, "Upload a JPEG, PNG or WebP image");
  if (dataUrl.length > MAX_UPLOAD) throw new ApiError(413, "That image is too large; pick one under 1 MB");
  const user = await User.findById(req.user.userid).select("preferences").lean();
  if (!user) throw new ApiError(404, "User not found");
  const prefs = { ...DEFAULT_PREFERENCES, ...(user.preferences || {}) };
  prefs.background = { ...DEFAULT_PREFERENCES.background, ...(prefs.background || {}), type: "upload", preset: "none", imageUrl: null };
  await User.updateOne({ _id: req.user.userid }, { $set: { backgroundImage: dataUrl, preferences: prefs } });
  res.status(200).json({ success: true, preferences: prefs });
});

// GET /api/user/me/background
export const getBackground = catchAsync(async (req, res) => {
  const user = await User.findById(req.user.userid).select("+backgroundImage").lean();
  res.status(200).json({ success: true, dataUrl: user?.backgroundImage || null });
});

// PATCH /api/user/:userId/location { state }  (organization owner / staff with "users": sets a partner's or customer's state)
export const setUserLocation = catchAsync(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.userId)) throw new ApiError(400, "Invalid user ID");
  const state = req.body?.state;
  const stateCode = state === null || state === "" ? null : toStateCode(state);
  if (state && !stateCode) throw new ApiError(400, "Unknown Indian state");
  // Tenant scope keeps this inside the caller's organization
  const target = await User.findOne({ _id: req.params.userId, role: { $in: ["distributor", "channel_partner", "customer"] } }).select("_id stateCode").lean();
  if (!target) throw new ApiError(404, "User not found");
  await User.updateOne({ _id: target._id }, { $set: { stateCode } });
  await recordAudit({ action: "user.location", entityType: "user", entityId: target._id, before: { stateCode: target.stateCode || null }, after: { stateCode }, req });
  res.status(200).json({ success: true, location: stateCode ? { stateCode, state: stateName(stateCode), zone: zoneOf(stateCode) } : null });
});
