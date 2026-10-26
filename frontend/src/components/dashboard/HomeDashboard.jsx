import { useState } from "react";
import { Link } from "react-router-dom";
import { Palette } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import CustomerDashboard from "./CustomerDashboard";
import MyDashboard, { Greeting } from "@/pages/MyDashboard";
import CustomizePanel from "@/components/dashboard/home/CustomizePanel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePreferences } from "@/context/PreferencesContext";
import { SCREEN_MODULES, staffCan } from "@/lib/access";

const STAFF_SHORTCUTS = [
  ["/licenses", "Licenses"],
  ["/license-allocation", "Allocate licenses"],
  ["/pending-requests", "Pending requests"],
  ["/products", "Products"],
  ["/licenseType", "License types"],
  ["/partner-program", "Partner program"],
  ["/user-management", "User management"],
  ["/customer-support", "Customer support"],
  ["/organization", "Organization"],
  ["/activity", "Activity log"],
];

// Staff without the reports module land on shortcuts to what they can use
function StaffHome({ user }) {
  const shortcuts = STAFF_SHORTCUTS.filter(([path]) => staffCan(user, SCREEN_MODULES[path]));
  return (
    <div className="max-w-3xl space-y-4">
      <Greeting name={user.name} role="staff" insight="Here are the parts of the dashboard you can use." />
      <Card>
        <CardHeader>
          <CardTitle>Your sections</CardTitle>
          <CardDescription>Ask your organization owner if you need access to something else.</CardDescription>
        </CardHeader>
        <CardContent className="grid sm:grid-cols-2 gap-2">
          {shortcuts.map(([path, label]) => (
            <Link key={path} to={path} className="rounded-lg border px-4 py-3 text-sm font-medium hover:bg-gray-50">
              {label}
            </Link>
          ))}
          {!shortcuts.length && <p className="text-sm text-gray-500">No sections assigned yet.</p>}
        </CardContent>
      </Card>
    </div>
  );
}

function CustomerHome({ user }) {
  const { prefs } = usePreferences();
  const [customizing, setCustomizing] = useState(false);
  return (
    <div className="space-y-5">
      {prefs.showGreeting !== false && <Greeting name={user.name} role="customer" insight="Your licenses, renewals and invoices, all in one place." />}
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={() => setCustomizing(true)}><Palette /> Customize look</Button>
      </div>
      <CustomerDashboard />
      <CustomizePanel open={customizing} onClose={() => setCustomizing(false)} role="customer" />
    </div>
  );
}

// Everyone except customers and limited staff gets the customizable dashboard;
// the detailed analytics screens stay at /organizations, /analytics, /distributor-dashboard and /cp-dashboard
const HomeDashboard = () => {
  const { user } = useAuth();
  if (user.role === "customer") return <CustomerHome user={user} />;
  if (user.role === "staff" && !staffCan(user, "reports")) return <StaffHome user={user} />;
  return <MyDashboard />;
};

export default HomeDashboard;
