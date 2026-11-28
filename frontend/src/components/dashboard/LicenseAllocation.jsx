import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { 
  ChevronRight, 
  Search, 
  Calendar, 
  Package, 
  Users, 
  CheckCircle2, 
  UserPlus,
  TrendingUp,
  Award,
  ChevronLeft,
  AlertCircle,
  BarChart3,
  ShieldCheck,
  Sparkles,
  Check,
  Clock,
  Zap,
  ArrowRight,
  MoreVertical,
  Mail,
  Building2
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import API from "@/api/axiosInstance";
import { toast } from "react-toastify";
import CreateCustomerForLicense from "./CreateCustomerForLicense";
import SearchSelect from "../ui/search-select";
import { useLicenseRefresh } from "@/context/LicenseContext";
import { useProductFilter } from "@/context/ProductFilterContext";
import { useAuth } from "@/context/AuthContext";
import ActiveProductFilter from "../dashboard/ActiveProductFilter";
import { T } from "./theme";
import { Card3D } from "./kit";

// ============================================================
// THEME PALETTE (matching license page)
// ============================================================

// 3D Card Wrapper

// Themed badge
const Pill = ({ children, bg, color, border: borderColor }) => (
  <span
    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
    style={{ background: bg, color, border: `1px solid ${borderColor || bg}` }}
  >
    {children}
  </span>
);

function LicenseAllocation() {
  const [step, setStep] = useState(1);
  const [licenses, setLicenses] = useState([]);
  const [users, setUsers] = useState([]);
  const { selectedProduct: globalProduct } = useProductFilter();
  const [loading, setLoading] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateCustomer, setShowCreateCustomer] = useState(false);
  const { triggerLicenseRefresh, refreshKey } = useLicenseRefresh();
  const { user } = useAuth();
  // The organization may give any length (a 7-day trial, until a date); partners give the plan's periods
  const canChooseLength = ["company", "admin", "staff"].includes(user?.role);

  const [formData, setFormData] = useState({
    licenseId: "",
    recipientId: "",
    quantity: "",
    billingPeriod: "monthly",
  });

  const fetchLicenses = async () => {
    try {
      const query = new URLSearchParams({
        ...(globalProduct && { productId: globalProduct._id }),
      }).toString();
      
      const response = await API.get(`/api/license/own-licenses${query ? `?${query}` : ''}`);
      setLicenses(response.data.licenses || []);
    } catch (error) {
      console.error("Error fetching licenses:", error);
      toast.error("Failed to fetch licenses");
    }
  };

  const fetchUsers = async () => {
    try {
      const response = await API.get("/api/user/role-users");
      const allUsers = response.data.data?.users || response.data.users || [];
      setUsers(allUsers);
    } catch (error) {
      console.error("Error fetching users:", error);
      toast.error(error.response?.data?.message || "Failed to fetch users");
    }
  };

  useEffect(() => {
    fetchLicenses();
    fetchUsers();
  }, [refreshKey, globalProduct]);

  useEffect(() => {
    if (globalProduct) {
      setSelectedProduct(globalProduct.name);
      setFormData({
        licenseId: "",
        recipientId: "",
        quantity: "",
        billingPeriod: "monthly",
      });
    }
  }, [globalProduct]);

  const groupedLicenses = licenses.reduce((acc, license) => {
    const productName = license.productId?.name || "Unknown Product";
    if (!acc[productName]) {
      acc[productName] = [];
    }
    acc[productName].push(license);
    return acc;
  }, {});

  const products = Object.keys(groupedLicenses).sort();
  const effectiveSelectedProduct = globalProduct?.name || selectedProduct;
  const filteredLicenses = effectiveSelectedProduct
    ? groupedLicenses[effectiveSelectedProduct] || []
    : licenses;

  const filteredUsers = users.filter((u) => {
    const userRole = u.role ? u.role.toLowerCase().trim() : "";
    const filterRole = userRoleFilter.toLowerCase().trim();
    const matchesRole = filterRole === "all" || userRole === filterRole;

    const searchLower = searchQuery.toLowerCase().trim();
    const matchesSearch =
      searchQuery === "" ||
      (u.name && u.name.toLowerCase().includes(searchLower)) ||
      (u.email && u.email.toLowerCase().includes(searchLower));

    return matchesRole && matchesSearch;
  });

  const selectedLicense = licenses.find((lic) => lic._id === formData.licenseId);
  const selectedUser = users.find((u) => u._id === formData.recipientId);

  const getBillingPeriodOptions = () => {
    const fixedDays = selectedLicense?.licenseTypeId?.fixedDays;
    if (fixedDays) return [{ value: "monthly", label: "Plan length", days: fixedDays }];
    if (!selectedLicense?.licenseTypeId?.validityConfig) {
      return [
        { value: "monthly", label: "Monthly", days: 30 },
        { value: "quarterly", label: "Quarterly", days: 90 },
        { value: "half-yearly", label: "Half-Yearly", days: 180 },
        { value: "yearly", label: "Yearly", days: 365 },
      ];
    }

    const validityConfig = selectedLicense.licenseTypeId.validityConfig;
    const options = [];

    if (validityConfig.monthly) {
      options.push({ value: "monthly", label: "Monthly", days: validityConfig.monthly });
    }
    if (validityConfig.quarterly) {
      options.push({ value: "quarterly", label: "Quarterly", days: validityConfig.quarterly });
    }
    if (validityConfig["half-yearly"]) {
      options.push({ value: "half-yearly", label: "Half-Yearly", days: validityConfig["half-yearly"] });
    }
    if (validityConfig.yearly) {
      options.push({ value: "yearly", label: "Yearly", days: validityConfig.yearly });
    }

    return options;
  };

  const billingPeriodOptions = getBillingPeriodOptions();
  const selectedBillingPeriod = billingPeriodOptions.find(
    (opt) => opt.value === formData.billingPeriod
  );

  // The length this allocation gets: the plan's, a number of days, or until a date (end of that day)
  const durationMode = canChooseLength ? formData.durationMode || "plan" : "plan";
  const DAY_MS = 24 * 60 * 60 * 1000;
  const untilEnd = formData.untilDate ? new Date(`${formData.untilDate}T23:59:59`) : null;
  const effectiveDays =
    durationMode === "days"
      ? Number(formData.customDays)
      : durationMode === "until"
        ? untilEnd && untilEnd > new Date() ? Math.ceil((untilEnd - new Date()) / DAY_MS) : 0
        : selectedBillingPeriod?.days;
  const durationValid =
    durationMode === "days"
      ? Number.isInteger(effectiveDays) && effectiveDays >= 1 && effectiveDays <= 3650
      : durationMode === "until"
        ? effectiveDays >= 1 && effectiveDays <= 3650
        : !!formData.billingPeriod;
  const endsOn = effectiveDays ? new Date(Date.now() + effectiveDays * DAY_MS) : null;
  const durationLabel =
    durationMode === "days"
      ? `${effectiveDays || "?"} days (custom)`
      : durationMode === "until"
        ? `Until ${untilEnd ? untilEnd.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "?"}`
        : `${selectedBillingPeriod?.label} (${selectedBillingPeriod?.days} days)`;

  const handleNext = () => {
    if (step < 3) setStep(step + 1);
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
  };

  const handleProductChange = (product) => {
    setSelectedProduct(product);
    setFormData({
      ...formData,
      licenseId: "",
      quantity: "",
      billingPeriod: "monthly",
    });
  };

  const handleRoleFilterChange = (role) => {
    setUserRoleFilter(role);
    setFormData({ ...formData, recipientId: "" });
  };

  const handleSearchChange = (e) => {
    setSearchQuery(e.target.value);
    setFormData({ ...formData, recipientId: "" });
  };

  const handleSubmit = async () => {
    const quantity = parseInt(formData.quantity);

    if (!formData.licenseId || !formData.recipientId || !quantity || quantity <= 0) {
      toast.error("Please fill in all required fields");
      return;
    }

    if (!durationValid) {
      toast.error(durationMode === "plan" ? "Please select a billing period" : "Enter a length from 1 to 3650 days, or a future date");
      return;
    }

    if (selectedLicense && quantity > selectedLicense.remainingUnits) {
      toast.error(`Cannot allocate more than ${selectedLicense.remainingUnits} licenses`);
      return;
    }

    try {
      setLoading(true);

      const payload = {
        licenseId: formData.licenseId,
        newOwnerId: formData.recipientId,
        units: quantity,
        billingPeriod: formData.billingPeriod,
        ...(durationMode === "days" ? { durationDays: Number(formData.customDays) } : {}),
        ...(durationMode === "until" ? { endDate: formData.untilDate } : {}),
      };

      await API.post("/api/license/allocate", payload);

      toast.success("License allocation successful!");
      
      setStep(1);
      setSelectedProduct("");
      setFormData({
        licenseId: "",
        recipientId: "",
        quantity: "",
        billingPeriod: "monthly",
      });
      setUserRoleFilter("all");
      setSearchQuery("");
      
      await fetchLicenses();
      await fetchUsers();
      
      triggerLicenseRefresh();
    } catch (error) {
      console.error("Allocation error:", error);
      toast.error(error.response?.data?.message || "Allocation failed");
    } finally {
      setLoading(false);
    }
  };

  const getRoleBadgeStyle = (role) => {
    const styles = {
      customer: { bg: T.skyBg, color: T.navy, border: T.border },
      channel_partner: { bg: T.purpleSoft, color: T.purple, border: "#ddd6fe" },
      distributor: { bg: T.greenSoft, color: T.green, border: "#A7F3D0" },
    };
    return styles[role] || { bg: T.offWhite, color: T.textMid, border: T.border };
  };

  const steps = [
    { number: 1, title: "License", icon: Package },
    { number: 2, title: "User", icon: Users },
    { number: 3, title: "Review", icon: CheckCircle2 },
  ];

  return (
    <div className="p-4 sm:p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        
        <ActiveProductFilter />

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Award className="h-6 w-6 text-sky-600" /> Allocate licenses</h1>
            <p className="mt-1 text-sm text-gray-500">Give a license from one of your pools to a partner or customer, in three steps.</p>
          </div>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { 
              label: globalProduct ? `${globalProduct.name} Total` : "Total Licenses",
              value: filteredLicenses.reduce((sum, lic) => sum + lic.totalUnits, 0),
              icon: Package,
              gradient: T.navy,
              delay: 0
            },
            {
              label: "Available",
              value: filteredLicenses.reduce((sum, lic) => sum + lic.remainingUnits, 0),
              icon: TrendingUp,
              gradient: T.navyLight,
              delay: 100
            },
            {
              label: "Total Users",
              value: users.length,
              icon: Users,
              gradient: T.blue,
              delay: 200
            }
          ].map((stat, idx) => (
            <Card3D key={idx} delay={stat.delay} className="overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 rounded-t-3xl" style={{ background: stat.gradient }} />
              <div className="p-6">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-sm font-semibold text-gray-600">{stat.label}</span>
                  <div className="p-2.5 rounded-xl" style={{ background: T.skyBg }}>
                    <stat.icon className="w-5 h-5" style={{ color: T.navy }} />
                  </div>
                </div>
                <p className="text-3xl font-bold text-gray-900">{stat.value}</p>
                <div className="flex items-center gap-1.5 mt-2">
                  <Zap className="w-4 h-4" style={{ color: T.navy }} />
                  <span className="text-xs font-medium" style={{ color: T.navy }}>Live data</span>
                </div>
              </div>
            </Card3D>
          ))}
        </div>

        {/* Create Customer Section */}
        <Card3D className="overflow-hidden animate-slideUp" delay={300}>
          <div className="p-6" style={{ background: `linear-gradient(135deg, ${T.white} 0%, #f0fdf4 100%)` }}>
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="p-3 rounded-xl" style={{ background: T.greenSoft }}>
                  <UserPlus className="w-6 h-6" style={{ color: T.green }} />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Create New Customer</h3>
                  <p className="text-sm text-gray-600 mt-1">Add a new customer before assigning licenses</p>
                </div>
              </div>
              <button
                onClick={() => setShowCreateCustomer(!showCreateCustomer)}
                className="px-6 py-3 rounded-xl text-sm font-semibold transition-all duration-200"
                style={{
                  background: showCreateCustomer ? T.offWhite : `linear-gradient(135deg, ${T.green} 0%, #34d399 100%)`,
                  color: showCreateCustomer ? T.textMid : T.white,
                  border: `2px solid ${showCreateCustomer ? T.border : 'transparent'}`,
                  boxShadow: showCreateCustomer ? 'none' : '0 4px 14px -4px rgba(16,185,129,0.5)'
                }}
              >
                {showCreateCustomer ? (
                  <span className="flex items-center gap-2">
                    <ChevronLeft className="w-4 h-4" />
                    Hide Form
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <UserPlus className="w-4 h-4" />
                    Create Customer
                  </span>
                )}
              </button>
            </div>
          </div>

          {showCreateCustomer && (
            <div className="p-6 border-t" style={{ borderColor: T.border }}>
              <CreateCustomerForLicense
                onSuccess={async (customer) => {
                  setShowCreateCustomer(false);
                  await fetchUsers();
                  // Pick them as the recipient straight away (an existing customer may sit outside the list)
                  if (customer?._id) {
                    setUsers((prev) => (prev.some((u) => u._id === customer._id) ? prev : [...prev, { ...customer, role: "customer" }]));
                    setFormData((f) => ({ ...f, recipientId: customer._id }));
                  }
                }}
                onCancel={() => setShowCreateCustomer(false)}
              />
            </div>
          )}
        </Card3D>

        {/* Progress Indicator */}
        <div className="max-w-3xl mx-auto py-8 animate-slideDown" delay={400}>
          <div className="flex items-center justify-between relative">
            {/* Progress Line */}
            <div className="absolute top-6 left-0 right-0 h-1 rounded-full -z-10" style={{ background: T.border }}>
              <div 
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${((step - 1) / 2) * 100}%`,
                  background: T.navy
                }}
              />
            </div>

            {steps.map((stepItem) => {
              const StepIcon = stepItem.icon;
              const isActive = step === stepItem.number;
              const isCompleted = step > stepItem.number;

              return (
                <div key={stepItem.number} className="flex flex-col items-center relative z-10">
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-300 ${
                      isCompleted
                        ? "shadow-lg"
                        : isActive
                        ? "shadow-lg scale-110"
                        : ""
                    }`}
                    style={{
                      background: isCompleted
                        ? `linear-gradient(135deg, ${T.green} 0%, #34d399 100%)`
                        : isActive
                        ? T.navy
                        : T.white,
                      border: `2px solid ${isCompleted ? T.green : isActive ? T.navy : T.border}`,
                      boxShadow: isActive || isCompleted ? '0 4px 14px -4px rgba(30,90,150,0.5)' : 'none'
                    }}
                  >
                    {isCompleted ? (
                      <Check className="w-6 h-6 text-white" />
                    ) : (
                      <StepIcon className={`w-5 h-5 ${isActive ? "text-white" : "text-gray-400"}`} />
                    )}
                  </div>
                  <div className="mt-3 text-center">
                    <p className={`text-sm font-semibold ${isActive ? "text-blue-600" : isCompleted ? "text-green-600" : "text-gray-400"}`}>
                      Step {stepItem.number}
                    </p>
                    <p className={`text-xs ${isActive || isCompleted ? "text-gray-700" : "text-gray-400"}`}>
                      {stepItem.title}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Step Content */}
        <div className="max-w-5xl mx-auto">
          {/* STEP 1: Select License */}
          {step === 1 && (
            <Card3D className="overflow-hidden animate-slideUp">
              <div className="p-8" style={{ background: T.white }}>
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-3 rounded-xl" style={{ background: T.navy }}>
                    <Package className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-gray-900">
                      {globalProduct ? 'Select License & Duration' : 'Select Product, License & Duration'}
                    </h2>
                    <p className="text-sm text-gray-600 mt-1">
                      {globalProduct 
                        ? `Choose from ${globalProduct.name} license pools and subscription duration`
                        : 'Choose the product, license pool and subscription duration'
                      }
                    </p>
                  </div>
                </div>

                <div className="space-y-6">
                  {/* Product Selection (if no global filter) */}
                  {!globalProduct && (
                    <div className="space-y-2">
                      <Label className="text-gray-700 font-semibold flex items-center gap-2">
                        <Sparkles className="w-4 h-4" style={{ color: T.navy }} />
                        Product
                      </Label>
                      <SearchSelect
                        aria-label="Product"
                        value={selectedProduct}
                        onChange={(v) => handleProductChange(v)}
                        options={products.map((product) => ({ value: product, label: product }))}
                        placeholder="Choose a product"
                        searchPlaceholder="Search products…"
                        icon={Package}
                        triggerClassName="h-12 rounded-xl"
                        className="max-w-md"
                      />
                    </div>
                  )}

                  {/* Selected Product Info */}
                  {globalProduct && (
                    <div className="p-4 border-2 rounded-xl animate-slideDown" style={{ borderColor: T.navy, background: T.skyBg }}>
                      <div className="flex items-center gap-3">
                        <Package className="w-5 h-5" style={{ color: T.navy }} />
                        <div>
                          <p className="text-xs text-gray-600 mb-1">Selected Product</p>
                          <p className="font-bold text-gray-900 text-lg">{globalProduct.name}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* License Pool Selection */}
                  {(selectedProduct || globalProduct) && (
                    <div className="space-y-2 animate-slideDown">
                      <Label className="text-gray-700 font-semibold flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4" style={{ color: T.navy }} />
                        Available License Pool
                      </Label>
                      <SearchSelect
                        aria-label="License pool"
                        value={formData.licenseId}
                        onChange={(value) => setFormData({ ...formData, licenseId: value })}
                        options={filteredLicenses.map((license) => ({
                          value: license._id,
                          label: license.licenseTypeId?.name || "Unknown License",
                          description: [license.licenseKey, license.endDate ? `until ${new Date(license.endDate).toLocaleDateString("en-IN")}` : null].filter(Boolean).join(" · "),
                          badge: `${license.remainingUnits} available`,
                          disabled: license.remainingUnits <= 0,
                        }))}
                        placeholder="Choose a license pool"
                        searchPlaceholder="Search plans…"
                        emptyText="No pool for this product"
                        icon={ShieldCheck}
                        triggerClassName="h-12 rounded-xl"
                        className="max-w-md"
                      />
                    </div>
                  )}

                  {/* License Details */}
                  {selectedLicense && (
                    <div className="p-6 border-2 rounded-2xl animate-slideDown" style={{ borderColor: T.border, background: T.white }}>
                      <div className="flex items-center gap-2 mb-4">
                        <BarChart3 className="w-5 h-5" style={{ color: T.navy }} />
                        <h3 className="text-lg font-bold text-gray-900">
                          {selectedLicense.productId?.name || "Unknown Product"}
                        </h3>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {[
                          { label: "Total Units", value: selectedLicense.totalUnits, color: T.navy },
                          { label: "Allocated", value: selectedLicense.allocatedUnits, color: T.amber },
                          { label: "Available", value: selectedLicense.remainingUnits, color: T.green },
                          { 
                            label: "Utilization", 
                            value: `${Math.round((selectedLicense.allocatedUnits / selectedLicense.totalUnits) * 100)}%`,
                            color: T.blue
                          }
                        ].map((stat, idx) => (
                          <div key={idx} className="p-3 rounded-lg border" style={{ borderColor: T.border, background: T.offWhite }}>
                            <p className="text-xs text-gray-500 mb-1">{stat.label}</p>
                            <p className="text-xl font-bold" style={{ color: stat.color }}>
                              {stat.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Quantity & Billing Period */}
                  {selectedProduct && formData.licenseId && (
                    <div className="space-y-6 animate-slideDown">
                      <div className="space-y-2">
                        <Label className="text-gray-700 font-semibold">
                          Number of Licenses to Assign
                        </Label>
                        <Input
                          type="number"
                          min="1"
                          max={selectedLicense ? selectedLicense.remainingUnits : ""}
                          value={formData.quantity}
                          onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                          placeholder="Enter quantity"
                          className="h-12 border-2 rounded-xl"
                          style={{ borderColor: T.border }}
                        />
                        {selectedLicense && (
                          <p className="text-sm text-gray-600 flex items-center gap-2">
                            <AlertCircle className="w-4 h-4" />
                            Maximum: {selectedLicense.remainingUnits} licenses available
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label className="text-gray-700 font-semibold flex items-center gap-2">
                          <Calendar className="w-4 h-4" style={{ color: T.navy }} />
                          Subscription Duration *
                        </Label>
                        {canChooseLength && (
                          <div className="inline-flex flex-wrap rounded-xl p-1" style={{ background: T.offWhite, border: `1px solid ${T.border}` }} role="radiogroup" aria-label="How long">
                            {[
                              ["plan", "Plan's period"],
                              ["days", "Number of days"],
                              ["until", "Until a date"],
                            ].map(([mode, label]) => (
                              <button
                                key={mode}
                                type="button"
                                role="radio"
                                aria-checked={durationMode === mode}
                                onClick={() => setFormData({ ...formData, durationMode: mode })}
                                className="rounded-lg px-3 py-1.5 text-sm font-semibold transition"
                                style={durationMode === mode ? { background: T.white, color: T.navy, boxShadow: "0 1px 3px rgba(0,0,0,.12)" } : { color: T.textMid }}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        )}
                        {durationMode === "plan" && (
                          <SearchSelect
                            aria-label="Duration"
                            value={formData.billingPeriod}
                            onChange={(value) => setFormData({ ...formData, billingPeriod: value })}
                            options={billingPeriodOptions.map((option) => ({ value: option.value, label: option.label, badge: `${option.days} days` }))}
                            placeholder="Select duration"
                            searchPlaceholder="Search…"
                            triggerClassName="h-12 rounded-xl"
                            className="max-w-md"
                          />
                        )}
                        {durationMode === "days" && (
                          <Input
                            aria-label="Number of days"
                            type="number"
                            min="1"
                            max="3650"
                            value={formData.customDays || ""}
                            onChange={(e) => setFormData({ ...formData, customDays: e.target.value })}
                            placeholder="e.g. 7 for a trial"
                            className="h-12 border-2 rounded-xl max-w-[12rem]"
                            style={{ borderColor: T.border }}
                          />
                        )}
                        {durationMode === "until" && (
                          <Input
                            aria-label="Valid until"
                            type="date"
                            min={new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)}
                            value={formData.untilDate || ""}
                            onChange={(e) => setFormData({ ...formData, untilDate: e.target.value })}
                            className="h-12 border-2 rounded-xl max-w-[14rem]"
                            style={{ borderColor: T.border }}
                          />
                        )}
                        <p className="text-sm text-gray-600 flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4" style={{ color: durationValid ? T.green : T.textLight }} />
                          {durationValid
                            ? `The license will be valid for ${effectiveDays} day${effectiveDays === 1 ? "" : "s"}, until ${(durationMode === "until" ? untilEnd : endsOn).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`
                            : durationMode === "plan" ? "Choose a period" : "Enter 1 to 3650 days, or a date in the future"}
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end pt-6 border-t" style={{ borderColor: T.border }}>
                    <button
                      onClick={handleNext}
                      disabled={
                        (!globalProduct && !selectedProduct) ||
                        !formData.licenseId ||
                        !formData.quantity ||
                        !durationValid
                      }
                      className="px-8 py-3 rounded-xl font-semibold transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                      style={{
                        background: T.navy,
                        color: T.white,
                        boxShadow: '0 4px 14px -4px rgba(30,90,150,0.5)'
                      }}
                    >
                      Next: Choose User
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </Card3D>
          )}

          {/* STEP 2: Choose User */}
          {step === 2 && (
            <Card3D className="overflow-hidden animate-slideUp">
              <div className="p-8" style={{ background: T.white }}>
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-3 rounded-xl" style={{ background: T.purple }}>
                    <Users className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-gray-900">Select User</h2>
                    <p className="text-sm text-gray-600 mt-1">Choose who will receive the license</p>
                  </div>
                </div>

                <div className="space-y-6">
                  {/* Filter Controls */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 border-2 rounded-2xl" style={{ borderColor: T.purple, background: T.white }}>
                    <div className="space-y-2">
                      <Label className="text-gray-700 font-semibold">Filter by User Type</Label>
                      <Select value={userRoleFilter} onValueChange={handleRoleFilterChange}>
                        <SelectTrigger className="h-12 border-2 rounded-xl" style={{ borderColor: T.border }}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Users</SelectItem>
                          <SelectItem value="customer">Customer</SelectItem>
                          <SelectItem value="channel_partner">Channel Partner</SelectItem>
                          <SelectItem value="distributor">Distributor</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-gray-700 font-semibold">Search Users</Label>
                      <div className="relative">
                        <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <Input
                          type="text"
                          placeholder="Search by name or email..."
                          value={searchQuery}
                          onChange={handleSearchChange}
                          className="h-12 pl-11 border-2 rounded-xl"
                          style={{ borderColor: T.border }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* User Selection */}
                  <div className="space-y-2">
                    <Label className="text-gray-700 font-semibold flex items-center justify-between">
                      <span>Assign To User</span>
                      <Pill bg={T.skyBg} color={T.navy} border={T.border}>
                        {filteredUsers.length} available
                      </Pill>
                    </Label>
                    <SearchSelect
                      aria-label="Recipient"
                      value={formData.recipientId}
                      onChange={(value) => setFormData({ ...formData, recipientId: value })}
                      options={filteredUsers.map((u) => ({ value: u._id, label: u.name || u.email, description: u.email, badge: (u.role || "").replace("_", " ") }))}
                      placeholder="Select a user"
                      searchPlaceholder="Search by name or email…"
                      emptyText="No users found matching your filters"
                      icon={Users}
                      triggerClassName="h-12 rounded-xl"
                    />
                  </div>

                  {/* Selected User Details */}
                  {selectedUser && (
                    <div className="p-6 border-2 rounded-2xl animate-slideDown" style={{ borderColor: T.purple, background: T.white }}>
                      <div className="flex items-start gap-4">
                        <div className="p-3 rounded-xl" style={{ background: T.purple }}>
                          <Users className="w-6 h-6 text-white" />
                        </div>
                        <div className="flex-1 space-y-3">
                          <h3 className="font-bold text-gray-900 text-lg">Selected User</h3>
                          <div className="grid gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-sm text-gray-500 w-20">Name:</span>
                              <span className="font-medium text-gray-900">{selectedUser.name}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Mail className="w-4 h-4 text-gray-400" />
                              <span className="font-medium text-gray-900">{selectedUser.email}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm text-gray-500 w-20">Role:</span>
                              {(() => {
                                const roleStyle = getRoleBadgeStyle(selectedUser.role);
                                return (
                                  <Pill bg={roleStyle.bg} color={roleStyle.color} border={roleStyle.border}>
                                    {selectedUser.role}
                                  </Pill>
                                );
                              })()}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-between pt-6 border-t" style={{ borderColor: T.border }}>
                    <button
                      onClick={handleBack}
                      disabled={loading}
                      className="px-6 py-3 rounded-xl font-semibold transition-all duration-200 flex items-center gap-2"
                      style={{
                        background: T.offWhite,
                        color: T.textMid,
                        border: `2px solid ${T.border}`
                      }}
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Back
                    </button>
                    <button
                      onClick={handleNext}
                      disabled={!formData.recipientId}
                      className="px-8 py-3 rounded-xl font-semibold transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                      style={{
                        background: `linear-gradient(135deg, ${T.purple} 0%, #a78bfa 100%)`,
                        color: T.white,
                        boxShadow: '0 4px 14px -4px rgba(139,92,246,0.5)'
                      }}
                    >
                      Next: Review
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </Card3D>
          )}

          {/* STEP 3: Review & Confirm */}
          {step === 3 && (
            <Card3D className="overflow-hidden animate-slideUp">
              <div className="p-8" style={{ background: T.white }}>
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-3 rounded-xl" style={{ background: T.green }}>
                    <CheckCircle2 className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-gray-900">Review Allocation</h2>
                    <p className="text-sm text-gray-600 mt-1">Confirm the details before allocating</p>
                  </div>
                </div>

                <div className="space-y-6">
                  <div className="p-6 border-2 rounded-2xl" style={{ borderColor: T.green, background: T.white }}>
                    {/* License Details */}
                    <div className="mb-6">
                      <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wide mb-4 flex items-center gap-2">
                        <Package className="w-4 h-4" style={{ color: T.green }} />
                        License Details
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {[
                          { label: "Product", value: selectedProduct },
                          { label: "License Type", value: selectedLicense?.licenseTypeId?.name },
                          { label: "Quantity", value: `${formData.quantity} licenses`, icon: Award },
                          { label: "Duration", value: durationLabel, icon: Calendar }
                        ].map((item, idx) => (
                          <div key={idx} className="p-4 rounded-xl border" style={{ borderColor: T.border, background: T.offWhite }}>
                            <p className="text-xs text-gray-500 mb-1">{item.label}</p>
                            <p className="font-semibold text-gray-900 flex items-center gap-2">
                              {item.icon && <item.icon className="w-4 h-4" style={{ color: T.green }} />}
                              {item.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* User Details */}
                    <div>
                      <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wide mb-4 flex items-center gap-2">
                        <Users className="w-4 h-4" style={{ color: T.green }} />
                        Recipient Details
                      </h3>
                      <div className="p-5 rounded-xl border" style={{ borderColor: T.border, background: T.offWhite }}>
                        <div className="flex items-start gap-4">
                          <div className="p-3 rounded-lg" style={{ background: T.greenSoft }}>
                            <Users className="w-5 h-5" style={{ color: T.green }} />
                          </div>
                          <div className="flex-1 space-y-2">
                            <p className="font-bold text-gray-900 text-lg">{selectedUser?.name}</p>
                            <div className="flex items-center gap-2">
                              <Mail className="w-4 h-4 text-gray-400" />
                              <p className="text-sm text-gray-600">{selectedUser?.email}</p>
                            </div>
                            {(() => {
                              const roleStyle = getRoleBadgeStyle(selectedUser?.role);
                              return (
                                <Pill bg={roleStyle.bg} color={roleStyle.color} border={roleStyle.border}>
                                  {selectedUser?.role}
                                </Pill>
                              );
                            })()}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Warning Notice */}
                  <div className="p-4 rounded-xl border-l-4" style={{ background: T.amberSoft, borderColor: T.amber }}>
                    <div className="flex items-start gap-3">
                      <AlertCircle className="w-5 h-5 mt-0.5" style={{ color: T.amber }} />
                      <div className="text-sm text-gray-800">
                        <strong>Important:</strong> Once confirmed, this action cannot be undone. Please review all details carefully before proceeding.
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-between pt-6 border-t" style={{ borderColor: T.border }}>
                    <button
                      onClick={handleBack}
                      disabled={loading}
                      className="px-6 py-3 rounded-xl font-semibold transition-all duration-200 flex items-center gap-2"
                      style={{
                        background: T.offWhite,
                        color: T.textMid,
                        border: `2px solid ${T.border}`
                      }}
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Back
                    </button>
                    <button
                      onClick={handleSubmit}
                      disabled={loading}
                      className="px-8 py-3 rounded-xl font-semibold transition-all duration-200 disabled:opacity-50 flex items-center gap-2"
                      style={{
                        background: loading ? T.textLight : `linear-gradient(135deg, ${T.green} 0%, #34d399 100%)`,
                        color: T.white,
                        boxShadow: '0 4px 14px -4px rgba(16,185,129,0.5)'
                      }}
                    >
                      {loading ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                          Assigning...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          Confirm Allocation
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </Card3D>
          )}
        </div>
      </div>

      <style>{`
        @keyframes slideDown {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes slideUp {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .animate-slideDown {
          animation: slideDown 0.4s ease-out;
        }

        .animate-slideUp {
          animation: slideUp 0.5s ease-out;
        }
      `}</style>
    </div>
  );
}

export default LicenseAllocation;