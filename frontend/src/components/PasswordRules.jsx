import { Check, X } from "lucide-react";
import { passwordRules } from "@/lib/passwordPolicy";

// Live checklist under a new-password field
export default function PasswordRules({ password, email, name }) {
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs mt-2" aria-live="polite">
      {passwordRules(password, { email, name }).map((r) => (
        <li key={r.label} className={`flex items-center gap-1.5 ${r.ok ? "text-emerald-700" : "text-gray-500"}`}>
          {r.ok ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5 text-gray-400" />}
          {r.label}
        </li>
      ))}
    </ul>
  );
}
