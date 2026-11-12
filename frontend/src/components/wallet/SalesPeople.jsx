import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { Loader2, Plus, UserRound, Pencil, UserX, Check, X } from "lucide-react";
import API from "@/api/axiosInstance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { money } from "@/lib/commission";

export function SalesPersonSelect({ value, onChange, people, className = "w-full", emptyLabel = "Not assigned" }) {
  return (
    <select className={`border rounded-md h-9 px-2 text-sm text-gray-900 bg-white ${className}`} value={value || ""} onChange={(e) => onChange(e.target.value)} aria-label="Sales person">
      <option value="">{people.length ? emptyLabel : "No sales people yet (add them under Sales team)"}</option>
      {people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.code ? ` (${p.code})` : ""}</option>)}
    </select>
  );
}

const blank = { name: "", email: "", phone: "", code: "" };

// Sales team: who sells for this partner, and what each one sold from the wallet
export default function SalesTeamPanel() {
  const [people, setPeople] = useState(null);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(null); // id
  const [edit, setEdit] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [showInactive, setShowInactive] = useState(false);

  const load = async () => {
    try {
      const { data } = await API.get(`/api/sales-people${showInactive ? "?all=1" : ""}`);
      setPeople(data.salesPeople || []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not load the sales team");
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showInactive]);

  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await API.post("/api/sales-people", form);
      toast.success(data.message);
      setForm(blank);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not add");
    } finally {
      setBusy(false);
    }
  };
  const save = async (id, patch) => {
    try {
      await API.patch(`/api/sales-people/${id}`, patch);
      setEditing(null);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save");
    }
  };
  const deactivate = async (p) => {
    if (!window.confirm(`Make ${p.name} inactive? Their past sales stay on record.`)) return;
    try {
      await API.delete(`/api/sales-people/${p.id}`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update");
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={add} data-surface className="rounded-xl border border-gray-200 bg-white p-4 shadow-xs">
        <div className="mb-3 text-sm font-semibold text-gray-900">Add a sales person</div>
        <div className="grid gap-2 sm:grid-cols-[1.4fr_1.4fr_1fr_0.8fr_auto]">
          <Input required minLength={2} placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} aria-label="Name" />
          <Input type="email" placeholder="Email (optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} aria-label="Email" />
          <Input placeholder="Phone (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} aria-label="Phone" />
          <Input placeholder="Code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} aria-label="Code" />
          <Button type="submit" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Plus />} Add</Button>
        </div>
        <p className="mt-2 text-xs text-gray-500">They don&apos;t sign in. Pick them when you activate a customer, pass on credit or plan a renewal, and see what each one sold.</p>
      </form>

      <div data-surface className="rounded-xl border border-gray-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <span className="text-sm font-semibold text-gray-900">Sales team</span>
          <label className="flex items-center gap-2 text-xs text-gray-600">
            <input type="checkbox" className="accent-sky-600" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show inactive
          </label>
        </div>
        {!people ? (
          <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
        ) : people.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">No sales people yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {people.map((p) => (
              <li key={p.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
                {editing === p.id ? (
                  <div className="grid flex-1 gap-2 sm:grid-cols-4">
                    <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} aria-label="Name" />
                    <Input value={edit.email || ""} onChange={(e) => setEdit({ ...edit, email: e.target.value })} aria-label="Email" />
                    <Input value={edit.phone || ""} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} aria-label="Phone" />
                    <Input value={edit.code || ""} onChange={(e) => setEdit({ ...edit, code: e.target.value })} aria-label="Code" />
                  </div>
                ) : (
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <UserRound className={`h-5 w-5 shrink-0 ${p.active ? "text-sky-600" : "text-gray-300"}`} />
                    <div className="min-w-0">
                      <div className={`text-sm font-medium ${p.active ? "text-gray-900" : "text-gray-400 line-through"}`}>{p.name}{p.code && <span className="ml-2 rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs text-gray-600">{p.code}</span>}</div>
                      <div className="truncate text-xs text-gray-500">{[p.email, p.phone].filter(Boolean).join(" · ") || "No contact details"}</div>
                    </div>
                  </div>
                )}
                <div className="flex shrink-0 items-center gap-3 text-sm">
                  <span className="text-gray-600">{money(p.sold)} · {p.deals} deal{p.deals === 1 ? "" : "s"}</span>
                  {editing === p.id ? (
                    <>
                      <Button size="sm" onClick={() => save(p.id, edit)}><Check /> Save</Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(null)}><X /></Button>
                    </>
                  ) : p.active ? (
                    <>
                      <Button size="sm" variant="ghost" aria-label={`Edit ${p.name}`} onClick={() => { setEditing(p.id); setEdit(p); }}><Pencil /></Button>
                      <Button size="sm" variant="ghost" className="text-red-600" aria-label={`Make ${p.name} inactive`} onClick={() => deactivate(p)}><UserX /></Button>
                    </>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => save(p.id, { active: true })}>Make active</Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
