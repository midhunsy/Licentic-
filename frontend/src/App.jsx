import React, { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import { Loader2 } from "lucide-react";
import Register from "./pages/auth/Register";
import Login from "./pages/auth/Login";
import { useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/dashboard/ProtectedRoute";
import NotAuthorized from "./components/other/NotAuthorized";
import ErrorBoundary from "./components/other/ErrorBoundary";
import { ProductFilterProvider } from './context/ProductFilterContext';

// Screens load on demand, so the first page doesn't download the whole dashboard
const DashboardLayout = lazy(() => import("./pages/dashboard/layout/DashboardLayout"));
const HomeDashboard = lazy(() => import("./components/dashboard/HomeDashboard"));
const CreateLicensePage = lazy(() => import("./components/dashboard/CreateLicensePage"));
const HierarchyView = lazy(() => import("./components/dashboard/HierarchyView"));
const LicenseAllocation = lazy(() => import("./components/dashboard/LicenseAllocation"));
const SettingsPage = lazy(() => import("./components/dashboard/SettingsPage"));
const UsersPage = lazy(() => import("./components/dashboard/UsersPage"));
const LicensePage = lazy(() => import("./components/dashboard/LicensePage"));
const ProductPage = lazy(() => import("./components/dashboard/ProductsPage"));
const TransactionHistory = lazy(() => import("./components/dashboard/TransactionHistory"));
const LicenseTypePage = lazy(() => import("./components/dashboard/LicenseTypePage"));
const ChannelPartnerDashboard = lazy(() => import("./components/dashboard/CPDashboard"));
const DistributorDashboard = lazy(() => import("./components/dashboard/distributor/DistributorDashboard"));
const PartnerProgram = lazy(() => import("./components/dashboard/PartnerProgram"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const ChangePassword = lazy(() => import("./pages/ChangePassword"));
const PendingRequests = lazy(() => import("./components/dashboard/PendingRequests"));
const UserManagement = lazy(() => import("./components/dashboard/UserManagement"));
const SupportDeskPage = lazy(() => import("./pages/SupportDeskPage"));
const MySupportPage = lazy(() => import("./pages/MySupportPage"));
const PublicTicketPage = lazy(() => import("./pages/PublicTicketPage"));
const SecurityPage = lazy(() => import("./pages/SecurityPage"));
const ApiKeysPage = lazy(() => import("./pages/ApiKeysPage"));
const OrganizationSettings = lazy(() => import("./pages/OrganizationSettings"));
const ActivityLogPage = lazy(() => import("./pages/ActivityLogPage"));
const CommissionsPage = lazy(() => import("./pages/CommissionsPage"));
const MyEarningsPage = lazy(() => import("./pages/MyEarningsPage"));
const CheckoutPage = lazy(() => import("./pages/CheckoutPage"));
const AcceptInvitePage = lazy(() => import("./pages/AcceptInvitePage"));
const StockRequestsPage = lazy(() => import("./pages/StockRequestsPage"));
const FeedbackPage = lazy(() => import("./pages/FeedbackPage"));
const ReferralsPage = lazy(() => import("./pages/ReferralsPage"));
const ReferralRedirect = lazy(() => import("./pages/ReferralRedirect"));
const BulkImportPage = lazy(() => import("./pages/BulkImportPage"));
const WalletPage = lazy(() => import("./pages/WalletPage"));
const WalletsAdminPage = lazy(() => import("./pages/WalletsAdminPage"));
const StaffPage = lazy(() => import("./pages/StaffPage"));
const LicenseExplorer = lazy(() => import("./pages/LicenseExplorer"));
const ReportsPage = lazy(() => import("./pages/ReportsPage"));
const PartnersOverview = lazy(() => import("./pages/PartnersOverview"));
const DevelopersPage = lazy(() => import("./pages/DevelopersPage"));
const AdminConsole = lazy(() => import("./pages/AdminConsole"));
const CompanyOverview = lazy(() => import("./components/dashboard/company/CompanyOverview"));

const PageLoader = () => (
  <div className="flex items-center justify-center min-h-[40vh] text-gray-500">
    <Loader2 className="animate-spin h-6 w-6" />
  </div>
);

const App = () => {
  const { isAuthenticated, user } = useAuth();

  // Role-guarded screen inside the dashboard layout
  const guarded = (roles, element, path) => (
    <ProtectedRoute isAuthenticated={isAuthenticated} allowedRoles={roles} path={path}>
      {element}
    </ProtectedRoute>
  );

  const PARTNERS = ["company", "distributor", "channel_partner"];

  return (
    <ProductFilterProvider>
      <div>
        <ToastContainer
          position="top-right"
          autoClose={5000}
          hideProgressBar={false}
          newestOnTop={false}
          closeOnClick={false}
          rtl={false}
          pauseOnFocusLoss
          draggable
          pauseOnHover
          theme="dark"
        />

        <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/register" element={<Register />} />
            <Route path="/login" element={<Login />} />
            <Route path="/not-authorized" element={<NotAuthorized />} />
            {/* Hosted checkout: product websites link "Buy" here (public, no sign-in needed) */}
            <Route path="/buy/:licenseId" element={<CheckoutPage />} />
            <Route path="/support/t/:token" element={<PublicTicketPage />} />
            <Route path="/r/:code" element={<ReferralRedirect />} />
            {/* Invitation link: the person chooses their own password */}
            <Route path="/accept-invite/:token" element={<AcceptInvitePage />} />

            <Route path="/reset-password/:token" element={<ResetPassword />} />
            <Route
              path="/change-password"
              element={
                <ProtectedRoute isAuthenticated={isAuthenticated} allowPasswordChange>
                  <ChangePassword />
                </ProtectedRoute>
              }
            />

            <Route
              path="/"
              element={
                <ProtectedRoute isAuthenticated={isAuthenticated}>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<HomeDashboard />} />

              {/* Catalogue, pools and partner approvals belong to an organization, not the platform admin */}
              <Route path="products" element={guarded(["company"], <ProductPage />, "/products")} />
              <Route path="partner-program" element={guarded(["company", "distributor"], <PartnerProgram />, "/partner-program")} />
              <Route path="pending-requests" element={guarded(["company"], <PendingRequests />, "/pending-requests")} />
              <Route path="stock-requests" element={guarded(PARTNERS, <StockRequestsPage />, "/stock-requests")} />
              <Route path="customer-support" element={guarded(["company"], <SupportDeskPage />, "/customer-support")} />
              <Route path="support" element={guarded(["customer"], <MySupportPage />, "/support")} />
              <Route path="feedback" element={guarded(["company"], <FeedbackPage />, "/feedback")} />
              <Route path="referrals" element={guarded(["company", "distributor", "channel_partner"], <ReferralsPage />, "/referrals")} />
              <Route path="bulk-import" element={guarded(PARTNERS, <BulkImportPage />, "/bulk-import")} />
              <Route path="licenseType" element={guarded(["company"], <LicenseTypePage />, "/licenseType")} />
              <Route path="create-license" element={guarded(["company"], <CreateLicensePage />, "/create-license")} />
              <Route path="hierarchy-view" element={guarded(PARTNERS, <HierarchyView user={user} />, "/hierarchy-view")} />
              <Route path="transactions" element={guarded(PARTNERS, <TransactionHistory />, "/transactions")} />
              <Route path="distributor-dashboard" element={guarded(["distributor"], <DistributorDashboard />, "/distributor-dashboard")} />
              <Route path="cp-dashboard" element={guarded(["channel_partner"], <ChannelPartnerDashboard />, "/cp-dashboard")} />
              <Route path="license-allocation" element={guarded(PARTNERS, <LicenseAllocation />, "/license-allocation")} />
              <Route path="licenses" element={guarded([...PARTNERS, "admin"], <LicensePage />, "/licenses")} />
              <Route path="settings" element={guarded(["company", "admin"], <SettingsPage />, "/settings")} />
              <Route path="users" element={<UsersPage />} />
              <Route path="user-management" element={guarded(["company"], <UserManagement />, "/user-management")} />

              {/* Phase 2 screens */}
              <Route path="security" element={<SecurityPage />} />
              <Route path="api-keys" element={guarded(["company"], <ApiKeysPage />, "/api-keys")} />
              <Route path="organization" element={guarded(["company"], <OrganizationSettings />, "/organization")} />
              <Route path="staff" element={guarded(["company"], <StaffPage />, "/staff")} />

              {/* Phase 4: enterprise screens */}
              <Route path="license-explorer" element={guarded(["admin", ...PARTNERS], <LicenseExplorer />, "/license-explorer")} />
              <Route path="reports" element={guarded(["admin", "company"], <ReportsPage />, "/reports")} />
              <Route path="partners-overview" element={guarded(["admin", "company"], <PartnersOverview />, "/partners-overview")} />
              <Route path="developers" element={guarded(["company"], <DevelopersPage />, "/developers")} />
              {/* Phase 5: detailed analytics (the home page is the customizable dashboard) */}
              <Route path="organizations" element={guarded(["admin"], <AdminConsole />, "/organizations")} />
              <Route path="analytics" element={guarded(["company"], <CompanyOverview />, "/analytics")} />
              {/* Every role has an activity log; the API scopes it (staff need the Settings section) */}
              <Route path="activity" element={guarded(["admin", "company", "distributor", "channel_partner", "customer"], <ActivityLogPage />, "/activity")} />
              <Route path="audit-log" element={<Navigate to="/activity" replace />} />
              {/* Partner commissions: organizations manage rates and payouts, partners see their earnings */}
              <Route path="commissions" element={guarded(["admin", "company"], <CommissionsPage />, "/commissions")} />
              <Route path="my-earnings" element={guarded(["distributor", "channel_partner"], <MyEarningsPage />, "/my-earnings")} />
              {/* Prepaid credit: partners use their wallet, organizations set terms and oversee */}
              <Route path="wallet" element={guarded(["distributor", "channel_partner"], <WalletPage />, "/wallet")} />
              <Route path="wallets" element={guarded(["admin", "company"], <WalletsAdminPage />, "/wallets")} />
            </Route>

            {/* Unknown or old links go to the home page (or the login page when signed out) */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </div>
    </ProductFilterProvider>
  );
};

export default App;
