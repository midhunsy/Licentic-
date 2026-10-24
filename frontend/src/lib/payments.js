import API from "@/api/axiosInstance";

// Razorpay Checkout is loaded on demand, only when someone pays
let checkoutScript = null;
export const loadRazorpay = () => {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  checkoutScript ||= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(window.Razorpay);
    script.onerror = () => {
      checkoutScript = null;
      reject(new Error("Could not load the payment window"));
    };
    document.body.appendChild(script);
  });
  return checkoutScript;
};

/**
 * Opens Razorpay Checkout for an order created by the backend.
 * Resolves with Razorpay's response on success; rejects if the user closes it.
 */
export const openCheckout = async ({ order, description, prefill }) => {
  const Razorpay = await loadRazorpay();
  return new Promise((resolve, reject) => {
    const checkout = new Razorpay({
      key: order.key,
      order_id: order.orderId,
      amount: order.amountInPaise,
      currency: order.currency || "INR",
      name: "Licentic",
      description,
      prefill,
      // Saving a card for automatic renewal
      ...(order.recurring ? { customer_id: order.customerId, recurring: order.recurring } : {}),
      handler: resolve,
      modal: { ondismiss: () => reject(new Error("Payment cancelled")) },
    });
    checkout.open();
  });
};

// Downloads a protected file (e.g. an invoice PDF) with the API's auth header
export const downloadFile = async (path, filename) => {
  const response = await API.get(path, { responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};
