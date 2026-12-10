import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { currentReferral } from "@/lib/referral";
import { Loader2, ShieldCheck, CheckCircle2, AlertTriangle, Lock, Check } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import API from "@/api/axiosInstance";
import { useAuth } from "@/context/AuthContext";
import { openCheckout } from "@/lib/payments";

const CYCLE_LABEL = { monthly: "Monthly", quarterly: "Quarterly", "half-yearly": "Half-yearly", yearly: "Yearly" };
const CYCLE_NOUN = { monthly: "month", quarterly: "quarter", "half-yearly": "half-year", yearly: "year" };
const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const CYCLE_MONTHS = { monthly: 1, quarterly: 3, "half-yearly": 6, yearly: 12 };
const CYCLE_DAYS = { monthly: 30, quarterly: 90, "half-yearly": 180, yearly: 365 };
const round2 = (n) => Math.round(n * 100) / 100;

// Same formula as the server's pricing service (which decides the real charge): unit price x
// period x users, less the cycle discount, plus GST
const quoteFor = (plan, cycle, users, gstRate) => {
  if (plan.fixedDays) cycle = "monthly"; // one price for the whole fixed term (as the server charges it)
  const c = plan.cycles[cycle];
  const perDay = plan.priceUnit === "per_user_per_day";
  const base = round2(plan.unitPrice * (perDay ? CYCLE_DAYS[cycle] : CYCLE_MONTHS[cycle]) * users);
  const subtotal = round2(base * (1 - (c.discountPct || 0) / 100));
  const gst = round2((subtotal * gstRate) / 100);
  return { beforeDiscount: base, discountPct: c.discountPct, subtotal, gst, total: round2(subtotal + gst), perMonth: round2(subtotal / CYCLE_MONTHS[cycle]) };
};
const clampUsers = (v, q) => Math.min(q.max, Math.max(q.min, Math.floor(Number(v)) || q.min));
// "Maximum Users" -> "users"; a product's own wording such as "WhatsApp numbers" stays as written
const quantityNoun = (label) => {
  const noun = String(label || "Users").replace(/^(maximum|max\.?)\s+/i, "");
  return /^users?$/i.test(noun) ? "users" : noun;
};

/**
 * Licentic's hosted checkout (/buy/:licenseId?cycle=yearly). Product websites link their
 * "Buy" buttons here, so the price charged is always the plan's real price: Licentic creates
 * the payment order itself. The license is issued when Razorpay confirms the payment.
 */
