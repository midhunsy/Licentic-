import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Plus, Trash2, RefreshCw, Globe, AlertTriangle, Copy } from "lucide-react";
import API from "@/api/axiosInstance";
import { toast } from "react-toastify";
import { effectiveRole } from "@/lib/access";

const T = {
  navy:      "#1B3A5C",
  navyLight: "#234B73",
  blue:      "#0EA5E9",
  cyan:      "#22D3EE",
  skyBg:     "#E8F4FA",
  white:     "#FFFFFF",
  offWhite:  "#F0F7FB",
  textDark:  "#0F2A44",
  textMid:   "#4B6A8A",
  textLight: "#8BAAC4",
  border:    "#D0E3F0",
  green:     "#10b981",
  greenSoft: "#D1FAE5",
  red:       "#EF4444",
  redSoft:   "#FEE2E2",
  amber:     "#F59E0B",
  amberSoft: "#FEF3C7",
  shadow:    "0 8px 32px -8px rgba(27,58,92,0.18), 0 2px 0 0 rgba(255,255,255,0.25) inset, 0 -1px 0 0 rgba(0,0,0,0.04) inset",
  shadowLg:  "0 14px 40px -8px rgba(27,58,92,0.22), 0 2px 0 0 rgba(255,255,255,0.30) inset, 0 -1px 0 0 rgba(0,0,0,0.04) inset",
};

const Pill = ({ children, bg, color, border: borderColor }) => (
  <span
    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
    style={{ background: bg, color, border: `1px solid ${borderColor || bg}` }}
  >
    {children}
  </span>
);

const sourceStyle = {
  manual:  { bg: "#E0F2FE", color: T.blue },
  env:     { bg: T.amberSoft, color: T.amber },
  default: { bg: "#E7F5FF", color: "#0284C7" },
};

