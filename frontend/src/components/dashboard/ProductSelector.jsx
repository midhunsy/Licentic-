// components/ProductSelector.jsx
import React, { useState, useEffect } from 'react';
import { useProductFilter } from '../../context/ProductFilterContext';
import API from '../../api/axiosInstance';
import { Package, X, ChevronDown, Loader2 } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

export default function ProductSelector() {
  const { selectedProduct, selectProduct, clearProductFilter } = useProductFilter();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await API.get('/api/product');
      setProducts(response.data.products || []);
    } catch (error) {
      console.error('Error fetching products:', error);
      setError('Failed to load products');
    } finally {
      setLoading(false);
    }
  };

  const handleProductSelect = (productId) => {
    const product = products.find(p => p._id === productId);
    if (product) {
      selectProduct({
        _id: product._id,
        name: product.name,
        description: product.description,
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-3 py-2">
        <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
        <span className="text-sm text-gray-500">Loading products...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-sm text-red-500">{error}</div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {selectedProduct ? (
        <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 border border-blue-200 rounded-lg">
          <Package className="w-4 h-4 text-blue-600" />
          <span className="text-sm font-medium text-blue-900">
            {selectedProduct.name}
          </span>
          <button
            onClick={clearProductFilter}
            className="ml-2 p-1 hover:bg-blue-100 rounded transition-colors"
            title="Clear product filter"
          >
            <X className="w-4 h-4 text-blue-600" />
          </button>
        </div>
      ) : (
        <Select 
          onValueChange={handleProductSelect}
          disabled={loading || products.length === 0}
        >
          <SelectTrigger className="w-[220px]">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-gray-500" />
              <SelectValue placeholder="Filter by product..." />
            </div>
          </SelectTrigger>
          <SelectContent>
            {products.length === 0 ? (
              <div className="px-2 py-1 text-sm text-gray-500">No products available</div>
            ) : (
              products.map((product) => (
                <SelectItem key={product._id} value={product._id}>
                  <div className="flex items-center gap-2">
                    <Package className="w-4 h-4 text-gray-400" />
                    <div className="flex flex-col">
                      <span className="font-medium">{product.name}</span>
                      {product.description && (
                        <span className="text-xs text-gray-500">{product.description}</span>
                      )}
                    </div>
                  </div>
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}