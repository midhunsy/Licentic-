// Helpers used by several payment controllers (split from payment.controller.js)
import Razorpay from "razorpay";
import crypto from "crypto";
import dotenv from "dotenv";
import { paymentMatches, refundMatches } from "../../utils/razorpayMatch.js";

dotenv.config();

// RAZORPAY INIT
const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET,
});

// Constant-time comparison of hex HMAC signatures
const signaturesMatch = (expected, received) => {
  const a = Buffer.from(String(expected));
  const b = Buffer.from(String(received || ""));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

// A webhook signature only proves the sender knows the webhook secret. Before money-moving
// events are acted on, the payment or refund is fetched from Razorpay with the API key and
// must match the webhook, so a weak or leaked webhook secret can't fake a payment or refund.
let lookup = {
  payment: (id) => razorpay.payments.fetch(id),
  refund: (id) => razorpay.refunds.fetch(id),
};
// Test seam: the harness swaps in fakes so no real Razorpay calls are made (fakes also get
// the webhook's own entity as a second argument)
const setRazorpayLookup = (fakes) => {
  lookup = { ...lookup, ...fakes };
};

// Returns true/false; throws when Razorpay can't be reached (the webhook then answers 5xx and
// Razorpay retries it later)
const confirmWithRazorpay = async (kind, claimed) => {
  if (!claimed?.id) return false;
  let actual;
  try {
    actual = await lookup[kind](claimed.id, claimed);
  } catch (err) {
    const status = err?.statusCode || err?.status;
    if (status === 400 || status === 404) return false; // no such payment/refund at Razorpay
    throw err;
  }
  return kind === "payment" ? paymentMatches(claimed, actual) : refundMatches(claimed, actual);
};

// Test seam: the harness swaps in fake order calls for the checkout controllers
const setRazorpayApi = (fakes) => Object.assign(razorpay, fakes);

export { razorpay, signaturesMatch, confirmWithRazorpay, setRazorpayLookup, setRazorpayApi };

