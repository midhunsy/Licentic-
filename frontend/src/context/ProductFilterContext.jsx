// context/ProductFilterContext.jsx
import React, { createContext, useContext, useState, useEffect } from 'react';

const ProductFilterContext = createContext();

export const useProductFilter = () => {
  const context = useContext(ProductFilterContext);
  if (!context) {
    throw new Error('useProductFilter must be used within ProductFilterProvider');
  }
  return context;
};

export const ProductFilterProvider = ({ children }) => {
  // Load from localStorage on mount
  const [selectedProduct, setSelectedProduct] = useState(() => {
    try {
      const stored = localStorage.getItem('lms_selected_product');
      return stored ? JSON.parse(stored) : null;
    } catch (error) {
      console.error('Error loading product filter from localStorage:', error);
      return null;
    }
  });

  // Save to localStorage whenever it changes
  useEffect(() => {
    try {
      if (selectedProduct) {
        localStorage.setItem('lms_selected_product', JSON.stringify(selectedProduct));
      } else {
        localStorage.removeItem('lms_selected_product');
      }
    } catch (error) {
      console.error('Error saving product filter to localStorage:', error);
    }
  }, [selectedProduct]);

  const selectProduct = (product) => {
    setSelectedProduct(product);
  };

  const clearProductFilter = () => {
    setSelectedProduct(null);
  };

  const value = {
    selectedProduct,
    selectProduct,
    clearProductFilter,
    isFiltered: !!selectedProduct,
  };

  return (
    <ProductFilterContext.Provider value={value}>
      {children}
    </ProductFilterContext.Provider>
  );
};