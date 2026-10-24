import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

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
  Users,
  AlertTriangle,
  Package,
  Tag,
  DollarSign,
  Layers,
  Key,
  CheckCircle,
  Filter,
  X,
  Calendar,
  TrendingUp,
} from "lucide-react";
import API from "@/api/axiosInstance";
import { toast } from "react-toastify";
import { useProductFilter } from "../../context/ProductFilterContext";
import ActiveProductFilter from "../dashboard/ActiveProductFilter";

// ============================================================
// THEME PALETTE (matching LicenseCards)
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
  green:       "#10b981",
  greenSoft:   "#D1FAE5",
  red:         "#EF4444",
  redSoft:     "#FEE2E2",
  amber:       "#F59E0B",
  amberSoft:   "#FEF3C7",
  purple:      "#8B5CF6",
  purpleSoft:  "#EDE9FE",
  shadow:      "0 8px 32px -8px rgba(27,58,92,0.18), 0 2px 0 0 rgba(255,255,255,0.25) inset, 0 -1px 0 0 rgba(0,0,0,0.04) inset",
  shadowLg:    "0 14px 40px -8px rgba(27,58,92,0.22), 0 2px 0 0 rgba(255,255,255,0.30) inset, 0 -1px 0 0 rgba(0,0,0,0.04) inset",
  shadowHover: "0 18px 50px -8px rgba(27,58,92,0.28), 0 2px 0 0 rgba(255,255,255,0.35) inset",
};

// Shared 3D-lift card wrapper
const Card3D = ({ children, className = "", style = {}, onClick, delay = 0 }) => (
  <div
    onClick={onClick}
    className={`relative rounded-2xl transition-all duration-500 ${onClick ? "cursor-pointer" : ""} ${className}`}
    style={{
      background: T.white,
      border: `1px solid ${T.border}`,
      boxShadow: T.shadow,
      transform: "perspective(800px) rotateX(0deg)",
      animationDelay: `${delay}ms`,
      ...style,
    }}
    onMouseEnter={(e) => {
      e.currentTarget.style.boxShadow = T.shadowHover;
      e.currentTarget.style.transform = "perspective(800px) rotateX(1.5deg) translateY(-6px)";
    }}
    onMouseLeave={(e) => {
      e.currentTarget.style.boxShadow = T.shadow;
      e.currentTarget.style.transform = "perspective(800px) rotateX(0deg) translateY(0)";
    }}
  >
    {children}
  </div>
);

// Themed badge pill
const Pill = ({ children, bg, color, border: borderColor }) => (
  <span
    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
    style={{ background: bg, color, border: `1px solid ${borderColor || bg}` }}
  >
    {children}
  </span>
);