export default function CheckoutPage() {
  const { licenseId } = useParams();
  const [params] = useSearchParams();
  const { user } = useAuth();
  const signedInCustomer = user?.role === "customer" ? user : null;

  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [cycle, setCycle] = useState(params.get("cycle") || "monthly");
  // Per-user plans: how many users (e.g. WhatsApp numbers) to buy; ?users=5 pre-fills it
  const [users, setUsers] = useState(null);
  const [usersText, setUsersText] = useState("");
  // A partner referral (?ref=, or a referral link opened in the last 30 days) credits this purchase
  const [referral] = useState(() => currentReferral(params.get("ref")));
  const [form, setForm] = useState({ name: signedInCustomer?.name || "", email: signedInCustomer?.email || "", password: "" });
  const [step, setStep] = useState("form"); // form | paying | done
  const [error, setError] = useState(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    // Public endpoint with open CORS: no cookies (a wildcard origin refuses credentialed requests)
    API.get(`/api/public/checkout/${licenseId}`, { withCredentials: false })
      .then(({ data: d }) => {
        if (cancelled) return;
        setData(d);
        if (!d.cycles.includes(params.get("cycle"))) setCycle(d.plan.free || !d.cycles.includes("yearly") ? d.cycles[0] || "monthly" : "yearly"); // fixed-length plans offer only their term
        if (d.plan.quantity) {
          const start = clampUsers(params.get("users") || d.plan.users, d.plan.quantity);
          setUsers(start);
          setUsersText(String(start));
        }
      })
      .catch((err) => !cancelled && setLoadError(err.response?.data?.message || "This plan isn't available"));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [licenseId]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const here = `/buy/${licenseId}?cycle=${cycle}${users ? `&users=${users}` : ""}`;

  const pay = async (e) => {
    e.preventDefault();
    setError(null);
    setNeedsLogin(false);
    setStep("paying");
    try {
      const { data: started } = await API.post("/api/lms/purchase-license", {
        name: form.name.trim(),
        email: form.email.trim(),
        licenseId,
        billingCycle: cycle,
        ...(users ? { users } : {}),
        ...(referral ? { ref: referral } : {}),
        ...(form.password && !signedInCustomer ? { password: form.password } : {}),
      });
      const info = started.data || {};
      if (data.plan.free) {
        setResult({ free: true, email: form.email.trim() });
        setStep("done");
        return;
      }

      const { data: order } = await API.post("/api/payment/create-order", { userId: info.userId, licenseId, billingCycle: cycle, checkoutPass: info.checkoutPass });
      const paid = await openCheckout({
        order,
        description: `${data.product.name} · ${data.plan.name} (${CYCLE_LABEL[cycle]}${users ? `, ${users} ${data.plan.usersUnit}` : ""})`,
        prefill: { name: form.name.trim(), email: form.email.trim() },
      });
      await API.post("/api/payment/verify-payment", paid).catch(() => {}); // the webhook confirms it either way
      setResult({ amount: order.amount, creditApplied: order.creditApplied, email: form.email.trim() });
      setStep("done");
    } catch (err) {
      const status = err.response?.status;
      const message = err.response?.data?.message || err.message || "Something went wrong";
      if (status === 401) setNeedsLogin(true);
      setError(message === "Payment cancelled" ? "Payment cancelled. You haven't been charged." : message);
      setStep("form");
    }
  };

  if (loadError) {
    return (
      <Shell>
        <div className="text-center py-10 space-y-2">
          <AlertTriangle className="h-10 w-10 text-amber-500 mx-auto" />
          <h1 className="text-xl font-semibold text-gray-900">{loadError}</h1>
          <p className="text-sm text-gray-500">The link may be old, or the plan is sold out. Please go back to the product's website.</p>
        </div>
      </Shell>
    );
  }
  if (!data) {
    return <Shell><div className="py-16 flex justify-center"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div></Shell>;
  }

  const { product, plan, seller, gstRate } = data;
  const qty = plan.quantity && users ? users : null;
  const q = qty ? quoteFor(plan, cycle, qty, gstRate) : plan.cycles[cycle];
  const unitWord = (n) => (n === 1 ? plan.usersUnit.replace(/s$/, "") : plan.usersUnit);
  const commitUsers = (v) => {
    const n = clampUsers(v, plan.quantity);
    setUsers(n);
    setUsersText(String(n));
  };

  if (step === "done") {
    return (
      <Shell>
        <div className="text-center py-8 space-y-3">
          <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto" />
          <h1 className="text-2xl font-semibold text-gray-900">{result.free ? "Your free plan is active" : "Payment received"}</h1>
          <p className="text-gray-600 max-w-md mx-auto">
            {result.free
              ? `${product.name} ${plan.name} is ready.`
              : `Thank you. ${inr(result.amount)} paid for ${product.name} ${plan.name}${result.creditApplied ? ` (after ${inr(result.creditApplied)} credit from your current plan)` : ""}.`}{" "}
            Your license key is on its way to <strong>{result.email}</strong>. It usually arrives within a minute.
          </p>
          <div className="pt-2">
            {signedInCustomer ? (
              <Button asChild><Link to="/">Open my licenses</Link></Button>
            ) : (
              <Button asChild variant="outline"><Link to="/login">Sign in to your customer portal</Link></Button>
            )}
          </div>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="grid md:grid-cols-5 gap-6">
        <div className="md:col-span-2 space-y-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-sky-700">{product.name}</div>
            <h1 className="text-2xl font-bold text-gray-900">{plan.name}</h1>
            {product.description && <p className="text-sm text-gray-500 mt-1">{product.description}</p>}
          </div>
          <ul className="space-y-1.5 text-sm text-gray-700">
            <li className="flex gap-2"><Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              {plan.quantity ? `${inr(plan.unitPrice)} per ${unitWord(1)} ${plan.fixedDays ? `for ${plan.fixedDays} days` : `per ${plan.priceUnit === "per_user_per_day" ? "day" : "month"}`}` : `${plan.users} ${unitWord(plan.users)} included`}
            </li>
            {plan.features.map((f) => (
              <li key={f.key} className="flex gap-2"><Check className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />{f.label}</li>
            ))}
          </ul>
          {seller && <p className="text-xs text-gray-500">Sold by {seller}. A GST invoice is emailed with your license.</p>}
        </div>

        <form onSubmit={pay} className="md:col-span-3 space-y-4">
          {!plan.free && (
            <div>
              <div className="text-sm font-medium text-gray-700 mb-2">Billing</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Billing cycle">
                {data.cycles.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={cycle === c}
                    onClick={() => setCycle(c)}
                    className={`rounded-lg border px-2 py-2 text-sm text-left transition ${cycle === c ? "border-sky-500 bg-sky-50 ring-1 ring-sky-400" : "hover:bg-gray-50"}`}
                  >
                    <span className="font-medium text-gray-900 block">{plan.fixedDays ? `${plan.fixedDays} days` : CYCLE_LABEL[c]}</span>
                    <span className="text-xs text-gray-500">{plan.fixedDays ? inr((qty ? quoteFor(plan, c, qty, gstRate) : plan.cycles[c]).subtotal) : `${inr((qty ? quoteFor(plan, c, qty, gstRate) : plan.cycles[c]).perMonth)}/mo`}{plan.cycles[c].discountPct ? ` · save ${plan.cycles[c].discountPct}%` : ""}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {plan.quantity && (
            <div>
              <label htmlFor="qty" className="text-sm font-medium text-gray-700 mb-2 block">How many {quantityNoun(plan.usersLabel)}?</label>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" className="h-10 w-10 p-0 text-lg" aria-label="Fewer" disabled={users <= plan.quantity.min} onClick={() => commitUsers(users - 1)}>−</Button>
                <Input
                  id="qty"
                  type="number"
                  inputMode="numeric"
                  min={plan.quantity.min}
                  max={plan.quantity.max}
                  value={usersText}
                  onChange={(e) => {
                    setUsersText(e.target.value);
                    const n = Number(e.target.value);
                    if (Number.isInteger(n) && n >= plan.quantity.min && n <= plan.quantity.max) setUsers(n);
                  }}
                  onBlur={(e) => commitUsers(e.target.value)}
                  className="w-24 h-10 text-center text-base"
                />
                <Button type="button" variant="outline" className="h-10 w-10 p-0 text-lg" aria-label="More" disabled={users >= plan.quantity.max} onClick={() => commitUsers(users + 1)}>+</Button>
                <span className="text-sm text-gray-500">{unitWord(users)}</span>
              </div>
              <p className="text-xs text-gray-500 mt-1">One license covers them all. You can add more later.</p>
            </div>
          )}

          <div className="rounded-lg bg-gray-50 border p-3 text-sm space-y-1">
            {plan.free ? (
              <>
                <div className="flex justify-between font-semibold"><span>Price</span><span>Free</span></div>
                {plan.fixedDays && <div className="flex justify-between text-gray-600"><span>Lasts</span><span>{plan.fixedDays} day{plan.fixedDays === 1 ? "" : "s"}</span></div>}
              </>
            ) : (
              <>
                {q.discountPct > 0 && <div className="flex justify-between text-gray-500"><span>Before {q.discountPct}% discount</span><span className="line-through">{inr(q.beforeDiscount)}</span></div>}
                <div className="flex justify-between"><span className="text-gray-600">{plan.name}{qty ? ` × ${qty} ${unitWord(qty)}` : ""}, {plan.fixedDays ? `${plan.fixedDays} days` : `1 ${CYCLE_NOUN[cycle]}`}</span><span>{inr(q.subtotal)}</span></div>
                <div className="flex justify-between"><span className="text-gray-600">GST {gstRate}%</span><span>{inr(q.gst)}</span></div>
                <div className="flex justify-between border-t pt-1 font-semibold text-gray-900"><span>Total</span><span>{inr(q.total)}</span></div>
              </>
            )}
          </div>

          <div className="space-y-3">
            <label className="block text-sm text-gray-700 space-y-1">Your name
              <Input required minLength={2} maxLength={100} value={form.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" />
            </label>
            <label className="block text-sm text-gray-700 space-y-1">Email (your license key is sent here)
              <Input required type="email" value={form.email} onChange={(e) => set("email", e.target.value)} readOnly={!!signedInCustomer} autoComplete="email" />
            </label>
            {!signedInCustomer && (
              <label className="block text-sm text-gray-700 space-y-1">Create a password <span className="text-gray-400">(optional, to sign in to your customer portal)</span>
                <Input type="password" minLength={8} value={form.password} onChange={(e) => set("password", e.target.value)} autoComplete="new-password" />
              </label>
            )}
            {signedInCustomer && <p className="text-xs text-gray-500">Signed in as {signedInCustomer.email}.</p>}
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {error}
              {needsLogin && (
                <> <Link className="underline font-medium" to={`/login?next=${encodeURIComponent(here)}`}>Sign in</Link> and you'll come back here.</>
              )}
            </div>
          )}

          <Button type="submit" className="w-full h-11 text-base" disabled={step === "paying"}>
            {step === "paying" ? <Loader2 className="animate-spin" /> : <Lock />}
            {plan.free ? "Activate free plan" : `Pay ${inr(q.total)}`}
          </Button>
          <p className="text-xs text-gray-500 flex items-center gap-1 justify-center"><ShieldCheck className="h-3.5 w-3.5" /> Secure payment by Razorpay: UPI, cards, net banking.</p>
        </form>
      </div>
    </Shell>
  );
}

function Shell({ children }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-indigo-50 px-4 py-8 sm:py-14">
      <div className="max-w-3xl mx-auto">
        <Card className="shadow-lg">
          <CardContent className="p-5 sm:p-8">{children}</CardContent>
        </Card>
        <p className="text-center text-xs text-gray-400 mt-4">Checkout by Licentic</p>
      </div>
    </div>
  );
}
