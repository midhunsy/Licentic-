import { useState } from 'react';
import {
  UserIcon, Shield, Lock, Mail, Building2, Crown,
  CheckCircle2, AlertCircle, Save, X,
} from 'lucide-react';
import API from '@/api/axiosInstance';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'react-toastify';

// ============================================================
// THEME PALETTE — mirrors PendingRequests exactly
// ============================================================
const T = {
  navy:        "#1B3A5C",
  navyLight:   "#234B73",
  blue:        "#0EA5E9",
  blueDark:    "#0284C7",
  cyan:        "#22D3EE",
  cyanSoft:    "#A5F3FC",
  skyBg:       "#E8F4FA",
  white:       "#FFFFFF",
  offWhite:    "#F0F7FB",
  textDark:    "#0F2A44",
  textMid:     "#4B6A8A",
  textLight:   "#8BAAC4",
  border:      "#D0E3F0",
  shadow:      "0 8px 32px -8px rgba(27,58,92,0.18), 0 2px 0 0 rgba(255,255,255,0.25) inset, 0 -1px 0 0 rgba(0,0,0,0.04) inset",
  shadowLg:    "0 14px 40px -8px rgba(27,58,92,0.22), 0 2px 0 0 rgba(255,255,255,0.30) inset, 0 -1px 0 0 rgba(0,0,0,0.04) inset",
  shadowHover: "0 18px 50px -8px rgba(27,58,92,0.28), 0 2px 0 0 rgba(255,255,255,0.35) inset",
};

// 3D-lift card wrapper
const Card3D = ({ children, className = "", style = {} }) => (
  <div
    className={`relative rounded-2xl transition-all duration-500 ${className}`}
    style={{
      background: T.white, border: `1px solid ${T.border}`,
      boxShadow: T.shadow, transform: "perspective(800px) rotateX(0deg)", ...style,
    }}
    onMouseEnter={(e) => { e.currentTarget.style.boxShadow = T.shadowHover; e.currentTarget.style.transform = "perspective(800px) rotateX(1.5deg) translateY(-4px)"; }}
    onMouseLeave={(e) => { e.currentTarget.style.boxShadow = T.shadow; e.currentTarget.style.transform = "perspective(800px) rotateX(0deg) translateY(0)"; }}
  >
    {children}
  </div>
);

// Themed pill badge
const Pill = ({ children, bg, color, borderColor, icon: Icon }) => (
  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
    style={{ background: bg, color, border: `1px solid ${borderColor}` }}>
    {Icon && <Icon className="w-3 h-3" />}
    {children}
  </span>
);

// Themed input
const ThemedInput = ({ id, type = "text", value, onChange, placeholder, disabled, error }) => (
  <input
    id={id}
    type={type}
    value={value}
    onChange={onChange}
    placeholder={placeholder}
    disabled={disabled}
    style={{
      height: 44,
      width: "100%",
      background: disabled ? T.skyBg : T.white,
      border: `1.5px solid ${error ? "#FCA5A5" : T.border}`,
      borderRadius: 12,
      color: disabled ? T.textLight : T.textDark,
      fontSize: 14,
      padding: "0 16px",
      outline: "none",
      transition: "border-color 0.2s",
      cursor: disabled ? "not-allowed" : "text",
    }}
    onFocus={(e) => { if (!disabled) e.target.style.borderColor = error ? "#EF4444" : T.blue; }}
    onBlur={(e) => { e.target.style.borderColor = error ? "#FCA5A5" : T.border; }}
  />
);

// Permission item
function PermissionItem({ icon: Icon, text, isAdmin }) {
  return (
    <div
      className="flex items-center gap-3 p-3 rounded-xl transition-all duration-200"
      style={{ background: T.skyBg, border: `1px solid ${T.border}` }}
      onMouseEnter={(e) => { e.currentTarget.style.background = T.border; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = T.skyBg; }}
    >
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
        style={{
          background: isAdmin
            ? "linear-gradient(135deg, #7C3AED, #9333EA)"
            : `linear-gradient(135deg, ${T.blue}, ${T.blueDark})`,
          boxShadow: "0 3px 8px rgba(0,0,0,0.15)",
        }}
      >
        <Icon style={{ color: T.white, width: 15, height: 15 }} />
      </div>
      <span className="text-sm font-semibold" style={{ color: T.textDark }}>{text}</span>
    </div>
  );
}

