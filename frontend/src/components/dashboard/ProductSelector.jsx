// The sidebar's "Filter by product": every screen that reads the product filter follows it
import { useEffect, useState } from "react";
import { Package, Loader2 } from "lucide-react";
import { useProductFilter } from "../../context/ProductFilterContext";
import API from "../../api/axiosInstance";
import SearchSelect from "../ui/search-select";

export default function ProductSelector() {
  const { selectedProduct, selectProduct, clearProductFilter } = useProductFilter();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    API.get("/api/product")
      .then((res) => {
        if (cancelled) return;
        const list = res.data.products || [];
        setProducts(list);
        // A remembered filter for a product that no longer exists would hide everything unseen
        if (selectedProduct?._id && !list.some((p) => p._id === selectedProduct._id)) clearProductFilter();
      })
      .catch(() => !cancelled && setError("Failed to load products"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-3 py-2">
        <Loader2 className="w-4 h-4 animate-spin text-white/60" />
        <span className="text-sm text-white/70">Loading products…</span>
      </div>
    );
  }
  if (error) return <div className="text-sm text-red-300">{error}</div>;

  const choose = (id) => {
    if (!id) return clearProductFilter();
    const product = products.find((p) => p._id === id);
    if (product) selectProduct({ _id: product._id, name: product.name, description: product.description });
  };

  return (
    <SearchSelect
      aria-label="Filter by product"
      value={selectedProduct?._id || ""}
      onChange={choose}
      options={products.map((p) => ({ value: p._id, label: p.name, description: p.description }))}
      placeholder={products.length ? "Filter by product…" : "No products yet"}
      searchPlaceholder="Search products…"
      emptyText="No product matches"
      icon={Package}
      clearable
      disabled={products.length === 0}
      triggerClassName="h-9 bg-white/[0.08] border-white/[0.18] text-white hover:border-white/30 [&_svg]:text-white/70 [&>span]:text-white"
    />
  );
}