export default function SettingsPage() {
  const [origins, setOrigins] = useState([]);
  const [allowed, setAllowed] = useState([]);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({ origin: "", label: "" });
  const [saving, setSaving] = useState(false);

  const [toDelete, setToDelete] = useState(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const role = effectiveRole(JSON.parse(localStorage.getItem("user") || "{}"));
  const canManage = role === "company";

  const fetchOrigins = async () => {
    try {
      setLoading(true);
      const res = await API.get("/api/cors-config");
      setOrigins(res.data.origins || []);
      setAllowed(res.data.allowed || []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load CORS origins");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrigins();
  }, []);

  const handleAdd = async () => {
    if (!form.origin.trim()) {
      toast.error("Origin URL is required");
      return;
    }
    try {
      setSaving(true);
      await API.post("/api/cors-config", {
        origin: form.origin.trim(),
        label: form.label.trim() || null,
      });
      toast.success("CORS origin added");
      setForm({ origin: "", label: "" });
      fetchOrigins();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add CORS origin");
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = async (origin, next) => {
    try {
      await API.patch(`/api/cors-config/${origin._id}`, { enabled: next });
      fetchOrigins();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update origin");
    }
  };

  const openDelete = (origin) => {
    setToDelete(origin);
    setIsDeleteOpen(true);
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    try {
      await API.delete(`/api/cors-config/${toDelete._id}`);
      toast.success("CORS origin removed");
      setIsDeleteOpen(false);
      setToDelete(null);
      fetchOrigins();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to remove origin");
    }
  };

  const copyAllowed = async () => {
    try {
      await navigator.clipboard.writeText(allowed.join("\n"));
      toast.success("Copied allowed origins");
    } catch {
      toast.error("Clipboard not available");
    }
  };

  return (
    <div className="space-y-6 p-8" style={{ background: T.offWhite, minHeight: "100vh" }}>
      <div
        className="rounded-2xl p-6"
        style={{ background: `linear-gradient(135deg, ${T.navy} 0%, ${T.navyLight} 100%)`, boxShadow: T.shadowLg }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: T.white }}>System Settings</h1>
            <p className="mt-1 text-sm" style={{ color: T.textLight }}>
              Manage CORS origins allowed to call the LMS API
            </p>
          </div>
          <button
            onClick={fetchOrigins}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-300 hover:scale-105"
            style={{ background: "rgba(255,255,255,0.12)", color: T.white, border: "1px solid rgba(255,255,255,0.2)" }}
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      </div>

      {canManage && (
        <div
          className="rounded-2xl p-6"
          style={{ background: T.white, border: `1px solid ${T.border}`, boxShadow: T.shadow }}
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: T.skyBg }}>
              <Globe className="w-5 h-5" style={{ color: T.blue }} />
            </div>
            <div>
              <h2 className="text-lg font-bold" style={{ color: T.textDark }}>Add Allowed Origin</h2>
              <p className="text-sm" style={{ color: T.textMid }}>Must be a full http(s) URL</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3 items-end">
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold" style={{ color: T.textMid }}>Origin URL</Label>
              <Input
                placeholder="https://my-app.example.com"
                value={form.origin}
                onChange={(e) => setForm({ ...form, origin: e.target.value })}
                className="h-11 rounded-xl"
                style={{ border: `2px solid ${T.border}`, background: T.offWhite }}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold" style={{ color: T.textMid }}>Label (optional)</Label>
              <Input
                placeholder="e.g. Customer dashboard"
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                className="h-11 rounded-xl"
                style={{ border: `2px solid ${T.border}`, background: T.offWhite }}
              />
            </div>
            <Button
              onClick={handleAdd}
              disabled={saving}
              className="h-11 px-6 rounded-xl font-semibold transition-all hover:scale-105"
              style={{ background: T.blue, color: T.white, boxShadow: "0 4px 14px -4px rgba(14,165,233,0.5)" }}
            >
              <Plus className="w-4 h-4 mr-2" />
              {saving ? "Adding..." : "Add Origin"}
            </Button>
          </div>
        </div>
      )}

      <div
        className="rounded-2xl p-6"
        style={{ background: T.white, border: `1px solid ${T.border}`, boxShadow: T.shadow }}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold" style={{ color: T.textDark }}>Allowed Origins ({origins.length})</h2>
            <p className="text-sm" style={{ color: T.textMid }}>Live list enforced by the CORS middleware</p>
          </div>
          <button
            onClick={copyAllowed}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-all"
            style={{ background: T.skyBg, color: T.blue, border: `1px solid ${T.border}` }}
          >
            <Copy className="w-4 h-4" />
            Copy active list
          </button>
        </div>

        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 rounded-xl animate-pulse" style={{ background: T.skyBg }} />
            ))}
          </div>
        ) : origins.length === 0 ? (
          <div className="p-8 text-center" style={{ color: T.textLight }}>
            No origins configured yet.
          </div>
        ) : (
          <div className="space-y-2">
            {origins.map((origin) => {
              const st = sourceStyle[origin.source] || sourceStyle.default;
              return (
                <div
                  key={origin._id}
                  className="flex items-center justify-between gap-4 p-4 rounded-xl"
                  style={{ background: T.offWhite, border: `1px solid ${T.border}` }}
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <Globe className="w-4 h-4 flex-shrink-0" style={{ color: origin.enabled ? T.blue : T.textLight }} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate" style={{ color: origin.enabled ? T.textDark : T.textLight }}>
                        {origin.origin}
                      </p>
                      {origin.label && (
                        <p className="text-xs truncate" style={{ color: T.textMid }}>{origin.label}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Pill bg={st.bg} color={st.color}>{origin.source}</Pill>
                    {origin.enabled ? (
                      <Pill bg={T.greenSoft} color={T.green}>Enabled</Pill>
                    ) : (
                      <Pill bg={T.redSoft} color={T.red}>Disabled</Pill>
                    )}
                    {canManage && origin.source !== "default" && (
                      <>
                        <button
                          onClick={() => toggleEnabled(origin, !origin.enabled)}
                          className="text-xs font-medium px-3 py-1.5 rounded-lg transition-all"
                          style={{
                            background: origin.enabled ? "transparent" : T.skyBg,
                            color: T.blue,
                            border: `1px solid ${T.border}`,
                          }}
                        >
                          {origin.enabled ? "Disable" : "Enable"}
                        </button>
                        <button
                          onClick={() => openDelete(origin)}
                          className="p-2 rounded-lg transition-colors hover:bg-red-50"
                          style={{ color: T.red }}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* DELETE CONFIRMATION */}
      <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <DialogContent
          className="max-w-md rounded-2xl p-0 overflow-hidden"
          style={{ border: `1px solid ${T.border}`, boxShadow: T.shadowLg }}
        >
          <div className="px-6 py-5" style={{ background: `linear-gradient(135deg, #991B1B 0%, #DC2626 100%)` }}>
            <DialogHeader>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: "rgba(255,255,255,0.15)" }}>
                  <AlertTriangle className="h-6 w-6" style={{ color: T.white }} />
                </div>
                <div>
                  <DialogTitle className="text-xl font-bold" style={{ color: T.white }}>
                    Remove CORS Origin
                  </DialogTitle>
                  <DialogDescription style={{ color: "rgba(255,255,255,0.7)" }}>
                    This domain will no longer be allowed to call the API
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>
          </div>

          <div className="p-6">
            <p style={{ color: T.textMid }}>
              Are you sure you want to remove{" "}
              <strong style={{ color: T.textDark }}>{toDelete?.origin}</strong>?
              Requests from this origin will be blocked.
            </p>
          </div>

          <DialogFooter className="px-6 pb-6 gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setIsDeleteOpen(false)}
              className="px-6 rounded-xl"
              style={{ borderColor: T.border, color: T.textMid }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleDelete}
              className="px-6 rounded-xl font-semibold"
              style={{ background: "#DC2626", color: T.white }}
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Remove Origin
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}