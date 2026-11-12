import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import {
  X, RotateCcw, Sparkles, Palette, Image as ImageIcon, LayoutGrid, BarChart3, Hand, Upload, Check, Eye, EyeOff, ArrowUp, ArrowDown, Loader2, Type, Square,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import API from "@/api/axiosInstance";
import { usePreferences } from "@/context/PreferencesContext";
import { ACCENTS, BACKGROUNDS, SIDEBAR_THEMES, THEME_PRESETS, PALETTES, paletteColors, backgroundStyle, contrastText } from "@/lib/theme";
import { STATE_OPTIONS } from "@/lib/zones";
import { widgetMeta, resolveLayout, SIZES, LAYOUT_PRESETS, presetLayout, kpisFor } from "./catalogue";

const TABS = [
  { id: "themes", label: "Themes", icon: Sparkles },
  { id: "colours", label: "Colours", icon: Palette },
  { id: "background", label: "Background", icon: ImageIcon },
  { id: "cards", label: "Cards & text", icon: Square },
  { id: "charts", label: "Charts", icon: BarChart3 },
  { id: "greeting", label: "Greeting", icon: Hand },
  { id: "widgets", label: "Widgets", icon: LayoutGrid },
];

const Section = ({ title, hint, children }) => (
  <section className="space-y-2">
    <div>
      <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
    {children}
  </section>
);

// A row of mutually exclusive choices
const Segmented = ({ value, onChange, options }) => (
  <div className="inline-flex rounded-lg border bg-gray-50 p-0.5">
    {options.map((o) => (
      <button key={o.id} type="button" onClick={() => onChange(o.id)} className={`px-3 py-1.5 text-xs rounded-md transition ${value === o.id ? "bg-white shadow text-gray-900 font-medium" : "text-gray-500 hover:text-gray-800"}`}>
        {o.label}
      </button>
    ))}
  </div>
);

const Toggle = ({ checked, onChange, label, hint }) => (
  <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer">
    <span>
      <span className="text-sm text-gray-800">{label}</span>
      {hint && <span className="block text-xs text-gray-500">{hint}</span>}
    </span>
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="relative h-5 w-9 rounded-full transition shrink-0" style={{ background: checked ? "var(--accent)" : "#cbd5e1" }}>
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${checked ? "left-[18px]" : "left-0.5"}`} />
    </button>
  </label>
);

const Tile = ({ active, onClick, children, label, className = "" }) => (
  <button type="button" onClick={onClick} className={`group relative rounded-xl overflow-hidden border-2 text-left transition hover:-translate-y-0.5 ${active ? "border-[color:var(--accent)] ring-2 ring-[color:var(--accent)]/20" : "border-gray-200 hover:border-gray-300"} ${className}`}>
    {children}
    {label && <div className="px-2 py-1.5 text-xs bg-white border-t truncate">{label}</div>}
    {active && <span className="absolute top-1.5 right-1.5 h-5 w-5 rounded-full bg-white shadow flex items-center justify-center"><Check className="h-3 w-3" style={{ color: "var(--accent)" }} /></span>}
  </button>
);

export default function CustomizePanel({ open, onClose, role }) {
  const { prefs, update, reset, location, setLocation, uploadedBackground, uploadBackground } = usePreferences();
  const [tab, setTab] = useState("themes");
  const [imageUrl, setImageUrl] = useState(prefs.background?.imageUrl || "");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);
  const layout = resolveLayout(prefs.widgets, role);
  const kpiOptions = kpisFor(role);
  const shownKpis = prefs.kpis || kpiOptions.map((k) => k.id);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const setBg = (bg) => update({ background: { ...prefs.background, ...bg } });
  const applyTheme = (t) => {
    update({ accent: t.accent, sidebarTheme: t.sidebarTheme, cardStyle: t.cardStyle, chartPalette: t.chartPalette, background: { ...prefs.background, type: "preset", preset: t.background } });
    toast.success(`${t.label} applied`, { autoClose: 1500 });
  };
  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      await uploadBackground(file);
      toast.success("Background photo set");
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };
  const setLayout = (next) => update({ widgets: next });
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= layout.length) return;
    const next = [...layout];
    [next[i], next[j]] = [next[j], next[i]];
    setLayout(next);
  };
  const isPhoto = prefs.background?.type === "image" || prefs.background?.type === "upload";

  return (
    <>
      {/* Light scrim on small screens only, so on desktop the dashboard stays visible and live */}
      <div className={`fixed inset-0 z-40 bg-slate-900/20 lg:hidden transition ${open ? "opacity-100" : "opacity-0 pointer-events-none"}`} onClick={onClose} />
      <aside
        aria-label="Customize your dashboard"
        className={`fixed top-0 right-0 z-50 h-full w-full sm:w-[440px] bg-white shadow-2xl border-l flex flex-col transition-transform duration-300 ${open ? "translate-x-0" : "translate-x-full"}`}
      >
        <header className="px-5 pt-5 pb-3 border-b">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Customize</h2>
              <p className="text-xs text-gray-500">Changes show instantly and are saved to your account.</p>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100" aria-label="Close"><X className="h-5 w-5" /></button>
          </div>
          <nav className="mt-3 flex flex-wrap gap-1.5">
            {TABS.filter((t) => role !== "customer" || !["widgets", "charts"].includes(t.id)).map((t) => (
              <button key={t.id} onClick={() => setTab(t.id)} className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs border transition ${tab === t.id ? "text-white border-transparent" : "bg-white text-gray-600 hover:bg-gray-50"}`} style={tab === t.id ? { background: "var(--accent)", color: contrastText(prefs.accent) } : undefined}>
                <t.icon className="h-3.5 w-3.5" />{t.label}
              </button>
            ))}
          </nav>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {tab === "themes" && (
            <Section title="One-click themes" hint="Sets colours, sidebar, background, cards and chart colours together. Fine-tune anything afterwards.">
              <div className="grid grid-cols-2 gap-3">
                {THEME_PRESETS.map((t) => {
                  const active = prefs.accent === t.accent && prefs.sidebarTheme === t.sidebarTheme && prefs.background?.preset === t.background && prefs.background?.type === "preset";
                  return (
                    <Tile key={t.id} active={active} onClick={() => applyTheme(t)} label={t.label}>
                      <div className="h-20 flex" style={backgroundStyle({ type: "preset", preset: t.background })}>
                        <div className="w-6 h-full" style={{ background: SIDEBAR_THEMES[t.sidebarTheme].gradient }} />
                        <div className="flex-1 p-2 space-y-1.5">
                          <div className="h-4 rounded" style={{ background: t.accent }} />
                          <div className="flex gap-1">
                            {paletteColors(t.chartPalette, t.accent).slice(0, 4).map((c) => <div key={c} className="h-6 flex-1 rounded bg-white/80 flex items-end p-0.5"><div className="w-full rounded-sm" style={{ background: c, height: "70%" }} /></div>)}
                          </div>
                        </div>
                      </div>
                    </Tile>
                  );
                })}
              </div>
            </Section>
          )}

          {tab === "colours" && (
            <>
              <Section title="Accent colour" hint="Buttons, highlights, the greeting banner and single-colour charts.">
                <div className="grid grid-cols-9 gap-2">
                  {ACCENTS.map((c) => (
                    <button key={c} onClick={() => update({ accent: c })} aria-label={`Accent ${c}`} className="h-8 w-8 rounded-full shadow-sm flex items-center justify-center transition hover:scale-110" style={{ background: c, outline: prefs.accent === c ? `2px solid ${c}` : "none", outlineOffset: 2 }}>
                      {prefs.accent === c && <Check className="h-4 w-4" style={{ color: contrastText(c) }} />}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <input type="color" value={prefs.accent} onChange={(e) => update({ accent: e.target.value.toUpperCase() })} className="h-9 w-12 rounded border cursor-pointer" aria-label="Pick any colour" />
                  <Input className="w-32 font-mono uppercase" value={prefs.accent} onChange={(e) => /^#[0-9a-fA-F]{6}$/.test(e.target.value) && update({ accent: e.target.value.toUpperCase() })} maxLength={7} aria-label="Hex colour" />
                  <span className="text-xs text-gray-500">or any brand colour</span>
                </div>
              </Section>
              <Section title="Sidebar">
                <div className="grid grid-cols-4 gap-2">
                  {Object.entries(SIDEBAR_THEMES).map(([id, t]) => (
                    <Tile key={id} active={prefs.sidebarTheme === id} onClick={() => update({ sidebarTheme: id })} label={t.label}>
                      <div className="h-14 p-1.5 space-y-1" style={{ background: t.gradient }}>
                        <div className="h-1.5 w-8 rounded bg-white/70" />
                        <div className="h-1.5 w-10 rounded bg-white/30" />
                        <div className="h-1.5 w-6 rounded bg-white/30" />
                      </div>
                    </Tile>
                  ))}
                </div>
              </Section>
            </>
          )}

          {tab === "background" && (
            <>
              <Section title="Your own photo" hint="A picture of your office, team or product. It is resized in your browser before upload.">
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={onFile} />
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>{uploading ? <Loader2 className="animate-spin" /> : <Upload />} Upload a photo</Button>
                  {prefs.background?.type === "upload" && uploadedBackground && <div className="h-9 w-16 rounded border bg-cover bg-center" style={{ backgroundImage: `url("${uploadedBackground}")` }} />}
                </div>
                <div className="flex gap-2">
                  <Input placeholder="…or paste an image link (https://)" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} />
                  <Button variant="outline" onClick={() => (/^https:\/\//i.test(imageUrl.trim()) ? setBg({ type: "image", imageUrl: imageUrl.trim() }) : toast.error("Use an https:// image link"))}>Use</Button>
                </div>
                {isPhoto && (
                  <div className="space-y-3 rounded-xl border p-3 bg-gray-50">
                    <label className="block text-xs text-gray-600">
                      Photo visibility · {Math.round((1 - (prefs.background.overlay ?? 0.85)) * 100)}%
                      <input type="range" min="0.2" max="0.95" step="0.05" value={prefs.background.overlay ?? 0.85} onChange={(e) => setBg({ overlay: Number(e.target.value) })} className="w-full accent-[color:var(--accent)]" style={{ direction: "rtl" }} />
                    </label>
                    <label className="block text-xs text-gray-600">
                      Soft focus · {prefs.background.blur || 0}px
                      <input type="range" min="0" max="16" step="1" value={prefs.background.blur || 0} onChange={(e) => setBg({ blur: Number(e.target.value) })} className="w-full accent-[color:var(--accent)]" />
                    </label>
                    <Button size="sm" variant="ghost" onClick={() => setBg({ type: "preset", preset: "none" })}>Remove photo</Button>
                  </div>
                )}
              </Section>
              <Section title="Backgrounds" hint="Gradients, patterns and drawn scenes.">
                <div className="grid grid-cols-3 gap-2">
                  {Object.entries(BACKGROUNDS).map(([id, b]) => (
                    <Tile key={id} active={prefs.background?.type === "preset" && prefs.background?.preset === id} onClick={() => setBg({ type: "preset", preset: id })} label={b.label}>
                      <div className="h-14" style={backgroundStyle({ type: "preset", preset: id })} />
                    </Tile>
                  ))}
                </div>
              </Section>
            </>
          )}

          {tab === "cards" && (
            <>
              <Section title="Card style" hint="Applies to every card in the dashboard.">
                <div className="grid grid-cols-2 gap-3">
                  {[
                    ["elevated", "Elevated", "bg-white shadow-md border"],
                    ["flat", "Flat", "bg-white"],
                    ["glass", "Glass", "bg-white/60 backdrop-blur border border-white shadow"],
                    ["outlined", "Outlined", "bg-white border-2 border-slate-300"],
                  ].map(([id, label, cls]) => (
                    <Tile key={id} active={prefs.cardStyle === id} onClick={() => update({ cardStyle: id })} label={label}>
                      <div className="h-16 p-3" style={backgroundStyle({ type: "preset", preset: "aurora" })}>
                        <div className={`h-full rounded-lg ${cls}`} />
                      </div>
                    </Tile>
                  ))}
                </div>
              </Section>
              <Section title="Corners">
                <Segmented value={prefs.radius} onChange={(v) => update({ radius: v })} options={[{ id: "sharp", label: "Sharp" }, { id: "rounded", label: "Rounded" }, { id: "round", label: "Extra round" }]} />
              </Section>
              <Section title="Text size" hint="For the whole dashboard.">
                <div className="flex items-center gap-3">
                  <Type className="h-4 w-4 text-gray-400" />
                  <Segmented value={prefs.fontScale} onChange={(v) => update({ fontScale: v })} options={[{ id: "sm", label: "Small" }, { id: "md", label: "Default" }, { id: "lg", label: "Large" }]} />
                </div>
              </Section>
              <Section title="Spacing">
                <Segmented value={prefs.density} onChange={(v) => update({ density: v })} options={[{ id: "compact", label: "Compact" }, { id: "comfortable", label: "Comfortable" }, { id: "spacious", label: "Spacious" }]} />
              </Section>
            </>
          )}

          {tab === "charts" && (
            <>
              <Section title="Chart colours">
                <div className="space-y-2">
                  {Object.entries(PALETTES).map(([id, p]) => (
                    <button key={id} onClick={() => update({ chartPalette: id })} className={`w-full flex items-center gap-3 rounded-xl border-2 px-3 py-2 transition ${prefs.chartPalette === id ? "border-[color:var(--accent)]" : "border-gray-200 hover:border-gray-300"}`}>
                      <span className="text-sm w-28 text-left">{p.label}</span>
                      <span className="flex flex-1 gap-1">{paletteColors(id, prefs.accent).map((c) => <span key={c} className="h-5 flex-1 rounded" style={{ background: c }} />)}</span>
                    </button>
                  ))}
                </div>
              </Section>
              <Section title="Chart options">
                <div className="divide-y">
                  {[
                    ["legend", "Legends", "Names under pie and donut charts"],
                    ["labels", "Value labels", "Numbers on bars, slices and points"],
                    ["smooth", "Smooth lines", "Curved instead of straight trend lines"],
                    ["grid", "Grid lines", "Light guide lines behind charts"],
                    ["animate", "Animations", "Charts grow in when they load"],
                  ].map(([key, label, hint]) => (
                    <Toggle key={key} label={label} hint={hint} checked={!!prefs.chartOptions?.[key]} onChange={(v) => update({ chartOptions: { ...prefs.chartOptions, [key]: v } })} />
                  ))}
                </div>
              </Section>
              <Section title="Default time range" hint="For the monthly charts. You can also switch it on the dashboard.">
                <Segmented value={String(prefs.range)} onChange={(v) => update({ range: Number(v) })} options={[{ id: "3", label: "3 months" }, { id: "6", label: "6 months" }, { id: "12", label: "12 months" }]} />
              </Section>
            </>
          )}

          {tab === "greeting" && (
            <>
              <Toggle label="Show the greeting banner" hint="Good morning / afternoon / evening, by Indian time" checked={prefs.showGreeting !== false} onChange={(v) => update({ showGreeting: v })} />
              <Section title="What should we call you?">
                <Input placeholder="Your first name, by default" maxLength={40} value={prefs.greeting?.nickname || ""} onChange={(e) => update({ greeting: { ...prefs.greeting, nickname: e.target.value } })} />
              </Section>
              <Section title="Banner style">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ["gradient", "Gradient", { background: `linear-gradient(120deg, ${prefs.accent}, #0f172a)` }],
                    ["solid", "Solid", { background: prefs.accent }],
                    ["glass", "Glass", { background: "rgb(255 255 255 / .6)", border: "1px solid #e2e8f0" }],
                    ["minimal", "Minimal", { background: "transparent" }],
                    ["image", "Background scene", { ...backgroundStyle(prefs.background, uploadedBackground) }],
                  ].map(([id, label, style]) => (
                    <Tile key={id} active={prefs.greeting?.style === id} onClick={() => update({ greeting: { ...prefs.greeting, style: id } })} label={label}>
                      <div className="h-12 p-2 bg-gray-50"><div className="h-full rounded-md" style={style} /></div>
                    </Tile>
                  ))}
                </div>
              </Section>
              <div className="divide-y">
                <Toggle label="Show the IST date and clock" checked={prefs.greeting?.showClock !== false} onChange={(v) => update({ greeting: { ...prefs.greeting, showClock: v } })} />
                <Toggle label="Show today's insight" hint="For example, licenses expiring this week" checked={prefs.greeting?.showInsight !== false} onChange={(v) => update({ greeting: { ...prefs.greeting, showInsight: v } })} />
              </div>
            </>
          )}

          {tab === "widgets" && (
            <>
              <Section title="Ready-made layouts" hint="Start from one, then drag and resize on the dashboard.">
                <div className="grid grid-cols-1 gap-2">
                  {LAYOUT_PRESETS.map((p) => (
                    <button key={p.id} onClick={() => { setLayout(presetLayout(p, role)); toast.success(`${p.label} layout applied`, { autoClose: 1500 }); }} className="text-left rounded-xl border px-3 py-2 hover:bg-gray-50 transition">
                      <div className="text-sm font-medium text-gray-900">{p.label}</div>
                      <div className="text-xs text-gray-500">{p.description}</div>
                    </button>
                  ))}
                </div>
              </Section>
              <Section title="Key numbers" hint="Pick the tiles at the top.">
                <div className="flex flex-wrap gap-2">
                  {kpiOptions.map((k) => {
                    const on = shownKpis.includes(k.id);
                    return (
                      <button key={k.id} onClick={() => update({ kpis: on ? shownKpis.filter((x) => x !== k.id) : [...shownKpis, k.id] })} className={`rounded-full border px-3 py-1 text-xs transition ${on ? "text-white border-transparent" : "bg-white text-gray-600"}`} style={on ? { background: "var(--accent)", color: contrastText(prefs.accent) } : undefined}>
                        {on && <Check className="inline h-3 w-3 mr-1" />}{k.label}
                      </button>
                    );
                  })}
                </div>
              </Section>
              <Section title="Widgets" hint="Show, hide, size and order. You can also drag cards on the dashboard in Edit layout mode.">
                <div className="space-y-1.5">
                  {layout.map((w, i) => {
                    const meta = widgetMeta(w.id);
                    return (
                      <div key={w.id} className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${w.visible ? "bg-white" : "bg-gray-50 opacity-70"}`}>
                        <button className="p-1" style={{ color: w.visible ? "var(--accent)" : "#94a3b8" }} aria-label={w.visible ? "Hide" : "Show"} onClick={() => setLayout(layout.map((x) => (x.id === w.id ? { ...x, visible: !x.visible } : x)))}>
                          {w.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                        </button>
                        <span className="flex-1 text-sm truncate">{meta.title}</span>
                        {!meta.fixed && (
                          <div className="flex rounded-md border overflow-hidden">
                            {SIZES.map((s) => (
                              <button key={s.id} title={s.title} onClick={() => setLayout(layout.map((x) => (x.id === w.id ? { ...x, size: s.id } : x)))} className={`px-1.5 py-0.5 text-[0.6875rem] ${w.size === s.id ? "text-white" : "text-gray-500 hover:bg-gray-50"}`} style={w.size === s.id ? { background: "var(--accent)" } : undefined}>{s.label}</button>
                            ))}
                          </div>
                        )}
                        <button className="p-1 text-gray-400 hover:text-gray-800" aria-label="Move up" onClick={() => move(i, -1)}><ArrowUp className="h-3.5 w-3.5" /></button>
                        <button className="p-1 text-gray-400 hover:text-gray-800" aria-label="Move down" onClick={() => move(i, 1)}><ArrowDown className="h-3.5 w-3.5" /></button>
                      </div>
                    );
                  })}
                </div>
              </Section>
              {!["customer", "staff"].includes(role) && (
                <Section title="Your state" hint={`Places you in a sales zone for zone-wise reports.${location?.zone ? ` Now: ${location.state}, ${location.zone} zone.` : ""}`}>
                  <select className="border rounded-md h-9 px-2 bg-white text-sm w-full" value={location?.stateCode || ""} onChange={async (e) => {
                    try {
                      await API.patch("/api/user/update/me", { stateCode: e.target.value });
                      const s = STATE_OPTIONS.find((x) => x.code === e.target.value);
                      setLocation(s ? { stateCode: s.code, state: s.name, zone: s.zone } : null);
                      toast.success(s ? `Location set to ${s.name} (${s.zone} zone)` : "Location cleared");
                    } catch (err) {
                      toast.error(err.response?.data?.message || "Could not save your state");
                    }
                  }}>
                    <option value="">Not set</option>
                    {STATE_OPTIONS.map((s) => <option key={s.code} value={s.code}>{s.name} · {s.zone}</option>)}
                  </select>
                </Section>
              )}
            </>
          )}
        </div>

        <footer className="px-5 py-3 border-t flex items-center justify-between bg-gray-50">
          <Button variant="ghost" onClick={reset}><RotateCcw /> Reset everything</Button>
          <Button onClick={onClose} style={{ background: "var(--accent)", color: contrastText(prefs.accent) }}>Done</Button>
        </footer>
      </aside>
    </>
  );
}
