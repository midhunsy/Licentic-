import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A dropdown with a search box. It always opens BELOW its field (shrinking to the room there
 * instead of flipping to the other side, which made choices jump away from the pointer), and it
 * lives in a portal so a scrolling sidebar or card never clips it.
 *
 * Inside a dialog the portal is the dialog itself: a modal dialog ignores clicks and keeps focus
 * away from anything outside it, so a list drawn on the page body couldn't be used there.
 *
 * options: [{ value, label, description?, badge?, disabled? }]
 */
export default function SearchSelect({
  value,
  onChange,
  options = [],
  placeholder = "Choose…",
  searchPlaceholder = "Search…",
  emptyText = "Nothing matches",
  icon: Icon,
  clearable = false,
  disabled = false,
  className = "",
  triggerClassName = "",
  panelMinWidth = 240,
  "aria-label": ariaLabel,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState(null);
  const [host, setHost] = useState(null); // where the list is drawn: the enclosing dialog, or the page
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const listId = useId();

  const selected = options.find((o) => String(o.value) === String(value));
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => `${o.label} ${o.description || ""} ${o.badge || ""}`.toLowerCase().includes(q));
  }, [options, query]);

  // Place the panel under the field, as tall as the room below allows. Inside a dialog (which is
  // moved with a CSS transform) "fixed" is measured from the dialog's corner, not the window's.
  const place = () => {
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    const dialog = triggerRef.current.closest('[role="dialog"], [role="alertdialog"]');
    const origin = dialog ? dialog.getBoundingClientRect() : { top: 0, left: 0 };
    const bottom = dialog ? Math.min(window.innerHeight, dialog.getBoundingClientRect().bottom) : window.innerHeight;
    const room = bottom - r.bottom - 12;
    const width = Math.min(Math.max(r.width, panelMinWidth), window.innerWidth - 16);
    const left = Math.min(r.left, window.innerWidth - width - 8);
    setHost(dialog || document.body);
    // A scrolling dialog carries the list with its content: count its scroll position in
    const scrollTop = dialog ? dialog.scrollTop : 0;
    const scrollLeft = dialog ? dialog.scrollLeft : 0;
    setPos({ top: r.bottom + 4 - origin.top + scrollTop, left: left - origin.left + scrollLeft, width, maxHeight: Math.max(160, Math.min(360, room)) });
  };

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return undefined;
    }
    place();
    const onMove = () => place();
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // The panel mounts once it has a position: focus its search box then
  const shownPanel = open && !!pos;
  useEffect(() => {
    if (!shownPanel) return undefined;
    inputRef.current?.focus();
    const onDown = (e) => {
      if (triggerRef.current?.contains(e.target) || panelRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [shownPanel]);

  const openPanel = () => {
    if (disabled) return;
    // Too little room under the field: bring it up the screen rather than open the list upward
    const r = triggerRef.current?.getBoundingClientRect();
    if (r && window.innerHeight - r.bottom < 240) triggerRef.current.scrollIntoView({ block: "center" });
    setQuery("");
    setActive(Math.max(0, options.findIndex((o) => String(o.value) === String(value))));
    setOpen(true);
  };
  const choose = (o) => {
    if (!o || o.disabled) return;
    onChange?.(o.value, o);
    setOpen(false);
    triggerRef.current?.focus();
  };
  const onKey = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(shown.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(shown[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
  };

  useEffect(() => {
    panelRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  return (
    <div className={cn("relative", className)}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openPanel())}
        onKeyDown={(e) => {
          if (!open && ["ArrowDown", "Enter", " "].includes(e.key)) {
            e.preventDefault();
            openPanel();
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        className={cn(
          "flex w-full items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 h-10 text-left text-sm text-gray-900 shadow-xs transition hover:border-gray-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 disabled:cursor-not-allowed disabled:opacity-50",
          triggerClassName
        )}
      >
        {Icon && <Icon className="h-4 w-4 shrink-0 text-gray-400" />}
        <span className={cn("min-w-0 flex-1 truncate", !selected && "text-gray-400")}>{selected ? selected.label : placeholder}</span>
        {selected?.badge && <span className="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-700">{selected.badge}</span>}
        {clearable && selected ? (
          <span
            role="button"
            tabIndex={-1}
            aria-label="Clear"
            onClick={(e) => {
              e.stopPropagation();
              onChange?.("", null);
            }}
            className="shrink-0 rounded p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X className="h-3.5 w-3.5" />
          </span>
        ) : (
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-gray-400 transition-transform", open && "rotate-180")} />
        )}
      </button>

      {open && pos && host &&
        createPortal(
          <div
            ref={panelRef}
            className="fixed z-[1000] flex flex-col overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg"
            style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight }}
          >
            <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2">
              <Search className="h-4 w-4 shrink-0 text-gray-400" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onKey}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
                aria-label={searchPlaceholder}
                aria-controls={listId}
              />
            </div>
            <ul id={listId} role="listbox" className="flex-1 overflow-y-auto p-1">
              {shown.length === 0 ? (
                <li className="px-3 py-6 text-center text-sm text-gray-500">{emptyText}</li>
              ) : (
                shown.map((o, i) => {
                  const isSel = String(o.value) === String(value);
                  return (
                    <li
                      key={o.value}
                      data-index={i}
                      role="option"
                      aria-selected={isSel}
                      aria-disabled={o.disabled || undefined}
                      onMouseEnter={() => setActive(i)}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => choose(o)}
                      className={cn(
                        "flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm",
                        i === active && !o.disabled && "bg-sky-50",
                        o.disabled && "cursor-not-allowed opacity-50"
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className={cn("truncate text-gray-900", isSel && "font-semibold")}>{o.label}</div>
                        {o.description && <div className="truncate text-xs text-gray-500">{o.description}</div>}
                      </div>
                      {o.badge && <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{o.badge}</span>}
                      {isSel && <Check className="h-4 w-4 shrink-0 text-sky-600" />}
                    </li>
                  );
                })
              )}
            </ul>
          </div>,
          host
        )}
    </div>
  );
}
