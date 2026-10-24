import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  Package,
  Tag,
  FileText,
  AlertTriangle,
  Search,
  Filter,
  Grid3x3,
  List,
  RefreshCw,
  Calendar,
  Layers,
  Box,
  KeyRound,
  ListChecks,
} from "lucide-react";
import API from "@/api/axiosInstance";
import { toast } from "react-toastify";
import ProductFeaturesDialog from "./ProductFeaturesDialog";

// Card actions appear on hover with a mouse, and stay visible on touch screens and keyboard focus
const HOVER_ACTIONS = "transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-within:opacity-100";

// ============================================================
// THEME PALETTE (screenshot reference: navy/blue/cyan/white)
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
  shadow:      "0 8px 32px -8px rgba(27,58,92,0.18), 0 2px 0 0 rgba(255,255,255,0.25) inset, 0 -1px 0 0 rgba(0,0,0,0.04) inset",
  shadowLg:    "0 14px 40px -8px rgba(27,58,92,0.22), 0 2px 0 0 rgba(255,255,255,0.30) inset, 0 -1px 0 0 rgba(0,0,0,0.04) inset",
  shadowHover: "0 18px 50px -8px rgba(27,58,92,0.28), 0 2px 0 0 rgba(255,255,255,0.35) inset",
};

// ============================================================
// Shared 3D-lift card wrapper
// ============================================================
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

// ============================================================
// Themed badge pill
// ============================================================
const Pill = ({ children, bg, color, border: borderColor }) => (
  <span
    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold"
    style={{ background: bg, color, border: `1px solid ${borderColor || bg}` }}
  >
    {children}
  </span>
);

