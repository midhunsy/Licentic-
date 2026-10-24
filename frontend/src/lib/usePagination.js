import { useState } from "react";

export function usePagination(data = [], initialItemsPerPage = 6) {
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPageState] = useState(initialItemsPerPage);

  const totalItems = data.length;
  
  // Calculate total pages based on current page size
  // Ensure at least 1 page even if there's no data
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));

  // Auto-adjust current page if it exceeds total pages
  // This prevents showing empty pages when filters reduce the data
  const safePage = Math.min(currentPage, totalPages);

  // Calculate slice indices using the safe page
  const indexOfLastItem = safePage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  
  // Get the actual data for the current page
  const currentItems = data.slice(indexOfFirstItem, indexOfLastItem);

  const resetPage = () => setCurrentPage(1);

  // Custom setter to update page size and reset to page 1 (standard UX)
  const setItemsPerPage = (newSize) => {
    setItemsPerPageState(newSize);
    setCurrentPage(1);
  };

  return {
    currentPage: safePage,
    setCurrentPage,
    itemsPerPage,
    setItemsPerPage,
    currentItems,
    totalPages,
    indexOfFirstItem,
    indexOfLastItem,
    totalItems,
    resetPage
  };
}