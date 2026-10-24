// Does what Razorpay's API returns match what a webhook claims? (pure; used by payment/shared.js)
const sameAmount = (a, b) => Number(a) === Number(b);

export const paymentMatches = (claimed, actual) =>
  !!actual && actual.id === claimed.id && actual.status === "captured"
  && actual.order_id === claimed.order_id && sameAmount(actual.amount, claimed.amount);

export const refundMatches = (claimed, actual) =>
  !!actual && actual.id === claimed.id && actual.status === "processed"
  && actual.payment_id === claimed.payment_id && sameAmount(actual.amount, claimed.amount);