export default function ProductPage() {
  const [products, setProducts] = useState([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [featuresFor, setFeaturesFor] = useState(null);
  const [productToDelete, setProductToDelete] = useState(null);

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    category: "",
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState("grid");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // ---- FETCH PRODUCTS ----
  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    try {
      setLoading(true);
      const res = await API.get("/api/product");
      setProducts(res.data.products || []);
    } catch (err) {
      console.error("Fetch failed:", err);
      toast.error("Failed to fetch products");
    } finally {
      setLoading(false);
    }
  };

 const normalize = (value) => {
    if (value === null || value === undefined) return "";
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
  };

  const filteredProducts = products.filter((product) => {
    const query = searchQuery.toLowerCase();

    return [
      normalize(product.name),
      normalize(product.description),
      normalize(product.category),
    ].some((field) => field.toLowerCase().includes(query));
  });

  const stats = {
    total: products.length,
    categories: new Set(products.map((p) => p.category).filter(Boolean)).size,
  };

  // ---- OPEN CREATE ----
  const openCreate = () => {
    setEditing(null);
    setFormData({ name: "", description: "", category: "" });
    setIsDialogOpen(true);
  };

  // ---- OPEN EDIT ----
  const openEdit = (product) => {
    setEditing(product);
    setFormData({
      name: product.name || "",
      description: product.description || "",
      category: product.category || "",
    });
    setIsDialogOpen(true);
  };

  // ---- DELETE CONFIRM ----
  const openDeleteConfirm = (product) => {
    setProductToDelete(product);
    setIsDeleteDialogOpen(true);
  };

  // ---- SAVE ----
  const handleSave = async () => {
    if (!formData.name || String(formData.name || "").trim().length < 3) {
      toast.error("Product name must be at least 3 characters");
      return;
    }
    const payload = {
      name: String(formData.name || "").trim(),
      description: String(formData.description || "").trim() || "",
      category: String(formData.category || "").trim() || "",
    };

    try {
      setSaving(true);
      if (editing) {
        const res = await API.patch(`/api/product/update/${editing._id}`, payload);
        setProducts((prev) => prev.map((p) => (p._id === editing._id ? res.data.product : p)));
        toast.success("Product updated successfully");
      } else {
        const res = await API.post("/api/product/create", payload);
        setProducts((prev) => [...prev, res.data.product]);
        toast.success("Product created successfully");
      }
      setIsDialogOpen(false);
      setEditing(null);
      setFormData({ name: "", description: "", category: "" });
    } catch (err) {
      const errorMessage =
        err.response?.data?.message || err.response?.data?.errors?.[0] || "Failed to save product";
      toast.error(errorMessage);
    } finally {
      setSaving(false);
    }
  };

  // ---- DELETE ----
  const handleDelete = async () => {
    if (!productToDelete) return;
    try {
      await API.delete(`/api/product/delete/${productToDelete._id}`);
      setProducts((prev) => prev.filter((p) => p._id !== productToDelete._id));
      setIsDeleteDialogOpen(false);
      setProductToDelete(null);
      toast.success("Product deleted successfully");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete product");
    }
  };

  const cancelDelete = () => {
    setIsDeleteDialogOpen(false);
    setProductToDelete(null);
  };

  const clearFilters = () => setSearchQuery("");
  const hasActiveFilters = searchQuery;

  // ============================================================
  // LOADING SKELETON (themed)
  // ============================================================
  if (loading) {
    return (
      <div className="space-y-6 p-8" style={{ background: T.offWhite, minHeight: "100vh" }}>
        {/* Header Skeleton */}
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-8 w-64 rounded-xl animate-pulse" style={{ background: T.border }} />
            <div className="h-4 w-96 rounded-xl animate-pulse" style={{ background: T.skyBg }} />
          </div>
          <div className="h-11 w-40 rounded-xl animate-pulse" style={{ background: T.border }} />
        </div>

        {/* Stats Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <Card3D key={i} className="p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="h-4 w-24 rounded animate-pulse" style={{ background: T.skyBg }} />
                <div className="h-10 w-10 rounded-xl animate-pulse" style={{ background: T.skyBg }} />
              </div>
              <div className="h-8 w-16 rounded animate-pulse mb-2" style={{ background: T.border }} />
              <div className="h-3 w-32 rounded animate-pulse" style={{ background: T.skyBg }} />
            </Card3D>
          ))}
        </div>

        {/* Grid Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card3D key={i} className="p-5">
              <div className="h-6 w-3/4 rounded mb-4 animate-pulse" style={{ background: T.border }} />
              <div className="space-y-3">
                <div className="h-4 rounded animate-pulse" style={{ background: T.skyBg }} />
                <div className="h-4 w-5/6 rounded animate-pulse" style={{ background: T.skyBg }} />
                <div className="h-8 w-24 rounded-xl mt-4 animate-pulse" style={{ background: T.border }} />
              </div>
            </Card3D>
          ))}
        </div>
      </div>
    );
  }

  // ============================================================
  // RENDER
  // ============================================================
  return (
    <div className="space-y-6 p-8" style={{ background: T.offWhite, minHeight: "100vh" }}>
      {/* ---- HEADER ---- */}
      <div
        className="rounded-2xl p-6"
        style={{
          background: `linear-gradient(135deg, ${T.navy} 0%, ${T.navyLight} 100%)`,
          boxShadow: T.shadowLg,
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: T.white }}>
              Product Management
            </h1>
            <p className="mt-1 text-sm" style={{ color: T.textLight }}>
              Manage your products, categories, and inventory
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={fetchProducts}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-300 hover:scale-105"
              style={{
                background: "rgba(255,255,255,0.12)",
                color: T.white,
                border: "1px solid rgba(255,255,255,0.2)",
                backdropFilter: "blur(8px)",
              }}
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
            <button
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300 hover:scale-105"
              style={{
                background: T.blue,
                color: T.white,
                boxShadow: "0 4px 14px -4px rgba(14,165,233,0.5)",
              }}
            >
              <Plus className="w-4 h-4" />
              Create Product
            </button>
          </div>
        </div>
      </div>

      {/* ---- STATS CARDS ---- */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card3D className="p-5 overflow-hidden">
          <div
            className="absolute top-0 left-0 w-full h-1 rounded-t-2xl"
            style={{ background: T.blue }}
          />
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-semibold" style={{ color: T.textMid }}>
              Total Products
            </span>
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: T.skyBg }}
            >
              <Package className="w-5 h-5" style={{ color: T.blue }} />
            </div>
          </div>
          <p className="text-3xl font-bold" style={{ color: T.textDark }}>
            {stats.total}
          </p>
          <div className="flex items-center gap-1.5 mt-2">
            <Box className="w-4 h-4" style={{ color: T.blue }} />
            <span className="text-xs font-medium" style={{ color: T.blue }}>
              All products in catalog
            </span>
          </div>
        </Card3D>

        <Card3D className="p-5 overflow-hidden">
          <div
            className="absolute top-0 left-0 w-full h-1 rounded-t-2xl"
            style={{ background: T.cyan }}
          />
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-semibold" style={{ color: T.textMid }}>
              Categories
            </span>
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: "#E0F7FA" }}
            >
              <Layers className="w-5 h-5" style={{ color: T.cyan }} />
            </div>
          </div>
          <p className="text-3xl font-bold" style={{ color: T.textDark }}>
            {stats.categories}
          </p>
          <div className="flex items-center gap-1.5 mt-2">
            <Tag className="w-4 h-4" style={{ color: T.cyan }} />
            <span className="text-xs font-medium" style={{ color: "#0891B2" }}>
              Unique categories
            </span>
          </div>
        </Card3D>
      </div>

      {/* ---- SEARCH & FILTER ---- */}
      <Card3D className="p-5 overflow-hidden">
        <div
          className="absolute top-0 left-0 w-full h-1 rounded-t-2xl"
          style={{ background: `linear-gradient(90deg, ${T.blue}, ${T.cyan})` }}
        />
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold" style={{ color: T.textDark }}>
              Search & Filter
            </h2>
            <p className="text-sm mt-0.5" style={{ color: T.textMid }}>
              Find products quickly
            </p>
          </div>
          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="text-sm underline transition-colors"
                style={{ color: T.textMid }}
              >
                Clear Filters
              </button>
            )}
            <div
              className="flex items-center gap-1 rounded-xl p-1"
              style={{ background: T.skyBg }}
            >
              <button
                onClick={() => setViewMode("grid")}
                className="p-2 rounded-lg transition-all duration-200"
                style={{
                  background: viewMode === "grid" ? T.white : "transparent",
                  color: viewMode === "grid" ? T.blue : T.textMid,
                  boxShadow: viewMode === "grid" ? "0 2px 8px rgba(0,0,0,0.08)" : "none",
                }}
              >
                <Grid3x3 className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode("list")}
                className="p-2 rounded-lg transition-all duration-200"
                style={{
                  background: viewMode === "list" ? T.white : "transparent",
                  color: viewMode === "list" ? T.blue : T.textMid,
                  boxShadow: viewMode === "list" ? "0 2px 8px rgba(0,0,0,0.08)" : "none",
                }}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-sm font-semibold" style={{ color: T.textMid }}>
            Search Products
          </Label>
          <div className="relative">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4"
              style={{ color: T.textLight }}
            />
            <Input
              placeholder="Search by name, description, category..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 h-11 rounded-xl transition-all duration-300"
              style={{
                border: `2px solid ${T.border}`,
                background: T.offWhite,
              }}
            />
          </div>
        </div>

        {hasActiveFilters && (
          <div
            className="mt-4 p-3 rounded-xl"
            style={{
              background: T.skyBg,
              border: `1px solid ${T.border}`,
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold" style={{ color: T.navy }}>
                Showing {filteredProducts.length} of {products.length} products
              </span>
              <div className="flex flex-wrap gap-2">
                {searchQuery && (
                  <Pill bg={T.skyBg} color={T.blue} border={T.border}>
                    Search: {searchQuery}
                  </Pill>
                )}
              </div>
            </div>
          </div>
        )}
      </Card3D>

      {/* ---- PRODUCT LIST / GRID ---- */}
      {filteredProducts.length === 0 ? (
        <Card3D className="p-12">
          <div className="text-center">
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
              style={{ background: T.skyBg }}
            >
              <Package className="w-8 h-8" style={{ color: T.textLight }} />
            </div>
            <h3 className="text-lg font-bold mb-2" style={{ color: T.textDark }}>
              {hasActiveFilters ? "No products found" : "No products yet"}
            </h3>
            <p className="mb-6" style={{ color: T.textMid }}>
              {hasActiveFilters
                ? "Try adjusting your filters or search query"
                : "Create your first product to get started"}
            </p>
            {hasActiveFilters ? (
              <button
                onClick={clearFilters}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all"
                style={{ background: T.skyBg, color: T.textMid, border: `1px solid ${T.border}` }}
              >
                <Filter className="w-4 h-4" />
                Clear Filters
              </button>
            ) : (
              <button
                onClick={openCreate}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all hover:scale-105"
                style={{ background: T.blue, color: T.white, boxShadow: "0 4px 14px -4px rgba(14,165,233,0.5)" }}
              >
                <Plus className="w-4 h-4" />
                Create Product
              </button>
            )}
          </div>
        </Card3D>
      ) : (
        <div
          className={
            viewMode === "grid"
              ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6"
              : "space-y-4"
          }
        >
          {filteredProducts.map((product, idx) =>
            viewMode === "grid" ? (
              /* ---- GRID CARD ---- */
              <Card3D key={product._id} delay={idx * 60} className="overflow-hidden group">
                <div
                  className="absolute top-0 left-0 w-full h-1 rounded-t-2xl"
                  style={{ background: T.blue }}
                />
                <div className="p-5">
                  {/* Header */}
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{ background: T.skyBg }}
                      >
                        <Package className="w-5 h-5" style={{ color: T.blue }} />
                      </div>
                      <span className="font-bold" style={{ color: T.textDark }}>
                        {product.name}
                      </span>
                    </div>
                    <div className={`flex gap-1 ${HOVER_ACTIONS}`}>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEdit(product)}
                        className="h-8 w-8 p-0 rounded-lg"
                        style={{ color: T.blue }}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openDeleteConfirm(product)}
                        className="h-8 w-8 p-0 rounded-lg"
                        style={{ color: T.red }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {/* Description */}
                  {product.description && (
                    <div className="space-y-1.5 mb-4">
                      <div className="flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5" style={{ color: T.textLight }} />
                        <span className="text-xs font-semibold" style={{ color: T.textMid }}>
                          Description
                        </span>
                      </div>
                      <p
                        className="text-sm leading-relaxed p-3 rounded-xl"
                        style={{
                          color: T.textMid,
                          background: T.offWhite,
                          border: `1px solid ${T.border}`,
                        }}
                      >
                        {product.description}
                      </p>
                    </div>
                  )}

                  {/* Category */}
                  <div
                    className="flex justify-between items-center p-3 rounded-xl mb-3"
                    style={{ background: T.skyBg, border: `1px solid ${T.border}` }}
                  >
                    <div className="flex items-center gap-2">
                      <Tag className="w-4 h-4" style={{ color: T.textMid }} />
                      <span className="text-sm font-semibold" style={{ color: T.textMid }}>
                        Category
                      </span>
                    </div>
                    <Pill bg={T.skyBg} color={T.blue} border={T.border}>
                      {product.category || "Uncategorized"}
                    </Pill>
                  </div>

                  {/* Auto-generated Product ID */}
                  <div
                    className="flex justify-between items-center p-3 rounded-xl mb-3"
                    style={{ background: T.offWhite, border: `1px solid ${T.border}` }}
                  >
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4" style={{ color: T.textMid }} />
                      <span className="text-sm font-semibold" style={{ color: T.textMid }}>
                        Product ID
                      </span>
                    </div>
                    <Pill bg={T.offWhite} color={T.textDark} border={T.border}>
                      {product.productId || "Auto-generated"}
                    </Pill>
                  </div>

                  {/* Footer */}
                  <div
                    className="flex items-center gap-2 pt-3 text-xs"
                    style={{ borderTop: `1px solid ${T.border}`, color: T.textLight }}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>
                      Created: {new Date(product.createdAt).toLocaleDateString("en-GB")}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setFeaturesFor(product)}
                      className="ml-auto h-8 px-3 rounded-lg text-xs"
                      style={{ color: T.blue, borderColor: T.border }}
                    >
                      <ListChecks className="h-3.5 w-3.5 mr-1" />
                      Features
                    </Button>
                  </div>
                </div>
              </Card3D>
            ) : (
              /* ---- LIST ROW ---- */
              <Card3D key={product._id} delay={idx * 40} className="group">
                <div className="flex items-center justify-between gap-4 p-5">
                  <div className="flex items-center gap-4 flex-1">
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ background: T.skyBg }}
                    >
                      <Package className="w-6 h-6" style={{ color: T.blue }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold mb-0.5" style={{ color: T.textDark }}>
                        {product.name}
                      </h3>
                      {product.description && (
                        <p className="text-sm truncate" style={{ color: T.textMid }}>
                          {product.description}
                        </p>
                      )}
                      <div className="flex items-center gap-4 mt-1.5">
                        <div className="flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5" style={{ color: T.textLight }} />
                          <span className="text-xs" style={{ color: T.textMid }}>
                            {product.category || "Uncategorized"}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <KeyRound className="w-3.5 h-3.5" style={{ color: T.textLight }} />
                          <span className="text-xs font-semibold" style={{ color: T.textMid }}>
                            {product.productId || "Auto-generated"}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" style={{ color: T.textLight }} />
                          <span className="text-xs" style={{ color: T.textMid }}>
                            {new Date(product.createdAt).toLocaleDateString("en-GB")}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className={`flex gap-2 ${HOVER_ACTIONS}`}>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setFeaturesFor(product)}
                      className="h-9 px-3 rounded-xl"
                      style={{ color: T.blue }}
                    >
                      <ListChecks className="h-4 w-4 mr-1.5" />
                      Features
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEdit(product)}
                      className="h-9 px-3 rounded-xl"
                      style={{ color: T.blue }}
                    >
                      <Edit className="h-4 w-4 mr-1.5" />
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openDeleteConfirm(product)}
                      className="h-9 px-3 rounded-xl"
                      style={{ color: T.red }}
                    >
                      <Trash2 className="h-4 w-4 mr-1.5" />
                      Delete
                    </Button>
                  </div>
                </div>
              </Card3D>
            )
          )}
        </div>
      )}

      <ProductFeaturesDialog
        product={featuresFor}
        open={!!featuresFor}
        onOpenChange={(open) => !open && setFeaturesFor(null)}
      />

      {/* ======== CREATE / EDIT DIALOG ======== */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent
          className="max-w-lg rounded-2xl p-0 overflow-hidden"
          style={{ border: `1px solid ${T.border}`, boxShadow: T.shadowLg }}
        >
          {/* Dialog header band */}
          <div
            className="px-6 py-5"
            style={{
              background: `linear-gradient(135deg, ${T.navy} 0%, ${T.navyLight} 100%)`,
            }}
          >
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{ background: "rgba(255,255,255,0.15)" }}
                >
                  <Package className="w-5 h-5" style={{ color: T.white }} />
                </div>
                <span className="text-lg font-bold" style={{ color: T.white }}>
                  {editing ? "Edit Product" : "Create New Product"}
                </span>
              </DialogTitle>
              <p className="text-sm mt-1" style={{ color: T.textLight }}>
                {editing
                  ? "Update product information below"
                  : "Fill in the details to create a new product"}
              </p>
            </DialogHeader>
          </div>

          {/* Form body */}
          <div className="p-6 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="name" className="text-sm font-semibold" style={{ color: T.textMid }}>
                Product Name *
              </Label>
              <Input
                id="name"
                placeholder="Enter product name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="h-11 rounded-xl"
                style={{ border: `2px solid ${T.border}`, background: T.offWhite }}
              />
              <p className="text-xs flex items-center gap-1" style={{ color: T.textLight }}>
                <FileText className="w-3 h-3" />
                Minimum 3 characters required
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description" className="text-sm font-semibold" style={{ color: T.textMid }}>
                Description
              </Label>
              <Textarea
                id="description"
                placeholder="Enter product description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                rows={4}
                className="rounded-xl resize-none"
                style={{ border: `2px solid ${T.border}`, background: T.offWhite }}
              />
              <p className="text-xs flex items-center gap-1" style={{ color: T.textLight }}>
                <FileText className="w-3 h-3" />
                Maximum 500 characters
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="category" className="text-sm font-semibold" style={{ color: T.textMid }}>
                Category
              </Label>
              <Input
                id="category"
                placeholder="Enter category"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="h-11 rounded-xl"
                style={{ border: `2px solid ${T.border}`, background: T.offWhite }}
              />
              <p className="text-xs flex items-center gap-1" style={{ color: T.textLight }}>
                <Tag className="w-3 h-3" />
                Optional product categorization
              </p>
            </div>

            <div
              className="flex justify-end gap-3 pt-4"
              style={{ borderTop: `1px solid ${T.border}` }}
            >
              <Button
                variant="outline"
                onClick={() => setIsDialogOpen(false)}
                disabled={saving}
                className="px-6 rounded-xl"
                style={{ borderColor: T.border, color: T.textMid }}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={saving}
                className="px-6 rounded-xl font-semibold transition-all hover:scale-105"
                style={{
                  background: T.blue,
                  color: T.white,
                  boxShadow: "0 4px 14px -4px rgba(14,165,233,0.5)",
                }}
              >
                {saving ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    {editing ? "Saving..." : "Creating..."}
                  </>
                ) : editing ? (
                  "Save Changes"
                ) : (
                  "Create Product"
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ======== DELETE CONFIRMATION DIALOG ======== */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent
          className="max-w-md rounded-2xl p-0 overflow-hidden"
          style={{ border: `1px solid ${T.border}`, boxShadow: T.shadowLg }}
        >
          {/* Red header band */}
          <div
            className="px-6 py-5"
            style={{ background: `linear-gradient(135deg, #991B1B 0%, #DC2626 100%)` }}
          >
            <DialogHeader>
              <div className="flex items-center gap-3">
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center"
                  style={{ background: "rgba(255,255,255,0.15)" }}
                >
                  <AlertTriangle className="h-6 w-6" style={{ color: T.white }} />
                </div>
                <div>
                  <DialogTitle className="text-xl font-bold" style={{ color: T.white }}>
                    Delete Product
                  </DialogTitle>
                  <DialogDescription style={{ color: "rgba(255,255,255,0.7)" }}>
                    This action cannot be undone
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>
          </div>

          <div className="p-6">
            <p style={{ color: T.textMid }}>
              Are you sure you want to delete{" "}
              <strong style={{ color: T.textDark }}>
                {'"'}
                {productToDelete?.name}
                {'"'}
              </strong>
              ? This will permanently remove the product from your catalog.
            </p>
          </div>

          <DialogFooter
            className="px-6 pb-6 gap-2 sm:gap-0"
          >
            <Button
              variant="outline"
              onClick={cancelDelete}
              className="px-6 rounded-xl"
              style={{ borderColor: T.border, color: T.textMid }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleDelete}
              className="px-6 rounded-xl font-semibold"
              style={{
                background: "#DC2626",
                color: T.white,
                boxShadow: "0 4px 14px -4px rgba(220,38,38,0.5)",
              }}
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Delete Product
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
