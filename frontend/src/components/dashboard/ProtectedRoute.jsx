import { useAuth } from "@/context/AuthContext";
import React, { useEffect } from "react";
import { Navigate } from "react-router-dom";
import { toast } from "react-toastify";
import { canSee } from "@/lib/access";

// Toasts after render (a toast during render updates another component mid-render)
const RedirectWithNotice = ({ to, notice }) => {
  useEffect(() => {
    toast.warning(notice, { toastId: `redirect-${to}` });
  }, [to, notice]);
  return <Navigate to={to} replace />;
};

// `path` names the screen, so staff are let in when their permissions cover its module
const ProtectedRoute = ({ isAuthenticated, allowedRoles = [], path, allowPasswordChange = false, children }) => {
  const { user } = useAuth();

  // Not logged in
  if (!isAuthenticated || !user) {
    return <RedirectWithNotice to="/login" notice="Please login to access this page." />;
  }

  // Temporary password must be replaced before anything else
  if (user.mustChangePassword && !allowPasswordChange) {
    return <Navigate to="/change-password" replace />;
  }

  // Role check (only when allowedRoles is provided)
  if (allowedRoles.length > 0 && !canSee(user, allowedRoles, path)) {
    return <RedirectWithNotice to="/not-authorized" notice="You are not authorized to access this page." />;
  }

  // All good → render the protected component
  return children;
};

export default ProtectedRoute;
