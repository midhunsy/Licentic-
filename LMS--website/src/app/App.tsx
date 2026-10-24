import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import {
  Shield, TrendingUp, Users, Key, BarChart3, RefreshCw, Lock,
  CheckCircle2, ArrowRight, Activity, Layers, Zap, Menu, X,
  Globe, Database, Phone, Star, Play, ChevronDown, ChevronUp,
  HelpCircle, Award, Clock, Headphones, Mail, MapPin,
  FileText, Cookie, AlertCircle, MessageCircle,
} from 'lucide-react';
import logoImage from "../app/components/lms_logo_1.png";
import logoFooter from "../app/components/lms_footer_logo.png";

// ── Legal modal content ──────────────────────────────────────────
const legalContent: Record<string, { title: string; subtitle: string; icon: JSX.Element; body: JSX.Element }> = {
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'How we collect, use and protect your data',
    icon: <Shield size={22} color="var(--teal)" />,
    body: (
      <div>
        <div style={{ display:'inline-block', background:'rgba(37,99,235,0.15)', border:'1px solid rgba(37,99,235,0.3)', color:'var(--teal)', fontSize:12, fontWeight:600, padding:'4px 12px', borderRadius:6, marginBottom:28 }}>Last updated: February 1, 2026</div>
        {[
          { h:'1. Information We Collect', items:['Licensee profile data: name, contact details, company, billing info','Administrator account information: name, email, role, login timestamps','Product and license configuration details','Payment verification records and transaction logs','License activation and usage events','Activity logs: actions taken within the platform, stage transitions','Device and browser metadata for security and session management'] },
          { h:'2. How We Use Your Information', items:['Providing and operating the LMS platform','Enabling license lifecycle management and automated renewals','Generating usage analytics and performance reports','Sending renewal reminders and expiry notifications','Verifying payment authorization before license activation','Maintaining security, fraud prevention, and audit compliance'] },
          { h:'3. Data Sharing', items:['We never sell your data to third parties','Payment processors receive only transaction verification data','Infrastructure providers process data under strict data processing agreements','Regulatory authorities may receive data only when legally required'] },
          { h:'4. Data Retention', items:['Active account data is retained for the duration of your subscription','Audit logs are retained for 7 years for compliance purposes','Data is deleted within 30 days of account closure upon request','Backups are purged within 90 days of account deletion'] },
          { h:'5. Your Rights', items:['Access and export all your data at any time','Request correction of inaccurate personal data','Request deletion of your account and associated data','Opt out of non-essential communications','Lodge a complaint with your local data protection authority'] },
        ].map(sec => (
          <div key={sec.h} style={{ marginBottom:28 }}>
            <h3 style={{ fontSize:16, fontWeight:700, color:'#e2e8f0', marginBottom:10, paddingLeft:12, borderLeft:'3px solid var(--teal)' }}>{sec.h}</h3>
            <ul style={{ paddingLeft:20, display:'flex', flexDirection:'column', gap:7 }}>
              {sec.items.map(it => <li key={it} style={{ fontSize:14, color:'rgba(200,210,230,0.8)', lineHeight:1.65 }}>{it}</li>)}
            </ul>
          </div>
        ))}
      </div>
    ),
  },
  terms: {
    title: 'Terms of Service',
    subtitle: 'Your agreement with LMS platform',
    icon: <FileText size={22} color="var(--teal)" />,
    body: (
      <div>
        <div style={{ display:'inline-block', background:'rgba(37,99,235,0.15)', border:'1px solid rgba(37,99,235,0.3)', color:'var(--teal)', fontSize:12, fontWeight:600, padding:'4px 12px', borderRadius:6, marginBottom:28 }}>Last updated: February 1, 2026</div>
        {[
          { h:'1. Acceptance of Terms', items:['By accessing LMS you agree to these terms','These terms apply to all users including admins, distributors, and partners','We may update these terms; continued use constitutes acceptance'] },
          { h:'2. License Usage', items:['Licenses are granted for use within agreed product and plan limits','Redistribution or resale of licenses is only permitted for authorized distributors','License keys must not be shared beyond activated users'] },
          { h:'3. Payment & Billing', items:['Subscriptions are billed monthly or annually in advance','All prices are exclusive of 18% GST which is applied at checkout','Failed payments will result in license suspension after a 7-day grace period','Refunds are available within 14 days of initial purchase only'] },
          { h:'4. Prohibited Uses', items:['Reverse engineering or attempting to extract license key algorithms','Using automated tools to generate or spoof license activations','Sharing admin credentials across organizations','Circumventing payment verification mechanisms'] },
          { h:'5. Termination', items:['Either party may terminate with 30 days written notice','We may suspend accounts immediately for violation of these terms','Upon termination, all active licenses are deactivated and data is retained per our Privacy Policy'] },
          { h:'6. Limitation of Liability', items:['LMS is not liable for indirect or consequential damages','Our total liability is limited to amounts paid in the preceding 12 months','We make no warranty that the service will be uninterrupted or error-free'] },
        ].map(sec => (
          <div key={sec.h} style={{ marginBottom:28 }}>
            <h3 style={{ fontSize:16, fontWeight:700, color:'#e2e8f0', marginBottom:10, paddingLeft:12, borderLeft:'3px solid var(--teal)' }}>{sec.h}</h3>
            <ul style={{ paddingLeft:20, display:'flex', flexDirection:'column', gap:7 }}>
              {sec.items.map(it => <li key={it} style={{ fontSize:14, color:'rgba(200,210,230,0.8)', lineHeight:1.65 }}>{it}</li>)}
            </ul>
          </div>
        ))}
      </div>
    ),
  },
  cookie: {
    title: 'Cookie Policy',
    subtitle: 'How we use cookies and tracking technologies',
    icon: <Cookie size={22} color="var(--teal)" />,
    body: (
      <div>
        <div style={{ display:'inline-block', background:'rgba(37,99,235,0.15)', border:'1px solid rgba(37,99,235,0.3)', color:'var(--teal)', fontSize:12, fontWeight:600, padding:'4px 12px', borderRadius:6, marginBottom:28 }}>Last updated: February 1, 2026</div>
        {[
          { h:'1. What Are Cookies', items:['Cookies are small text files stored on your device when you visit our platform','They help us recognize your session and preferences','We use both session cookies (expire when you close the browser) and persistent cookies'] },
          { h:'2. Cookies We Use', items:['Essential cookies: Required for login sessions, security tokens, and CSRF protection','Analytics cookies: Help us understand usage patterns and improve the platform','Preference cookies: Remember your dashboard settings and UI preferences','Performance cookies: Monitor platform response times and error rates'] },
          { h:'3. Third-Party Cookies', items:['Payment processors may set cookies during checkout flows','We do not allow advertising networks to set cookies on our platform','Analytics tools operate under strict data processing agreements'] },
          { h:'4. Managing Cookies', items:['You can disable non-essential cookies in your browser settings','Disabling essential cookies will prevent platform login','You can clear all cookies at any time through your browser'] },
        ].map(sec => (
          <div key={sec.h} style={{ marginBottom:28 }}>
            <h3 style={{ fontSize:16, fontWeight:700, color:'#e2e8f0', marginBottom:10, paddingLeft:12, borderLeft:'3px solid var(--teal)' }}>{sec.h}</h3>
            <ul style={{ paddingLeft:20, display:'flex', flexDirection:'column', gap:7 }}>
              {sec.items.map(it => <li key={it} style={{ fontSize:14, color:'rgba(200,210,230,0.8)', lineHeight:1.65 }}>{it}</li>)}
            </ul>
          </div>
        ))}
      </div>
    ),
  },
  security: {                                                                                                                                                                                                                                     
    title: 'Security',                                                                                                                 
    subtitle: 'How we protect your platform and data',
    icon: <AlertCircle size={22} color="var(--teal)" />,
    body: (
      <div>
        <div style={{ display:'inline-block', background:'rgba(37,99,235,0.15)', border:'1px solid rgba(37,99,235,0.3)', color:'var(--teal)', fontSize:12, fontWeight:600, padding:'4px 12px', borderRadius:6, marginBottom:28 }}>Last updated: February 1, 2026</div>
        {[
          { h:'1. Data Encryption', items:['All data in transit is encrypted using industry-standard TLS protocols','License keys are hashed and salted — we never store plaintext keys','Backups are encrypted end-to-end','Database data is protected at rest using enterprise-grade encryption'] },
          { h:'2. Access Control', items:['Role-based access control (RBAC) enforced at every API endpoint','Multi-factor authentication available for all admin accounts','JWT-based stateless authentication with bcrypt password hashing (salt rounds: 10)','All access attempts are logged in immutable audit trails'] },
          { h:'3. Payment Security', items:['Payment verification is a hard prerequisite for license activation — no payment clearance, no license','No card data is stored on our servers — processed via PCI-DSS compliant Razorpay gateway','Razorpay cryptographic signature verified before any license activates','Webhook signatures are verified cryptographically'] },
          { h:'4. Infrastructure', items:['Hosted on SOC 2 Type II certified cloud infrastructure','99.9% uptime SLA with automatic failover','DDoS protection and rate limiting on all public endpoints','Regular penetration testing by independent third-party auditors'] },
          { h:'5. Incident Response', items:['Security incidents are disclosed within 72 hours per GDPR requirements','We maintain a dedicated security response team','For vulnerability disclosures or security concerns, contact us at: info@averlonworld.com or +91 9892440788'] },
        ].map(sec => (
          <div key={sec.h} style={{ marginBottom:28 }}>
            <h3 style={{ fontSize:16, fontWeight:700, color:'#e2e8f0', marginBottom:10, paddingLeft:12, borderLeft:'3px solid var(--teal)' }}>{sec.h}</h3>
            <ul style={{ paddingLeft:20, display:'flex', flexDirection:'column', gap:7 }}>
              {sec.items.map(it => <li key={it} style={{ fontSize:14, color:'rgba(200,210,230,0.8)', lineHeight:1.65 }}>{it}</li>)}
            </ul>
          </div>
        ))}
      </div>
    ),
  },
};

