import { Outlet } from "react-router-dom";
import DashboardSidebar, { MobileHeader } from "../../../components/dashboard/Sidebar";
import { useState } from "react";
import { PreferencesProvider, usePreferences } from "@/context/PreferencesContext";
import { backgroundStyle, RADIUS_VALUES } from "@/lib/theme";

const PADDING = { compact: "p-3 lg:p-4", comfortable: "p-4 lg:p-6", spacious: "p-5 lg:p-8" };

function Shell() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const { prefs, uploadedBackground } = usePreferences();
  const blur = prefs.background?.type !== "preset" ? prefs.background?.blur || 0 : 0;

  return (
    <div
      className="flex min-h-screen relative isolate"
      style={{ "--accent": prefs.accent, "--radius": RADIUS_VALUES[prefs.radius] || RADIUS_VALUES.rounded }}
      data-density={prefs.density}
      data-card-style={prefs.cardStyle}
    >
      {/* Page background on its own layer, so a photo can be blurred without blurring the content */}
      <div aria-hidden className="fixed inset-0 -z-10" style={{ ...backgroundStyle(prefs.background, uploadedBackground), filter: blur ? `blur(${blur}px)` : undefined, transform: blur ? "scale(1.05)" : undefined }} />

      {/* Sidebar */}
      <DashboardSidebar
        isMobileOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-h-screen lg:ml-64 lg:h-screen min-w-0">
        {/* Mobile Header */}
        <MobileHeader onMenuClick={() => setIsSidebarOpen(true)} />

        {/* Page Content */}
        <main className={`flex-1 overflow-auto ${PADDING[prefs.density] || PADDING.comfortable}`}>
          <div className="max-w-[1400px] mx-auto w-full">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

const DashboardLayout = () => (
  <PreferencesProvider>
    <Shell />
  </PreferencesProvider>
);

export default DashboardLayout;
