import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export default function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  startIndex,
  endIndex,
  totalItems,
  itemsPerPage,
  onItemsPerPageChange,
  pageSizeOptions = [6, 10, 20, 50, 100],
}) {
  if (totalItems === 0) return null;

  // Ensure we don't navigate beyond valid pages
  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      onPageChange(newPage);
    }
  };

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between border-t border-gray-200 pt-4 mt-6 gap-4">
      
      {/* Left Side: Stats and Page Size Selector */}
      <div className="flex items-center gap-4 text-sm text-gray-500">
        
        {/* Page Size Selector */}
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline">Rows per page:</span>
          <select
            value={itemsPerPage}
            onChange={(e) => onItemsPerPageChange(Number(e.target.value))}
            className="h-8 w-16 rounded-lg border border-gray-300 bg-white px-2 text-sm text-gray-700 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>

        <div className="h-4 w-px bg-gray-300 hidden sm:block"></div>

        {/* Results Text */}
        <div>
          Showing <span className="font-medium">{startIndex + 1}</span> -{" "}
          <span className="font-medium">{Math.min(endIndex, totalItems)}</span> of{" "}
          <span className="font-medium">{totalItems}</span>
        </div>
      </div>

      {/* Right Side: Navigation Buttons */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => handlePageChange(currentPage - 1)}
          disabled={currentPage === 1}
          className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="w-4 h-4 text-gray-600" />
        </button>

        {/* Page Numbers */}
        <div className="flex gap-1">
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((number) => (
            (number === 1 || number === totalPages || (number >= currentPage - 1 && number <= currentPage + 1)) ? (
              <button
                key={number}
                onClick={() => handlePageChange(number)}
                className={`w-8 h-8 flex items-center justify-center rounded-lg text-sm font-medium transition-colors ${
                  currentPage === number
                    ? "bg-blue-600 text-white"
                    : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {number}
              </button>
            ) : (number === currentPage - 2 || number === currentPage + 2) ? (
              <span key={number} className="w-8 h-8 flex items-center justify-center text-gray-400">...</span>
            ) : null
          ))}
        </div>

        <button
          onClick={() => handlePageChange(currentPage + 1)}
          disabled={currentPage === totalPages}
          className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronRight className="w-4 h-4 text-gray-600" />
        </button>
      </div>
    </div>
  );
}