// ── Pricing icons ─────────────────────────────────────────────────
function StarIcon() { return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>; }
function BoltIcon() { return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>; }
function BuildingIcon() { return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/></svg>; }
function CrownIcon() { return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 20h20M4 20l2-8 6 4 6-4 2 8"/></svg>; }

function PricingSection() {
  const navigate = useNavigate();
  const [billing, setBilling] = useState<'monthly'|'quarterly'|'halfyearly'|'yearly'>('monthly');

  const discounts: Record<string, number> = { monthly:0, quarterly:5, halfyearly:10, yearly:15 };
  const disc = discounts[billing];

  const billingTabs = [
    { key:'monthly', label:'Monthly', badge:'' },
    { key:'quarterly', label:'Quarterly', badge:'-5%' },
    { key:'halfyearly', label:'Half-Yearly', badge:'-10%' },
    { key:'yearly', label:'Yearly', badge:'-15%' },
  ];

  const billingLabel: Record<string,string> = { monthly:'monthly', quarterly:'quarterly', halfyearly:'half-yearly', yearly:'yearly' };
  const billingMult: Record<string,number> = { monthly:1, quarterly:3, halfyearly:6, yearly:12 };

  const plans = [
    {
      key:'starter', name:'Starter', sub:'Best for startups managing initial licensing',
      icon:<StarIcon/>, basePrice:0, btnLabel:'Start Free', btnStyle:'teal' as const,
      popular:false,
      features:[
        'Up to 500 licenses',
        '3 SaaS products',
        'License lifecycle tracking',
        'Manual renewal workflows',
        'Basic analytics dashboard',
        'Role-based access (basic)',
        'Email notifications',
        'Audit logs',
        'Standard reporting',
        'Customer support portal',
      ],
    },
    {
      key:'professional', name:'Professional', sub:'For active SaaS businesses & resellers',
      icon:<BoltIcon/>, basePrice:2999, btnLabel:'Get Professional', btnStyle:'dark' as const,
      popular:true,
      features:[
        'Up to 5,000 licenses',
        'Unlimited SaaS products',
        'Hierarchical distribution (Company → Distributor → CP → Customer)',
        'Payment-gated activation via Razorpay',
        'Automated renewals & expiry workflows',
        'Smart expiry reminders (7 / 3 / 1 day)',
        'Real-time usage & heartbeat monitoring',
        'Advanced analytics & daily summary reports',
        'Partner program onboarding',
        'Priority support (4hr SLA)',
        'Upcoming renewal alerts',
        'In-app alert bell notifications',
      ],
    },
    {
      key:'business', name:'Business', sub:'For enterprises managing multiple product lines',
      icon:<BuildingIcon/>, basePrice:5999, btnLabel:'Upgrade to Business', btnStyle:'teal' as const,
      popular:false,
      features:[
        'Up to 30,000 licenses',
        'Unlimited SaaS products',
        'Full 4-tier hierarchy management',
        'License suspension & reactivation workflows',
        'Suspension request approval system',
        'User limit upgrades (pro-rated)',
        'Auto-renewal with Razorpay payment method',
        'Revenue analytics & license utilization rate',
        'Excel export & custom reports',
        'Permissions control & admin role management',
        'Department-wise & product-wise management',
        'API access (standard)',
        'Priority support',
      ],
    },
    {
      key:'enterprise', name:'Enterprise', sub:'For enterprises & staffing agencies',
      icon:<CrownIcon/>, basePrice:9999, btnLabel:'Contact Sales', btnStyle:'dark' as const,
      popular:false,
      features:[
        'Unlimited licenses',
        'White-label platform options',
        'Custom API integrations & webhooks',
        'Custom ERP Sync',
        'Custom roles & permissions',
        'Bulk license import/export',
        'Dedicated account manager',
        '24/7 phone & priority support',
        'SLA guarantee',
        'Guided onboarding & setup',
        'Cloud-hosted solution (Early Access)',
        'Advanced ML-based analytics (Roadmap)',
      ],
    },
  ];

  function calcPrice(base: number) {
    if (base === 0) return null;
    const discounted = Math.round(base * (1 - disc / 100));
    return discounted;
  }
  function calcTotal(base: number) {
    if (base === 0) return null;
    const discounted = Math.round(base * (1 - disc / 100));
    return discounted * billingMult[billing];
  }

  return (
    <section id="pricing" style={{ padding:'96px 28px', background:'linear-gradient(180deg,#EFF6FF 0%,#F8FAFC 60%,#fff 100%)' }}>
      <style>{`
        .pricing-card { background:#fff; border:1.5px solid #e2e8f0; border-radius:20px; padding:32px 28px; display:flex; flex-direction:column; transition:box-shadow 0.28s,transform 0.28s; position:relative; }
        .pricing-card:hover { box-shadow:0 16px 48px rgba(37,99,235,0.1); }
        .pricing-card.popular { border:2px solid var(--teal); box-shadow:0 20px 60px rgba(37,99,235,0.15); }
        .plan-icon { width:54px; height:54px; border-radius:14px; background:var(--teal); display:flex; align-items:center; justify-content:center; color:#fff; margin-bottom:18px; box-shadow:0 4px 14px rgba(37,99,235,0.3); }
        .billing-tab { padding:8px 16px; border-radius:8px; border:none; font-family:inherit; font-size:13px; font-weight:500; cursor:pointer; transition:all 0.2s; background:transparent; color:#6b7280; display:flex; align-items:center; gap:6px; white-space:nowrap; }
        .billing-tab.active { background:#fff; color:var(--navy); font-weight:600; box-shadow:0 1px 6px rgba(0,0,0,0.1); border-radius:8px; }
        .billing-tab .disc-badge { background:var(--teal-light); color:var(--teal-dark); font-size:11px; font-weight:700; padding:2px 7px; border-radius:999px; border:1px solid var(--teal-mid); }
        .feat-check { display:flex; align-items:flex-start; gap:10px; margin-bottom:10px; }
        .feat-check-icon { width:18px; height:18px; border-radius:50%; border:1.5px solid var(--teal); display:flex; align-items:center; justify-content:center; flex-shrink:0; margin-top:1px; }
        .total-pill { display:inline-flex; align-items:center; background:var(--teal-light); border:1px solid var(--teal-mid); border-radius:999px; padding:4px 14px; font-size:12px; font-weight:600; color:var(--teal-dark); margin-top:10px; }
        .popular-badge { position:absolute; top:-14px; left:50%; transform:translateX(-50%); background:linear-gradient(90deg,var(--teal),var(--teal-dark)); color:#fff; font-size:11.5px; font-weight:700; padding:5px 18px; border-radius:999px; white-space:nowrap; box-shadow:0 3px 12px rgba(37,99,235,0.4); display:flex; align-items:center; gap:5px; }
        .billing-tabs-wrap { display:inline-flex; align-items:center; background:#f0f4f8; border-radius:12px; padding:5px; gap:2px; flex-wrap:wrap; justify-content:center; }
        .pricing-plans-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:20px; align-items:start; }
        @media(max-width:1100px) { .pricing-plans-grid { grid-template-columns:repeat(2,1fr); } }
        @media(max-width:600px) { .pricing-plans-grid { grid-template-columns:1fr; } .billing-tab { padding:7px 10px; font-size:12px; } .pricing-card { padding:24px 18px; } }
      `}</style>

      <div style={{ maxWidth:1320, margin:'0 auto' }}>
        {/* Header */}
        <div style={{ textAlign:'center', marginBottom:44 }}>
          <div style={{ display:'inline-block', background:'var(--teal-light)', color:'var(--teal-dark)', fontSize:11.5, fontWeight:600, letterSpacing:'0.07em', textTransform:'uppercase', padding:'5px 14px', borderRadius:999, border:'1px solid var(--teal-mid)', marginBottom:16 }}>Pricing</div>
          <h2 style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:'clamp(30px,4vw,48px)', fontWeight:800, letterSpacing:'-0.03em', color:'var(--navy)', lineHeight:1.08, marginBottom:14 }}>
            Simple, Transparent Pricing
          </h2>
          <p style={{ fontSize:16.5, color:'var(--text-mid)', marginBottom:12 }}>
            Choose the plan that fits your team. Upgrade anytime as you grow.
          </p>
          {/* FIX #1: GST disclosure added */}
          <p style={{ fontSize:13.5, color:'var(--text-light)', marginBottom:28, display:'flex', alignItems:'center', justifyContent:'center', gap:6 }}>
            <span style={{ display:'inline-flex', alignItems:'center', gap:4, background:'rgba(37,99,235,0.07)', border:'1px solid rgba(37,99,235,0.18)', borderRadius:999, padding:'4px 12px', fontSize:12.5, fontWeight:600, color:'var(--teal-dark)' }}>
              ℹ️ All prices are exclusive of 18% GST, which is applied at checkout
            </span>
          </p>

          {/* Billing toggle */}
          <div className="billing-tabs-wrap">
            {billingTabs.map(tab => (
              <button key={tab.key} className={`billing-tab${billing===tab.key?' active':''}`} onClick={() => setBilling(tab.key as any)}>
                {tab.label}
                {tab.badge && <span className="disc-badge">{tab.badge}</span>}
              </button>
            ))}
          </div>
        </div>

        {/* Plans grid */}
        <div className="pricing-plans-grid">
          {plans.map((plan) => {
            const price = calcPrice(plan.basePrice);
            const total = calcTotal(plan.basePrice);
            const isFree = plan.basePrice === 0 && plan.key === 'starter';
            const isEnterprise = plan.key === 'enterprise';

            return (
              <div key={plan.key} className={`pricing-card${plan.popular?' popular':''}`}>
                {plan.popular && (
                  <div className="popular-badge">
                    <span>⚡</span> Most Popular
                  </div>
                )}

                {/* Icon */}
                <div className="plan-icon">{plan.icon}</div>

                {/* Name */}
                <div style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:20, fontWeight:800, color:'var(--navy)', marginBottom:4 }}>{plan.name}</div>
                <div style={{ fontSize:13, color:'var(--text-light)', marginBottom:20, lineHeight:1.5 }}>{plan.sub}</div>

                {/* Price */}
                {isFree ? (
                  <div style={{ marginBottom:6 }}>
                    <span style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:38, fontWeight:800, color:'var(--teal)' }}>Free</span>
                  </div>
                ) : (
                  <div style={{ marginBottom:4 }}>
                    <span style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:32, fontWeight:800, color:'var(--navy)' }}>Custom Quote</span>
                    <div style={{ fontSize:13, color:'var(--text-light)', marginTop:4 }}>Tailored to your business needs</div>
                  </div>
                )}

                {/* No credit card / total pill */}
                {isFree && <div style={{ fontSize:12, color:'var(--text-light)', marginBottom:20 }}>no credit card required</div>}
                {!isFree && (
                  <div style={{ fontSize:11, color:'var(--text-light)', marginBottom:16 }}>Contact us for pricing details</div>
                )}

                {/* CTA Button */}
                <button
                  onClick={() => navigate('/contact-support')}
                  style={{
                  width:'100%', padding:'13px', borderRadius:10, border:'none',
                  background: plan.btnStyle==='dark' ? 'var(--navy)' : 'var(--teal)',
                  color:'#fff', fontWeight:700, fontSize:15, cursor:'pointer', fontFamily:'inherit',
                  boxShadow: plan.btnStyle==='dark' ? '0 4px 16px rgba(13,31,60,0.25)' : '0 4px 16px rgba(37,99,235,0.3)',
                  transition:'all 0.22s', marginBottom:24,
                }}
                  onMouseEnter={e => { e.currentTarget.style.opacity='0.88'; e.currentTarget.style.transform='translateY(-1px)'; }}
                  onMouseLeave={e => { e.currentTarget.style.opacity='1'; e.currentTarget.style.transform='translateY(0)'; }}
                >
                  {plan.btnLabel}
                </button>

                {/* Divider */}
                <div style={{ height:1, background:'var(--border)', marginBottom:22 }}/>

                {/* Features */}
                <div style={{ flex:1 }}>
                  {plan.features.map(f => (
                    <div key={f} className="feat-check">
                      <div className="feat-check-icon">
                        <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                          <path d="M2 6l3 3 5-5" stroke="var(--teal)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </div>
                      <span style={{ fontSize:13.5, color:'var(--text-mid)', lineHeight:1.5 }}>{f}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Trust strip */}
        <div style={{ marginTop:40, display:'flex', alignItems:'center', justifyContent:'center', gap:32, flexWrap:'wrap' }}>
          {[['🔒','No credit card required for Starter'],['🔄','Cancel anytime'],['💬','Free onboarding call'],['📞','24/7 phone support']].map(([e,t]) => (
            <div key={String(t)} style={{ display:'flex', alignItems:'center', gap:7, fontSize:13.5, color:'var(--text-mid)' }}>
              <span style={{ fontSize:16 }}>{e}</span>{t}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── FAQ grouped accordion ────────────────────────────────────────
const faqCategories = [
  {
    category: 'Technical',
    questions: [
      { q:'What is LMS and how does it work?', a:'LMS (License Management System) is an enterprise-grade SaaS platform that centralizes, automates, and secures software license distribution. It acts as a central authority server for multiple SaaS applications — managing products, license pools, partner distribution, Razorpay payment-gated activation, heartbeat monitoring, and automated renewal workflows from one unified dashboard.' },
      // FIX #5 (FAQ): Added all 7 cron jobs including User Analytics Cron
      { q:'What automated background jobs run in LMS?', a:'LMS runs 7 automated cron jobs: (1) License Activation — every minute, activates queued licenses in near real-time. (2) License Expiry — hourly, expires active licenses past their end date. (3) Expiry Reminder — hourly, sends 7/3/1-day warnings timed to each user\'s peak-activity hour. (4) Auto-Renewal — every 6 hours, charges saved Razorpay payment method 3 days before expiry. (5) Auto-Renewal Reminder — daily at 9 AM, emails users 3 days before auto-renewal. (6) Daily Summary — daily at 6 PM IST, emails admins with a full operational report. (7) User Analytics — daily at midnight, snapshots user statistics for historical trend tracking.' },
      { q:'How does payment-gated license activation work?', a:'When a customer selects a plan, LMS creates a Razorpay order. After the customer completes payment, Razorpay returns a cryptographic signature which LMS verifies using the secret key. Only upon successful verification does the license activate — updating status to ACTIVE, setting activation timestamp and expiry date, and sending a confirmation email. No card data is stored on LMS servers.' },
      { q:'What license states exist in LMS?', a:'LMS tracks 10 license states: Pending (created, awaiting activation trigger), Active (fully activated), Inactive (temporarily unusable), Suspended (disabled by admin or policy), Reactivated (restored from suspended), Upgraded (plan changed to higher tier), Renewed (validity extended), Expired (end date reached), Deactivated (permanently revoked), and Queued (reserved for scheduled future activation). Every state transition is logged with timestamp and initiator.' },
    ],
  },
  {
    category: 'General',
    questions: [
      { q:'What does the 4-tier hierarchy look like?', a:'LMS implements: Company (master owner, creates products and root license pools) → Distributor (regional distributor, manages channel partner network) → Channel Partner (direct customer-facing, manages activations) → Customer (end user, purchases and activates licenses). Each entity owns a license pool, and allocations are validated atomically — a child entity can never exceed parent availability.' },
      { q:'Can I manage multiple SaaS products under one account?', a:'Yes. LMS supports unlimited products under a single account. Each product can have its own independent Starter, Professional, Business, and Enterprise license types with separate pricing, feature limits, validity periods, and billing cycles.' },
      { q:'How do smart expiry reminders work?', a:'LMS calculates each user\'s peak activity hour from the last 30 days of usage data (falling back to 9 AM if unavailable). Expiry reminders for 7-day, 3-day, and 1-day thresholds are sent only when the current server hour matches the user\'s peak hour — maximizing open rates. A database tracking map prevents duplicate reminders within any 24-hour window.' },
    ],
  },
  {
    category: 'Billing & Pricing',
    questions: [
      // FIX #1: Added GST disclosure to billing FAQ answer
      { q:'What billing cycles are available and what discounts apply?', a:'LMS supports four billing cycles: Monthly (0% discount), Quarterly (5% off — basePrice × 3 × 0.95), Half-Yearly (10% off — basePrice × 6 × 0.90), and Yearly (15% off — basePrice × 12 × 0.85). All prices shown are exclusive of 18% GST, which is applied at checkout. You can change your billing cycle at renewal time.' },
      { q:'How are plan upgrades and prorated billing handled?', a:'Upgrades are processed with prorated credit — the system calculates the remaining days on your current plan, applies a credit toward the new plan cost (including 18% GST), creates a new Razorpay transaction, and either activates the upgraded license immediately or queues it for the next billing cycle. All upgrade metadata is stored against the transaction for audit.' },
      { q:'Can I enable auto-renewal?', a:'Yes. Auto-renewal can be toggled on any active direct-purchase license by saving a Razorpay payment method ID. The Auto-Renewal Cron runs every 6 hours and initiates charges 3 days before expiry. A reminder email is sent at 9 AM 3 days before renewal. If the charge fails, an email alert is sent immediately with a retry date.' },
    ],
  },
  {
    category: 'Features & Data',
    questions: [
      { q:'What does the Enterprise plan include?', a:'The Enterprise plan provides unlimited licenses, white-label platform options, custom API integrations, webhook support, Custom ERP Sync, custom roles and permissions, bulk license import/export, a dedicated account manager, 24/7 phone support, SLA guarantee, guided onboarding, and Cloud-hosted solution (Early Access). Contact our sales team to discuss your specific requirements.' },
      // FIX #4: Updated email count from "25+" to "26+" to match documented email functions
      { q:'What email notifications does LMS send?', a:'LMS fires 26 distinct email types covering: license activation/upgrade, expiry reminders (7/3/1 day), license expired, allocation received/confirmed, company allocation notifications, renewal success/failure (manual & auto), auto-renewal reminders, password reset, suspension/reactivation (3-way: customer + allocator + company admin), suspension & reactivation request emails (submitted/approved/rejected), account deactivation/reactivation notifications, partner credentials, user limit upgrades, and daily admin summary at 6 PM IST.' },
      { q:'What security measures protect the platform?', a:'LMS uses JWT + bcrypt authentication (salt rounds: 10) with RBAC on every API endpoint, Razorpay cryptographic signature verification before any license activates, PCI-DSS compliant payment processing (no card data stored), tamper-resistant license keys with device binding, and immutable audit trails for every state transition, transaction, and allocation event.' },
    ],
  },
];

function FaqSection() {
  const [openCat, setOpenCat] = useState<number | null>(0);
  const [openQ, setOpenQ] = useState<string | null>('0-0');

  return (
    <section id="faq" style={{ padding:'96px 28px', background:'#F8FAFC' }}>
      <style>{`
        .faq-cat { border:1.5px solid #e2e8f0; border-radius:16px; overflow:hidden; transition:border-color 0.25s,box-shadow 0.25s; background:#fff; }
        .faq-cat.cat-open { border-color:var(--teal); box-shadow:0 4px 24px rgba(37,99,235,0.08); }
        .faq-cat-btn { width:100%; display:flex; align-items:center; justify-content:space-between; padding:22px 26px; background:transparent; border:none; cursor:pointer; font-family:inherit; gap:12px; transition:background 0.2s; }
        .faq-cat.cat-open .faq-cat-btn { background:rgba(37,99,235,0.03); }
        .cat-chevron { width:34px; height:34px; border-radius:50%; background:var(--teal); display:flex; align-items:center; justify-content:center; flex-shrink:0; transition:transform 0.25s; }
        .cat-chevron.closed { background:#f1f5f9; }
        .faq-cat-body { padding:0 16px 16px; display:flex; flex-direction:column; gap:8px; }
        .faq-q2 { width:100%; display:flex; align-items:center; justify-content:space-between; padding:16px 18px; background:#f8fafc; border:1.5px solid #e8edf5; border-radius:10px; font-family:inherit; font-size:14.5px; font-weight:500; color:#2d3748; cursor:pointer; text-align:left; gap:14px; transition:all 0.22s; }
        .faq-q2.q-open { background:var(--bg-teal); border-color:var(--teal-mid); color:var(--teal-dark); font-weight:600; }
        .faq-q2:hover { border-color:var(--teal-mid); }
        .q-chevron { width:28px; height:28px; border-radius:50%; background:#e2e8f0; display:flex; align-items:center; justify-content:center; flex-shrink:0; transition:all 0.22s; }
        .faq-q2.q-open .q-chevron { background:var(--teal); }
        .faq-ans { padding:0 18px 16px; background:var(--bg-teal); border:1.5px solid var(--teal-mid); border-top:none; border-radius:0 0 10px 10px; }
        .faq-ans-inner { padding-top:14px; font-size:14px; line-height:1.78; color:var(--text-mid); border-left:3px solid var(--teal); padding-left:14px; }
      `}</style>

      <div style={{ maxWidth:860, margin:'0 auto' }}>
        {/* Header */}
        <div style={{ textAlign:'center', marginBottom:52 }}>
          <div style={{ display:'inline-flex', alignItems:'center', gap:6, background:'var(--teal-light)', color:'var(--teal-dark)', fontSize:11.5, fontWeight:600, letterSpacing:'0.07em', textTransform:'uppercase', padding:'5px 14px', borderRadius:999, border:'1px solid var(--teal-mid)', marginBottom:18 }}>
            <HelpCircle size={12}/> FAQ
          </div>
          <h2 style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:'clamp(28px,3.5vw,46px)', fontWeight:800, letterSpacing:'-0.03em', lineHeight:1.08, marginBottom:16 }}>
            <span style={{ color:'var(--navy)' }}>Frequently Asked </span>
            <span style={{ color:'var(--teal)' }}>Questions</span>
          </h2>
          <p style={{ fontSize:16, color:'var(--text-mid)', lineHeight:1.7, maxWidth:520, margin:'0 auto' }}>
            Find answers to common questions about LMS's features, pricing, and implementation.
          </p>
        </div>

        {/* Category accordions */}
        <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
          {faqCategories.map((cat, ci) => {
            const isCatOpen = openCat === ci;
            return (
              <div key={ci} className={`faq-cat${isCatOpen?' cat-open':''}`}>
                {/* Category header */}
                <button className="faq-cat-btn" onClick={() => { setOpenCat(isCatOpen ? null : ci); if (!isCatOpen) setOpenQ(`${ci}-0`); }}>
                  <span style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:16, fontWeight:700, color: isCatOpen ? 'var(--teal-dark)' : 'var(--navy)' }}>{cat.category}</span>
                  <div className={`cat-chevron${isCatOpen?'':' closed'}`}>
                    {isCatOpen
                      ? <ChevronUp size={16} color="#fff"/>
                      : <ChevronDown size={16} color="#64748b"/>}
                  </div>
                </button>

                {/* Questions */}
                {isCatOpen && (
                  <div className="faq-cat-body">
                    {cat.questions.map((faq, qi) => {
                      const key = `${ci}-${qi}`;
                      const isOpen = openQ === key;
                      return (
                        <div key={qi}>
                          <button
                            className={`faq-q2${isOpen?' q-open':''}`}
                            onClick={() => setOpenQ(isOpen ? null : key)}
                          >
                            <span style={{ flex:1 }}>{faq.q}</span>
                            <div className="q-chevron">
                              {isOpen
                                ? <ChevronUp size={13} color="#fff"/>
                                : <ChevronDown size={13} color="#64748b"/>}
                            </div>
                          </button>
                          {isOpen && (
                            <div className="faq-ans">
                              <div className="faq-ans-inner">{faq.a}</div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ── GSAP Typewriter Loader — Premium Edition ─────────────────────────────────
function GSAPTypewriterLoader() {
  const containerRef = useRef<HTMLDivElement>(null);
  const glowRef      = useRef<HTMLDivElement>(null);
  const poweredRef   = useRef<HTMLSpanElement>(null);
  const brandRef     = useRef<HTMLSpanElement>(null);
  const cursorRef    = useRef<HTMLSpanElement>(null);
  const lineRef      = useRef<HTMLDivElement>(null);
  const taglineRef   = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const POWERED = 'Powered by ';
    const BRAND   = 'Averlon';

    if (poweredRef.current) poweredRef.current.textContent = '';
    if (brandRef.current)   brandRef.current.textContent   = '';

    const tl = gsap.timeline({ defaults: { ease: 'none' } });

    tl.fromTo(containerRef.current,
      { opacity: 0 },
      { opacity: 1, duration: 0.6, ease: 'power2.inOut' }
    );
    tl.fromTo(glowRef.current,
      { opacity: 0, scale: 0.6 },
      { opacity: 1, scale: 1, duration: 0.9, ease: 'power2.out' },
      '-=0.4'
    );
    tl.fromTo(lineRef.current,
      { scaleX: 0 },
      { scaleX: 1, duration: 0.7, ease: 'power3.inOut' },
      '-=0.7'
    );
    POWERED.split('').forEach((char) => {
      tl.call(() => {
        if (poweredRef.current) poweredRef.current.textContent += char;
      }, [], '+=0.055');
    });
    tl.call(() => {}, [], '+=0.2');
    BRAND.split('').forEach((char) => {
      tl.call(() => {
        if (brandRef.current) brandRef.current.textContent += char;
      }, [], '+=0.08');
    });
    tl.fromTo(taglineRef.current,
      { opacity: 0, y: 10 },
      { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' },
      '+=0.3'
    );
    tl.to(cursorRef.current,
      { opacity: 0, duration: 0.5, ease: 'power1.inOut', repeat: 3, yoyo: true },
      '+=0.3'
    );
    tl.to(containerRef.current,
      { opacity: 0, duration: 0.7, ease: 'power2.inOut' },
      '+=3'
    );
    tl.to(containerRef.current,
  { opacity: 0, duration: 0.8, ease: 'power2.inOut' }
);

    return () => { tl.kill(); };
  }, []);

  return (
    <div ref={containerRef} style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      background: 'linear-gradient(135deg, #060D1A 0%, #0B1628 50%, #0D1F3C 100%)',
      opacity: 0,
    }}>
      <div ref={glowRef} style={{
        position: 'absolute', width: '700px', height: '400px', borderRadius: '50%',
        background: 'radial-gradient(ellipse, rgba(11,94,215,0.12) 0%, rgba(30,136,229,0.05) 40%, transparent 70%)',
        pointerEvents: 'none', filter: 'blur(20px)',
      }} />
      <div style={{
        position: 'absolute', bottom: '20%', right: '20%',
        width: '300px', height: '200px', borderRadius: '50%',
        background: 'radial-gradient(ellipse, rgba(96,165,250,0.06) 0%, transparent 70%)',
        pointerEvents: 'none', filter: 'blur(30px)',
      }} />
      <div style={{ position: 'relative', textAlign: 'center', padding: '0 24px' }}>
        <div style={{
          fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
          fontSize: 'clamp(24px, 3.5vw, 42px)', fontWeight: 300,
          letterSpacing: '0.06em', lineHeight: 1.3, whiteSpace: 'nowrap',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <span ref={poweredRef} style={{ color: '#475569', fontWeight: 300, letterSpacing: '0.08em' }} />
          <span ref={brandRef} style={{
            background: 'linear-gradient(135deg, #93C5FD 0%, #DBEAFE 50%, #FFFFFF 100%)',
            WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            fontWeight: 700, letterSpacing: '0.04em',
          }} />
          <span ref={cursorRef} style={{
            display: 'inline-block', width: '1.5px', height: '0.9em',
            backgroundColor: '#60A5FA', marginLeft: '4px',
            verticalAlign: 'middle', borderRadius: '1px',
            boxShadow: '0 0 8px rgba(96,165,250,0.6)',
            animation: 'premiumBlink 1.1s ease-in-out infinite',
          }} />
        </div>
        <div ref={lineRef} style={{
          marginTop: '16px', height: '1px',
          background: 'linear-gradient(90deg, transparent 0%, rgba(96,165,250,0.3) 20%, rgba(147,197,253,0.7) 50%, rgba(96,165,250,0.3) 80%, transparent 100%)',
          transform: 'scaleX(0)', transformOrigin: 'center',
        }} />
        <p ref={taglineRef} style={{
          marginTop: '20px', fontSize: 'clamp(11px, 1.2vw, 13px)',
          color: '#1E3A5F', letterSpacing: '0.25em', textTransform: 'uppercase',
          fontWeight: 500, opacity: 0,
          fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
        }}>
          Empowering Businesses with Strength
        </p>
      </div>
      <style>{`@keyframes premiumBlink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }`}</style>
    </div>
  );
}

export default function App() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeFeature, setActiveFeature] = useState(0);
  const navigate = useNavigate();
  const [activeNav, setActiveNav] = useState('home');
  const [legalModal, setLegalModal] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 4200);
    return () => clearTimeout(timer);
  }, []);

  const DASHBOARD_URL = 'https://lisence-system-1.onrender.com';

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 10);
      const sections = ['home','features','how-it-works','why-us','pricing','faq'];
      for (const id of [...sections].reverse()) {
        const el = document.getElementById(id);
        if (el && window.scrollY >= el.offsetTop - 100) { setActiveNav(id); break; }
      }
    };
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = legalModal ? 'hidden' : '';
  }, [legalModal]);

  const scrollTo = (id: string) => {
    setMobileOpen(false);
    if (id === 'contact') { navigate('/contact-support'); return; }
    const el = document.getElementById(id);
    if (el) {
      const offset = 74;
      const top = el.getBoundingClientRect().top + window.scrollY - offset;
      window.scrollTo({ top, behavior:'smooth' });
    }
  };

  const navItems = [
    { label: 'Home', id: 'home' },
    { label: 'Features', id: 'features' },
    { label: 'How it Works', id: 'how-it-works' },
    { label: 'Why Us', id: 'why-us' },
    { label: 'Pricing', id: 'pricing' },
    { label: 'FAQ', id: 'faq' },
    { label: 'Contact Support', id: 'contact' },
  ];

  const features = [
    { icon: <RefreshCw size={20}/>, title:'License Lifecycle Management', description:'Tracks every license state — Pending, Active, Inactive, Suspended, Reactivated, Upgraded, Renewed, Expired, Deactivated, and Queued — with automated cron jobs running every minute and every hour.', metric:'10', label:'States' },
    { icon: <Layers size={20}/>, title:'Multi-Product Management', description:'Define unlimited SaaS products with independent license types, plan configurations (Starter/Professional/Business/Enterprise), pricing tiers, feature limits, and billing cycles.', metric:'∞', label:'Products' },
    { icon: <Users size={20}/>, title:'4-Tier Hierarchical Distribution', description:'Company → Distributor → Channel Partner → Customer. Each entity owns a license pool, allocation is atomic, validated against parent availability, and fully logged with timestamp and audit trail.', metric:'4', label:'Tiers' },
    { icon: <Shield size={20}/>, title:'Payment-Gated Activation', description:'Razorpay integration ensures licenses activate only after cryptographic signature verification. No card data stored on LMS servers — PCI-DSS compliant via Razorpay gateway.', metric:'0', label:'Breaches' },
    { icon: <Activity size={20}/>, title:'Heartbeat & Usage Tracking', description:'Client software sends periodic heartbeat signals confirming active usage. Missed heartbeats mark licenses inactive. Tracks API calls, active sessions, storage, and feature consumption per plan.', metric:'24/7', label:'Monitoring' },
    { icon: <Zap size={20}/>, title:'Automated Renewal & Cron Engine', description:'7 background jobs run on schedules from every-minute to daily — handling expiry, queued activation, smart reminders at user peak-activity hours, auto-renewal charges, and daily summary emails.', metric:'7', label:'Cron Jobs' },
  ];

  const modal = legalModal ? legalContent[legalModal] : null;

  return (
    <div style={{ minHeight:'100vh', background:'#fff', fontFamily:"'Inter',system-ui,sans-serif", color:'#0F172A', overflowX:'hidden' }}>
      {loading && <GSAPTypewriterLoader />}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap');
        *, *::before, *::after { box-sizing:border-box; margin:0; padding:0; }
        html { overflow-x:hidden; }
        :root {
          --teal:#2563EB; --teal-dark:#1E40AF; --teal-light:#EFF6FF; --teal-mid:#BFDBFE;
          --navy:#0F172A; --navy2:#1E3A5F; --text:#0F172A; --text-mid:#475569;
          --text-light:#94A3B8; --border:#E2E8F0; --bg-soft:#F8FAFC; --bg-teal:#EFF6FF;
        }
        a { text-decoration:none; color:inherit; }

        /* ─── Navbar ─── */
        .navbar-glass {
          position:fixed!important; top:0; left:0; right:0; z-index:200;
          background:rgba(255,255,255,0.75);
          backdrop-filter:blur(20px) saturate(180%);
          -webkit-backdrop-filter:blur(20px) saturate(180%);
          border-bottom:1px solid rgba(37,99,235,0.12);
          transition:background 0.35s,box-shadow 0.35s;
        }
        .navbar-glass.scrolled {
          background:rgba(255,255,255,0.92);
          box-shadow:0 4px 32px rgba(0,0,0,0.08),0 1px 0 rgba(37,99,235,0.1);
        }
        .nav-link { font-size:14px; font-weight:500; color:#4b5563; cursor:pointer; padding:6px 2px; position:relative; white-space:nowrap; background:none; border:none; font-family:inherit; transition:color 0.2s; }
        .nav-link::after { content:''; position:absolute; bottom:-2px; left:0; right:0; height:2px; background:var(--teal); transform:scaleX(0); transition:transform 0.22s; border-radius:99px; }
        .nav-link:hover,.nav-link.active { color:var(--teal-dark); }
        .nav-link.active::after,.nav-link:hover::after { transform:scaleX(1); }
        .nav-dot { width:5px; height:5px; border-radius:50%; background:var(--teal); position:absolute; bottom:-8px; left:50%; transform:translateX(-50%) scale(0); transition:transform 0.22s; }
        .nav-link.active .nav-dot { transform:translateX(-50%) scale(1); }
        .btn-login { background:transparent; color:var(--text); border:1.5px solid rgba(37,99,235,0.3); padding:9px 22px; border-radius:8px; font-size:14px; font-weight:500; cursor:pointer; transition:all 0.22s; font-family:inherit; white-space:nowrap; }
        .btn-login:hover { border-color:var(--teal); color:var(--teal-dark); background:var(--teal-light); }
        .btn-book { background:linear-gradient(135deg,var(--teal),var(--teal-dark)); color:#fff; border:none; padding:9px 22px; border-radius:999px; font-size:14px; font-weight:600; cursor:pointer; transition:all 0.22s; font-family:inherit; white-space:nowrap; box-shadow:0 2px 16px rgba(37,99,235,0.35); }
        .btn-book:hover { box-shadow:0 6px 24px rgba(37,99,235,0.5); transform:translateY(-1px) scale(1.02); }

        /* ─── Buttons ─── */
        .btn-hero { background:linear-gradient(135deg,var(--teal),var(--teal-dark)); color:#fff; border:none; padding:15px 34px; border-radius:12px; font-size:15px; font-weight:600; cursor:pointer; transition:all 0.28s; display:inline-flex; align-items:center; justify-content:center; gap:9px; font-family:inherit; box-shadow:0 4px 24px rgba(37,99,235,0.35),inset 0 1px 0 rgba(255,255,255,0.2); position:relative; overflow:hidden; white-space:nowrap; }
        .btn-hero::before { content:''; position:absolute; inset:0; background:linear-gradient(135deg,rgba(255,255,255,0.15),transparent); opacity:0; transition:opacity 0.25s; }
        .btn-hero:hover { transform:translateY(-2px); box-shadow:0 10px 36px rgba(37,99,235,0.45); }
        .btn-hero:hover::before { opacity:1; }
        .btn-ghost { background:rgba(255,255,255,0.8); backdrop-filter:blur(8px); color:var(--navy); border:1.5px solid rgba(13,31,60,0.15); padding:14px 28px; border-radius:12px; font-size:15px; font-weight:600; cursor:pointer; transition:all 0.22s; font-family:inherit; display:inline-flex; align-items:center; justify-content:center; gap:8px; white-space:nowrap; }
        .btn-ghost:hover { border-color:var(--teal); color:var(--teal-dark); background:#fff; box-shadow:0 4px 16px rgba(37,99,235,0.15); }

        /* ─── Animations ─── */
        @keyframes float1 { 0%,100%{transform:translateY(0) rotate(0deg)} 50%{transform:translateY(-18px) rotate(5deg)} }
        @keyframes float2 { 0%,100%{transform:translateY(0) rotate(0deg)} 50%{transform:translateY(14px) rotate(-4deg)} }
        @keyframes float3 { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-10px)} }
        @keyframes slide-in-r { from{opacity:0;transform:translateX(40px)} to{opacity:1;transform:translateX(0)} }
        @keyframes fade-up { from{opacity:0;transform:translateY(22px)} to{opacity:1;transform:translateY(0)} }
        @keyframes modal-in { from{opacity:0;transform:scale(0.96) translateY(12px)} to{opacity:1;transform:scale(1) translateY(0)} }
        @keyframes ticker { 0%{transform:translateX(0)} 100%{transform:translateX(-50%)} }
        .orb-float1 { animation:float1 6s ease-in-out infinite; }
        .orb-float2 { animation:float2 8s ease-in-out infinite; }
        .orb-float3 { animation:float3 5s ease-in-out infinite 1s; }
        .hero-card { animation:slide-in-r 0.7s 0.3s ease both; }
        .ticker-track { display:flex; animation:ticker 22s linear infinite; width:max-content; }
        .ticker-track:hover { animation-play-state:paused; }
        .fade-up { animation:fade-up 0.65s ease forwards; }
        .fade-up-2 { animation:fade-up 0.65s 0.15s ease both; }
        .fade-up-3 { animation:fade-up 0.65s 0.28s ease both; }
        .modal-box { animation:modal-in 0.28s ease forwards; }

        /* ─── Misc shared components ─── */
        .sec-label { display:inline-block; background:var(--teal-light); color:var(--teal-dark); font-size:11.5px; font-weight:600; letter-spacing:0.07em; text-transform:uppercase; padding:5px 13px; border-radius:999px; border:1px solid var(--teal-mid); margin-bottom:14px; }
        .step-card { background:#fff; border:1.5px solid var(--border); border-radius:20px; padding:32px 28px; transition:all 0.3s; position:relative; overflow:hidden; }
        .step-card::before { content:''; position:absolute; top:0; left:0; right:0; height:3px; background:linear-gradient(90deg,var(--teal),var(--teal-dark)); transform:scaleX(0); transform-origin:left; transition:transform 0.3s; }
        .step-card:hover { border-color:var(--teal); box-shadow:0 12px 40px rgba(37,99,235,0.12); transform:translateY(-4px); }
        .step-card:hover::before { transform:scaleX(1); }
        .footer-link { font-size:14px; color:rgba(180,200,220,0.7); background:none; border:none; cursor:pointer; text-align:left; padding:0; font-family:inherit; transition:color 0.2s; display:flex; align-items:center; gap:8px; }
        .footer-link:hover { color:var(--teal); }
        .footer-link-icon { color:var(--teal); flex-shrink:0; }
        ::-webkit-scrollbar { width:5px; }
        ::-webkit-scrollbar-track { background:#f7fafc; }
        ::-webkit-scrollbar-thumb { background:var(--teal-mid); border-radius:99px; }

        /* ─── Layout grid classes ─── */
        .hero-grid { display:grid; grid-template-columns:1fr 1fr; gap:64px; align-items:center; }
        .fgrid-4 { display:grid; grid-template-columns:repeat(4,1fr); gap:18px; margin-bottom:18px; }
        .feat-banner-inner { display:flex; align-items:center; justify-content:space-between; gap:28px; flex-wrap:wrap; }
        .feat-banner-jobs { display:grid; grid-template-columns:1fr 1fr; gap:10px; flex-shrink:0; }
        .hiw-steps { display:grid; grid-template-columns:repeat(4,1fr); gap:24px; margin-bottom:64px; }
        .hiw-flow { display:grid; grid-template-columns:repeat(5,1fr); border-radius:20px; overflow:hidden; }
        .hiw-auto { display:grid; grid-template-columns:1fr 1fr; gap:40px; align-items:center; }
        .why-stats { display:grid; grid-template-columns:repeat(5,1fr); border-radius:24px; overflow:hidden; border:1px solid rgba(37,99,235,0.15); margin-bottom:24px; }
        .why-cards { display:grid; grid-template-columns:repeat(3,1fr); gap:16px; margin-bottom:16px; }
        .why-bottom { display:grid; grid-template-columns:1.4fr 1fr; gap:16px; }
        .why-compare-rows { display:flex; flex-direction:column; gap:0; }
        .why-compare-row { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin-bottom:8px; }
        .footer-grid { display:grid; grid-template-columns:2fr 1.2fr 1.2fr 1.5fr; gap:48px; margin-bottom:48px; }

        @media (max-width:1024px) {
          .hero-grid { grid-template-columns:1fr; gap:32px; }
          .hero-grid > .fade-up { display:flex; flex-direction:column; align-items:center; text-align:center; }
          .hero-grid > .fade-up p { max-width:100% !important; }
          .hero-card { width:100%; max-width:520px; margin:0 auto; }
          .fgrid-4 { grid-template-columns:repeat(2,1fr); }
          .hiw-steps { grid-template-columns:repeat(2,1fr); gap:18px; margin-bottom:40px; }
          .hiw-flow { grid-template-columns:repeat(3,1fr); }
          .hiw-auto { grid-template-columns:1fr; gap:28px; }
          .why-stats { grid-template-columns:repeat(3,1fr); }
          .why-cards { grid-template-columns:repeat(2,1fr); }
          .why-bottom { grid-template-columns:1fr; }
          .footer-grid { grid-template-columns:1fr 1fr; gap:36px; }
          .feat-banner-jobs { grid-template-columns:repeat(3,1fr); }
        }

        @media (max-width:768px) {
          .hide-m { display:none !important; }
          .show-m { display:flex !important; }
          .hide-arrow { display:none !important; }
          section { padding-left:20px !important; padding-right:20px !important; }
          .announce-banner { flex-direction:column; gap:4px !important; padding:10px 16px !important; font-size:12px !important; text-align:center; }
          .hero-grid { grid-template-columns:1fr; gap:24px; }
          .hero-grid > .fade-up { display:flex; flex-direction:column; align-items:center; text-align:center; }
          .hero-grid > .fade-up p { max-width:100% !important; }
          .hero-card { width:100%; max-width:420px; margin:0 auto; }
          .fgrid-4 { grid-template-columns:1fr 1fr; gap:12px; margin-bottom:12px; }
          .feat-banner-inner { flex-direction:column; align-items:flex-start; }
          .feat-banner-jobs { grid-template-columns:1fr 1fr; width:100%; }
          .hiw-steps { grid-template-columns:1fr; gap:16px; margin-bottom:28px; }
          .hiw-flow { grid-template-columns:repeat(2,1fr); padding:20px 16px !important; gap:12px; }
          .hiw-auto { grid-template-columns:1fr; gap:20px; padding:24px 20px !important; }
          .why-stats { grid-template-columns:repeat(2,1fr); border-radius:16px; }
          .why-stats > div { border-right:none !important; border-bottom:1px solid rgba(255,255,255,0.06) !important; }
          .why-stats > div:nth-child(odd) { border-right:1px solid rgba(255,255,255,0.06) !important; }
          .why-stats > div:last-child { border-bottom:none !important; border-right:none !important; }
          .why-stats > div:nth-last-child(2):nth-child(odd) { border-bottom:none !important; }
          .why-cards { grid-template-columns:1fr; }
          .why-bottom { grid-template-columns:1fr; }
          .why-compare-header { display:none !important; }
          .why-compare-row { grid-template-columns:1fr !important; gap:8px !important; }
          .why-compare-row > div:last-child { display:none !important; }
          .why-scale-tags { flex-wrap:wrap !important; gap:6px !important; }
          .why-scale-tags span { font-size:10px !important; padding:3px 8px !important; }
          .why-v2-card { padding:20px 18px !important; }
          .why-alert-inner { flex-direction:column !important; align-items:flex-start !important; gap:12px !important; }
          .footer-grid { grid-template-columns:1fr 1fr; gap:28px; }
        }

        @media (max-width:480px) {
          .btn-hero,.btn-ghost { width:100% !important; }
          .hero-card { max-width:100%; }
          .fgrid-4 { grid-template-columns:1fr; gap:12px; }
          .feat-banner-jobs { grid-template-columns:1fr; }
          .hiw-flow { grid-template-columns:1fr; }
          .why-stats { grid-template-columns:repeat(2,1fr); }
          .why-stats > div:nth-child(odd) { border-right:1px solid rgba(255,255,255,0.06) !important; }
          .footer-grid { grid-template-columns:1fr; gap:24px; }
          .fcard-title { font-size:14px !important; }
          .why-cards { grid-template-columns:1fr; }
          .why-bottom { grid-template-columns:1fr; }
          .why-v2-card { padding:18px 16px !important; }
          .why-stats > div { padding:20px 12px !important; }
          .why-stats-val { font-size:26px !important; }
          .why-compare-row { grid-template-columns:1fr !important; }
          .why-compare-row > div:last-child { display:none !important; }
        }

        @media (min-width:769px) {
          .show-m { display:none !important; }
        }
      `}</style>

      {/* ── LEGAL MODAL ── */}
      {legalModal && modal && (
        <div style={{ position:'fixed', inset:0, zIndex:500, background:'rgba(5,12,25,0.85)', backdropFilter:'blur(8px)', display:'flex', alignItems:'flex-start', justifyContent:'center', padding:'40px 16px', overflowY:'auto' }}
          onClick={(e) => { if (e.target === e.currentTarget) setLegalModal(null); }}>
          <div className="modal-box" style={{ background:'#0F172A', border:'1px solid rgba(37,99,235,0.2)', borderRadius:18, width:'100%', maxWidth:720, boxShadow:'0 32px 80px rgba(0,0,0,0.5)' }}>
            <div style={{ padding:'28px 32px 24px', borderBottom:'1px solid rgba(255,255,255,0.08)', display:'flex', alignItems:'flex-start', justifyContent:'space-between', gap:16 }}>
              <div style={{ display:'flex', alignItems:'center', gap:16 }}>
                <div style={{ width:48, height:48, borderRadius:12, background:'rgba(37,99,235,0.15)', border:'1px solid rgba(37,99,235,0.25)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                  {modal.icon}
                </div>
                <div>
                  <h2 style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:22, fontWeight:800, color:'#fff', marginBottom:4 }}>{modal.title}</h2>
                  <p style={{ fontSize:13.5, color:'rgba(180,200,220,0.6)' }}>{modal.subtitle}</p>
                </div>
              </div>
              <button onClick={() => setLegalModal(null)} style={{ width:36, height:36, borderRadius:'50%', background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.1)', display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', flexShrink:0, color:'rgba(200,210,220,0.7)', transition:'all 0.2s' }}>
                <X size={16} />
              </button>
            </div>
            <div style={{ padding:'28px 32px', maxHeight:'60vh', overflowY:'auto' }}>
              {modal.body}
            </div>
            <div style={{ padding:'20px 32px', borderTop:'1px solid rgba(255,255,255,0.08)', display:'flex', justifyContent:'flex-end' }}>
              <button onClick={() => setLegalModal(null)} className="btn-book" style={{ borderRadius:8, padding:'10px 28px', fontSize:14 }}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* ── MOBILE MENU ── */}
      {mobileOpen && (
        <div style={{ position:'fixed', inset:0, zIndex:300, background:'rgba(255,255,255,0.98)', backdropFilter:'blur(12px)', display:'flex', flexDirection:'column', padding:'20px 24px' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:32 }}>
            <div style={{ display:'flex', alignItems:'center', gap:9 }}>
              <img src={logoImage} alt="Licentic" style={{ height:'36px', width:'auto', objectFit:'contain', display:'block' }} />
            </div>
            <button onClick={() => setMobileOpen(false)} style={{ background:'none', border:'none', cursor:'pointer', color:'var(--text-mid)' }}><X size={24}/></button>
          </div>
          <div style={{ display:'flex', flexDirection:'column', gap:2, flex:1 }}>
            {navItems.map(item => (
              <button key={item.id} onClick={() => scrollTo(item.id)} style={{ padding:'14px 16px', border:'none', borderBottom:'1px solid var(--border)', background:'none', fontSize:16, fontWeight:500, color:activeNav===item.id?'var(--teal-dark)':'var(--text)', textAlign:'left', cursor:'pointer', fontFamily:'inherit' }}>{item.label}</button>
            ))}
          </div>
          <div style={{ display:'flex', alignItems:'center', gap:8, padding:'16px 0', borderBottom:'1px solid var(--border)', marginBottom:20 }}>
            <Phone size={14} color="var(--teal)"/>
            <div>
              <div style={{ fontSize:14, fontWeight:600, color:'var(--navy)' }}>+91 9892440788</div>
              <div style={{ fontSize:11, color:'var(--text-light)' }}>We work 24/7</div>
            </div>
          </div>
          
        </div>
      )}

      {/* ── NAVBAR ── */}
      <nav className={`navbar-glass${scrolled?' scrolled':''}`}>
        <div style={{ maxWidth:1280, margin:'0 auto', padding:'0 32px', height:66, display:'flex', alignItems:'center', gap:0 }}>
          <div style={{ display:'flex', alignItems:'center', gap:10, flexShrink:0, marginRight:36 }}>
            <img src={logoImage} alt="Licentic" style={{ height:'48px', width:'auto', objectFit:'contain', display:'block' }} />
</div>
          <div className="hide-m" style={{ display:'flex', alignItems:'center', gap:4, flex:1 }}>
            {navItems.map(item => (
              <button key={item.id} onClick={() => scrollTo(item.id)}
                style={{ position:'relative', padding:'8px 14px', background:'none', border:'none', cursor:'pointer', fontFamily:'inherit', fontSize:14, fontWeight:500, color: activeNav===item.id ? 'var(--teal-dark)' : '#4b5563', borderRadius:8, transition:'all 0.2s', backgroundColor: activeNav===item.id ? 'rgba(37,99,235,0.08)' : 'transparent' }}
                onMouseEnter={e => { if(activeNav !== item.id)(e.currentTarget as HTMLButtonElement).style.backgroundColor='rgba(37,99,235,0.05)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = activeNav===item.id?'rgba(37,99,235,0.08)':'transparent'; }}
              >
                {item.label}
                {activeNav===item.id && <div className="nav-dot"/>}
              </button>
            ))}
          </div>

          <div className="hide-m" style={{ display:'flex', alignItems:'center', gap:16, flexShrink:0 }}>
            <div style={{ display:'flex', alignItems:'center', gap:8, background:'rgba(37,99,235,0.07)', border:'1px solid rgba(37,99,235,0.18)', borderRadius:10, padding:'7px 13px' }}>
              <div style={{ width:28, height:28, borderRadius:7, background:'var(--teal)', display:'flex', alignItems:'center', justifyContent:'center' }}><Phone size={13} color="#fff"/></div>
              <div>
                <div style={{ fontSize:12.5, fontWeight:700, color:'var(--navy)', lineHeight:1.2 }}>+91 9892440788</div>
                
              </div>
            </div>
            <div style={{ width:1, height:28, background:'var(--border)' }}/>
            <button className="btn-login" onClick={() => window.location.href = DASHBOARD_URL}>Login</button>
            
          </div>

          <div className="show-m" style={{ marginLeft:'auto' }}>
            <button onClick={() => setMobileOpen(true)} style={{ width:40, height:40, borderRadius:10, background:'rgba(37,99,235,0.08)', border:'1px solid rgba(37,99,235,0.2)', display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', color:'var(--teal-dark)' }}><Menu size={20}/></button>
          </div>
        </div>
      </nav>

      {/* Announcement banner */}
      <div className="announce-banner" style={{ background:'linear-gradient(90deg,#0F172A 0%,#1E3A5F 50%,#0F172A 100%)', padding:'7px 28px', textAlign:'center', fontSize:13, fontWeight:500, color:'#ffffff', letterSpacing:'0.01em', display:'flex', alignItems:'center', justifyContent:'center', gap:8, marginTop:66 }}>
        <strong style={{ color:'#ffffff' }}>Empowering Businesses with Strength,</strong>&nbsp;Backed by Reliability, and Grounded in Stability.
      </div>

      {/* ══════════════════════════════════════
          HERO
      ══════════════════════════════════════ */}
      <style>{`
        /* ── Hero responsive overrides ── */
        .hero-section {
          display: flex;
          flex-direction: column;
          background: linear-gradient(160deg,#EFF6FF 0%,#F0F7FF 30%,#fff 55%,#F8FAFC 100%);
          position: relative;
          padding-top: 40px;
          padding-bottom: 60px;
        }
        .hero-grid-wrap {
          max-width: 1280px;
          margin: 0 auto;
          padding: 0 32px;
          width: 100%;
          position: relative;
          zIndex: 1;
        }
        /* Badge chips: pull inward on mobile so they don't overflow */
        .hero-badge-chip { position:absolute; z-index:10; background:#fff; border:1.5px solid var(--border); border-radius:14px; padding:10px 16px; box-shadow:0 8px 28px rgba(0,0,0,0.1); display:flex; align-items:center; gap:10px; }
        .hero-badge-top  { top:0; left:0; bottom:10 }
        .hero-badge-bot  { bottom:0; right:0; }

        @media (max-width:1024px) {
          .hero-section { padding-top:72px; padding-bottom:48px; }
          .hero-grid-wrap { padding:0 24px; }
          .hero-badge-top { top:8px; left:8px; }
          .hero-badge-bot { bottom:8px; right:8px; }
        }
        @media (max-width:768px) {
          .hero-section { padding-top:64px; padding-bottom:40px; }
          .hero-grid-wrap { padding:0 16px; }
        }
        @media (max-width:480px) {
          .hero-section { padding-top:22px; padding-bottom:32px; }
          .hero-badge-chip { display:none !important; }
        }
      `}</style>

      <section id="home" className="hero-section">

        <div style={{ position:'absolute', inset:0, pointerEvents:'none', zIndex:0 }}>
          <svg style={{ position:'absolute', inset:0, width:'100%', height:'100%', opacity:0.025 }} xmlns="http://www.w3.org/2000/svg">
            <defs><pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M 48 0 L 0 0 0 48" fill="none" stroke="#2563EB" strokeWidth="1"/></pattern></defs>
            <rect width="100%" height="100%" fill="url(#grid)"/>
          </svg>
        </div>

        <div className="hero-grid hero-grid-wrap">
          <div className="fade-up">
            <div style={{ display:'inline-flex', alignItems:'center', gap:8, background:'linear-gradient(135deg,rgba(37,99,235,0.12),rgba(37,99,235,0.06))', border:'1px solid rgba(37,99,235,0.3)', borderRadius:999, padding:'6px 16px 6px 8px', marginBottom:24 }}>
              <div style={{ width:22, height:22, borderRadius:'50%', background:'var(--teal)', display:'flex', alignItems:'center', justifyContent:'center' }}><Zap size={11} color="#fff"/></div>
              <span style={{ fontSize:12.5, fontWeight:600, color:'var(--teal-dark)', letterSpacing:'0.03em' }}>Enterprise License Management Platform</span>
            </div>

            <h1 style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:'clamp(30px,4.8vw,62px)', fontWeight:800, lineHeight:1.08, letterSpacing:'-0.035em', color:'var(--navy)', marginBottom:18 }}>
              Centralized<br/>
              <span style={{ position:'relative', display:'inline-block' }}>
                <span style={{ background:'linear-gradient(135deg,var(--teal) 0%,#3B82F6 50%,var(--teal-dark) 100%)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>Software Licenses</span>
                <svg style={{ position:'absolute', bottom:-6, left:0, width:'100%' }} height="6" viewBox="0 0 300 6" preserveAspectRatio="none">
                  <path d="M0 3 Q37.5 0 75 3 Q112.5 6 150 3 Q187.5 0 225 3 Q262.5 6 300 3" fill="none" stroke="url(#sq)" strokeWidth="2.5" strokeLinecap="round"/>
                  <defs><linearGradient id="sq" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#2563EB"/><stop offset="100%" stopColor="#1E40AF"/></linearGradient></defs>
                </svg>
              </span>
              <br/>Control, Automated.
            </h1>

            <p style={{ fontSize:16, lineHeight:1.75, color:'var(--text-mid)', marginBottom:28, maxWidth:490 }}>
              One platform to distribute, activate, renew, and monitor software licenses across your entire 4-tier partner network — powered by Razorpay, 7 automated cron jobs, and real-time heartbeat monitoring.
            </p>

            

            <div style={{ display:'flex', alignItems:'center', gap:18, flexWrap:'wrap' }}>
              {[
                { icon:<Shield size={13}/>, label:'Payment-gated activation' },
                { icon:<Lock size={13}/>, label:'JWT + bcrypt security' },
                { icon:<CheckCircle2 size={13}/>, label:'99.9% uptime SLA' },
              ].map((t,i) => (
                <div key={i} style={{ display:'flex', alignItems:'center', gap:6, color:'var(--text-mid)', fontSize:12.5, fontWeight:500 }}>
                  <span style={{ color:'var(--teal)' }}>{t.icon}</span>
                  {t.label}
                </div>
              ))}
            </div>
          </div>

          {/* Dashboard card — visible on all screen sizes */}
          <div className="hero-card" style={{ position:'relative', paddingTop:18, paddingBottom:18 }}>
            {/* Badge: top-left */}
            <div className="hero-badge-chip hero-badge-top orb-float3" style={{ top: '-30px', left: '6px' }}>
              <div style={{ width:32, height:32, borderRadius:8, background:'linear-gradient(135deg,#48bb78,#38a169)', display:'flex', alignItems:'center', justifyContent:'center' }}><Activity size={15} color="#fff"/></div>
              <div>
                <div style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:17, fontWeight:800, color:'#276749', lineHeight:1 }}>2,847</div>
                <div style={{ fontSize:10.5, color:'var(--text-light)', marginTop:1 }}>Active Licenses</div>
              </div>
            </div>

            {/* Badge: bottom-right */}
            <div className="hero-badge-chip hero-badge-bot orb-float1">
              <div style={{ width:32, height:32, borderRadius:8, background:'linear-gradient(135deg,var(--teal),var(--teal-dark))', display:'flex', alignItems:'center', justifyContent:'center' }}><Zap size={15} color="#fff"/></div>
              <div>
                <div style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:17, fontWeight:800, color:'var(--teal-dark)', lineHeight:1 }}>99.9%</div>
                <div style={{ fontSize:10.5, color:'var(--text-light)', marginTop:1 }}>Uptime SLA</div>
              </div>
            </div>

            <div style={{ background:'#fff', borderRadius:24, overflow:'hidden', boxShadow:'0 24px 80px rgba(0,0,0,0.1),0 4px 20px rgba(37,99,235,0.1)', border:'1px solid rgba(37,99,235,0.15)', position:'relative' }}>
              <div style={{ background:'linear-gradient(135deg,var(--navy) 0%,#1E3A5F 100%)', padding:'14px 20px', display:'flex', alignItems:'center', gap:8 }}>
                <div style={{ display:'flex', gap:6 }}>
                  {['#ff5f57','#febc2e','#28c840'].map(c => <div key={c} style={{ width:10, height:10, borderRadius:'50%', background:c }}/>)}
                </div>
                <span style={{ marginLeft:8, fontSize:11.5, color:'rgba(255,255,255,0.4)', fontWeight:500 }}>LMS · License Dashboard</span>
                <div style={{ marginLeft:'auto', display:'flex', gap:4, alignItems:'center' }}>
                  <div style={{ width:6, height:6, borderRadius:'50%', background:'#48bb78', boxShadow:'0 0 6px #48bb78' }}/>
                  <span style={{ fontSize:10, color:'rgba(255,255,255,0.4)' }}>Live</span>
                </div>
              </div>

              <div style={{ padding:22 }}>
                <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:10, marginBottom:16 }}>
                  {[
                    { l:'Active', v:'2,847', c:'#2563EB', bg:'rgba(37,99,235,0.08)', icon:<CheckCircle2 size={11}/> },
                    { l:'Expired', v:'142', c:'#f56565', bg:'rgba(245,101,101,0.08)', icon:<X size={11}/> },
                    { l:'Renewed', v:'1,205', c:'#48bb78', bg:'rgba(72,187,120,0.08)', icon:<RefreshCw size={11}/> },
                  ].map(s => (
                    <div key={s.l} style={{ background:s.bg, borderRadius:12, padding:'12px 13px', border:`1px solid ${s.c}22` }}>
                      <div style={{ display:'flex', alignItems:'center', gap:4, marginBottom:6, color:s.c }}>{s.icon}<span style={{ fontSize:10, color:'var(--text-light)', fontWeight:500 }}>{s.l}</span></div>
                      <div style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:20, fontWeight:800, color:s.c }}>{s.v}</div>
                    </div>
                  ))}
                </div>

                <div style={{ background:'var(--bg-soft)', borderRadius:13, padding:15, marginBottom:13, border:'1px solid var(--border)' }}>
                  <div style={{ display:'flex', justifyContent:'space-between', marginBottom:12 }}>
                    <span style={{ fontSize:12, fontWeight:600, color:'var(--navy)' }}>Partner Allocations</span>
                    <span style={{ fontSize:11, color:'var(--teal)', fontWeight:600, cursor:'pointer' }}>View All →</span>
                  </div>
                  {[{n:'TechCorp Global',p:78,c:'var(--teal)'},{n:'SoftDist Inc',p:60,c:'#6c63ff'},{n:'CloudPartner Ltd',p:43,c:'#f6875f'}].map(p => (
                    <div key={p.n} style={{ marginBottom:9 }}>
                      <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
                        <span style={{ fontSize:11, color:'var(--text-mid)', fontWeight:500 }}>{p.n}</span>
                        <span style={{ fontSize:11, fontWeight:700, color:p.c }}>{p.p}%</span>
                      </div>
                      <div style={{ background:'#edf2f7', height:5, borderRadius:99, overflow:'hidden' }}>
                        <div style={{ height:'100%', width:`${p.p}%`, borderRadius:99, background:`linear-gradient(90deg,${p.c}CC,${p.c})`, transition:'width 1s ease' }}/>
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
                  <div style={{ background:'linear-gradient(135deg,var(--teal),var(--teal-dark))', borderRadius:12, padding:'14px 15px', position:'relative', overflow:'hidden' }}>
                    <div style={{ position:'absolute', right:-10, top:-10, width:60, height:60, borderRadius:'50%', background:'rgba(255,255,255,0.1)' }}/>
                    <div style={{ fontSize:10, color:'rgba(255,255,255,0.7)', marginBottom:4, fontWeight:500 }}>Usage Rate</div>
                    <div style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:26, fontWeight:800, color:'#fff', lineHeight:1 }}>94%</div>
                    <div style={{ display:'flex', alignItems:'center', gap:4, marginTop:6 }}>
                      <TrendingUp size={10} color="rgba(255,255,255,0.8)"/>
                      <span style={{ fontSize:10, color:'rgba(255,255,255,0.7)' }}>↑ 3.2% this week</span>
                    </div>
                  </div>
                  <div style={{ background:'var(--navy)', borderRadius:12, padding:'14px 15px', position:'relative', overflow:'hidden' }}>
                    <div style={{ position:'absolute', right:-10, top:-10, width:60, height:60, borderRadius:'50%', background:'rgba(37,99,235,0.1)' }}/>
                    <div style={{ fontSize:10, color:'rgba(255,255,255,0.45)', marginBottom:4, fontWeight:500 }}>Cron Jobs</div>
                    <div style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:26, fontWeight:800, color:'var(--teal)', lineHeight:1 }}>7</div>
                    <div style={{ display:'flex', alignItems:'center', gap:4, marginTop:6 }}>
                      <div style={{ width:6, height:6, borderRadius:'50%', background:'#48bb78', boxShadow:'0 0 5px #48bb78' }}/>
                      <span style={{ fontSize:10, color:'rgba(255,255,255,0.4)' }}>All running</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div style={{ borderTop:'1px solid rgba(37,99,235,0.12)', background:'rgba(253,248,236,0.8)', padding:'14px 0', overflow:'hidden', position:'relative', zIndex:1, marginTop:48 }}>
          <div className="ticker-track">
            {[...Array(2)].map((_,rep) => (
              <div key={rep} style={{ display:'flex', alignItems:'center', gap:0 }}>
                {[
                  { icon:<Key size={13}/>, label:'4-Tier Hierarchy' },
                  { icon:<Zap size={13}/>, label:'7 Automated Cron Jobs' },
                  { icon:<Shield size={13}/>, label:'Razorpay Activation' },
                  { icon:<Activity size={13}/>, label:'Heartbeat Monitoring' },
                  { icon:<RefreshCw size={13}/>, label:'Auto-Renewal Engine' },
                  { icon:<BarChart3 size={13}/>, label:'Daily Analytics Reports' },
                  { icon:<Lock size={13}/>, label:'JWT + Bcrypt Security' },
                  { icon:<Users size={13}/>, label:'Partner Ecosystem' },
                  { icon:<Globe size={13}/>, label:'10 License States' },
                  { icon:<CheckCircle2 size={13}/>, label:'99.9% Uptime SLA' },
                ].map((item,i) => (
                  <div key={i} style={{ display:'inline-flex', alignItems:'center', gap:7, padding:'0 28px', whiteSpace:'nowrap', color:'var(--text-mid)', fontSize:13, fontWeight:500 }}>
                    <span style={{ color:'var(--teal)' }}>{item.icon}</span>
                    {item.label}
                    <span style={{ width:4, height:4, borderRadius:'50%', background:'rgba(37,99,235,0.35)', display:'inline-block', marginLeft:28 }}/>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════
          FEATURES
      ══════════════════════════════════════ */}
      <section id="features" style={{ padding:'96px 28px 110px', background:'linear-gradient(160deg,#EFF6FF 0%,#DBEAFE 30%,#EFF6FF 60%,#F0F9FF 100%)', position:'relative', overflow:'hidden' }}>
        <style>{`
          @keyframes fdot { 0%,100%{transform:scale(1);opacity:1} 50%{transform:scale(1.7);opacity:0.4} }
          .fcard { background:#fff; border-radius:20px; border:1.5px solid rgba(180,210,225,0.5); padding:32px 28px 30px; position:relative; overflow:hidden; transition:box-shadow 0.28s ease, transform 0.28s ease, border-color 0.28s ease; cursor:default; }
          .fcard::before { content:''; position:absolute; top:0; left:0; right:0; height:3px; background:linear-gradient(90deg,var(--teal),#60A5FA); transform:scaleX(0); transform-origin:left; transition:transform 0.32s cubic-bezier(0.23,1,0.32,1); border-radius:20px 20px 0 0; }
          .fcard:hover { box-shadow:0 16px 48px rgba(37,99,235,0.13), 0 2px 8px rgba(37,99,235,0.06); transform:translateY(-5px); border-color:rgba(37,99,235,0.25); }
          .fcard:hover::before { transform:scaleX(1); }
          .fcard.fcard--active { border-color:var(--teal); box-shadow:0 20px 56px rgba(37,99,235,0.18), 0 2px 8px rgba(37,99,235,0.1); }
          .fcard.fcard--active::before { transform:scaleX(1); }
          .fcard-icon { width:52px; height:52px; border-radius:14px; display:flex; align-items:center; justify-content:center; margin-bottom:22px; transition:transform 0.25s; }
          .fcard:hover .fcard-icon { transform:scale(1.08); }
          .fcard-title { font-family:'Plus Jakarta Sans',sans-serif; font-size:16px; font-weight:800; color:#0F172A; margin-bottom:10px; letter-spacing:-0.01em; line-height:1.3; }
          .fcard-desc { font-size:13.5px; color:#5a7080; line-height:1.72; }
          .feat-label-pill { display:inline-flex; align-items:center; gap:7px; background:rgba(255,255,255,0.7); border:1.5px solid rgba(37,99,235,0.3); color:var(--teal-dark); font-size:11.5px; font-weight:700; letter-spacing:0.1em; text-transform:uppercase; padding:6px 16px; border-radius:999px; backdrop-filter:blur(8px); margin-bottom:20px; }
        `}</style>

        <div style={{ position:'absolute', inset:0, backgroundImage:'radial-gradient(circle,rgba(37,99,235,0.07) 1px,transparent 0)', backgroundSize:'36px 36px', pointerEvents:'none' }}/>
        <div style={{ position:'absolute', top:-180, right:-120, width:520, height:520, borderRadius:'50%', background:'radial-gradient(circle,rgba(37,99,235,0.09),transparent 65%)', pointerEvents:'none' }}/>
        <div style={{ position:'absolute', bottom:-120, left:-80, width:360, height:360, borderRadius:'50%', background:'radial-gradient(circle,rgba(37,99,235,0.06),transparent 65%)', pointerEvents:'none' }}/>

        <div style={{ maxWidth:1200, margin:'0 auto', position:'relative' }}>
          <div style={{ textAlign:'center', marginBottom:60 }}>
            <div className="feat-label-pill">
              <Zap size={11} color="var(--teal)"/>
              Features
            </div>
            <h2 style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:'clamp(32px,4.5vw,54px)', fontWeight:800, color:'#0F172A', letterSpacing:'-0.035em', lineHeight:1.08, marginBottom:18 }}>
              Everything You Need to<br/>Manage Licenses Better
            </h2>
            <p style={{ fontSize:17, color:'#5a7080', lineHeight:1.72, maxWidth:580, margin:'0 auto' }}>
              Powerful modules designed to handle the complete license lifecycle — from first activation to automated renewal.
            </p>
          </div>

          <div className="fgrid-4">
            {[
              { icon:<RefreshCw size={24}/>, iconBg:'#EFF6FF', iconColor:'var(--teal)', title:'License Lifecycle Management', desc:'Tracks every license through 10 states — Pending, Active, Suspended, Renewed, Expired and more — with cron jobs triggering every minute.', active:true },
              { icon:<Layers size={24}/>, iconBg:'#ede9fe', iconColor:'#7c3aed', title:'4-Tier Distribution Network', desc:'Company → Distributor → Channel Partner → Customer. Atomic pool allocation, cap-enforced at every level with a full audit trail.', active:false },
              { icon:<Shield size={24}/>, iconBg:'#fef3c7', iconColor:'#d97706', title:'Payment-Gated Activation', desc:'Razorpay cryptographic signature verification is a hard prerequisite. No payment clearance — no license. Zero card data stored on LMS servers.', active:false },
              { icon:<Activity size={24}/>, iconBg:'#dcfce7', iconColor:'#16a34a', title:'Heartbeat & Usage Tracking', desc:'Client software sends periodic heartbeat signals. Missed heartbeats auto-flag licenses inactive. Tracks API calls, sessions, and feature consumption.', active:false },
            ].map((c,i) => (
              <div key={i} className={`fcard${c.active?' fcard--active':''}`}>
                <div className="fcard-icon" style={{ background:c.iconBg }}><span style={{ color:c.iconColor }}>{c.icon}</span></div>
                <div className="fcard-title">{c.title}</div>
                <div className="fcard-desc">{c.desc}</div>
              </div>
            ))}
          </div>

          <div className="fgrid-4" style={{ marginBottom:18 }}>
            {[
              { icon:<Zap size={24}/>, iconBg:'#e0f2fe', iconColor:'#0284c7', title:'Automated Cron Engine', desc:'7 background jobs run from every-minute to daily — handling expiry, queued activation, smart reminders, auto-renewal, and daily summary emails.', active:false },
              { icon:<Database size={24}/>, iconBg:'#fce7f3', iconColor:'#db2777', title:'Multi-Product Management', desc:'Define unlimited SaaS products with independent license types, pricing tiers, plan configurations, feature limits, and billing cycles per product.', active:false },
              { icon:<Lock size={24}/>, iconBg:'#fee2e2', iconColor:'#dc2626', title:'Multi-Layer Security', desc:'JWT + bcrypt auth, RBAC on every API endpoint, tamper-resistant device-bound license keys, and immutable audit trails on every state transition.', active:false },
              { icon:<BarChart3 size={24}/>, iconBg:'#f0fdf4', iconColor:'#15803d', title:'Analytics & Daily Reports', desc:'Daily admin summary at 6 PM IST covering active/expired counts, revenue, transactions, partner activity, and license utilization rate.', active:false },
            ].map((c,i) => (
              <div key={i} className={`fcard${c.active?' fcard--active':''}`}>
                <div className="fcard-icon" style={{ background:c.iconBg }}><span style={{ color:c.iconColor }}>{c.icon}</span></div>
                <div className="fcard-title">{c.title}</div>
                <div className="fcard-desc">{c.desc}</div>
              </div>
            ))}
          </div>

          {/* Cron Jobs Banner — fully responsive */}
          <style>{`
            .cron-banner-wrap {
              margin-top:48px;
              background:linear-gradient(135deg,var(--navy) 0%,#1E3A5F 100%);
              border-radius:22px;
              padding:40px 32px;
              position:relative;
              overflow:hidden;
              display:flex;
              flex-direction:row;
              align-items:flex-start;
              gap:32px;
            }
            .cron-banner-text { flex:1; min-width:0; }
            .cron-jobs-grid {
              display:grid;
              grid-template-columns:1fr 1fr;
              gap:10px;
              flex-shrink:0;
              width:420px;
            }
            /* last item (7th) spans full width so it doesn't leave an orphan half-row */
            .cron-jobs-grid > div:last-child { grid-column: span 2; }

            @media (max-width:1024px) {
              .cron-jobs-grid { width:340px; }
            }
            @media (max-width:768px) {
              .cron-banner-wrap {
                flex-direction:column;
                padding:28px 20px;
                gap:24px;
                border-radius:16px;
              }
              .cron-jobs-grid {
                width:100%;
                grid-template-columns:1fr 1fr;
              }
            }
            @media (max-width:420px) {
              .cron-jobs-grid { grid-template-columns:1fr; }
              .cron-jobs-grid > div:last-child { grid-column:span 1; }
            }
          `}</style>

          <div className="cron-banner-wrap">
            <div style={{ position:'absolute', inset:0, backgroundImage:'radial-gradient(circle at 1px 1px,rgba(37,99,235,0.06) 1px,transparent 0)', backgroundSize:'28px 28px', pointerEvents:'none', borderRadius:22 }}/>
            <div style={{ position:'absolute', right:-60, top:-60, width:260, height:260, borderRadius:'50%', background:'radial-gradient(circle,rgba(37,99,235,0.08),transparent 65%)', pointerEvents:'none' }}/>

            {/* Left: text */}
            <div className="cron-banner-text" style={{ position:'relative' }}>
              <div style={{ display:'flex', alignItems:'center', gap:9, marginBottom:10 }}>
                <div style={{ width:8, height:8, borderRadius:'50%', background:'#22c55e', boxShadow:'0 0 8px #22c55e', flexShrink:0 }}/>
                <span style={{ fontSize:12, fontWeight:700, color:'#22c55e', letterSpacing:'0.07em', textTransform:'uppercase' }}>All Systems Live</span>
              </div>
              <h3 style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:'clamp(18px,2.5vw,26px)', fontWeight:800, color:'#fff', letterSpacing:'-0.025em', lineHeight:1.2, marginBottom:10 }}>
                7 Cron Jobs Running 24/7 —<br/>
                <span style={{ color:'var(--teal)' }}>Zero Manual Intervention</span>
              </h3>
              <p style={{ fontSize:14, color:'rgba(200,220,235,0.65)', lineHeight:1.65 }}>
                Expiry detection, queued activation, smart reminders timed to each user's peak-activity hour, auto-renewal charging, and daily admin reports — all automated.
              </p>
            </div>

            {/* Right: 7 cron job tiles in a 2-col responsive grid */}
            <div className="cron-jobs-grid" style={{ position:'relative' }}>
              {[
                { icon:<Zap size={13}/>,         name:'Activation Cron',  freq:'Every minute',      col:'#2563EB' },
                { icon:<RefreshCw size={13}/>,    name:'Expiry Cron',      freq:'Hourly',             col:'#f6875f' },
                { icon:<Activity size={13}/>,     name:'Reminder Cron',    freq:'Peak-hour targeted', col:'#a78bfa' },
                { icon:<BarChart3 size={13}/>,    name:'Auto-Renewal',     freq:'Every 6 hours',      col:'#4ade80' },
                { icon:<CheckCircle2 size={13}/>, name:'Queue Processor',  freq:'Every minute',       col:'#2563EB' },
                { icon:<Star size={13}/>,         name:'Daily Summary',    freq:'6 PM IST',           col:'#fbbf24' },
                { icon:<Users size={13}/>,        name:'User Analytics',   freq:'Daily midnight',     col:'#38bdf8' },
              ].map((job, i) => (
                <div key={i} style={{ display:'flex', alignItems:'center', gap:9, padding:'10px 13px', borderRadius:10, background:'rgba(255,255,255,0.05)', border:'1px solid rgba(255,255,255,0.07)' }}>
                  <div style={{ width:28, height:28, borderRadius:7, background:`${job.col}20`, border:`1px solid ${job.col}35`, display:'flex', alignItems:'center', justifyContent:'center', color:job.col, flexShrink:0 }}>{job.icon}</div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:11.5, fontWeight:600, color:'rgba(255,255,255,0.88)', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{job.name}</div>
                    <div style={{ fontSize:10.5, color:'rgba(255,255,255,0.38)', marginTop:2 }}>{job.freq}</div>
                  </div>
                  <div style={{ width:6, height:6, borderRadius:'50%', background:job.col, boxShadow:`0 0 6px ${job.col}`, flexShrink:0 }}/>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════
          HOW IT WORKS
      ══════════════════════════════════════ */}
      <section id="how-it-works" style={{ padding:'96px 28px', background:'var(--bg-soft)', position:'relative', overflow:'hidden' }}>
        <div style={{ position:'absolute', width:500, height:500, borderRadius:'50%', background:'radial-gradient(circle,rgba(37,99,235,0.05),transparent 70%)', top:-100, right:-100, pointerEvents:'none' }}/>
        <div style={{ position:'absolute', width:300, height:300, borderRadius:'50%', background:'radial-gradient(circle,rgba(37,99,235,0.04),transparent 70%)', bottom:0, left:-50, pointerEvents:'none' }}/>

        <div style={{ maxWidth:1280, margin:'0 auto', position:'relative' }}>
          <div style={{ textAlign:'center', marginBottom:60 }}>
            <div className="sec-label">How it Works</div>
            <h2 style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:'clamp(28px,3.5vw,44px)', fontWeight:800, letterSpacing:'-0.025em', color:'var(--navy)', lineHeight:1.1, marginBottom:14 }}>
              Your Complete License Journey
            </h2>
            <p style={{ fontSize:16.5, color:'var(--text-mid)', maxWidth:560, margin:'0 auto', lineHeight:1.7 }}>
              From first product setup to thousands of active licenses — four simple steps that run themselves.
            </p>
          </div>

          <div className="hiw-steps">
            {[
              { step:'01', title:'Create Products & License Types', desc:'Define your SaaS products and configure Starter, Professional, Business, or Enterprise license plans — setting pricing, feature limits, validity periods, and billing cycles (monthly/quarterly/half-yearly/yearly).', icon:<Layers size={22}/>, color:'#2563EB', detail:'Live in under 5 minutes' },
              { step:'02', title:'Build Root Pool & Allocate to Partners', desc:'Create a Root License Pool capping total available units. Allocate downward through the hierarchy — Company to Distributors, Distributors to Channel Partners — with atomic deduction and real-time balance tracking.', icon:<Database size={22}/>, color:'#1E40AF', detail:'Atomic, validated allocation' },
              { step:'03', title:'Payment-Verified Customer Activation', desc:'Customers select a plan, pay via Razorpay checkout. LMS verifies the cryptographic signature, sets the license to ACTIVE, generates an invoice, and sends a confirmation email — with zero manual steps required.', icon:<Zap size={22}/>, color:'#1D4ED8', detail:'Sub-second activation' },
              { step:'04', title:'Monitor, Renew & Scale Automatically', desc:'7 background cron jobs handle expiry detection, smart reminders at user peak-activity hours, auto-renewal payment charging, and daily admin summary emails — keeping your platform running 24/7 without intervention.', icon:<RefreshCw size={22}/>, color:'#1E40AF', detail:'7 automated cron jobs' },
            ].map((item,i) => (
              <div key={i} className="step-card">
                <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:20 }}>
                  <div style={{ width:44, height:44, borderRadius:11, background:`${item.color}18`, border:`1.5px solid ${item.color}40`, display:'flex', alignItems:'center', justifyContent:'center', color:item.color }}>{item.icon}</div>
                  <div style={{ width:32, height:32, borderRadius:'50%', background:'var(--teal)', color:'#fff', fontFamily:"'Plus Jakarta Sans',sans-serif", fontWeight:700, fontSize:14, display:'flex', alignItems:'center', justifyContent:'center', boxShadow:'0 3px 10px rgba(37,99,235,0.3)' }}>{item.step}</div>
                </div>
                <h3 style={{ fontSize:16, fontWeight:700, color:'var(--navy)', marginBottom:10, lineHeight:1.3 }}>{item.title}</h3>
                <p style={{ fontSize:13.5, color:'var(--text-light)', lineHeight:1.7, marginBottom:18 }}>{item.desc}</p>
                <div style={{ display:'inline-flex', alignItems:'center', gap:6, background:'var(--teal-light)', border:'1px solid var(--teal-mid)', borderRadius:999, padding:'4px 12px' }}>
                  <div style={{ width:6, height:6, borderRadius:'50%', background:'var(--teal)' }}/>
                  <span style={{ fontSize:11.5, fontWeight:600, color:'var(--teal-dark)' }}>{item.detail}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="hiw-flow" style={{ background:'var(--navy)', padding:'36px 40px', position:'relative', overflow:'hidden' }}>
            <div style={{ position:'absolute', inset:0, backgroundImage:'radial-gradient(circle at 20% 50%,rgba(37,99,235,0.08) 0%,transparent 50%),radial-gradient(circle at 80% 50%,rgba(37,99,235,0.06) 0%,transparent 50%)', pointerEvents:'none' }}/>
            {[
              { icon:<Layers size={18}/>, label:'Product Setup', sub:'Plans & license types' },
              { icon:<Users size={18}/>, label:'Partner Allocation', sub:'Hierarchy pool mgmt' },
              { icon:<CheckCircle2 size={18}/>, label:'Razorpay Activation', sub:'Signature verified' },
              { icon:<Activity size={18}/>, label:'Heartbeat Monitor', sub:'Real-time usage' },
              { icon:<RefreshCw size={18}/>, label:'Auto-Renewal Cron', sub:'Zero downtime' },
            ].map((item,i) => (
              <div key={i} style={{ display:'flex', alignItems:'center', position:'relative' }}>
                <div style={{ flex:1, padding:'0 20px', textAlign:'center' }}>
                  <div style={{ width:44, height:44, borderRadius:11, background:'rgba(37,99,235,0.15)', border:'1px solid rgba(37,99,235,0.25)', display:'flex', alignItems:'center', justifyContent:'center', color:'var(--teal)', margin:'0 auto 10px' }}>{item.icon}</div>
                  <div style={{ fontSize:12.5, fontWeight:600, color:'#fff', marginBottom:2 }}>{item.label}</div>
                  <div style={{ fontSize:11, color:'rgba(255,255,255,0.4)' }}>{item.sub}</div>
                </div>
                {i < 4 && <div style={{ position:'absolute', right:-1, top:'50%', transform:'translateY(-50%)', color:'rgba(37,99,235,0.4)', fontSize:18 }} className="hide-arrow">→</div>}
              </div>
            ))}
          </div>

          <div className="hiw-auto" style={{ marginTop:24, background:'#fff', border:'1.5px solid var(--border)', borderRadius:18, padding:'32px 36px' }}>
            <div>
              <div className="sec-label">Automation Engine</div>
              <h3 style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:22, fontWeight:800, color:'var(--navy)', marginBottom:10, letterSpacing:'-0.02em' }}>Runs 24/7,<br/><span style={{ color:'var(--teal)' }}>No Manual Work</span></h3>
              <p style={{ fontSize:14.5, lineHeight:1.72, color:'var(--text-mid)' }}>Background processes handle everything — from activation triggers to renewal reminders — without any human intervention.</p>
            </div>
            <div style={{ display:'flex', flexDirection:'column', gap:9 }}>
              {[
                { icon:<RefreshCw size={15}/>, text:'License Expiry Cron — runs hourly, expires active licenses past end date' },
                { icon:<Zap size={15}/>, text:'License Activation Cron — runs every minute, activates queued licenses' },
                { icon:<CheckCircle2 size={15}/>, text:'Expiry Reminder Cron — hourly, sends 7/3/1-day warnings at user peak hour' },
                { icon:<BarChart3 size={15}/>, text:'Auto-Renewal Cron — every 6 hours, charges saved Razorpay payment method' },
                { icon:<Activity size={15}/>, text:'Daily Summary Cron — 6 PM IST, emails admin with full operational report' },
              ].map((item,i) => (
                <div key={i} style={{ display:'flex', alignItems:'center', gap:11, padding:'10px 14px', borderRadius:9, background:'var(--bg-soft)', border:'1px solid var(--border)' }}>
                  <div style={{ width:30, height:30, borderRadius:7, background:'var(--teal-light)', display:'flex', alignItems:'center', justifyContent:'center', color:'var(--teal-dark)', flexShrink:0 }}>{item.icon}</div>
                  <span style={{ fontSize:13.5, color:'var(--text-mid)', flex:1 }}>{item.text}</span>
                  <CheckCircle2 size={14} color="var(--teal)"/>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════
          WHY US
      ══════════════════════════════════════ */}
      <section id="why-us" style={{ padding:'100px 28px', background:'var(--navy)', position:'relative', overflow:'hidden' }}>
        <style>{`
          .why-v2-card { background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); border-radius:20px; padding:32px; transition:all 0.35s cubic-bezier(0.23,1,0.32,1); position:relative; overflow:hidden; }
          .why-v2-card:hover { background:rgba(255,255,255,0.07); border-color:rgba(37,99,235,0.35); transform:translateY(-5px); box-shadow:0 20px 50px rgba(0,0,0,0.3),0 0 0 1px rgba(37,99,235,0.1); }
          .why-v2-card::before { content:''; position:absolute; inset:0; background:linear-gradient(135deg,rgba(37,99,235,0.06),transparent 60%); opacity:0; transition:opacity 0.35s; pointer-events:none; }
          .why-v2-card:hover::before { opacity:1; }
          .why-v2-icon { width:52px; height:52px; border-radius:14px; display:flex; align-items:center; justify-content:center; transition:all 0.3s; }
          .why-v2-card:hover .why-v2-icon { box-shadow:0 6px 24px rgba(37,99,235,0.25); }
          @media (max-width:768px) {
            #why-us { padding:60px 20px !important; }
            #why-us h2 { font-size:clamp(28px,8vw,44px) !important; }
            .why-stats { grid-template-columns:repeat(2,1fr) !important; border-radius:16px !important; }
            .why-stats > div { padding:20px 16px !important; border-right:none !important; border-bottom:1px solid rgba(255,255,255,0.06) !important; }
            .why-stats > div:nth-child(odd) { border-right:1px solid rgba(255,255,255,0.06) !important; }
            .why-stats > div:last-child { border-bottom:none !important; }
            .why-stats > div:nth-child(5) { grid-column:1 / -1; border-right:none !important; }
            .why-cards { grid-template-columns:1fr !important; gap:12px !important; }
            .why-bottom { grid-template-columns:1fr !important; gap:12px !important; }
            .why-v2-card { padding:20px 16px !important; }
            .why-compare-header-row { display:none !important; }
            .why-compare-data-row { grid-template-columns:1fr !important; gap:0 !important; margin-bottom:8px !important; }
            .why-compare-data-row > div:last-child { display:none !important; }
            .why-scale-tags { flex-wrap:wrap !important; }
            .why-scale-tags > span { font-size:10px !important; }
            .why-alert-inner { flex-direction:column !important; align-items:flex-start !important; gap:14px !important; }
          }
          @media (max-width:480px) {
            #why-us { padding:48px 16px !important; }
            .why-stats > div { padding:16px 12px !important; }
            .why-stats > div:nth-child(5) { grid-column:1 / -1; }
            .why-cards { grid-template-columns:1fr !important; }
            .why-v2-card { padding:18px 14px !important; }
          }
        `}</style>

        <div style={{ position:'absolute', top:-300, right:-300, width:800, height:800, borderRadius:'50%', background:'radial-gradient(circle,rgba(37,99,235,0.07),transparent 65%)', pointerEvents:'none' }}/>
        <div style={{ position:'absolute', bottom:-200, left:-200, width:600, height:600, borderRadius:'50%', background:'radial-gradient(circle,rgba(108,99,255,0.05),transparent 65%)', pointerEvents:'none' }}/>
        <div style={{ position:'absolute', inset:0, backgroundImage:'radial-gradient(circle at 1px 1px,rgba(255,255,255,0.03) 1px,transparent 0)', backgroundSize:'36px 36px', pointerEvents:'none' }}/>

        <div style={{ maxWidth:1280, margin:'0 auto', position:'relative' }}>
          <div style={{ textAlign:'center', marginBottom:56 }}>
            <div style={{ display:'inline-flex', alignItems:'center', gap:6, background:'rgba(37,99,235,0.12)', border:'1px solid rgba(37,99,235,0.25)', color:'var(--teal)', fontSize:11.5, fontWeight:700, letterSpacing:'0.08em', textTransform:'uppercase', padding:'5px 14px', borderRadius:999, marginBottom:20 }}>
              <Award size={11}/> Why Choose LMS
            </div>
            <h2 style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:'clamp(32px,4.5vw,56px)', fontWeight:800, letterSpacing:'-0.035em', color:'#fff', lineHeight:1.0, marginBottom:18 }}>
              Built Different.<br/>
              <span style={{ background:'linear-gradient(135deg,var(--teal) 0%,#93C5FD 60%,#2563EB 100%)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>Built Better.</span>
            </h2>
            <p style={{ fontSize:17, color:'rgba(200,220,240,0.6)', lineHeight:1.7, maxWidth:560, margin:'0 auto' }}>
              Every design decision in LMS was made with one principle: zero unauthorized activations, complete audit visibility, and no manual intervention required.
            </p>
          </div>

          <div className="why-stats">
            {[
              { val:'10', unit:'', label:'License States', sub:'Pending to Deactivated', icon:<Activity size={20}/>, color:'#2563EB' },
              { val:'7', unit:'', label:'Cron Jobs', sub:'Every min to daily', icon:<RefreshCw size={20}/>, color:'#6c63ff' },
              { val:'4', unit:'-Tier', label:'Hierarchy', sub:'Full distribution chain', icon:<Users size={20}/>, color:'#f6875f' },
              { val:'26', unit:'', label:'Email Events', sub:'Across full lifecycle', icon:<Zap size={20}/>, color:'#48bb78' },
              { val:'99.9', unit:'%', label:'Uptime SLA', sub:'SOC 2 infrastructure', icon:<Shield size={20}/>, color:'#fbbf24' },
            ].map((item,i) => (
              <div key={i} style={{ padding:'32px 24px', textAlign:'center', background: i===0 ? 'rgba(37,99,235,0.08)' : 'rgba(255,255,255,0.02)', borderRight: i<4 ? '1px solid rgba(255,255,255,0.06)' : 'none' }}>
                <div style={{ width:42, height:42, borderRadius:11, background:`${item.color}18`, border:`1px solid ${item.color}30`, display:'flex', alignItems:'center', justifyContent:'center', color:item.color, margin:'0 auto 14px' }}>{item.icon}</div>
                <div style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:36, fontWeight:800, lineHeight:1, marginBottom:6 }} className="why-stats-val">
                  <span style={{ color:item.color }}>{item.val}</span>
                  <span style={{ fontSize:20, color:item.color }}>{item.unit}</span>
                </div>
                <div style={{ fontSize:13, fontWeight:700, color:'#fff', marginBottom:4 }}>{item.label}</div>
                <div style={{ fontSize:11, color:'rgba(255,255,255,0.35)' }}>{item.sub}</div>
              </div>
            ))}
          </div>

          <div className="why-cards">
            {[
              {
                icon:<Zap size={22}/>, iconBg:'rgba(37,99,235,0.15)', iconBorder:'rgba(37,99,235,0.25)', iconColor:'var(--teal)',
                badge:'Activation', badgeColor:'var(--teal)', badgeBg:'rgba(37,99,235,0.1)',
                title:'Razorpay-Gated Activation',
                desc:'No payment = No license. Period. Cryptographic signature verification is enforced before any activation event. PCI-DSS compliant, zero card data stored on LMS servers.',
                points:['Cryptographic sig verification','Sub-second activation','Zero manual approvals','Full payment audit trail'],
              },
              {
                icon:<Shield size={22}/>, iconBg:'rgba(239,68,68,0.12)', iconBorder:'rgba(239,68,68,0.2)', iconColor:'#ef4444',
                badge:'Security', badgeColor:'#ef4444', badgeBg:'rgba(239,68,68,0.08)',
                title:'Military-Grade Security',
                desc:'JWT + bcrypt auth (salt rounds: 10), RBAC on every single endpoint, tamper-resistant device-bound license keys, and an immutable audit trail for every state transition and transaction.',
                points:['JWT + bcrypt authentication','RBAC on every endpoint','Device-bound license keys','Immutable audit trails'],
              },
              {
                icon:<Clock size={22}/>, iconBg:'rgba(251,191,36,0.12)', iconBorder:'rgba(251,191,36,0.2)', iconColor:'#fbbf24',
                badge:'Intelligence', badgeColor:'#fbbf24', badgeBg:'rgba(251,191,36,0.08)',
                title:'Peak-Hour Reminder Engine',
                desc:'Reminders sent at each user\'s individual peak-activity hour, calculated from 30 days of usage data. 7/3/1 day windows, with built-in 24-hour duplicate prevention.',
                points:['Peak-activity hour targeting','7, 3, 1 day reminders','24-hr duplicate prevention','Per-user personalization'],
              },
            ].map((item,i) => (
              <div key={i} className="why-v2-card">
                <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:20, flexWrap:'wrap', gap:8 }}>
                  <div className="why-v2-icon" style={{ background:item.iconBg, border:`1.5px solid ${item.iconBorder}` }}>
                    <span style={{ color:item.iconColor }}>{item.icon}</span>
                  </div>
                  <span style={{ fontSize:10.5, fontWeight:700, letterSpacing:'0.07em', textTransform:'uppercase', color:item.badgeColor, background:item.badgeBg, border:`1px solid ${item.badgeColor}30`, padding:'4px 10px', borderRadius:999 }}>{item.badge}</span>
                </div>
                <h3 style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:18, fontWeight:800, color:'#fff', marginBottom:12, letterSpacing:'-0.02em' }}>{item.title}</h3>
                <p style={{ fontSize:13.5, color:'rgba(200,220,235,0.6)', lineHeight:1.72, marginBottom:20 }}>{item.desc}</p>
                <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
                  {item.points.map((p,j) => (
                    <div key={j} style={{ display:'flex', alignItems:'center', gap:9 }}>
                      <div style={{ width:16, height:16, borderRadius:'50%', background:`${item.badgeColor}20`, border:`1px solid ${item.badgeColor}40`, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                        <CheckCircle2 size={9} color={item.badgeColor}/>
                      </div>
                      <span style={{ fontSize:12.5, color:'rgba(220,235,250,0.7)' }}>{p}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="why-bottom">
            <div className="why-v2-card" style={{ padding:'32px' }}>
              <div style={{ marginBottom:24 }}>
                <div style={{ fontSize:11, fontWeight:700, color:'var(--teal)', letterSpacing:'0.08em', textTransform:'uppercase', marginBottom:10 }}>LMS vs Others</div>
                <h3 style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:22, fontWeight:800, color:'#fff', letterSpacing:'-0.02em', lineHeight:1.2 }}>The platform others can't match</h3>
              </div>

              <div className="why-compare-header-row" style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:16 }}>
                <div style={{ fontSize:11, fontWeight:600, color:'var(--teal)', textTransform:'uppercase', letterSpacing:'0.07em', paddingLeft:18 }}>✓ LMS Platform</div>
                <div style={{ fontSize:11, fontWeight:600, color:'rgba(255,255,255,0.3)', textTransform:'uppercase', letterSpacing:'0.07em', paddingLeft:18 }}>✗ Legacy Tools</div>
              </div>

              {[
                ['Payment-gated activation (hard)', 'Manual approval workflows'],
                ['10 tracked license states', 'Basic active/inactive only'],
                ['4-tier atomic hierarchy', 'Flat license assignment'],
                ['7 automated cron jobs', 'Manual renewal reminders'],
                ['Peak-hour smart reminders', 'Generic bulk emails'],
                ['Real-time heartbeat monitoring', 'No usage visibility'],
              ].map(([lms, other], i) => (
                <div key={i} className="why-compare-data-row" style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:8 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:8, padding:'10px 14px', borderRadius:9, background:'rgba(37,99,235,0.07)', border:'1px solid rgba(37,99,235,0.15)' }}>
                    <CheckCircle2 size={12} color="var(--teal)" style={{ flexShrink:0 }}/>
                    <span style={{ fontSize:12.5, color:'rgba(220,240,250,0.85)' }}>{lms}</span>
                  </div>
                  <div style={{ display:'flex', alignItems:'center', gap:8, padding:'10px 14px', borderRadius:9, background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.06)' }}>
                    <X size={12} color="rgba(239,68,68,0.6)" style={{ flexShrink:0 }}/>
                    <span style={{ fontSize:12.5, color:'rgba(200,210,230,0.4)' }}>{other}</span>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
              <div className="why-v2-card" style={{ flex:1 }}>
                <div className="why-v2-icon" style={{ background:'rgba(108,99,255,0.15)', border:'1.5px solid rgba(108,99,255,0.25)', marginBottom:16 }}>
                  <Globe size={22} color="#6c63ff"/>
                </div>
                <div style={{ fontSize:10.5, fontWeight:700, color:'#6c63ff', background:'rgba(108,99,255,0.1)', border:'1px solid rgba(108,99,255,0.2)', padding:'3px 10px', borderRadius:999, display:'inline-block', marginBottom:14, letterSpacing:'0.06em', textTransform:'uppercase' }}>Scale</div>
                <h3 style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:18, fontWeight:800, color:'#fff', marginBottom:10, letterSpacing:'-0.02em' }}>Designed for Partner Networks</h3>
                <p style={{ fontSize:13.5, color:'rgba(200,220,235,0.6)', lineHeight:1.7, marginBottom:18 }}>Child entities can never exceed parent pool allocation. Atomic validation enforced at every tier, every time. Scale to thousands of partners without ops overhead.</p>
                <div className="why-scale-tags" style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
                  {['Atomic pool cap','Real-time balance','Audit every allocation','Cap-enforced hierarchy'].map((t,i) => (
                    <span key={i} style={{ fontSize:10.5, fontWeight:600, padding:'4px 9px', borderRadius:999, background:'rgba(108,99,255,0.1)', color:'rgba(180,170,255,0.8)', border:'1px solid rgba(108,99,255,0.15)', whiteSpace:'nowrap' }}>{t}</span>
                  ))}
                </div>
              </div>

              <div className="why-v2-card">
                <div className="why-alert-inner" style={{ display:'flex', alignItems:'center', gap:14 }}>
                  <div className="why-v2-icon" style={{ background:'rgba(72,187,120,0.12)', border:'1.5px solid rgba(72,187,120,0.2)', flexShrink:0 }}>
                    <Headphones size={22} color="#48bb78"/>
                  </div>
                  <div>
                    <div style={{ fontSize:10.5, fontWeight:700, color:'#48bb78', background:'rgba(72,187,120,0.1)', border:'1px solid rgba(72,187,120,0.2)', padding:'3px 10px', borderRadius:999, display:'inline-block', marginBottom:8, letterSpacing:'0.06em', textTransform:'uppercase' }}>Alerts</div>
                    <h3 style={{ fontFamily:"'Plus Jakarta Sans',sans-serif", fontSize:16, fontWeight:800, color:'#fff', letterSpacing:'-0.02em' }}>Real-Time Alert Bell</h3>
                  </div>
                </div>
                <p style={{ fontSize:13, color:'rgba(200,220,235,0.55)', lineHeight:1.68, marginTop:14 }}>In-app alert bell polls every 60 seconds. Admins, distributors, and partners each see role-scoped notifications for allocations, activations, upgrades, and expiries — instantly.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════
          PRICING
      ══════════════════════════════════════ */}
      <PricingSection />

      {/* ══════════════════════════════════════
          FAQ
      ══════════════════════════════════════ */}
      <FaqSection />

      {/* ══════════════════════════════════════
          CONTACT SUPPORT BANNER
      ══════════════════════════════════════ */}
      <div style={{ background:'#F8FAFC', padding:'0 28px 64px' }}>
        <div style={{ maxWidth:900, margin:'0 auto' }}>
          <div
            style={{
              display:'flex', alignItems:'center', justifyContent:'space-between',
              gap:20, flexWrap:'wrap',
              background:'linear-gradient(135deg, var(--teal) 0%, var(--teal-dark) 100%)',
              borderRadius:20, padding:'28px 36px',
              boxShadow:'0 12px 40px rgba(37,99,235,0.30)',
            }}
          >
            <div style={{ display:'flex', alignItems:'center', gap:18 }}>
              <div style={{ width:46, height:46, borderRadius:13, background:'rgba(255,255,255,0.15)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                <MessageCircle size={22} color="#fff" />
              </div>
              <div>
                <div style={{ fontSize:16, fontWeight:800, color:'#fff', marginBottom:4, fontFamily:"'Plus Jakarta Sans',sans-serif" }}>
                  Still have questions?
                </div>
                <div style={{ fontSize:13.5, color:'rgba(255,255,255,0.78)', lineHeight:1.5 }}>
                  Our team is here to help. We'll get back to you within 24 hours.
                </div>
              </div>
            </div>
            <button
              onClick={() => navigate('/contact-support')}
              style={{
                display:'inline-flex', alignItems:'center', gap:8,
                padding:'11px 26px', borderRadius:12,
                background:'#fff', border:'none',
                fontSize:14, fontWeight:800, color:'var(--teal-dark)',
                cursor:'pointer', whiteSpace:'nowrap', flexShrink:0,
                boxShadow:'0 4px 16px rgba(0,0,0,0.14)',
                transition:'transform 0.2s, box-shadow 0.2s',
              }}
              onMouseEnter={e => { e.currentTarget.style.transform='translateY(-2px)'; e.currentTarget.style.boxShadow='0 8px 24px rgba(0,0,0,0.18)'; }}
              onMouseLeave={e => { e.currentTarget.style.transform='translateY(0)'; e.currentTarget.style.boxShadow='0 4px 16px rgba(0,0,0,0.14)'; }}
            >
              Contact Support <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════
          FOOTER
      ══════════════════════════════════════ */}
      <footer style={{ background:'#0F172A', borderTop:'1px solid rgba(255,255,255,0.06)', padding:'60px 28px 0' }}>
        <div style={{ maxWidth:1280, margin:'0 auto' }}>
          <div className="footer-grid">
            <div>
              <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:16 }}>
               <img src={logoFooter} alt="Licentic" style={{ height:'44px', width:'auto', objectFit:'contain', display:'block' }} />
              </div>
              <p style={{ fontSize:13.5, lineHeight:1.75, color:'rgba(180,200,220,0.55)', maxWidth:240, marginBottom:0 }}>
                Centralized license management for modern SaaS platforms — built for scale.
              </p>
            </div>

            <div>
              <div style={{ fontSize:11, fontWeight:700, color:'rgba(150,170,200,0.5)', letterSpacing:'0.1em', textTransform:'uppercase', marginBottom:20 }}>PRODUCT</div>
              <div style={{ display:'flex', flexDirection:'column', gap:13 }}>
                {[
                  { label:'Features', id:'features' },
                  { label:'How it Works', id:'how-it-works' },
                  { label:'Why Us', id:'why-us' },
                  { label:'Pricing', id:'pricing' },
                  { label:'FAQ', id:'faq' },
                ].map(item => (
                  <button key={item.label} onClick={() => scrollTo(item.id)} className="footer-link">{item.label}</button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize:11, fontWeight:700, color:'rgba(150,170,200,0.5)', letterSpacing:'0.1em', textTransform:'uppercase', marginBottom:20 }}>LEGAL</div>
              <div style={{ display:'flex', flexDirection:'column', gap:13 }}>
                {[
                  { label:'Privacy Policy', key:'privacy', icon:<Shield size={13}/> },
                  { label:'Terms of Service', key:'terms', icon:<FileText size={13}/> },
                  { label:'Cookie Policy', key:'cookie', icon:<Cookie size={13}/> },
                  { label:'Security', key:'security', icon:<Lock size={13}/> },
                ].map(item => (
                  <button key={item.label} onClick={() => setLegalModal(item.key)} className="footer-link">
                    <span className="footer-link-icon">{item.icon}</span>
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize:11, fontWeight:700, color:'rgba(150,170,200,0.5)', letterSpacing:'0.1em', textTransform:'uppercase', marginBottom:20 }}>CONTACT</div>
              <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
                <div style={{ display:'flex', alignItems:'flex-start', gap:10 }}>
                  <Mail size={15} color="var(--teal)" style={{ marginTop:2, flexShrink:0 }}/>
                  <span style={{ fontSize:14, color:'rgba(180,200,220,0.7)' }}>info@averlonworld.com</span>
                </div>
                <div style={{ display:'flex', alignItems:'flex-start', gap:10 }}>
                  <Phone size={15} color="var(--teal)" style={{ marginTop:2, flexShrink:0 }}/>
                  <span style={{ fontSize:14, color:'rgba(180,200,220,0.7)' }}>+91 9892440788</span>
                </div>
                <div style={{ display:'flex', alignItems:'flex-start', gap:10 }}>
                  <MapPin size={15} color="var(--teal)" style={{ marginTop:2, flexShrink:0 }}/>
                  <span style={{ fontSize:14, color:'rgba(180,200,220,0.7)', lineHeight:1.6 }}>5th Floor, Lodha Supremus II, Unit No. A-533/A-515, Wagle Industrial Estate, Thane West, Maharashtra<br/>India — 400604</span>
                </div>
                
              </div>
            </div>
          </div>

          <div style={{ borderTop:'1px solid rgba(255,255,255,0.06)', padding:'20px 0', display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:10 }}>
            <p style={{ fontSize:12.5, color:'white' }}>© 2026 LMS. All rights reserved.</p>
            <p style={{ fontSize:12.5, color:'white' }}>Powered by <strong style={{ color:'white' }}>Averlon</strong></p>
          </div>
        </div>
      </footer>
    </div>
  );
}