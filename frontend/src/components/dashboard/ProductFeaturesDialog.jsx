import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Trash2, Loader2, ListChecks } from "lucide-react";
import API from "@/api/axiosInstance";
import { toast } from "react-toastify";

// The features a product's plans can switch on (yes/no) or limit (a number, e.g. users).
// Plans on the License Types page pick from this list; product apps read the values.

const slugify = (s) =>
  String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

const SLUG = /^[a-z0-9][a-z0-9-]*$/;

// Common starting points. "user-limit" is the seat count that pricing and renewals use.
const PRESETS = [
  { featureSlug: "user-limit", displayName: "Maximum Users", featureType: "limit", unit: "users", description: "Maximum number of users allowed" },
  { featureSlug: "trial-duration", displayName: "Trial Duration", featureType: "limit", unit: "days", description: "Trial validity period" },
  { featureSlug: "storage-per-user", displayName: "Storage per User", featureType: "limit", unit: "MB", description: "Storage available to each user" },
];

const blank = () => ({ featureSlug: "", displayName: "", featureType: "boolean", unit: "", description: "", isNew: true, slugTouched: false });

export default function ProductFeaturesDialog({ product, open, onOpenChange }) {
  const [features, setFeatures] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  // Saving replaces the whole list, so never save over a list that failed to load
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!open || !product?._id) return;
    let cancelled = false;
    setLoading(true);
    setLoadFailed(false);
    API.get(`/api/feature-registry/${product._id}`)
      .then(({ data }) => {
        if (!cancelled) setFeatures((data?.registry?.features || []).map((f) => ({ ...f, unit: f.unit || "", description: f.description || "" })));
      })
      .catch((err) => {
        if (cancelled) return;
        setFeatures([]);
        if (err.response?.status !== 404) {
          setLoadFailed(true);
          toast.error("Couldn't load this product's features; try again");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, product?._id]);

  const update = (i, patch) =>
    setFeatures((list) =>
      list.map((f, idx) => {
        if (idx !== i) return f;
        const next = { ...f, ...patch };
        // New features get their key from the name until the key is edited by hand
        if (f.isNew && "displayName" in patch && !f.slugTouched) next.featureSlug = slugify(patch.displayName);
        return next;
      })
    );

  const remove = (i) => setFeatures((list) => list.filter((_, idx) => idx !== i));
  const taken = new Set(features.map((f) => f.featureSlug));
  const missingPresets = PRESETS.filter((p) => !taken.has(p.featureSlug));

  const problems = () => {
    const seen = new Set();
    for (const f of features) {
      if (!f.displayName.trim()) return "Every feature needs a name.";
      if (!SLUG.test(f.featureSlug)) return `"${f.displayName}": the key may only use lowercase letters, numbers and dashes.`;
      if (seen.has(f.featureSlug)) return `Two features use the key "${f.featureSlug}".`;
      seen.add(f.featureSlug);
    }
    return null;
  };

  const save = async () => {
    const problem = problems();
    if (problem) return toast.error(problem);
    setSaving(true);
    try {
      const payload = features.map(({ featureSlug, displayName, featureType, unit, description, uiTemplate }) => ({
        featureSlug,
        displayName: displayName.trim(),
        featureType,
        unit: featureType === "limit" ? unit.trim() || null : null,
        description: description.trim() || null,
        uiTemplate: uiTemplate || null,
      }));
      await API.patch(`/api/feature-registry/${product._id}`, { features: payload });
      toast.success("Features saved");
      onOpenChange(false);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save features");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ListChecks className="w-5 h-5 text-blue-600" />
            Features of {product?.name}
          </DialogTitle>
          <DialogDescription>
            Plans for this product switch these on or set a limit for them. A <b>yes/no</b> feature is included or not; a{" "}
            <b>limit</b> is a number such as users or storage. Your product app reads them by their key.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-10 text-gray-500">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
        ) : (
          <div className="space-y-3">
            {features.length === 0 && (
              <p className="text-sm text-gray-500 p-4 rounded-xl bg-gray-50 border">
                No features yet. Add one below, or start with a common one.
              </p>
            )}

            {features.map((f, i) => (
              <div key={i} className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl border bg-gray-50/60">
                <div className="sm:col-span-4">
                  <Label className="text-xs">Name</Label>
                  <Input value={f.displayName} onChange={(e) => update(i, { displayName: e.target.value })} placeholder="e.g. Maximum users" />
                </div>
                <div className="sm:col-span-3">
                  <Label className="text-xs">Key</Label>
                  <Input
                    value={f.featureSlug}
                    disabled={!f.isNew}
                    title={f.isNew ? "" : "Plans and product apps use this key, so it can't change"}
                    onChange={(e) => update(i, { featureSlug: e.target.value.toLowerCase(), slugTouched: true })}
                    placeholder="max-users"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-xs">Type</Label>
                  <select
                    className="w-full h-9 rounded-md border bg-white px-2 text-sm"
                    value={f.featureType}
                    onChange={(e) => update(i, { featureType: e.target.value })}
                  >
                    <option value="boolean">Yes / no</option>
                    <option value="limit">Limit</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <Label className="text-xs">Unit</Label>
                  <Input
                    value={f.unit}
                    disabled={f.featureType !== "limit"}
                    onChange={(e) => update(i, { unit: e.target.value })}
                    placeholder={f.featureType === "limit" ? "users" : "—"}
                  />
                </div>
                <div className="sm:col-span-1 flex sm:items-end">
                  <Button type="button" variant="ghost" size="sm" className="text-red-600 h-9" onClick={() => remove(i)} aria-label={`Remove ${f.displayName || "feature"}`}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
                <div className="sm:col-span-12">
                  <Input value={f.description} onChange={(e) => update(i, { description: e.target.value })} placeholder="Short description (optional)" />
                </div>
              </div>
            ))}

            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="button" variant="outline" size="sm" onClick={() => setFeatures((l) => [...l, blank()])}>
                <Plus className="w-4 h-4 mr-1" /> Add feature
              </Button>
              {missingPresets.map((p) => (
                <Button key={p.featureSlug} type="button" variant="ghost" size="sm" className="text-blue-700" onClick={() => setFeatures((l) => [...l, { ...p }])}>
                  <Plus className="w-4 h-4 mr-1" /> {p.displayName}
                </Button>
              ))}
            </div>
            <p className="text-xs text-gray-500">
              Removing a feature hides it from plan forms; licenses already sold keep the value they were given.
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || loading || loadFailed}>
            {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Save features
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
