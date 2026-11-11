import { useState } from "react";
import { Loader2, X, UserPlus, UserCheck } from "lucide-react";
import { toast } from "react-toastify";
import API from "../../api/axiosInstance";
import InviteLinkNotice from "../InviteLinkNotice";

/**
 * Adds a customer while allocating. Nobody picks a password for them: the customer gets an
 * invitation email and chooses their own. An email that is already a customer (say, for another
 * product) is not created twice: their existing account is used, so one login shows every product.
 *
 * Props:
 * - onSuccess(user)  the customer to allocate to (new or existing)
 * - onCancel()       optional
 */
const CreateCustomerForLicense = ({ onSuccess, onCancel }) => {
  const [form, setForm] = useState({ name: "", email: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState(null); // { user, invite }

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.name.trim().length < 3) return setError("Name needs at least 3 characters");
    setLoading(true);
    setError("");
    try {
      const { data } = await API.post("/api/auth/register", {
        name: form.name.trim(),
        email: form.email.trim(),
        role: "customer",
      });
      setCreated({ user: data.user, invite: data.invite });
    } catch (err) {
      const existing = err.response?.status === 409 && err.response?.data?.existingUser;
      if (existing) {
        toast.info(err.response.data.message);
        onSuccess?.(existing);
        setForm({ name: "", email: "" });
      } else {
        setError(err.response?.data?.message || "Failed to create customer");
      }
    } finally {
      setLoading(false);
    }
  };

  const useCreated = () => {
    onSuccess?.(created.user);
    setCreated(null);
    setForm({ name: "", email: "" });
  };

  return (
    <div className="w-full bg-white border border-sky-100 rounded-xl p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-gradient-to-br from-sky-500 to-sky-700">
            {created ? <UserCheck className="w-4 h-4 text-white" /> : <UserPlus className="w-4 h-4 text-white" />}
          </div>
          <div>
            <h3 className="text-lg font-semibold text-slate-900">{created ? "Customer added" : "Add a customer"}</h3>
            <p className="text-xs text-slate-500">
              {created ? "Now pick the plan to give them" : "Already a customer for another product? Enter the same email: their account is reused."}
            </p>
          </div>
        </div>
        {onCancel && (
          <button type="button" onClick={onCancel} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100" aria-label="Close">
            <X size={18} />
          </button>
        )}
      </div>

      {created ? (
        <div className="space-y-4">
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900">
            <b>{created.user?.name}</b> ({created.user?.email}) has been added.
          </div>
          <InviteLinkNotice invite={created.invite} email={created.user?.email} />
          <button
            type="button"
            onClick={useCreated}
            className="w-full bg-sky-600 text-white py-2.5 rounded-lg hover:bg-sky-700 transition font-semibold"
          >
            Allocate a license to {created.user?.name}
          </button>
        </div>
      ) : (
        <>
          {error && <div className="bg-red-50 text-red-700 border border-red-200 px-4 py-3 rounded-lg text-sm">{error}</div>}

          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="cc-name">Full name</label>
              <input
                id="cc-name"
                type="text"
                name="name"
                value={form.name}
                onChange={handleChange}
                required
                className="w-full border border-slate-200 rounded-lg px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-sky-500"
                placeholder="John Doe"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1" htmlFor="cc-email">Email address</label>
              <input
                id="cc-email"
                type="email"
                name="email"
                value={form.email}
                onChange={handleChange}
                required
                className="w-full border border-slate-200 rounded-lg px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-sky-500"
                placeholder="customer@example.com"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="sm:col-span-2 w-full bg-sky-600 text-white py-2.5 rounded-lg hover:bg-sky-700 transition flex items-center justify-center gap-2 font-semibold disabled:opacity-60"
            >
              {loading ? <><Loader2 size={16} className="animate-spin" /> Adding…</> : "Add customer"}
            </button>
          </form>

          <p className="text-xs text-slate-500">
            They get an invitation email with a link to choose their own password. You can also copy the link and send it yourself.
          </p>
        </>
      )}
    </div>
  );
};

export default CreateCustomerForLicense;
