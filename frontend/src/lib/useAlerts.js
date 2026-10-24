import { useState, useEffect, useCallback, useRef } from "react";
import API from "@/api/axiosInstance";

// ============================================================
// useAlerts — manages alert state, polling, mark read
// ============================================================
export const useAlerts = (userRole = "company") => {
  const isDistributor = userRole === "distributor";

  const EP = isDistributor
    ? {
        unread:  "/api/alerts/distributor-unread-count",
        list:    "/api/alerts/distributor-allocations",
        readOne: (id) => `/api/alerts/distributor/${id}/read`,
        readAll: "/api/alerts/distributor-mark-all-read",
      }
    : {
        unread:  "/api/alerts/unread-count",
        list:    "/api/alerts/partner-allocations",
        readOne: (id) => `/api/alerts/${id}/read`,
        readAll: "/api/alerts/mark-all-read",
      };

  const [alerts, setAlerts]           = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading]         = useState(false);
  const [open, setOpen]               = useState(false);
  const pollRef                       = useRef(null);

  // ── Lightweight poll: only fetches the count (for badge) ──
  const fetchUnreadCount = useCallback(async () => {
    try {
      const res = await API.get(`${EP.unread}?t=${Date.now()}`);
      if (res.data.success) setUnreadCount(res.data.unreadCount);
    } catch {
      // polling: a failed refresh just keeps the last value
    }
  }, [EP.unread]);

  // ── Full fetch: called when dropdown opens ──
  const fetchAlerts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get(`${EP.list}?limit=50&t=${Date.now()}`);
      console.log("🔔 alerts response:", res.data);
      if (res.data.success) {
        setAlerts(res.data.data);
        setUnreadCount(res.data.unreadCount);
      }
    } catch {
      // polling: a failed refresh just keeps the last value
    }
    finally { setLoading(false); }
  }, [EP.list]);

  // ── Mark single alert read (optimistic) ──
  const markRead = useCallback(async (licenseId) => {
    // optimistic update
    setAlerts(prev =>
      prev.map(a => String(a.licenseId) === String(licenseId) ? { ...a, isRead: true } : a)
    );
    setUnreadCount(prev => Math.max(0, prev - 1));
    try {
      await API.patch(EP.readOne(licenseId));
    } catch (_) {
      // revert on failure
      setAlerts(prev =>
        prev.map(a => String(a.licenseId) === String(licenseId) ? { ...a, isRead: false } : a)
      );
      setUnreadCount(prev => prev + 1);
    }
  }, [EP.readOne]);

  // ── Mark all read (optimistic) ──
  const markAllRead = useCallback(async () => {
    setAlerts(prev => prev.map(a => ({ ...a, isRead: true })));
    setUnreadCount(0);
    try {
      await API.patch(EP.readAll);
    } catch (_) {
      fetchAlerts(); // revert by refetching
    }
  }, [EP.readAll, fetchAlerts]);

  // ── Open/close dropdown ──
  const toggleOpen = useCallback(() => {
    setOpen(prev => {
      if (!prev) fetchAlerts(); // fetch full list on open
      return !prev;
    });
  }, [fetchAlerts]);

  const closeDropdown = useCallback(() => setOpen(false), []);

  // ── Start polling every 60s ──
  useEffect(() => {
    fetchUnreadCount(); // immediate on mount
    pollRef.current = setInterval(fetchUnreadCount, 60000);
    return () => clearInterval(pollRef.current);
  }, [fetchUnreadCount]);

  return {
    alerts,
    unreadCount,
    loading,
    open,
    toggleOpen,
    closeDropdown,
    markRead,
    markAllRead,
    refresh: fetchAlerts,
  };
};