export default function CreateLicensePage() {
  const [licenses, setLicenses] = useState([]);
  const [products, setProducts] = useState([]);
  const [licenseTypes, setLicenseTypes] = useState([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [licenseToDelete, setLicenseToDelete] = useState(null);
  const [filterProductId, setFilterProductId] = useState("all");
  const { selectedProduct } = useProductFilter();

  const [formData, setFormData] = useState({
    productId: "",
    licenseTypeId: "",
    totalUnits: "",
    startDate: new Date().toISOString().split("T")[0],
    billingPeriod: "monthly",
  });

  // License types of the product picked in the form
  const filteredLicenseTypes = formData.productId
    ? licenseTypes.filter((lt) => lt.productId?._id === formData.productId || lt.productId === formData.productId)
    : [];

  const fetchLicenses = async () => {
    try {
       const query = new URLSearchParams({
      ...(selectedProduct && { productId: selectedProduct._id }),
    }).toString();
    
    const res = await API.get(`/api/license/own-licenses${query ? `?${query}` : ''}`);
      setLicenses(res.data.licenses);
    } catch (err) {
      console.error("Fetch licenses failed:", err);
      toast.error("Failed to fetch licenses");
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

  const fetchLicenseTypes = async () => {
    try {
      const query = new URLSearchParams({
      ...(selectedProduct && { productId: selectedProduct._id }),
    }).toString();
    
    const res = await API.get(`/api/licenseType${query ? `?${query}` : ''}`);
      setLicenseTypes(res.data.types || []);
    } catch (err) {
      console.error("Fetch license types failed:", err);
      toast.error("Failed to fetch license types");
    }
  };

  // Initial load, and again when the product filter changes
  useEffect(() => {
    // Each fetch sets state after its request resolves, not synchronously
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchLicenses();
    fetchProducts();
    fetchLicenseTypes();
  }, [selectedProduct]); // eslint-disable-line react-hooks/exhaustive-deps

  // ----------------------------------------------------
  // DIALOG HANDLERS
  // ----------------------------------------------------
  const openCreate = () => {
    setEditing(null);
    setFormData({
      productId: selectedProduct?._id || "",
      licenseTypeId: "",
      totalUnits: "",
      startDate: new Date().toISOString().split("T")[0],
      billingPeriod: "monthly",
    });
    setIsDialogOpen(true);
  };

  const openEdit = (lic) => {
    setEditing(lic);

    // Get product ID from the license type
    const productId = lic.licenseTypeId?.productId?._id || 
                      lic.licenseTypeId?.productId || 
                      lic.productId?._id || 
                      lic.productId || 
                      "";

    setFormData({
      productId,
      licenseTypeId: lic.licenseTypeId?._id || "",
      totalUnits: lic.totalUnits,
      startDate: new Date(lic.startDate).toISOString().split("T")[0],
      billingPeriod: lic.billingPeriod || "monthly",
    });

    setIsDialogOpen(true);
  };

  const openDeleteConfirm = (license) => {
    setLicenseToDelete(license);
    setIsDeleteDialogOpen(true);
  };

  // ----------------------------------------------------
  // SAVE (CREATE / UPDATE)
  // ----------------------------------------------------
  const handleSave = async () => {
    // Validation
    if (!formData.productId) {
      toast.error("Please select a product");
      return;
    }

    if (!formData.licenseTypeId) {
      toast.error("Please select a license type");
      return;
    }

    if (!formData.totalUnits || Number(formData.totalUnits) <= 0) {
      toast.error("Total units must be greater than 0");
      return;
    }

    const payload = {
      licenseTypeId: formData.licenseTypeId,
      totalUnits: Number(formData.totalUnits),
      startDate: formData.startDate,
      billingPeriod: formData.billingPeriod,
    };

    try {
      if (editing) {
        const updatePayload = { ...payload };
        delete updatePayload.licenseTypeId;

        const res = await API.patch(
          `/api/license/update/${editing._id}`,
          updatePayload
        );
        setLicenses((prev) =>
          prev.map((l) => (l._id === editing._id ? res.data.license : l))
        );
        toast.success("License updated successfully");
      } else {
        const res = await API.post("/api/license/create", payload);
        setLicenses((p) => [...p, res.data.license]);
        toast.success("Root license created successfully");
      }

      setIsDialogOpen(false);
    } catch (err) {
      console.error("Save failed:", err);
      toast.error("Failed to save license");
      if (err.response?.data?.errors?.[0]) {
        toast.error(err.response.data.errors[0]);
      } else if (err.response?.data?.message) {
        toast.error(err.response.data.message);
      }
    }
  };

  // ----------------------------------------------------
  // DELETE LICENSE
  // ----------------------------------------------------
  const handleDelete = async () => {
    if (!licenseToDelete) return;

    try {
      await API.delete(`/api/license/delete/${licenseToDelete._id}`);
      setLicenses((prev) => prev.filter((x) => x._id !== licenseToDelete._id));
      setIsDeleteDialogOpen(false);
      setLicenseToDelete(null);
      toast.success("License deleted successfully");
    } catch (err) {
      console.error("Delete failed:", err);
      toast.error("Failed to delete license");
    }
  };

  const cancelDelete = () => {
    setIsDeleteDialogOpen(false);
    setLicenseToDelete(null);
  };

  // ----------------------------------------------------
  // HELPER FUNCTIONS
  // ----------------------------------------------------
  const getLicenseTypeDetails = (licenseTypeId) => {
    if (!licenseTypeId) return null;

    if (typeof licenseTypeId === "object" && licenseTypeId._id) {
      return licenseTypeId;
    }

    return licenseTypes.find((lt) => lt._id === licenseTypeId);
  };

  const getProductName = (productId) => {
    if (!productId) return "";

    if (typeof productId === "object" && productId.name) {
      return productId.name;
    }

    const product = products.find((p) => p._id === productId);
    return product?.name || "Unknown Product";
  };

  const handleProductChange = (productId) => {
    setFormData({
      ...formData,
      productId,
      licenseTypeId: "", // Reset license type when product changes
    });
  };

  // Filter licenses by product
 
const effectiveFilterProductId = selectedProduct?._id || filterProductId;

const filteredLicenses = effectiveFilterProductId && effectiveFilterProductId !== "all"
  ? licenses.filter((lic) => {
      const productId = lic.licenseTypeId?.productId?._id || 
                       lic.licenseTypeId?.productId || 
                       lic.productId?._id || 
                       lic.productId;
      return productId === effectiveFilterProductId;
    })
  : licenses;

  // ----------------------------------------------------
  // RENDER
  // ----------------------------------------------------
  return (
    <div className="space-y-6" style={{ background: T.offWhite, minHeight: "100vh", padding: "1.5rem" }}>
      <ActiveProductFilter />
      
      {/* ---- Header ---- */}
      <div
        className="rounded-2xl p-6"
        style={{ background: `linear-gradient(135deg, ${T.navy} 0%, ${T.navyLight} 100%)`, boxShadow: T.shadowLg }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: T.white }}>License Management</h1>
            <p className="mt-1 text-sm" style={{ color: T.textLight }}>
              Manage your root licenses and allocations
            </p>
          </div>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-300 hover:scale-105"
            style={{ 
              background: "rgba(255,255,255,0.12)", 
              color: T.white, 
              border: "1px solid rgba(255,255,255,0.2)", 
              backdropFilter: "blur(8px)" 
            }}
          >
            <Plus className="w-4 h-4" />
            Create Root License
          </button>
        </div>
      </div>

      {/* Product Filter */}
      {!selectedProduct && (
        <Card3D className="p-5 overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 rounded-t-2xl" style={{ background: T.blue }} />
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: T.skyBg }}>
                <Filter className="w-5 h-5" style={{ color: T.blue }} />
              </div>
              <div>
                <Label className="text-sm font-semibold" style={{ color: T.textDark }}>Filter by Product</Label>
                <p className="text-xs" style={{ color: T.textMid }}>Select a product to view specific licenses</p>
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

      {/* LICENSE CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {filteredLicenses.map((lic, idx) => {
          const licenseType = getLicenseTypeDetails(lic.licenseTypeId);

          return (
            <Card3D key={lic._id} delay={idx * 60} className="group overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 rounded-t-2xl" style={{ background: T.purple }} />
              <div className="p-5">
                {/* Header */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div 
                      className="w-12 h-12 rounded-xl flex items-center justify-center" 
                      style={{ background: T.purpleSoft, border: `1px solid ${T.purple}` }}
                    >
                      <Key className="w-6 h-6" style={{ color: T.purple }} />
                    </div>
                    <div>
                      <h3 className="font-bold" style={{ color: T.textDark }}>
                        {licenseType?.name || "Unknown License Type"}
                      </h3>
                      {!selectedProduct && licenseType?.productId && (
                        <div className="flex items-center gap-1.5 text-sm mt-0.5" style={{ color: T.blue }}>
                          <Package className="w-3.5 h-3.5" />
                          {getProductName(licenseType.productId)}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => openEdit(lic)}
                      className="p-2 rounded-lg transition-colors"
                      style={{ background: T.skyBg, color: T.blue }}
                    >
                      <Edit className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => openDeleteConfirm(lic)}
                      className="p-2 rounded-lg transition-colors"
                      style={{ background: T.redSoft, color: T.red }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Product Info */}
                {!selectedProduct && (
                  <div className="flex justify-between p-3 rounded-xl mb-3" style={{ background: T.skyBg, border: `1px solid ${T.border}` }}>
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4" style={{ color: T.blue }} />
                      <span className="font-medium text-sm" style={{ color: T.textMid }}>Product</span>
                    </div>
                    <span className="font-semibold text-sm" style={{ color: T.blue }}>
                      {getProductName(lic.productId)}
                    </span>
                  </div>
                )}

                {/* License Type Info */}
                {licenseType && (
                  <div className="flex justify-between p-3 rounded-xl mb-3" style={{ background: T.purpleSoft, border: `1px solid ${T.purple}` }}>
                    <div className="flex items-center gap-2">
                      <Tag className="w-4 h-4" style={{ color: T.purple }} />
                      <span className="font-medium text-sm" style={{ color: T.textMid }}>Type</span>
                    </div>
                    <span className="font-semibold text-sm" style={{ color: T.purple }}>
                      {licenseType.name}
                    </span>
                  </div>
                )}

                {/* Price Info */}
                {licenseType?.price && (
                  <div className="flex justify-between p-3 rounded-xl mb-3" style={{ background: T.greenSoft, border: `1px solid ${T.green}` }}>
                    <div className="flex items-center gap-2">
                      <DollarSign className="w-4 h-4" style={{ color: T.green }} />
                      <span className="font-medium text-sm" style={{ color: T.textMid }}>Price</span>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold text-sm" style={{ color: T.green }}>
                        {licenseType.price.amount} {licenseType.price.currency}
                      </div>
                      <div className="text-xs" style={{ color: T.textLight }}>
                        /{licenseType.price.priceUnit === "per_user_per_day"
                          ? "user/day"
                          : "user/month"}
                      </div>
                    </div>
                  </div>
                )}

                {/* Max Limits */}
                <div className="pt-3 mt-3" style={{ borderTop: `1px solid ${T.border}` }}>
                  <div className="text-sm font-bold mb-3" style={{ color: T.textDark }}>Max Limits</div>
                  {Object.keys(lic.maxLimits || {}).length === 0 ? (
                    <div className="text-center py-3 rounded-xl text-xs" style={{ background: "#F5F3FF", border: "1px dashed #DDD6FE", color: "#7C3AED" }}>
                      Enterprise — fully customizable after allocation
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {Object.entries(lic.maxLimits || {}).map(([key, value]) => (
                        <div key={key} className="p-3 rounded-xl text-center" style={{ background: T.offWhite }}>
                          <div className="flex items-center justify-center gap-1 mb-1">
                            <Users className="w-4 h-4" style={{ color: T.textMid }} />
                          </div>
                          <div className="text-xs truncate mb-1" style={{ color: T.textLight }}>
                            {key.replace(/-/g, " ")}
                          </div>
                          <div className="font-semibold" style={{ color: T.textDark }}>{value}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Usage
                {Object.keys(lic.usage || {}).length > 0 && (
                  <div className="pt-3 mt-3" style={{ borderTop: `1px solid ${T.border}` }}>
                    <div className="flex items-center justify-between mb-3">
                      <div className="text-sm font-bold" style={{ color: T.textDark }}>Usage</div>
                      {Object.keys(lic.maxLimits || {}).length === 0 && (
                        <span className="text-xs px-2 py-0.5 rounded-full font-semibold" style={{ background: "#EDE9FE", color: "#7C3AED" }}>
                          Active allocations tracker
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {Object.entries(lic.usage || {}).map(([key, value]) => {
                        const maxVal = lic.maxLimits?.[key];
                        const isEnterprise = Object.keys(lic.maxLimits || {}).length === 0;
                        return (
                          <div
                            key={key}
                            className="p-3 rounded-xl text-center"
                            style={{ background: isEnterprise ? "#F5F3FF" : T.offWhite, border: isEnterprise ? "1px solid #DDD6FE" : "none" }}
                          >
                            <div className="flex items-center justify-center gap-1 mb-1">
                              <TrendingUp className="w-4 h-4" style={{ color: isEnterprise ? "#7C3AED" : T.blue }} />
                            </div>
                            <div className="text-xs truncate mb-1" style={{ color: T.textLight }}>
                              {key.replace(/-/g, " ")}
                            </div>
                            <div className="font-semibold" style={{ color: isEnterprise ? "#7C3AED" : T.textDark }}>
                              {value}
                              {maxVal ? <span style={{ color: T.textLight, fontWeight: 400 }}> / {maxVal}</span> : null}
                            </div>
                            {isEnterprise && (
                              <div className="text-xs mt-1" style={{ color: "#7C3AED", opacity: 0.6 }}>active</div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )} */}

                {/* Units Allocation */}
                <div className="pt-3 mt-3" style={{ borderTop: `1px solid ${T.border}` }}>
                  <div className="text-sm font-bold mb-3" style={{ color: T.textDark }}>License Units</div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-3 rounded-xl text-center" style={{ background: T.greenSoft }}>
                      <div className="text-xs mb-1" style={{ color: T.textLight }}>Total</div>
                      <div className="font-bold text-lg" style={{ color: T.green }}>{lic.totalUnits}</div>
                    </div>
                    <div className="p-3 rounded-xl text-center" style={{ background: T.skyBg }}>
                      <div className="text-xs mb-1" style={{ color: T.textLight }}>Allocated</div>
                      <div className="font-bold text-lg" style={{ color: T.blue }}>
                        {lic.allocatedUnits || 0}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl text-center" style={{ background: T.amberSoft }}>
                      <div className="text-xs mb-1" style={{ color: T.textLight }}>Remaining</div>
                      <div className="font-bold text-lg" style={{ color: T.amber }}>
                        {lic.remainingUnits || 0}
                      </div>
                    </div>
                  </div>
                </div>

              </div>
            </Card3D>
          );
        })}
      </div>

      {/* CREATE/EDIT DIALOG */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-xl rounded-2xl" style={{ border: `1px solid ${T.border}`, boxShadow: T.shadowLg }}>
          <div className="px-6 py-4 rounded-t-2xl" style={{ background: `linear-gradient(135deg, ${T.navy} 0%, ${T.navyLight} 100%)`, margin: "-1.5rem -1.5rem 0" }}>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2" style={{ color: T.white }}>
                <Key className="w-5 h-5" style={{ color: T.cyan }} />
                {editing ? "Update License" : "Create Root License"}
              </DialogTitle>
            </DialogHeader>
          </div>

          <div className="space-y-4 mt-4 px-6 pb-6">
            {/* Product Selection */}
            <div>
              <Label htmlFor="product" style={{ color: T.textDark }}>Product *</Label>
              <Select
                value={formData.productId}
                onValueChange={handleProductChange}
                disabled={!!editing || !!selectedProduct}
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
              <p className="text-xs mt-1" style={{ color: T.textLight }}>
                {editing
                  ? "Product cannot be changed after creation"
                  : selectedProduct
                  ? `Creating license for ${selectedProduct.name}`
                  : "Select the product first"}
              </p>
            </div>

            {/* License Type Selection */}
            <div>
              <Label htmlFor="licenseType" style={{ color: T.textDark }}>License Type *</Label>
              <Select
                value={formData.licenseTypeId}
                onValueChange={(value) =>
                  setFormData({
                    ...formData,
                    licenseTypeId: value,
                  })
                }
                disabled={!!editing || !formData.productId}
              >
                <SelectTrigger className="mt-2 rounded-xl" style={{ border: `2px solid ${T.border}` }}>
                  <SelectValue placeholder={
                    !formData.productId 
                      ? "Select a product first" 
                      : "Select a license type"
                  } />
                </SelectTrigger>
                <SelectContent>
                  {!formData.productId ? (
                    <SelectItem value="no-product-selected" disabled>
                      Please select a product first
                    </SelectItem>
                  ) : filteredLicenseTypes.length === 0 ? (
                    <SelectItem value="no-license-types" disabled>
                      No license types available for this product
                    </SelectItem>
                  ) : (
                    filteredLicenseTypes.map((licenseType) => (
                      <SelectItem key={licenseType._id} value={licenseType._id}>
                        <div className="flex items-center gap-2">
                          <Tag className="w-4 h-4" />
                          <div>
                            <div className="font-medium">
                              {licenseType.name}
                            </div>
                            <div className="text-xs" style={{ color: T.textLight }}>
                              {licenseType.price.amount}{" "}
                              {licenseType.price.currency}/
                              {licenseType.price.priceUnit === "per_user_per_day"
                                ? "user/day"
                                : "user/month"}
                            </div>
                          </div>
                        </div>
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              <p className="text-xs mt-1" style={{ color: T.textLight }}>
                {editing
                  ? "License type cannot be changed after creation"
                  : "Select the license type for this root license"}
              </p>
            </div>

            {/* Total Units */}
            <div>
              <Label style={{ color: T.textDark }}>Total Units *</Label>
              <Input
                type="number"
                value={formData.totalUnits}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    totalUnits: e.target.value,
                  })
                }
                min="1"
                placeholder="e.g. 100"
                className="mt-2 rounded-xl"
                style={{ border: `2px solid ${T.border}` }}
              />
              <p className="text-xs mt-1" style={{ color: T.textLight }}>
                Number of units available for distribution
              </p>
            </div>

            {/* Start Date */}
            <div>
              <Label style={{ color: T.textDark }}>Start Date *</Label>
              <div className="relative mt-2">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: T.textLight }} />
                <Input
                  type="date"
                  value={formData.startDate}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      startDate: e.target.value,
                    })
                  }
                  className="pl-10 rounded-xl"
                  style={{ border: `2px solid ${T.border}` }}
                />
              </div>
              <p className="text-xs mt-1" style={{ color: T.textLight }}>
                License start date (end date will be calculated automatically)
              </p>
            </div>

            {/* Billing Period */}
            <div>
              <Label style={{ color: T.textDark }}>Billing Period *</Label>
              <Select
                value={formData.billingPeriod}
                onValueChange={(value) => setFormData({ ...formData, billingPeriod: value })}
              >
                <SelectTrigger className="mt-2 rounded-xl" style={{ border: `2px solid ${T.border}` }}>
                  <SelectValue placeholder="Select billing period" />
                </SelectTrigger>
                <SelectContent>
                  {(() => {
                    const selectedLT = filteredLicenseTypes.find(lt => lt._id === formData.licenseTypeId);
                    const vc = selectedLT?.validityConfig;
                    const options = [
                      { value: "monthly", label: "Monthly", days: vc?.monthly || 30 },
                      { value: "quarterly", label: "Quarterly", days: vc?.quarterly || 90 },
                      { value: "half-yearly", label: "Half-Yearly", days: vc?.["half-yearly"] || 180 },
                      { value: "yearly", label: "Yearly", days: vc?.yearly || 365 },
                    ];
                    return options.map(opt => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label} — {opt.days} days
                      </SelectItem>
                    ));
                  })()}
                </SelectContent>
              </Select>
              <p className="text-xs mt-1" style={{ color: T.textLight }}>
                License validity is calculated based on the selected period
              </p>
            </div>

            {/* Selected License Type Details */}
            {formData.licenseTypeId && (
              <Card3D className="overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-1 rounded-t-2xl" style={{ background: T.purple }} />
                <div className="p-4">
                  <div className="text-sm font-bold mb-3" style={{ color: T.textDark }}>
                    Selected License Type Details
                  </div>
                  {(() => {
                    const selectedLicenseType = filteredLicenseTypes.find(
                      (lt) => lt._id === formData.licenseTypeId
                    );

                    if (!selectedLicenseType) return null;

                    return (
                      <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span style={{ color: T.textLight }}>Product:</span>
                          <span className="font-medium" style={{ color: T.textDark }}>
                            {getProductName(selectedLicenseType.productId)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span style={{ color: T.textLight }}>Price:</span>
                          <span className="font-medium" style={{ color: T.textDark }}>
                            {selectedLicenseType.price.amount}{" "}
                            {selectedLicenseType.price.currency}/
                            {selectedLicenseType.price.priceUnit === "per_user_per_day"
                              ? "user/day"
                              : "user/month"}
                          </span>
                        </div>
                        {selectedLicenseType.features?.length > 0 && (
                          <div className="grid grid-cols-3 gap-2 mt-3 pt-3" style={{ borderTop: `1px solid ${T.border}` }}>
                            {selectedLicenseType.features
                              .filter((f) => f.featureType === "limit")
                              .map((f) => (
                                <div
                                  key={f.featureSlug}
                                  className="text-center p-2 rounded-lg"
                                  style={{ background: T.offWhite }}
                                >
                                  <div className="text-xs mb-1" style={{ color: T.textLight }}>
                                    {f.displayName}
                                  </div>
                                  <div className="font-semibold" style={{ color: T.textDark }}>
                                    {f.value} {f.unit ?? ""}
                                  </div>
                                </div>
                              ))}
                          </div>
                        )}

                        {selectedLicenseType.features?.length > 0 && (
                          <div className="pt-3" style={{ borderTop: `1px solid ${T.border}` }}>
                            <div className="text-xs mb-2" style={{ color: T.textLight }}>
                              Features:
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {selectedLicenseType.features
                                .slice(0, 3)
                                .map((f) => (
                                  <Pill
                                    key={f.featureSlug}
                                    bg={T.skyBg}
                                    color={T.blue}
                                    border={T.border}
                                  >
                                    <CheckCircle className="w-3 h-3" />
                                    {f.uiLabel}
                                  </Pill>
                                ))}

                              {selectedLicenseType.features.length > 3 && (
                                <Pill bg={T.offWhite} color={T.textMid} border={T.border}>
                                  +{selectedLicenseType.features.length - 3} more
                                </Pill>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </Card3D>
            )}

            <div className="flex justify-end gap-3 pt-4">
              <button
                onClick={() => setIsDialogOpen(false)}
                className="px-4 py-2 rounded-xl text-sm font-medium transition-colors"
                style={{ background: T.offWhite, color: T.textMid, border: `1px solid ${T.border}` }}
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="px-4 py-2 rounded-xl text-sm font-semibold transition-all hover:scale-105"
                style={{ background: T.blue, color: T.white, boxShadow: "0 4px 14px -4px rgba(14,165,233,0.5)" }}
              >
                {editing ? "Save Changes" : "Create Root License"}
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
                Delete License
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
                      Are you sure you want to delete the license{" "}
                      <strong>"{licenseToDelete?.licenseTypeId?.name || "Unknown License"}"</strong>? 
                      This action cannot be undone.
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
                className="px-4 py-2 rounded-xl text-sm font-semibold transition-all hover:scale-105"
                style={{ background: T.red, color: T.white, boxShadow: "0 4px 14px -4px rgba(239,68,68,0.5)" }}
              >
                Delete License
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}