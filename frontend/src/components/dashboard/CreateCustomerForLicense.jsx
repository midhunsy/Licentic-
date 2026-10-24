import { useState } from "react";
import { Loader2, X } from "lucide-react";
import { toast } from "react-toastify";
import API from "../../api/axiosInstance";

// Product sign-up endpoints that mirror new customers (configure per environment)
const EXTERNAL_REGISTER_URLS = {
  meethub: import.meta.env.VITE_MEETHUB_REGISTER_URL,
  Intro_Indiamart: import.meta.env.VITE_INDIAMART_REGISTER_URL,
};

const generatePassword = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, "x");
};

/**
 * Props:
 * - onSuccess(user)  -> callback when customer is created
 * - onCancel()       -> optional cancel handler
 */
const CreateCustomerForLicense = ({ onSuccess, onCancel }) => {
  const [form, setForm] = useState({
    name: "",
    email: "",
    source: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      // Unique random password per customer; they set their own via "Forgot password"
      const password = generatePassword();

      const payload = {
        name: form.name,
        email: form.email,
        password,
        role: "customer", // forced role
        source: form.source, // product source
      };

      await API.post("/api/auth/register", payload);

      toast.success("Customer created. They can set a password with “Forgot password”.");

      // External product registration. Plain fetch on purpose: the shared API client
      // would attach this dashboard's login token to a third-party request.
      const externalUrl = EXTERNAL_REGISTER_URLS[form.source];
      if (externalUrl) {
        try {
          await fetch(externalUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: form.name, email: form.email, password }),
          });
        } catch (err) {
          console.error(`${form.source} sync failed (non-fatal):`, err);
        }
      }

      onSuccess?.();
      setForm({ name: "", email: "", source: "" });
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create customer");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full bg-white border rounded-xl p-6 space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-gray-800">Create Customer</h3>

        {onCancel && (
          <button
            onClick={onCancel}
            className="text-gray-400 hover:text-gray-600"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {error && (
        <div className="bg-red-50 text-red-600 px-4 py-3 rounded-lg">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* NAME */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Full Name
          </label>
          <input
            type="text"
            name="name"
            value={form.name}
            onChange={handleChange}
            required
            className="w-full border border-gray-200 rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-blue-500"
            placeholder="John Doe"
          />
        </div>

        {/* EMAIL */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Email Address
          </label>
          <input
            type="email"
            name="email"
            value={form.email}
            onChange={handleChange}
            required
            className="w-full border border-gray-200 rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-blue-500"
            placeholder="customer@example.com"
          />
        </div>

        {/* SOURCE / PRODUCT */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Product Source
          </label>
          <select
            name="source"
            value={form.source}
            onChange={handleChange}
            required
            className="w-full border border-gray-200 rounded-lg px-4 py-2.5 bg-white focus:ring-2 focus:ring-blue-500"
          >
            <option value="" disabled>
              Select product
            </option>
            <option value="meethub">MeetHub</option>
            <option value="geotrack">GeoTrack</option>
            <option value="tally">Tally</option>
            <option value="workeye">WorkEye</option>
            <option value="callifo">Callifo</option>
            <option value="Intro_Indiamart">Intro Indiamart</option>
            <option value="hrms">HRMS</option>
            <option value="tally_bitix_middleware">Tally Bitix Middleware</option>
          </select>
        </div>

        {/* SUBMIT */}
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-blue-600 text-white py-2.5 rounded-lg hover:bg-blue-700 transition flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              Creating...
            </>
          ) : (
            "Create Customer"
          )}
        </button>
      </form>

      <p className="text-xs text-gray-500">
        A random password is generated. The customer sets their own with <b>Forgot password</b> on the login page.
      </p>
    </div>
  );
};

export default CreateCustomerForLicense;
