import { useState, useEffect } from "react";
import {
  Mail, Phone, MapPin, Clock, MessageCircle, ArrowRight,
  Headphones, Building2, Send,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { createCustomerSupport } from "../../api/customerSupport";

export function ContactSupport() {
  const navigate = useNavigate();

  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, []);

  const [formData, setFormData] = useState({
    fullName: "", email: "", phone: "", company: "",
    inquiryType: "", subject: "", message: "",
  });
  const [loading, setLoading] = useState(false);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const clearForm = () =>
    setFormData({ fullName: "", email: "", phone: "", company: "", inquiryType: "", subject: "", message: "" });

  const mapInquiryType = (type: string) => {
    const map: Record<string, string> = {
      technical:  "TECHNICAL_SUPPORT",
      sales:      "SALES_INQUIRY",
      billing:    "BILLING_QUESTION",
      demo:       "DEMO_REQUEST",
      feature:    "FEATURE_REQUEST",
      bug:        "BUG_REPORT",
      enterprise: "ENTERPRISE_CUSTOM_PLAN",
    };
    return map[type] || "OTHER";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await createCustomerSupport({
        fullName:    formData.fullName,
        email:       formData.email,
        phoneNumber: formData.phone,
        companyName: formData.company,
        inquiryType: mapInquiryType(formData.inquiryType),
        subject:     formData.subject,
        message:     formData.message,
        source:      "LICENTIC",
      });
      toast.success("Message sent! We'll get back to you within 24 hours. 🎉");
      clearForm();
    } catch (err: any) {
      console.error("createCustomerSupport failed:", err);
      toast.error("Failed to send message. Please try again or call us directly.");
    } finally {
      setLoading(false);
    }
  };

  const cardBase: React.CSSProperties = {
    background: "#ffffff",
    border: "1.5px solid #e2e8f0",
    borderRadius: 20,
    padding: "28px 24px",
    transition: "transform 0.25s, box-shadow 0.25s",
    boxShadow: "0 4px 16px rgba(0,0,0,0.08)",
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "11px 14px",
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.10)",
    borderRadius: 12,
    fontSize: 13,
    color: "#e2e8f0",
    outline: "none",
    boxSizing: "border-box",
    transition: "border-color 0.2s, background 0.2s",
    fontFamily: "inherit",
  };

  const labelStyle: React.CSSProperties = {
    display: "block",
    fontSize: 11,
    fontWeight: 700,
    color: "rgba(150,170,200,0.6)",
    letterSpacing: "0.09em",
    textTransform: "uppercase",
    marginBottom: 8,
  };

  const channels = [
    {
      icon: <Headphones size={18} color="#2563EB" />,
      title: "Customer Support",
      accentBg: "rgba(37,99,235,0.10)",
      accentBorder: "rgba(37,99,235,0.22)",
      details: [
        { icon: <Mail size={13} color="#94a3b8" />, text: "info@averlonworld.com" },
        { icon: <Phone size={13} color="#94a3b8" />, text: "+91 9892440788" },
        { icon: <Clock size={13} color="#94a3b8" />, text: "24/7 Support Available" },
      ],
    },
    {
      icon: <Building2 size={18} color="#7c3aed" />,
      title: "Sales Inquiries",
      accentBg: "rgba(124,58,237,0.10)",
      accentBorder: "rgba(124,58,237,0.22)",
      details: [
        { icon: <Mail size={13} color="#94a3b8" />, text: "info@averlonworld.com" },
        { icon: <Phone size={13} color="#94a3b8" />, text: "+91 9892440788" },
        { icon: <Clock size={13} color="#94a3b8" />, text: "Mon–Fri: 9:30 AM – 6:30 PM IST" },
      ],
    },
    {
      icon: <MapPin size={18} color="#059669" />,
      title: "Office Location",
      accentBg: "rgba(5,150,105,0.10)",
      accentBorder: "rgba(5,150,105,0.22)",
      details: [
        { icon: <MapPin size={13} color="#94a3b8" />, text: "5th Floor, Lodha Supremus II, Unit No. A-533/A-515, Wagle Industrial Estate, Thane West, Maharashtra 400604" },
      ],
    },
  ];

  const inquiryOptions = [
    { value: "technical",  label: "Technical Support" },
    { value: "sales",      label: "Sales Inquiry" },
    { value: "billing",    label: "Billing Question" },
    { value: "demo",       label: "Demo Request" },
    { value: "feature",    label: "Feature Request" },
    { value: "bug",        label: "Bug Report" },
    { value: "enterprise", label: "Enterprise Custom Plan" },
    { value: "other",      label: "Other" },
  ];

  return (
    <div style={{ minHeight: "100vh", background: "#0F172A", fontFamily: "'Plus Jakarta Sans', sans-serif", paddingBottom: 1 }}>

      {/* ── CSS for native select fix + animations ── */}
      <style>{`
        :root { --teal: #06B6D4; }

        /* Force native <select> dropdown to use dark bg + readable text */
        .cs-select {
          width: 100%;
          padding: 11px 36px 11px 14px;
          background: rgba(15, 23, 42, 0.85);
          border: 1px solid rgba(255,255,255,0.10);
          border-radius: 12px;
          font-size: 13px;
          color: #e2e8f0;
          outline: none;
          box-sizing: border-box;
          appearance: none;
          -webkit-appearance: none;
          cursor: pointer;
          transition: border-color 0.2s, background 0.2s;
          font-family: inherit;
          /* Key fix: set the dropdown background for Chrome/Edge/Firefox */
          color-scheme: dark;
        }
        .cs-select:focus {
          border-color: var(--teal);
          background: rgba(15, 23, 42, 0.95);
        }
        /* Firefox uses color-scheme, Chrome/Edge use background on option */
        .cs-select option {
          background: #1E293B;
          color: #e2e8f0;
          padding: 8px 14px;
        }
        .cs-select option:checked {
          background: #0891B2;
          color: #ffffff;
        }
        .cs-select option:disabled {
          color: rgba(150,170,200,0.45);
        }

        /* Placeholder color for unselected state */
        .cs-select.placeholder {
          color: rgba(150,170,200,0.45);
        }

        .cs-input:focus {
          border-color: var(--teal) !important;
          background: rgba(255,255,255,0.07) !important;
        }

        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.4; }
        }
      `}</style>

      {/* ══════════════════════════════════════
          HERO
      ══════════════════════════════════════ */}
      <div style={{
        position: "relative",
        padding: "96px 28px 112px",
        textAlign: "center",
        overflow: "hidden",
        background: "linear-gradient(135deg,#0D1B35 0%,#0F2150 45%,#0c3460 100%)",
      }}>
        <div style={{
          position: "absolute", inset: 0, opacity: 0.07,
          backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
          backgroundSize: "28px 28px", pointerEvents: "none",
        }} />
        <div style={{ position: "absolute", top: 0, left: "25%", width: 320, height: 320, borderRadius: "50%", filter: "blur(90px)", background: "rgba(37,99,235,0.18)", pointerEvents: "none" }} />
        <div style={{ position: "absolute", bottom: 0, right: "20%", width: 280, height: 280, borderRadius: "50%", filter: "blur(80px)", background: "rgba(99,102,241,0.12)", pointerEvents: "none" }} />

        <div style={{ position: "relative", zIndex: 10, maxWidth: 640, margin: "0 auto" }}>
          <div style={{
            display: "inline-flex", alignItems: "center", gap: 8,
            padding: "6px 18px", borderRadius: 999,
            background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.15)",
            fontSize: 12, fontWeight: 600, color: "rgba(200,220,255,0.85)",
            marginBottom: 28, backdropFilter: "blur(8px)",
          }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--teal)", boxShadow: "0 0 8px var(--teal)", animation: "pulse 2s infinite" }} />
            We're here to help — 24/7 Support Available
          </div>

          <h1 style={{ fontSize: "clamp(28px, 5vw, 48px)", fontWeight: 900, color: "#fff", lineHeight: 1.15, letterSpacing: "-0.03em", marginBottom: 18 }}>
            Get In Touch with<br />
            <span style={{ color: "var(--teal)" }}>Our Support Team</span>
          </h1>

          <p style={{ fontSize: 15, color: "rgba(180,200,230,0.70)", lineHeight: 1.75, maxWidth: 480, margin: "0 auto" }}>
            Our support team is ready to help you with questions, technical issues,
            or sales inquiries — any time.
          </p>
        </div>
      </div>

      {/* ══════════════════════════════════════
          MAIN CONTENT
      ══════════════════════════════════════ */}
      <div style={{ maxWidth: 960, margin: "0 auto", padding: "0 28px", background: "#0F172A" }}>

        {/* ── Channel Cards ── */}
        <div style={{ position: "relative", zIndex: 10, marginTop: -56, marginBottom: 64 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 18 }}>
            {channels.map((ch, i) => (
              <div
                key={i}
                style={{ ...cardBase, border: `1.5px solid ${ch.accentBorder}` }}
                onMouseEnter={e => {
                  (e.currentTarget as HTMLDivElement).style.transform = "translateY(-4px)";
                  (e.currentTarget as HTMLDivElement).style.boxShadow = "0 16px 40px rgba(0,0,0,0.35)";
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLDivElement).style.transform = "translateY(0)";
                  (e.currentTarget as HTMLDivElement).style.boxShadow = "none";
                }}
              >
                <div style={{
                  width: 42, height: 42, borderRadius: 12,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: ch.accentBg, border: `1px solid ${ch.accentBorder}`,
                  marginBottom: 16,
                }}>
                  {ch.icon}
                </div>
                <h3 style={{ fontSize: 14, fontWeight: 800, color: "#0f172a", marginBottom: 14 }}>{ch.title}</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {ch.details.map((d, j) => (
                    <div key={j} style={{ display: "flex", alignItems: "flex-start", gap: 9 }}>
                      <span style={{ flexShrink: 0, marginTop: 1 }}>{d.icon}</span>
                      <span style={{ fontSize: 12.5, color: "#64748b", lineHeight: 1.6 }}>{d.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Divider ── */}
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 32 }}>
          <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.07)" }} />
          <div style={{
            display: "inline-flex", alignItems: "center", gap: 8,
            padding: "6px 18px", borderRadius: 999,
            background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
            fontSize: 11, fontWeight: 700, color: "rgba(150,170,200,0.6)", whiteSpace: "nowrap",
          }}>
            <Send size={11} color="var(--teal)" />
            Send a Message
          </div>
          <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.07)" }} />
        </div>

        {/* ── Section Heading ── */}
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <h2 style={{ fontSize: "clamp(22px,4vw,32px)", fontWeight: 900, color: "#e2e8f0", letterSpacing: "-0.03em", marginBottom: 8 }}>
            Contact Support Form
          </h2>
          <p style={{ fontSize: 13, color: "rgba(150,170,200,0.6)" }}>
            Fill out the form and our team will respond within 24 hours
          </p>
        </div>

        {/* ── Form Card ── */}
        <div style={{
          background: "rgba(255,255,255,0.03)",
          border: "1px solid rgba(255,255,255,0.09)",
          borderRadius: 24, padding: "40px 36px", marginBottom: 56,
          boxShadow: "0 24px 60px rgba(0,0,0,0.35)",
        }}>
          <form onSubmit={handleSubmit}>

            {/* Row 1 — Name + Email */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 20, marginBottom: 20 }}>
              <div>
                <label style={labelStyle}>Full Name <span style={{ color: "var(--teal)" }}>*</span></label>
                <input
                  className="cs-input" name="fullName" value={formData.fullName} onChange={handleChange} required
                  placeholder="Aarav Sharma" style={inputStyle}
                  onFocus={e => { e.target.style.borderColor = "var(--teal)"; e.target.style.background = "rgba(255,255,255,0.07)"; }}
                  onBlur={e => { e.target.style.borderColor = "rgba(255,255,255,0.10)"; e.target.style.background = "rgba(255,255,255,0.04)"; }}
                />
              </div>
              <div>
                <label style={labelStyle}>Email Address <span style={{ color: "var(--teal)" }}>*</span></label>
                <input
                  className="cs-input" name="email" type="email" value={formData.email} onChange={handleChange} required
                  placeholder="aarav@company.com" style={inputStyle}
                  onFocus={e => { e.target.style.borderColor = "var(--teal)"; e.target.style.background = "rgba(255,255,255,0.07)"; }}
                  onBlur={e => { e.target.style.borderColor = "rgba(255,255,255,0.10)"; e.target.style.background = "rgba(255,255,255,0.04)"; }}
                />
              </div>
            </div>

            {/* Row 2 — Phone + Company */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 20, marginBottom: 20 }}>
              <div>
                <label style={labelStyle}>Phone Number</label>
                <input
                  className="cs-input" name="phone" value={formData.phone} onChange={handleChange}
                  placeholder="+91 98765 43210" style={inputStyle}
                  onFocus={e => { e.target.style.borderColor = "var(--teal)"; e.target.style.background = "rgba(255,255,255,0.07)"; }}
                  onBlur={e => { e.target.style.borderColor = "rgba(255,255,255,0.10)"; e.target.style.background = "rgba(255,255,255,0.04)"; }}
                />
              </div>
              <div>
                <label style={labelStyle}>Company Name</label>
                <input
                  className="cs-input" name="company" value={formData.company} onChange={handleChange}
                  placeholder="Acme Corp" style={inputStyle}
                  onFocus={e => { e.target.style.borderColor = "var(--teal)"; e.target.style.background = "rgba(255,255,255,0.07)"; }}
                  onBlur={e => { e.target.style.borderColor = "rgba(255,255,255,0.10)"; e.target.style.background = "rgba(255,255,255,0.04)"; }}
                />
              </div>
            </div>

            {/* Row 3 — Inquiry Type + Subject */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 20, marginBottom: 20 }}>
              <div>
                <label style={labelStyle}>Inquiry Type <span style={{ color: "var(--teal)" }}>*</span></label>
                {/* ── Custom-styled select wrapper ── */}
                <div style={{ position: "relative" }}>
                  <select
                    className={`cs-select${!formData.inquiryType ? " placeholder" : ""}`}
                    name="inquiryType"
                    value={formData.inquiryType}
                    onChange={handleChange}
                    required
                  >
                    <option value="" disabled>Select type</option>
                    {inquiryOptions.map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                  {/* Custom caret */}
                  <div style={{
                    position: "absolute", right: 12, top: "50%",
                    transform: "translateY(-50%)", pointerEvents: "none",
                  }}>
                    <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="rgba(150,170,200,0.6)" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </div>
              </div>
              <div>
                <label style={labelStyle}>Subject <span style={{ color: "var(--teal)" }}>*</span></label>
                <input
                  className="cs-input" name="subject" value={formData.subject} onChange={handleChange} required
                  placeholder="How can we help?" style={inputStyle}
                  onFocus={e => { e.target.style.borderColor = "var(--teal)"; e.target.style.background = "rgba(255,255,255,0.07)"; }}
                  onBlur={e => { e.target.style.borderColor = "rgba(255,255,255,0.10)"; e.target.style.background = "rgba(255,255,255,0.04)"; }}
                />
              </div>
            </div>

            {/* Message */}
            <div style={{ marginBottom: 28 }}>
              <label style={labelStyle}>Message <span style={{ color: "var(--teal)" }}>*</span></label>
              <textarea
                className="cs-input" name="message" value={formData.message} onChange={handleChange} required rows={5}
                placeholder="Please describe your inquiry in detail…"
                style={{ ...inputStyle, resize: "none", lineHeight: 1.65 }}
                onFocus={e => { e.target.style.borderColor = "var(--teal)"; e.target.style.background = "rgba(255,255,255,0.07)"; }}
                onBlur={e => { e.target.style.borderColor = "rgba(255,255,255,0.10)"; e.target.style.background = "rgba(255,255,255,0.04)"; }}
              />
            </div>

            {/* Buttons */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12 }}>
              <button
                type="button" onClick={clearForm}
                style={{
                  padding: "10px 24px", borderRadius: 12,
                  border: "1px solid rgba(255,255,255,0.12)",
                  background: "transparent", fontSize: 13, fontWeight: 600,
                  color: "rgba(180,200,220,0.7)", cursor: "pointer",
                  transition: "background 0.2s, border-color 0.2s", fontFamily: "inherit",
                }}
                onMouseEnter={e => (e.currentTarget.style.background = "rgba(255,255,255,0.06)")}
                onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
              >
                Clear
              </button>
              <button
                type="submit" disabled={loading}
                style={{
                  display: "flex", alignItems: "center", gap: 8,
                  padding: "10px 28px", borderRadius: 12,
                  background: "linear-gradient(135deg, var(--teal), #0096B7)",
                  border: "none", fontSize: 13, fontWeight: 700, color: "#fff",
                  cursor: loading ? "not-allowed" : "pointer",
                  opacity: loading ? 0.65 : 1,
                  boxShadow: "0 6px 20px rgba(6,182,212,0.30)",
                  transition: "transform 0.2s, opacity 0.2s", fontFamily: "inherit",
                }}
                onMouseEnter={e => { if (!loading) e.currentTarget.style.transform = "translateY(-2px)"; }}
                onMouseLeave={e => { e.currentTarget.style.transform = "translateY(0)"; }}
              >
                <Send size={14} />
                {loading ? "Sending…" : "Send Message"}
              </button>
            </div>
          </form>
        </div>

        {/* ── FAQ CTA ── */}
        <div style={{
          position: "relative", overflow: "hidden", borderRadius: 24,
          padding: "56px 40px", textAlign: "center", marginBottom: 80,
          background: "linear-gradient(135deg,#0D1B35 0%,#112144 55%,#0c3460 100%)",
          border: "1px solid rgba(255,255,255,0.08)",
          boxShadow: "0 24px 60px rgba(0,0,0,0.35)",
        }}>
          <div style={{ position: "absolute", top: 0, left: 0, width: 220, height: 220, borderRadius: "50%", filter: "blur(80px)", background: "rgba(37,99,235,0.18)", pointerEvents: "none" }} />
          <div style={{ position: "absolute", bottom: 0, right: 0, width: 200, height: 200, borderRadius: "50%", filter: "blur(70px)", background: "rgba(99,102,241,0.12)", pointerEvents: "none" }} />
          <div style={{ position: "relative", zIndex: 10 }}>
            <div style={{
              width: 52, height: 52, borderRadius: 16,
              display: "flex", alignItems: "center", justifyContent: "center",
              background: "rgba(255,255,255,0.10)", margin: "0 auto 20px",
            }}>
              <MessageCircle size={24} color="#fff" />
            </div>
            <h3 style={{ fontSize: 22, fontWeight: 900, color: "#e2e8f0", letterSpacing: "-0.02em", marginBottom: 10 }}>
              Looking for Quick Answers?
            </h3>
            <p style={{ fontSize: 13, color: "rgba(180,200,220,0.60)", lineHeight: 1.75, maxWidth: 320, margin: "0 auto 28px" }}>
              Visit our FAQ section for instant answers about LMS features, pricing, and setup.
            </p>
            <button
              onClick={() => {
                navigate("/");
                setTimeout(() => {
                  const el = document.getElementById("faq");
                  if (el) el.scrollIntoView({ behavior: "smooth" });
                }, 100);
              }}
              style={{
                display: "inline-flex", alignItems: "center", gap: 8,
                padding: "11px 26px", borderRadius: 12,
                background: "#fff", border: "none",
                fontSize: 13.5, fontWeight: 800, color: "var(--teal)",
                cursor: "pointer", transition: "transform 0.2s, box-shadow 0.2s",
                fontFamily: "inherit",
              }}
              onMouseEnter={e => { e.currentTarget.style.transform = "scale(1.04)"; e.currentTarget.style.boxShadow = "0 12px 32px rgba(0,0,0,0.25)"; }}
              onMouseLeave={e => { e.currentTarget.style.transform = "scale(1)"; e.currentTarget.style.boxShadow = "none"; }}
            >
              Visit FAQ Section
              <ArrowRight size={15} />
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}