// Partner referral code: kept in this browser for 30 days after someone opens a referral link,
// so a purchase made later on Licentic's checkout still credits the partner.
const KEY = "licentic_ref";
const DAYS = 30;
const CODE = /^[A-Za-z2-9]{6,12}$/;

export const saveReferral = (code) => {
  if (!CODE.test(String(code || ""))) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ code: String(code).toUpperCase(), at: Date.now() }));
  } catch {
    /* storage unavailable: the code still travels in the link */
  }
};

export const currentReferral = (fromUrl) => {
  if (CODE.test(String(fromUrl || ""))) {
    saveReferral(fromUrl);
    return String(fromUrl).toUpperCase();
  }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (saved?.code && Date.now() - saved.at < DAYS * 86_400_000) return saved.code;
  } catch {
    /* ignore */
  }
  return null;
};

// A random id per browser, so a person clicking a link twice counts as one visitor
export const visitorId = () => {
  try {
    let id = localStorage.getItem("licentic_vid");
    if (!id) {
      id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem("licentic_vid", id);
    }
    return id;
  } catch {
    return null;
  }
};
