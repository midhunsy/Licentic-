import { useState } from "react";
import { Loader2, UserPlus, X, Copy, Check } from "lucide-react";
import { toast } from "react-toastify";
import API from "@/api/axiosInstance";
import { STATE_OPTIONS } from "@/lib/zones";

// Who each role may add (the API enforces the same rule)
const ROLE_OPTIONS = {
  company: [
    ["customer", "Customer"],
    ["distributor", "Distributor"],
    ["channel_partner", "Channel partner"],
  ],
  distributor: [
    ["customer", "Customer"],
    ["channel_partner", "Channel partner"],
  ],
  channel_partner: [["customer", "Customer"]],
};

const field = "w-full rounded-xl border px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-sky-300";

/**
 * Adds a distributor, channel partner or customer. No password to type: the server
 * creates a temporary one, emails it, and asks for a new one at first sign-in.
 * Props: open, onClose(), onCreated(user), callerRole, distributors [{_id, name, email}]
 */
export default function AddUserDialog({ open, onClose, onCreated, callerRole = "company", distributors = [] }) {
  const roles = ROLE_OPTIONS[callerRole] || ROLE_OPTIONS.company;
  const blank = { name: "", email: "", role: roles[0][0], orgName: "", stateCode: "", parentDistributor: "" };
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState(null); // { user, temporaryPassword }
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const needsParent = form.role === "channel_partner" && callerRole === "company";

  const close = () => {
    setForm(blank);
    setCreated(null);
    setCopied(false);
    onClose();
  };

  const submit = async (e) => {
    e.preventDefault();
    if (form.name.trim().length < 3) return toast.error("Name needs at least 3 characters");
    if (needsParent && !form.parentDistributor) return toast.error("Pick the distributor this channel partner works under");
    setSaving(true);
    try {
      const body = {
        name: form.name.trim(),
        email: form.email.trim(),
        role: form.role,
        ...(form.orgName.trim().length >= 3 ? { orgName: form.orgName.trim() } : {}),
        ...(form.stateCode ? { stateCode: form.stateCode } : {}),
        ...(needsParent ? { parentDistributor: form.parentDistributor } : {}),
      };
      const { data } = await API.post("/api/auth/register", body);
      setCreated({ user: data.user, temporaryPassword: data.temporaryPassword });
      onCreated?.(data.user);
      toast.success(`${data.user?.name || "User"} added`);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not add the user");
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(created.temporaryPassword);
      setCopied(true);
    } catch {
      toast.error("Copy failed; select the password and copy it");
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50" role="dialog" aria-modal="true" aria-labelledby="add-user-title">
      <div className="max-w-lg w-full bg-white rounded-2xl shadow-2xl border border-sky-100 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b border-sky-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-gradient-to-br from-sky-500 to-sky-700">
              <UserPlus className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 id="add-user-title" className="text-lg font-bold text-slate-900">{created ? "User added" : "Add a user"}</h3>
              <p className="text-xs text-slate-500">{created ? "Share these sign-in details if the email doesn't arrive" : "They get a temporary password by email"}</p>
            </div>
          </div>
          <button onClick={close} className="p-2 rounded-lg hover:bg-slate-100" aria-label="Close">
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        {created ? (
          <div className="p-5 space-y-4">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900">
              <b>{created.user?.name}</b> ({created.user?.email}) can now sign in. They'll be asked to choose their own password the first time.
            </div>
            {created.temporaryPassword && (
              <div>
                <div className="text-xs font-semibold text-slate-600 mb-1">Temporary password (shown only now)</div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 rounded-lg bg-slate-100 px-3 py-2 text-sm break-all">{created.temporaryPassword}</code>
                  <button onClick={copy} className="inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-sm hover:bg-slate-50">
                    {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />} {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            )}
            <div className="flex gap-3 pt-1">
              <button onClick={() => { setCreated(null); setForm(blank); setCopied(false); }} className="flex-1 rounded-xl border px-4 py-2.5 text-sm font-semibold hover:bg-slate-50">
                Add another
              </button>
              <button onClick={close} className="flex-1 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700">
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="p-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="add-role">Type of user</label>
              <div id="add-role" className="grid grid-cols-3 gap-2" role="radiogroup">
                {roles.map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={form.role === value}
                    onClick={() => setForm((f) => ({ ...f, role: value }))}
                    className={`rounded-xl border px-2 py-2 text-sm font-semibold transition ${form.role === value ? "border-sky-500 bg-sky-50 text-sky-800" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="add-name">Full name *</label>
                <input id="add-name" className={field} value={form.name} onChange={set("name")} maxLength={30} required placeholder="e.g. Ravi Kumar" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="add-email">Email *</label>
                <input id="add-email" type="email" className={field} value={form.email} onChange={set("email")} required placeholder="ravi@company.com" />
              </div>
            </div>
            {needsParent && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="add-parent">Works under distributor *</label>
                <select id="add-parent" className={field} value={form.parentDistributor} onChange={set("parentDistributor")} required>
                  <option value="">Choose a distributor</option>
                  {distributors.map((d) => (
                    <option key={d._id} value={d._id}>{d.name} ({d.email})</option>
                  ))}
                </select>
                {!distributors.length && <p className="text-xs text-amber-700 mt-1">Add a distributor first; channel partners work under one.</p>}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="add-org">Company name</label>
                <input id="add-org" className={field} value={form.orgName} onChange={set("orgName")} maxLength={100} placeholder="Optional" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="add-state">State</label>
                <select id="add-state" className={field} value={form.stateCode} onChange={set("stateCode")}>
                  <option value="">Optional (used for zone reports)</option>
                  {STATE_OPTIONS.map((s) => (
                    <option key={s.code} value={s.code}>{s.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex gap-3 pt-1">
              <button type="button" onClick={close} className="flex-1 rounded-xl border px-4 py-2.5 text-sm font-semibold hover:bg-slate-50">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />} Add user
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
