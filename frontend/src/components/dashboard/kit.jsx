/**
 * The dashboard's shared look, matching the newer screens (Reports, Commissions, Wallets,
 * Stock requests…): white cards with a light border, a plain title row with an icon, gray text,
 * sky-blue accents. The older screens import their palette (`T`) and card (`Card3D`) from here
 * instead of each carrying its own copy, so every screen reads as one product.
 */

// A white card with a light border; clickable ones lift their shadow slightly on hover
// (data-surface: its background, border and shadow follow the card style chosen in Customize)
export const Card3D = ({ children, className = "", style = {}, onClick }) => (
  <div
    data-surface
    onClick={onClick}
    className={`relative rounded-xl border transition-shadow ${onClick ? "cursor-pointer hover:shadow-md" : ""} ${className}`}
    style={style}
  >
    {children}
  </div>
);

// The title row every screen starts with
export const PageHeader = ({ icon: Icon, title, description, actions, iconClassName = "text-sky-600" }) => (
  <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
    <div className="min-w-0">
      <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
        {Icon && <Icon className={`h-6 w-6 shrink-0 ${iconClassName}`} />}
        <span className="truncate">{title}</span>
      </h1>
      {description && <p className="text-sm text-gray-500 mt-1 max-w-2xl">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

// Page body wrapper: the same padding and spacing as the newer screens
export const Page = ({ children, className = "" }) => <div className={`p-4 sm:p-6 space-y-5 ${className}`}>{children}</div>;
