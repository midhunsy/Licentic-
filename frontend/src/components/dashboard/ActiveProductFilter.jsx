// components/ActiveProductFilter.jsx
import React from 'react';
import { useProductFilter } from '../../context/ProductFilterContext';
import { Package, X, AlertCircle } from 'lucide-react';

export default function ActiveProductFilter() {
  const { selectedProduct, clearProductFilter } = useProductFilter();
  
  if (!selectedProduct) return null;
  
  return (
    <div className="mb-4 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
            <Package className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-blue-600" />
              <span className="text-sm font-medium text-blue-900">
                Product Filter Active
              </span>
            </div>
            <p className="text-sm text-blue-700 mt-0.5">
              Showing data for: <strong>{selectedProduct.name}</strong>
            </p>
            {selectedProduct.description && (
              <p className="text-xs text-blue-600 mt-0.5">{selectedProduct.description}</p>
            )}
          </div>
        </div>
        <button
          onClick={clearProductFilter}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-blue-200 text-blue-700 rounded-lg hover:bg-blue-50 transition-colors flex-shrink-0"
        >
          <X className="w-4 h-4" />
          <span className="hidden sm:inline">Clear Filter</span>
        </button>
      </div>
    </div>
  );
}