export default function Settings() {
  // ── All original state & logic untouched ──────────────────
  const [activeTab, setActiveTab] = useState('profile');
  const [loading, setLoading] = useState(false);
  const { user, login } = useAuth();
  const [profileData, setProfileData] = useState({
    name:    user.name,
    email:   user.email,
    orgName: user.orgName || '',
    role:    user.role || 'customer',
  });
  const [errors, setErrors] = useState({});

  const handleProfileChange = (field, value) => {
    setProfileData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: '' }));
  };

  const handleUpdateProfile = async () => {
    setLoading(true);
    setErrors({});
    const payLoad = { name: profileData.name, email: profileData.email, orgName: profileData.orgName };
    try {
      const response = await API.patch('/api/auth/update/me', payLoad);
      if (response.data.success) {
        toast.success('Profile updated successfully');
        login(response.data.user);
      }
    } catch (error) {
      if (error.response?.data?.errors) setErrors(error.response.data.errors);
      else if (error.response?.data?.message) setErrors({ general: error.response.data.message });
    } finally { setLoading(false); }
  };

  const handlePasswordReset = async () => {
    setLoading(true);
    try {
      await API.post('/api/auth/forgot-password', { email: user.email });
      toast.success('Password reset link has been sent to your registered email address.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to send password reset email');
    } finally { setLoading(false); }
  };

  const handleCancel = () => {
    setProfileData({ name: user.name, email: user.email, orgName: user.orgName || '' });
    setErrors({});
  };

  const isAdmin = user.role === 'admin';

  const tabs = [
    { value: 'profile', label: 'Profile',              icon: UserIcon },
    { value: 'rbac',    label: 'Roles & Permissions',  icon: Shield   },
  ];

  // ────────────────────────────────────────────────────────
  return (
    <div className="space-y-6" style={{ minHeight: "100vh", background: T.offWhite, padding: 24 }}>

      {/* ── Header banner ── */}
      <div
        className="rounded-2xl p-6"
        style={{ background: `linear-gradient(135deg, ${T.navy} 0%, ${T.navyLight} 60%, ${T.blue} 100%)`, boxShadow: T.shadowLg }}
      >
        <div className="flex items-center gap-4">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.25)" }}
          >
            <UserIcon style={{ color: T.white, width: 24, height: 24 }} />
          </div>
          <div>
            <h1 className="text-2xl font-bold" style={{ color: T.white }}>Account Settings</h1>
            <p className="mt-1 text-sm" style={{ color: T.cyanSoft }}>Manage your profile and access permissions</p>
          </div>
          <div className="ml-auto">
            <Pill
              bg="rgba(255,255,255,0.15)"
              color={T.white}
              borderColor="rgba(255,255,255,0.25)"
              icon={isAdmin ? Crown : Shield}
            >
              {user.role || 'User'}
            </Pill>
          </div>
        </div>
      </div>

      {/* ── Custom tab bar ── */}
      <Card3D>
        <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: `linear-gradient(90deg, ${T.blue}, ${T.cyan})` }} />
        <div className="flex items-center gap-2 p-3">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.value;
            return (
              <button
                key={tab.value}
                onClick={() => setActiveTab(tab.value)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300"
                style={{
                  background: isActive ? `linear-gradient(135deg, ${T.blue}, ${T.blueDark})` : T.skyBg,
                  color:      isActive ? T.white : T.textMid,
                  border:     `1px solid ${isActive ? T.blue : T.border}`,
                  boxShadow:  isActive ? "0 4px 14px rgba(14,165,233,0.35)" : "none",
                }}
              >
                <Icon style={{ width: 16, height: 16 }} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </Card3D>

      {/* ══════════════════════════════════════════════════════
          PROFILE TAB
      ══════════════════════════════════════════════════════ */}
      {activeTab === 'profile' && (
        <div className="space-y-6">

          {/* Profile Information Card */}
          <Card3D>
            <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: `linear-gradient(90deg, ${T.navy}, ${T.blue})` }} />

            {/* Card header */}
            <div className="p-5 flex items-center justify-between" style={{ borderBottom: `1px solid ${T.border}` }}>
              <div className="flex items-center gap-3">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center"
                  style={{ background: `linear-gradient(135deg, ${T.blue}, ${T.cyan})`, boxShadow: "0 4px 12px rgba(14,165,233,0.25)" }}
                >
                  <UserIcon style={{ color: T.white, width: 18, height: 18 }} />
                </div>
                <div>
                  <h2 className="text-base font-bold" style={{ color: T.textDark }}>Profile Information</h2>
                  <p className="text-xs mt-0.5" style={{ color: T.textMid }}>Update your personal information and organization details</p>
                </div>
              </div>
              <Pill
                bg={isAdmin ? "#F5F3FF" : T.skyBg}
                color={isAdmin ? "#6D28D9" : T.navy}
                borderColor={isAdmin ? "#DDD6FE" : T.border}
                icon={isAdmin ? Crown : Shield}
              >
                {user.role || 'User'}
              </Pill>
            </div>

            <div className="p-6">
              {/* General error */}
              {errors.general && (
                <div className="flex items-start gap-3 p-4 rounded-xl mb-5" style={{ background: "#FEF2F2", border: "1px solid #FECACA" }}>
                  <AlertCircle style={{ color: "#EF4444", width: 18, height: 18, flexShrink: 0, marginTop: 1 }} />
                  <span className="text-sm font-semibold" style={{ color: "#991B1B" }}>{errors.general}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Full Name */}
                <div className="space-y-1.5">
                  <label htmlFor="name" className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5" style={{ color: T.textMid }}>
                    <UserIcon style={{ width: 13, height: 13 }} /> Full Name
                  </label>
                  <ThemedInput
                    id="name"
                    value={profileData.name}
                    onChange={(e) => handleProfileChange('name', e.target.value)}
                    placeholder="Enter your full name"
                    error={errors.name}
                  />
                  {errors.name && (
                    <div className="flex items-center gap-1 text-xs" style={{ color: "#EF4444" }}>
                      <AlertCircle style={{ width: 11, height: 11 }} />{errors.name}
                    </div>
                  )}
                </div>

                {/* Email */}
                <div className="space-y-1.5">
                  <label htmlFor="email" className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5" style={{ color: T.textMid }}>
                    <Mail style={{ width: 13, height: 13 }} /> Email Address
                  </label>
                  <ThemedInput
                    id="email"
                    type="email"
                    value={profileData.email}
                    onChange={(e) => handleProfileChange('email', e.target.value)}
                    placeholder="your.email@example.com"
                    error={errors.email}
                  />
                  {errors.email && (
                    <div className="flex items-center gap-1 text-xs" style={{ color: "#EF4444" }}>
                      <AlertCircle style={{ width: 11, height: 11 }} />{errors.email}
                    </div>
                  )}
                </div>

                {/* Organization */}
                <div className="space-y-1.5">
                  <label htmlFor="orgName" className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5" style={{ color: T.textMid }}>
                    <Building2 style={{ width: 13, height: 13 }} /> Organization Name
                  </label>
                  <ThemedInput
                    id="orgName"
                    value={profileData.orgName}
                    onChange={(e) => handleProfileChange('orgName', e.target.value)}
                    placeholder="Enter your organization name"
                    error={errors.orgName}
                  />
                  {errors.orgName && (
                    <div className="flex items-center gap-1 text-xs" style={{ color: "#EF4444" }}>
                      <AlertCircle style={{ width: 11, height: 11 }} />{errors.orgName}
                    </div>
                  )}
                </div>

                {/* Role (read-only) */}
                <div className="space-y-1.5">
                  <label htmlFor="role" className="text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5" style={{ color: T.textMid }}>
                    <Shield style={{ width: 13, height: 13 }} /> Role
                  </label>
                  <div className="relative">
                    <ThemedInput id="role" value={profileData.role} disabled placeholder="Your role" />
                    <Lock style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", width: 14, height: 14, color: T.textLight }} />
                  </div>
                  <p className="text-xs" style={{ color: T.textLight }}>Contact admin to change your role</p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex justify-end gap-3 pt-5 mt-2" style={{ borderTop: `1px solid ${T.border}` }}>
                <button
                  onClick={handleCancel}
                  disabled={loading}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300 disabled:opacity-50"
                  style={{ background: T.skyBg, color: T.textDark, border: `1px solid ${T.border}` }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = T.border; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = T.skyBg; }}
                >
                  <X style={{ width: 15, height: 15 }} /> Cancel
                </button>
                <button
                  onClick={handleUpdateProfile}
                  disabled={loading}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300 disabled:opacity-50"
                  style={{
                    background: `linear-gradient(135deg, ${T.blue}, ${T.blueDark})`,
                    color: T.white,
                    boxShadow: "0 4px 14px rgba(14,165,233,0.35)",
                  }}
                  onMouseEnter={(e) => { if (!loading) { e.currentTarget.style.transform = "translateY(-1px)"; e.currentTarget.style.boxShadow = "0 6px 20px rgba(14,165,233,0.5)"; } }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = "0 4px 14px rgba(14,165,233,0.35)"; }}
                >
                  {loading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 style={{ width: 15, height: 15 }} /> Save Changes
                    </>
                  )}
                </button>
              </div>
            </div>
          </Card3D>

          {/* Security Card */}
          <Card3D>
            <div style={{ height: 4, borderRadius: "12px 12px 0 0", background: "linear-gradient(90deg, #7C3AED, #9333EA)" }} />

            {/* Card header */}
            <div className="p-5 flex items-center gap-3" style={{ borderBottom: `1px solid ${T.border}` }}>
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center"
                style={{ background: "linear-gradient(135deg, #7C3AED, #9333EA)", boxShadow: "0 4px 12px rgba(124,58,237,0.25)" }}
              >
                <Lock style={{ color: T.white, width: 18, height: 18 }} />
              </div>
              <div>
                <h2 className="text-base font-bold" style={{ color: T.textDark }}>Security Settings</h2>
                <p className="text-xs mt-0.5" style={{ color: T.textMid }}>Manage your password and security preferences</p>
              </div>
            </div>

            <div className="p-6 space-y-5">
              {/* Security info block */}
              <div className="rounded-xl p-5" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                <div className="flex items-start gap-4">
                  <div
                    className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0"
                    style={{ background: "linear-gradient(135deg, #7C3AED, #9333EA)", boxShadow: "0 4px 12px rgba(124,58,237,0.25)" }}
                  >
                    <Mail style={{ color: T.white, width: 20, height: 20 }} />
                  </div>
                  <div className="flex-1">
                    <h3 className="text-sm font-bold mb-1.5" style={{ color: T.textDark }}>Secure Password Reset</h3>
                    <p className="text-xs leading-relaxed mb-4" style={{ color: T.textMid }}>
                      To maintain enterprise-grade security, password changes are handled through a secure email verification process. A one-time, time-bound reset link will be sent to your registered email address.
                    </p>
                    {/* Email chip */}
                    <div
                      className="flex items-center justify-between px-4 py-2.5 rounded-xl"
                      style={{ background: T.white, border: `1px solid ${T.border}` }}
                    >
                      <div className="flex items-center gap-2">
                        <Mail style={{ width: 14, height: 14, color: "#7C3AED" }} />
                        <span className="text-xs" style={{ color: T.textMid }}>Registered Email:</span>
                      </div>
                      <span className="text-sm font-bold" style={{ color: T.textDark }}>{user.email}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Warning */}
              <div
                className="flex items-start gap-3 p-4 rounded-xl"
                style={{ background: "#FFFBEB", border: "1px solid #FDE68A" }}
              >
                <AlertCircle style={{ color: "#D97706", width: 16, height: 16, flexShrink: 0, marginTop: 1 }} />
                <p className="text-xs leading-relaxed" style={{ color: "#92400E" }}>
                  <strong>Security Notice:</strong> Reset links expire automatically and can only be used once. If you did not initiate this request, please contact your system administrator immediately.
                </p>
              </div>

              {/* Send button */}
              <div className="flex justify-end">
                <button
                  onClick={handlePasswordReset}
                  disabled={loading}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300 disabled:opacity-50"
                  style={{
                    background: "linear-gradient(135deg, #7C3AED, #9333EA)",
                    color: T.white,
                    boxShadow: "0 4px 14px rgba(124,58,237,0.35)",
                  }}
                  onMouseEnter={(e) => { if (!loading) { e.currentTarget.style.transform = "translateY(-1px)"; e.currentTarget.style.boxShadow = "0 6px 20px rgba(124,58,237,0.5)"; } }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = "0 4px 14px rgba(124,58,237,0.35)"; }}
                >
                  {loading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Mail style={{ width: 15, height: 15 }} /> Send Password Reset Email
                    </>
                  )}
                </button>
              </div>
            </div>
          </Card3D>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════
          RBAC TAB
      ══════════════════════════════════════════════════════ */}
      {activeTab === 'rbac' && (
        <Card3D>
          <div style={{
            height: 4, borderRadius: "12px 12px 0 0",
            background: isAdmin ? "linear-gradient(90deg, #7C3AED, #9333EA)" : `linear-gradient(90deg, ${T.navy}, ${T.blue})`,
          }} />

          {/* Card header */}
          <div className="p-5 flex items-center gap-3" style={{ borderBottom: `1px solid ${T.border}` }}>
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center"
              style={{
                background: isAdmin ? "linear-gradient(135deg, #7C3AED, #9333EA)" : `linear-gradient(135deg, ${T.blue}, ${T.cyan})`,
                boxShadow: isAdmin ? "0 4px 12px rgba(124,58,237,0.25)" : "0 4px 12px rgba(14,165,233,0.25)",
              }}
            >
              <Shield style={{ color: T.white, width: 18, height: 18 }} />
            </div>
            <div>
              <h2 className="text-base font-bold" style={{ color: T.textDark }}>Roles & Permissions</h2>
              <p className="text-xs mt-0.5" style={{ color: T.textMid }}>Your current role and access permissions in the system</p>
            </div>
          </div>

          <div className="p-6 space-y-5">
            {/* Role info block */}
            <div
              className="rounded-xl p-5"
              style={{
                background: isAdmin ? "#F5F3FF" : T.skyBg,
                border: `1px solid ${isAdmin ? "#DDD6FE" : T.border}`,
              }}
            >
              <div className="flex items-center justify-between mb-4">
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <h3 className="text-base font-bold" style={{ color: T.textDark }}>Your Current Role</h3>
                    <span
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold"
                      style={{
                        background: isAdmin ? "linear-gradient(135deg, #7C3AED, #9333EA)" : `linear-gradient(135deg, ${T.blue}, ${T.blueDark})`,
                        color: T.white,
                        boxShadow: isAdmin ? "0 3px 10px rgba(124,58,237,0.3)" : "0 3px 10px rgba(14,165,233,0.3)",
                      }}
                    >
                      {isAdmin && <Crown style={{ width: 12, height: 12 }} />}
                      {user.role || 'User'}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: T.textMid }}>
                    {isAdmin
                      ? "Full administrative access to all system features, user management, and configurations"
                      : "Standard user access with permissions to manage your own content and view analytics"}
                  </p>
                </div>
              </div>

              {/* Permissions grid */}
              <div className="pt-4" style={{ borderTop: `1px solid ${isAdmin ? "#DDD6FE" : T.border}` }}>
                <h4 className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: T.textMid }}>Access Permissions</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {isAdmin ? (
                    <>
                      <PermissionItem icon={Shield}       text="Full system access"        isAdmin />
                      <PermissionItem icon={UserIcon}     text="Manage all users"          isAdmin />
                      <PermissionItem icon={CheckCircle2} text="Create and modify licenses" isAdmin />
                      <PermissionItem icon={Shield}       text="System configuration"      isAdmin />
                      <PermissionItem icon={Lock}         text="Security settings"         isAdmin />
                      <PermissionItem icon={Crown}        text="Administrative tools"      isAdmin />
                    </>
                  ) : (
                    <>
                      <PermissionItem icon={UserIcon}     text="View dashboard"     isAdmin={false} />
                      <PermissionItem icon={CheckCircle2} text="Manage own licenses" isAdmin={false} />
                      <PermissionItem icon={Shield}       text="View analytics"     isAdmin={false} />
                      <PermissionItem icon={UserIcon}     text="Update profile"     isAdmin={false} />
                      <PermissionItem icon={Lock}         text="Change password"    isAdmin={false} />
                      <PermissionItem icon={Mail}         text="Email notifications" isAdmin={false} />
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Info notice */}
            <div className="flex items-start gap-3 p-4 rounded-xl" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
              <AlertCircle style={{ color: T.blue, width: 16, height: 16, flexShrink: 0, marginTop: 1 }} />
              <div>
                <h4 className="text-xs font-bold mb-1" style={{ color: T.textDark }}>Role Change Request</h4>
                <p className="text-xs leading-relaxed" style={{ color: T.textMid }}>
                  Role changes and additional permissions must be requested from your system administrator. Contact support if you need elevated access.
                </p>
              </div>
            </div>
          </div>
        </Card3D>
      )}
    </div>
  );
}