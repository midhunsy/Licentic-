import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Plus,
  Edit,
  Trash2,
  Calendar,
  Tag,
  IndianRupee,
  Package,
  AlertTriangle,
  Clock,
  Filter,
  X,
  CheckCircle,
  Layers,
  DollarSign,
} from "lucide-react";
import API from "@/api/axiosInstance";
import { toast } from "react-toastify";
import { useProductFilter } from "../../context/ProductFilterContext";
import ActiveProductFilter from "../dashboard/ActiveProductFilter";
import { T } from "./theme";

// Extras a customer can buy on top of the plan, each its own limit (e.g. dashboard users at 500 a year).
// The plan's own quantity (users / seats) is bought at the plan price and needs no add-on.
function AddOnsEditor({ value, fixed, onChange }) {
  const set = (i, k, v) => onChange(value.map((a, j) => (j === i ? { ...a, [k]: v } : a)));
  return (
    <div>
      <Label style={{ color: T.textDark }}>Add-ons customers can buy</Label>
      <p className="text-xs mt-1 mb-3" style={{ color: T.textLight }}>
        Optional extras with their own price, e.g. extra users of a product priced per device. Price per unit {fixed ? "for the plan's whole length" : "per month"}, before GST.
        Customers add them on their license in the portal (priced for the days left) and renewals include them. The code is the limit the product reads (e.g. dashboard-users).
      </p>
      <div className="space-y-2">
        {value.map((a, i) => (
          <div key={i} className="grid grid-cols-[1.2fr_1.2fr_0.8fr_0.7fr_auto] gap-2 items-end">
            <label className="text-xs" style={{ color: T.textMid }}>Code
              <Input value={a.slug} onChange={(e) => set(i, "slug", e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))} placeholder="dashboard-users" className="rounded-xl mt-1" />
            </label>
            <label className="text-xs" style={{ color: T.textMid }}>Name shown
              <Input value={a.label} onChange={(e) => set(i, "label", e.target.value)} placeholder="Users" className="rounded-xl mt-1" />
            </label>
            <label className="text-xs" style={{ color: T.textMid }}>Price (₹)
              <Input type="number" min="0" value={a.price} onChange={(e) => set(i, "price", e.target.value)} placeholder="500" className="rounded-xl mt-1" />
            </label>
            <label className="text-xs" style={{ color: T.textMid }}>Included
              <Input type="number" min="0" value={a.included} onChange={(e) => set(i, "included", e.target.value)} placeholder="1" className="rounded-xl mt-1" />
            </label>
            <Button type="button" variant="outline" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove add-on">Remove</Button>
          </div>
        ))}
      </div>
      <Button type="button" variant="outline" className="mt-2" onClick={() => onChange([...value, { slug: "", label: "", price: "", included: 0 }])}>
        Add an add-on
      </Button>
    </div>
  );
}
import { Card3D } from "./kit";

// ============================================================
// THEME PALETTE (matching LicenseCards)
// ============================================================

// Shared 3D-lift card wrapper

// Themed badge pill
const Pill = ({ children, bg, color, border: borderColor }) => (
  <span
    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
    style={{ background: bg, color, border: `1px solid ${borderColor || bg}` }}
  >
    {children}
  </span>
);

export default function LicenseTypePage() {
  const [licenseTypes, setLicenseTypes] = useState([]);
  const [products, setProducts] = useState([]);
  const { selectedProduct } = useProductFilter();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [licenseTypeToDelete, setLicenseTypeToDelete] = useState(null);
  const [loading, setLoading] = useState(false);
  const [featureRegistry, setFeatureRegistry] = useState([]);
  const [filterProductId, setFilterProductId] = useState("all");
  const [showPropagateDialog, setShowPropagateDialog] = useState(false);
  const [lastEditedId, setLastEditedId] = useState(null);
  //const [lastEditedFeatures, setLastEditedFeatures] = useState(null);
  const [pendingUpdatePayload, setPendingUpdatePayload] = useState(null);
  const [isPropagating, setIsPropagating] = useState(false);
  

  const [formData, setFormData] = useState({
    name: "",
    price: { amount: "", currency: "INR", billingPeriod: "monthly", priceUnit: "per_user_per_month" },
    features: {},
    validityDays: 30,
    lengthMode: "periods", // "periods": days per billing period; "fixed": one length (e.g. a trial)
    fixedDays: "",
    addOns: [], // extras sold on top of the plan, e.g. { slug: "dashboard-users", label: "Users", price: 500, included: 1 }
    productId: "",
    validityConfig: {
      monthly: 30,
      quarterly: 90,
      "half-yearly": 180,
      yearly: 365,
    },
    discountConfig: {
      monthly:        0,
      quarterly:      5,
      "half-yearly":  10,
      yearly:         20,
    },
  });

  // ----------------------------------------------------
  // FETCH LICENSE TYPES & PRODUCTS
  // ----------------------------------------------------
  useEffect(() => {
    fetchLicenseTypes();
    fetchProducts();
  }, [selectedProduct]);

  const fetchFeatureRegistry = async (productId) => {
    try {
      const res = await API.get(`/api/feature-registry/${productId}`);
      setFeatureRegistry(res.data?.registry?.features || []);
    } catch (err) {
      // 404: the product simply has no features yet
      if (err.response?.status !== 404) toast.error("Failed to load features for product");
      setFeatureRegistry([]);
    }
  };

  const fetchLicenseTypes = async () => {
    try {
      setLoading(true);
      const query = new URLSearchParams({
        ...(selectedProduct && { productId: selectedProduct._id }),
      }).toString();
      const res = await API.get(`/api/licenseType${query ? `?${query}` : ''}`);
      setLicenseTypes(res.data.types || []);
    } catch (err) {
      console.error("Fetch license types failed:", err);
      toast.error("Failed to fetch license types");
    } finally {
      setLoading(false);
    }
  };

  const fetchProducts = async () => {
    try {
      const res = await API.get("/api/product");
      setProducts(res.data.products || []);
    } catch (err) {
      console.error("Fetch products failed:", err);
      toast.error("Failed to fetch products");
    }
  };

  // ----------------------------------------------------
  // OPEN CREATE DIALOG
  // ----------------------------------------------------
  const openCreate = () => {
  setEditing(null);
  setFormData({
    name: "",
    price: { amount: "", currency: "INR", billingPeriod: "monthly", priceUnit: "per_user_per_month" },
    features: {},
    validityDays: 30,
    lengthMode: "periods", // "periods": days per billing period; "fixed": one length (e.g. a trial)
    fixedDays: "",
    addOns: [],
    productId: selectedProduct?._id || "",
    validityConfig: {
      monthly: 30,
      quarterly: 90,
      "half-yearly": 180,
      yearly: 365,
    },
    discountConfig: {
      monthly:       0,
      quarterly:     5,
      "half-yearly": 10,
      yearly:        20,
    },
  });
  setFeatureRegistry([]);
  setIsDialogOpen(true);
};

  // ----------------------------------------------------
  // OPEN EDIT DIALOG
  // ----------------------------------------------------
  const openEdit = (licenseType) => {
  setEditing(licenseType);

  const validityConfig = licenseType.validityConfig || {
    monthly: 30,
    quarterly: 90,
    "half-yearly": 180,
    yearly: 365,
  };

  const discountConfig = licenseType.discountConfig || {
    monthly:       0,
    quarterly:     5,
    "half-yearly": 10,
    yearly:        20,
  };

  setFormData({
    name: licenseType.name,
    price: {
      amount: licenseType.price?.amount ?? "",
      currency: licenseType.price?.currency ?? "INR",
      billingPeriod: licenseType.price?.billingPeriod ?? "monthly",
      priceUnit: licenseType.price?.priceUnit ?? "per_user_per_month",
    },
    features: licenseType.features
      ? Object.fromEntries(
          licenseType.features.map((f) => [f.featureSlug, f.value ?? true])
        )
      : {},
    validityDays: licenseType.validityDays,
    lengthMode: licenseType.fixedDays ? "fixed" : "periods",
    fixedDays: licenseType.fixedDays || "",
    addOns: (licenseType.addOns || []).map((a) => ({ slug: a.slug, label: a.label || "", price: a.price, included: a.included || 0 })),
    productId: licenseType.productId?._id || licenseType.productId,
    validityConfig,
    discountConfig,   // ✅ now correctly inside setFormData
  });

  setIsDialogOpen(true);
};

  // ----------------------------------------------------
  // OPEN DELETE CONFIRMATION DIALOG
  // ----------------------------------------------------
  const openDeleteConfirm = (licenseType) => {
    setLicenseTypeToDelete(licenseType);
    setIsDeleteDialogOpen(true);
  };

  // ----------------------------------------------------
  // SAVE (CREATE / UPDATE)
  // ----------------------------------------------------
  const handleSave = async () => {
    if (!formData.name.trim()) {
      toast.error("Please enter license type name");
      return;
    }

    if (!formData.productId) {
      toast.error("Please select a product");
      return;
    }

    const validityConfig = {};
    let hasError = false;

    const fixed = formData.lengthMode === "fixed";
    const fixedDays = Number(formData.fixedDays);
    if (fixed && (!Number.isInteger(fixedDays) || fixedDays < 1 || fixedDays > 3650)) {
      toast.error("Enter the plan's length: a whole number of days from 1 to 3650");
      return;
    }

    ["monthly", "quarterly", "half-yearly", "yearly"].forEach((period) => {
      if (fixed) {
        validityConfig[period] = Number(formData.validityConfig[period]) || fixedDays;
        return;
      }
      const days = Number(formData.validityConfig[period]);

      if (!days || days <= 0) {
        toast.error(`Please enter valid days for ${period} plan`);
        hasError = true;
        return;
      }

      validityConfig[period] = days;
    });

    if (hasError) return;

    const payload = {
      name: formData.name.trim(),
      price: {
        amount: Number(formData.price.amount),
        currency: formData.price.currency,
        billingPeriod: formData.price.billingPeriod,
      },
      features: formData.features,
      validityDays: fixed ? fixedDays : Number(formData.validityConfig.monthly),
      validityConfig,
      fixedDays: fixed ? fixedDays : null,
      addOns: (formData.addOns || [])
        .filter((a) => String(a.slug || "").trim())
        .map((a) => ({ slug: String(a.slug).trim().toLowerCase(), label: String(a.label || "").trim(), price: Number(a.price) || 0, included: Math.max(0, Math.floor(Number(a.included) || 0)) })),
      productId: formData.productId,

      discountConfig: formData.discountConfig,

    };

    try {
      if (editing) {
        const updatePayload = { ...payload };
        delete updatePayload.productId;

        // ✅ Don't call API yet — show dialog first, API happens on Yes/No choice
        setLastEditedId(editing._id);
        setPendingUpdatePayload(updatePayload);
        setIsDialogOpen(false);
        setShowPropagateDialog(true);
        return;

      } else {
        await API.post("/api/licenseType/create", payload);
        await fetchLicenseTypes();
        toast.success("License type created successfully");
        setIsDialogOpen(false);
      }

    } catch (err) {
      console.error("Save failed:", err);
      console.error("Response data:", JSON.stringify(err.response?.data));
      toast.error("Failed to save license type");
      if (err.response?.data?.errors?.[0]) {
        toast.error(err.response.data.errors[0]);
      } else if (err.response?.data?.message) {
        toast.error(err.response.data.message);
      }
    }
  };


  const handlePropagateFeatures = async () => {
  if (!lastEditedId || !pendingUpdatePayload) return;

  setIsPropagating(true);
  try {
    await API.patch(`/api/licenseType/update/${lastEditedId}`, {
      ...pendingUpdatePayload,
      propagateFeatures: true,  // 👈 include flag
    });
    await fetchLicenseTypes();
    toast.success("Feature changes applied to all existing active licenses");
  } catch (err) {
    toast.error(err.response?.data?.message || "Failed to update license type");
  } finally {
    setIsPropagating(false);
    setShowPropagateDialog(false);
    setLastEditedId(null);
    setPendingUpdatePayload(null);
  }
};

const cancelPropagate = async () => {
  if (!lastEditedId || !pendingUpdatePayload) return;

  try {
    await API.patch(`/api/licenseType/update/${lastEditedId}`, {
      ...pendingUpdatePayload,
      propagateFeatures: false,  // 👈 no propagation
    });
    await fetchLicenseTypes();
    toast.success("License type updated successfully");
  } catch (err) {
    toast.error(err.response?.data?.message || "Failed to update license type");
  } finally {
    setShowPropagateDialog(false);
    setLastEditedId(null);
    setPendingUpdatePayload(null);
  }
};
  useEffect(() => {
    if (formData.productId) {
      fetchFeatureRegistry(formData.productId);
    }
  }, [formData.productId]);

  // ----------------------------------------------------
  // DELETE LICENSE TYPE
  // ----------------------------------------------------
  const handleDelete = async () => {
    if (!licenseTypeToDelete) return;

    try {
      await API.delete(`/api/licenseType/delete/${licenseTypeToDelete._id}`);
      setLicenseTypes((prev) =>
        prev.filter((lt) => lt._id !== licenseTypeToDelete._id)
      );
      setIsDeleteDialogOpen(false);
      setLicenseTypeToDelete(null);
      toast.success("License type deleted successfully");
    } catch (err) {
      console.error("Delete failed:", err);
      toast.error("Failed to delete license type");
    }
  };

  const cancelDelete = () => {
    setIsDeleteDialogOpen(false);
    setLicenseTypeToDelete(null);
  };

  const getProductName = (productId) => {
    if (!productId) return "";
    if (typeof productId === "object" && productId.name) {
      return productId.name;
    }
    const product = products.find((p) => p._id === productId);
    return product ? product.name : "Unknown Product";
  };

  const effectiveFilterProductId = selectedProduct?._id || filterProductId;

  const filteredLicenseTypes = effectiveFilterProductId && effectiveFilterProductId !== "all"
    ? licenseTypes.filter((lt) => {
        const productId = lt.productId?._id || lt.productId;
        return productId === effectiveFilterProductId;
      })
    : licenseTypes;

  const formatValidityDisplay = (validityConfig) => {
    if (!validityConfig) return null;
    
    return [
      { label: "Monthly", period: "monthly", icon: "1M", color: T.blue, bg: T.skyBg },
      { label: "Quarterly", period: "quarterly", icon: "3M", color: T.purple, bg: T.purpleSoft },
      { label: "Half-Yearly", period: "half-yearly", icon: "6M", color: T.amber, bg: T.amberSoft },
      { label: "Yearly", period: "yearly", icon: "1Y", color: T.green, bg: T.greenSoft },
    ].map(({ period, icon, color, bg }) => {
      const days = validityConfig[period];
      if (!days) return null;
      
      return (
        <div key={period} className="p-2 rounded-xl text-center" style={{ background: bg }}>
          <div className="text-xs font-bold mb-1" style={{ color }}>{icon}</div>
          <div className="text-xs font-semibold" style={{ color: T.textDark }}>{days}d</div>
        </div>
      );
    }).filter(Boolean);
  };

  // ----------------------------------------------------
  // RENDER
  // ----------------------------------------------------
  return (
    <div className="space-y-6" style={{ padding: "1.5rem" }}>
      <ActiveProductFilter />
      
      {/* ---- Header ---- */}
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Layers className="h-6 w-6 text-sky-600" />License Type Management</h1>
            <p className="mt-1 text-sm text-gray-500">
              Define and manage different license types for your products
            </p>
          </div>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-300"
            style={{ 
              background: T.white, color: T.textDark, border: `1px solid ${T.border}`, 
            }}
          >
            <Plus className="w-4 h-4" />
            Create License Type
          </button>
        </div>
      </div>

      {/* Product Filter */}
      {!selectedProduct && (
        <Card3D className="p-5 overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 rounded-t-2xl" style={{ background: T.indigo }} />
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: T.indigoSoft }}>
                <Filter className="w-5 h-5" style={{ color: T.indigo }} />
              </div>
              <div>
                <Label className="text-sm font-semibold" style={{ color: T.textDark }}>Filter by Product</Label>
                <p className="text-xs" style={{ color: T.textMid }}>Select a product to view specific license types</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Select
                value={filterProductId || "all"}
                onValueChange={(value) => setFilterProductId(value === "all" ? "" : value)}
              >
                <SelectTrigger className="w-64 rounded-xl" style={{ border: `2px solid ${T.border}` }}>
                  <SelectValue placeholder="All Products" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Products</SelectItem>
                  {products.map((product) => (
                    <SelectItem key={product._id} value={product._id}>
                      <div className="flex items-center gap-2">
                        <Package className="w-4 h-4" />
                        {product.name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {filterProductId && filterProductId !== "all" && (
                <button
                  onClick={() => setFilterProductId("all")}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors"
                  style={{ background: T.skyBg, color: T.textMid }}
                >
                  <X className="w-4 h-4" /> Clear
                </button>
              )}
            </div>
          </div>
        </Card3D>
      )}

      {loading && (
        <Card3D className="p-12">
          <div className="flex flex-col items-center justify-center">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4" style={{ background: T.skyBg }}>
              <Layers className="w-8 h-8 animate-pulse" style={{ color: T.blue }} />
            </div>
            <p className="text-lg font-medium" style={{ color: T.textMid }}>Loading license types...</p>
          </div>
        </Card3D>
      )}

      {!loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredLicenseTypes.map((lt, idx) => (
            <Card3D key={lt._id} delay={idx * 60} className="group overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 rounded-t-2xl" style={{ background: T.indigo }} />
              <div className="p-5">
                {/* Header */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div 
                      className="w-12 h-12 rounded-xl flex items-center justify-center" 
                      style={{ background: T.indigoSoft, border: `1px solid ${T.indigo}` }}
                    >
                      <Tag className="w-6 h-6" style={{ color: T.indigo }} />
                    </div>
                    <div>
                      <h3 className="font-bold" style={{ color: T.textDark }}>{lt.name}</h3>
                      <Pill bg={T.skyBg} color={T.blue} border={T.border}>
                        <Tag className="w-3 h-3" />
                        License Type
                      </Pill>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => openEdit(lt)}
                      className="p-2 rounded-lg transition-colors"
                      style={{ background: T.skyBg, color: T.blue }}
                    >
                      <Edit className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => openDeleteConfirm(lt)}
                      className="p-2 rounded-lg transition-colors"
                      style={{ background: T.redSoft, color: T.red }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Product Info */}
                {!selectedProduct && lt.productId && (
                  <div className="flex justify-between p-3 rounded-xl mb-3" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4" style={{ color: T.blue }} />
                      <span className="font-medium text-sm" style={{ color: T.textMid }}>Product</span>
                    </div>
                    <span className="font-semibold text-sm" style={{ color: T.blue }}>
                      {getProductName(lt.productId)}
                    </span>
                  </div>
                )}

                {/* Base Price */}
                <div className="flex justify-between p-3 rounded-xl mb-3" style={{ background: T.greenSoft, border: `1px solid ${T.green}` }}>
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: T.white }}>
                      <DollarSign className="w-4 h-4" style={{ color: T.green }} />
                    </div>
                    <span className="font-semibold text-sm" style={{ color: T.textMid }}>Base Price</span>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold" style={{ color: T.green }}>
                      ₹{lt.price.amount}
                    </div>
                    <div className="text-xs font-medium" style={{ color: T.textLight }}>
                      {lt.price.priceUnit === "per_user_per_day"
                        ? "/user/day"
                        : "/user/month"}
                    </div>
                  </div>
                </div>

                {/* Validity Durations Display */}
                {lt.fixedDays ? (
                  <div className="flex justify-between p-3 rounded-xl mt-3" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: T.white }}>
                        <Calendar className="w-4 h-4" style={{ color: T.blue }} />
                      </div>
                      <span className="font-semibold text-sm" style={{ color: T.textMid }}>Fixed length</span>
                    </div>
                    <span className="text-lg font-bold" style={{ color: T.blue }}>{lt.fixedDays} day{lt.fixedDays === 1 ? "" : "s"}</span>
                  </div>
                ) : lt.validityConfig ? (
                  <div className="pt-3 mt-3" style={{ borderTop: `1px solid ${T.border}` }}>
                    <div className="text-sm font-bold mb-3 flex items-center gap-2" style={{ color: T.textDark }}>
                      <Clock className="w-4 h-4" style={{ color: T.blue }} />
                      Validity Options
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {formatValidityDisplay(lt.validityConfig)}
                    </div>

                    {/* Discounts Applied */}
                    {lt.discountConfig && (
                      <div className="mt-2 pt-2" style={{ borderTop: `1px solid ${T.border}` }}>
                        <div className="text-xs font-semibold mb-1" style={{ color: T.textMid }}>
                          Discounts Applied
                        </div>
                        <div className="flex gap-2 flex-wrap">
                          {["quarterly", "half-yearly", "yearly"].map((period) => {
                            const pct = lt.discountConfig?.[period];
                            if (!pct) return null;
                            return (
                              <span
                                key={period}
                                className="text-xs px-2 py-0.5 rounded-full font-semibold"
                                style={{ background: T.greenSoft, color: T.green }}
                              >
                                {period}: {pct}% off
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                  
                ) : (
                  <div className="flex justify-between p-3 rounded-xl mb-3" style={{ background: T.amberSoft, border: `1px solid ${T.amber}` }}>
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: T.white }}>
                        <Calendar className="w-4 h-4" style={{ color: T.amber }} />
                      </div>
                      <span className="font-semibold text-sm" style={{ color: T.textMid }}>Validity</span>
                    </div>
                    <span className="text-lg font-bold" style={{ color: T.amber }}>
                      {lt.validityDays} days
                    </span>
                  </div>
                )}

                {/* Feature Limits */}
                {lt.features?.some((f) => f.featureType === "limit") && (
                  <div className="pt-3 mt-3" style={{ borderTop: `1px solid ${T.border}` }}>
                    <div className="text-sm font-bold mb-3" style={{ color: T.textDark }}>Feature Limits</div>
                    <div className="grid grid-cols-3 gap-2">
                      {lt.features
                        .filter((f) => f.featureType === "limit")
                        .map((f) => (
                          <div
                            key={f.featureSlug}
                            className="p-3 rounded-xl text-center"
                            style={{ background: T.offWhite }}
                          >
                            <div className="text-xs truncate mb-1" style={{ color: T.textLight }}>
                              {f.displayName}
                            </div>
                            <div className="font-semibold" style={{ color: T.textDark }}>
                              {f.value} {f.unit ?? ""}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* Features */}
                {lt.features && lt.features.length > 0 && (
                  <div className="pt-3 mt-3" style={{ borderTop: `1px solid ${T.border}` }}>
                    <div className="text-sm font-bold mb-3" style={{ color: T.textDark }}>
                      Features Included ({lt.features.length})
                    </div>
                    <div className="space-y-2">
                      {lt.features.map((f) => (
                        <div key={f.featureSlug} className="flex items-center gap-2 text-sm p-2 rounded-lg" style={{ background: T.offWhite, color: T.textMid }}>
                          <CheckCircle className="w-3.5 h-3.5 flex-shrink-0" style={{ color: T.green }} />
                          <span className="truncate">{f.uiLabel}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Created Date */}
                <div className="pt-3 mt-3" style={{ borderTop: `1px solid ${T.border}` }}>
                  <div className="flex items-center gap-2 text-xs" style={{ color: T.textLight }}>
                    <Calendar className="w-3 h-3" />
                    <span className="font-medium">Created:</span>
                    <span>{new Date(lt.createdAt).toLocaleDateString("en-GB")}</span>
                  </div>
                </div>
              </div>
            </Card3D>
          ))}

          {filteredLicenseTypes.length === 0 && !loading && (
            <div className="col-span-full">
              <Card3D className="p-16">
                <div className="flex flex-col items-center justify-center text-center">
                  <div className="w-24 h-24 rounded-full flex items-center justify-center mb-6" style={{ background: T.skyBg }}>
                    <Tag className="w-12 h-12" style={{ color: T.blue }} />
                  </div>
                  <h3 className="text-2xl font-bold mb-2" style={{ color: T.textDark }}>
                    No license types yet
                  </h3>
                  <p className="mb-6 max-w-md" style={{ color: T.textMid }}>
                    Create your first license type to get started
                  </p>
                  <button
                    onClick={openCreate}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all"
                    style={{ background: T.blue, color: T.white, boxShadow: "0 4px 14px -4px color-mix(in srgb, var(--brand) 50%, transparent)" }}
                  >
                    <Plus className="w-4 h-4" />
                    Create License Type
                  </button>
                </div>
              </Card3D>
            </div>
          )}
        </div>
      )}

      {/* CREATE/EDIT DIALOG */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl rounded-2xl" style={{ border: `1px solid ${T.border}`, boxShadow: T.shadowLg }}>
          <div className="px-6 py-4 rounded-t-2xl" style={{ background: T.navy, margin: "-1.5rem -1.5rem 0" }}>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2" style={{ color: T.white }}>
                <Tag className="w-5 h-5" style={{ color: T.cyan }} />
                {editing ? "Update License Type" : "Create License Type"}
              </DialogTitle>
              <DialogDescription style={{ color: T.textLight }}>
                Configure validity durations. Pricing is handled by the payment controller.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="space-y-4 mt-4 max-h-[70vh] overflow-y-auto pr-2 px-6 pb-6">
            {/* Product Selection */}
            <div>
              <Label htmlFor="product" style={{ color: T.textDark }}>Product *</Label>
              <Select
                value={formData.productId}
                onValueChange={(value) =>
                  setFormData({ ...formData, productId: value })
                }
                disabled={!!editing}
              >
                <SelectTrigger className="mt-2 rounded-xl" style={{ border: `2px solid ${T.border}` }}>
                  <SelectValue placeholder="Select a product" />
                </SelectTrigger>
                <SelectContent>
                  {products.length === 0 ? (
                    <SelectItem value="no-products" disabled>
                      No products available
                    </SelectItem>
                  ) : (
                    products.map((product) => (
                      <SelectItem key={product._id} value={product._id}>
                        <div className="flex items-center gap-2">
                          <Package className="w-4 h-4" />
                          {product.name}
                        </div>
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            {/* License Type Name */}
            <div>
              <Label style={{ color: T.textDark }}>License Type Name *</Label>
              <Input
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g., Basic, Pro, Enterprise"
                className="mt-2 rounded-xl"
                style={{ border: `2px solid ${T.border}` }}
              />
            </div>

            {/* Base Price (Monthly) */}
            <div>
              <Label style={{ color: T.textDark }}>Base Price (₹) *</Label>
              <Input
                type="number"
                value={formData.price.amount}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    price: { ...formData.price, amount: e.target.value },
                  })
                }
                min="0"
                step="0.01"
                placeholder="0.00"
                className="mt-2 rounded-xl"
                style={{ border: `2px solid ${T.border}` }}
              />
              <p className="text-xs mt-1" style={{ color: T.textLight }}>
                Monthly base price (used for reference)
              </p>
            </div>

            {/* Price Unit */}
            <div>
              <Label style={{ color: T.textDark }}>Price Unit *</Label>
              <Select
                value={formData.price.priceUnit || "per_user_per_month"}
                onValueChange={(value) =>
                  setFormData({
                    ...formData,
                    price: { ...formData.price, priceUnit: value },
                  })
                }
              >
                <SelectTrigger className="mt-2 rounded-xl" style={{ border: `2px solid ${T.border}` }}>
                  <SelectValue placeholder="Select price unit" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="per_user_per_month">
                    ₹ / user / month
                  </SelectItem>
                  <SelectItem value="per_user_per_day">
                    ₹ / user / day
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs mt-1" style={{ color: T.textLight }}>
                How the base price is charged — monthly or daily per user
              </p>
            </div>

            {/* Validity Configuration (Days Only) */}
            <div>
              <Label className="mb-3 block flex items-center gap-2" style={{ color: T.textDark }}>
                <Clock className="w-4 h-4" />
                Validity Duration Configuration *
              </Label>
              <div className="mb-3 inline-flex rounded-xl p-1" style={{ background: T.offWhite, border: `1px solid ${T.border}` }} role="radiogroup" aria-label="How long the plan lasts">
                {[
                  ["periods", "Per billing period"],
                  ["fixed", "Fixed length (e.g. a trial)"],
                ].map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={formData.lengthMode === mode}
                    onClick={() => setFormData({ ...formData, lengthMode: mode })}
                    className="rounded-lg px-3 py-1.5 text-sm font-semibold transition"
                    style={formData.lengthMode === mode ? { background: T.white, color: T.navy, boxShadow: "0 1px 3px rgba(0,0,0,.12)" } : { color: T.textMid }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {formData.lengthMode === "fixed" ? (
                <div className="rounded-xl p-3" style={{ border: `2px solid ${T.border}`, background: T.offWhite }}>
                  <Label htmlFor="plan-fixed-days" className="text-sm font-medium mb-2 flex items-center gap-2" style={{ color: T.navy }}>
                    <Calendar className="w-3 h-3" /> Length in days
                  </Label>
                  <Input
                    id="plan-fixed-days"
                    type="number"
                    min="1"
                    max="3650"
                    value={formData.fixedDays}
                    onChange={(e) => setFormData({ ...formData, fixedDays: e.target.value })}
                    placeholder="e.g. 7"
                    className="rounded-xl max-w-[10rem]"
                    style={{ border: `2px solid ${T.border}` }}
                  />
                  <p className="text-xs mt-2" style={{ color: T.textLight }}>
                    Every license of this plan lasts exactly this long, however it's given: allocated, from the checkout page or bought through an app. The checkout offers this one length.
                  </p>
                </div>
              ) : (
              <>
              <p className="text-xs mb-3" style={{ color: T.textLight }}>
                Set how long licenses are valid for each subscription duration
              </p>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { period: "monthly", label: "Monthly", default: 30, color: T.blue },
                  { period: "quarterly", label: "Quarterly", default: 90, color: T.purple },
                  { period: "half-yearly", label: "Half-Yearly", default: 180, color: T.amber },
                  { period: "yearly", label: "Yearly", default: 365, color: T.green },
                ].map(({ period, label, default: defaultDays, color }) => (
                  <div
                    key={period}
                    className="rounded-xl p-3"
                    style={{ border: `2px solid ${T.border}`, background: T.offWhite }}
                  >
                    <Label className="text-sm font-medium mb-2 flex items-center gap-2" style={{ color }}>
                      <Calendar className="w-3 h-3" />
                      {label}
                    </Label>
                    <Input
                      type="number"
                      min="1"
                      value={formData.validityConfig[period]}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          validityConfig: {
                            ...formData.validityConfig,
                            [period]: e.target.value,
                          },
                        })
                      }
                      placeholder={`${defaultDays} days`}
                      className="rounded-xl"
                      style={{ border: `2px solid ${T.border}` }}
                    />
                  </div>
                ))}
              </div>
              </>
              )}
            </div>

            {/* Billing Cycle Discounts */}
            <div>
              <Label className="mb-3 block" style={{ color: T.textDark }}>
                Billing Cycle Discounts (%)
              </Label>
              <p className="text-xs mb-3" style={{ color: T.textLight }}>
                Discount applied on top of monthly price × months
              </p>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { period: "monthly",      label: "Monthly",     color: T.blue   },
                  { period: "quarterly",    label: "Quarterly",   color: T.purple },
                  { period: "half-yearly",  label: "Half-Yearly", color: T.amber  },
                  { period: "yearly",       label: "Yearly",      color: T.green  },
                ].map(({ period, label, color }) => (
                  <div
                    key={period}
                    className="rounded-xl p-3"
                    style={{ border: `2px solid ${T.border}`, background: T.offWhite }}
                  >
                    <Label className="text-sm font-medium mb-2 block" style={{ color }}>
                      {label}
                    </Label>
                    <div className="relative">
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        value={formData.discountConfig[period]}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            discountConfig: {
                              ...formData.discountConfig,
                              [period]: Number(e.target.value),
                            },
                          })
                        }
                        placeholder="0"
                        className="rounded-xl pr-8"
                        style={{ border: `2px solid ${T.border}` }}
                      />
                      <span
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold"
                        style={{ color: T.textLight }}
                      >
                        %
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <AddOnsEditor
              value={formData.addOns || []}
              fixed={formData.lengthMode === "fixed"}
              onChange={(addOns) => setFormData({ ...formData, addOns })}
            />

            {/* Features */}
           
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label style={{ color: T.textDark }}>Features</Label>
                {featureRegistry.length > 0 && (
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      className="w-4 h-4 rounded"
                      checked={featureRegistry.every(
                        (f) => f.featureType === "limit"
                          ? (formData.features[f.featureSlug] ?? 0) > 0
                          : !!formData.features[f.featureSlug]
                      )}
                      onChange={(e) => {
                        if (e.target.checked) {
                          // Select all: booleans → true, limits → keep existing value or 1
                          const all = {};
                          featureRegistry.forEach((f) => {
                            all[f.featureSlug] = f.featureType === "limit"
                              ? (formData.features[f.featureSlug] || 1)
                              : true;
                          });
                          setFormData({ ...formData, features: all });
                        } else {
                          // Deselect all: booleans → false, limits → 0
                          const none = {};
                          featureRegistry.forEach((f) => {
                            none[f.featureSlug] = f.featureType === "limit" ? 0 : false;
                          });
                          setFormData({ ...formData, features: none });
                        }
                      }}
                    />
                    <span className="text-sm font-semibold" style={{ color: T.textMid }}>Select All</span>
                  </label>
                )}
              </div>
              <div className="space-y-3">
                {featureRegistry.length === 0 && (
                  <p className="text-sm p-3 rounded-xl" style={{ background: T.offWhite, border: `1px solid ${T.border}`, color: T.textMid }}>
                    {formData.productId ? (
                      <>
                        This product has no features yet. Add them on the{" "}
                        <Link to="/products" className="font-semibold underline" style={{ color: T.blue }}>Products</Link>{" "}
                        page (Features button), then come back. You can also save the plan now and add features later.
                      </>
                    ) : (
                      "Pick a product to see its features."
                    )}
                  </p>
                )}
                {featureRegistry.map((feature) => (
                  <div
                    key={feature.featureSlug}
                    className="flex items-center justify-between gap-4 p-3 rounded-xl"
                    style={{ background: T.offWhite, border: `1px solid ${T.border}` }}
                  >
                    <div>
                      <div className="font-medium" style={{ color: T.textDark }}>{feature.displayName}</div>
                      <div className="text-xs" style={{ color: T.textLight }}>
                        {feature.description}
                      </div>
                    </div>

                    {feature.featureType === "boolean" && (
                      <input
                        type="checkbox"
                        checked={!!formData.features[feature.featureSlug]}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            features: {
                              ...formData.features,
                              [feature.featureSlug]: e.target.checked,
                            },
                          })
                        }
                        className="w-5 h-5 rounded"
                      />
                    )}

                    {feature.featureType === "limit" && (
                      <Input
                        type="number"
                        className="w-32 rounded-xl"
                        min="0"
                        placeholder={feature.unit}
                        value={formData.features[feature.featureSlug] ?? ""}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            features: {
                              ...formData.features,
                              [feature.featureSlug]: Number(e.target.value),
                            },
                          })
                        }
                        style={{ border: `2px solid ${T.border}` }}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-4" style={{ borderTop: `1px solid ${T.border}` }}>
              <button
                onClick={() => setIsDialogOpen(false)}
                className="px-4 py-2 rounded-xl text-sm font-medium transition-colors"
                style={{ background: T.offWhite, color: T.textMid, border: `1px solid ${T.border}` }}
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="px-4 py-2 rounded-xl text-sm font-semibold transition-all"
                style={{ background: T.blue, color: T.white, boxShadow: "0 4px 14px -4px color-mix(in srgb, var(--brand) 50%, transparent)" }}
              >
                {editing ? "Update License Type" : "Create License Type"}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* DELETE CONFIRMATION DIALOG */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent className="max-w-md rounded-2xl" style={{ border: `1px solid ${T.border}`, boxShadow: T.shadowLg }}>
          <div className="px-6 py-4 rounded-t-2xl" style={{ background: `linear-gradient(135deg, ${T.red} 0%, #DC2626 100%)`, margin: "-1.5rem -1.5rem 0" }}>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2" style={{ color: T.white }}>
                <AlertTriangle className="h-5 w-5" />
                Delete License Type
              </DialogTitle>
            </DialogHeader>
          </div>
          
          <div className="px-6 pb-6">
            <DialogDescription className="mt-4">
              <div className="p-4 rounded-xl mb-4" style={{ background: T.redSoft, border: `1px solid #FECACA` }}>
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-5 h-5 mt-0.5 flex-shrink-0" style={{ color: T.red }} />
                  <div>
                    <div className="font-semibold mb-1" style={{ color: "#991B1B" }}>Warning</div>
                    <div className="text-sm" style={{ color: "#B91C1C" }}>
                      Are you sure you want to delete the license type{" "}
                      <strong>"{licenseTypeToDelete?.name}"</strong>? This action cannot be undone.
                    </div>
                  </div>
                </div>
              </div>
            </DialogDescription>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={cancelDelete}
                className="px-4 py-2 rounded-xl text-sm font-medium transition-colors"
                style={{ background: T.offWhite, color: T.textMid, border: `1px solid ${T.border}` }}
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                className="px-4 py-2 rounded-xl text-sm font-semibold transition-all"
                style={{ background: T.red, color: T.white, boxShadow: "0 4px 14px -4px rgba(239,68,68,0.5)" }}
              >
                Delete License Type
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* FEATURE PROPAGATION DIALOG */}
      <Dialog open={showPropagateDialog} onOpenChange={setShowPropagateDialog}>
        <DialogContent
          className="max-w-md rounded-2xl"
          style={{ border: `1px solid ${T.border}`, boxShadow: T.shadowLg }}
        >
          {/* Header */}
          <div
            className="px-6 py-4 rounded-t-2xl"
            style={{
              background: T.navy,
              margin: "-1.5rem -1.5rem 0",
            }}
          >
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2" style={{ color: T.white }}>
                <Layers className="w-5 h-5" style={{ color: T.cyan }} />
                Apply Changes to Existing Licenses?
              </DialogTitle>
              <DialogDescription style={{ color: T.textLight }}>
                License type updated successfully. Choose how to apply feature changes.
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="px-6 pb-6 mt-4 space-y-4">
            {/* Info box */}
            <div
              className="p-4 rounded-xl"
              style={{ background: T.skyBg, border: `1px solid ${T.border}` }}
            >
              <div className="flex items-start gap-3">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ background: T.white }}
                >
                  <CheckCircle className="w-4 h-4" style={{ color: T.blue }} />
                </div>
                <div>
                  <div className="font-semibold text-sm mb-1" style={{ color: T.textDark }}>
                    Feature changes saved
                  </div>
                  <div className="text-sm" style={{ color: T.textMid }}>
                    Do you also want to reflect these feature changes on all currently active and queued licenses?
                  </div>
                </div>
              </div>
            </div>

            {/* Warning */}
            <div
              className="p-3 rounded-xl"
              style={{ background: T.amberSoft, border: `1px solid ${T.amber}` }}
            >
              <div className="flex items-center gap-2 text-sm" style={{ color: "#92400E" }}>
                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                This will overwrite features on all existing active licenses using this license type.
              </div>
            </div>

            {/* Buttons */}
            <div className="flex flex-col gap-3 pt-2">
              <button
                onClick={handlePropagateFeatures}
                disabled={isPropagating}
                className="w-full px-4 py-3 rounded-xl text-sm font-semibold transition-all disabled:opacity-60 disabled:cursor-not-allowed"
                style={{
                  background: T.blue,
                  color: T.white,
                  boxShadow: "0 4px 14px -4px color-mix(in srgb, var(--brand) 50%, transparent)",
                }}
              >
                {isPropagating ? "Applying..." : "Yes, update all existing licenses"}
              </button>
              <button
                onClick={cancelPropagate}
                disabled={isPropagating}
                className="w-full px-4 py-3 rounded-xl text-sm font-medium transition-colors"
                style={{
                  background: T.offWhite,
                  color: T.textMid,
                  border: `1px solid ${T.border}`,
                }}
              >
                No, only apply to new purchases
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}