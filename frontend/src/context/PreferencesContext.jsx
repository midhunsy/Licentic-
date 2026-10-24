import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import API from "@/api/axiosInstance";
import { useAuth } from "./AuthContext";
import { DEFAULT_PREFS, FONT_SIZES, resizeImage } from "@/lib/theme";

const PreferencesContext = createContext({ prefs: DEFAULT_PREFS, update: () => {}, reset: () => {}, loaded: false });

// Stored values merged over the defaults, nested settings included (older saves lack newer keys)
const withDefaults = (p = {}) => ({
  ...DEFAULT_PREFS,
  ...p,
  background: { ...DEFAULT_PREFS.background, ...(p.background || {}) },
  chartOptions: { ...DEFAULT_PREFS.chartOptions, ...(p.chartOptions || {}) },
  greeting: { ...DEFAULT_PREFS.greeting, ...(p.greeting || {}) },
  charts: { ...(p.charts || {}) },
});

// Loads the signed-in user's dashboard preferences and saves changes (debounced) to the server
export const PreferencesProvider = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [location, setLocation] = useState(null);
  const [uploadedBackground, setUploadedBackground] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const pending = useRef({});
  const timer = useRef(null);

  useEffect(() => {
    if (!isAuthenticated || !user) return;
    let cancelled = false;
    API.get("/api/user/me/preferences")
      .then(({ data }) => {
        if (cancelled) return;
        setPrefs(withDefaults(data.preferences));
        setLocation(data.location || null);
      })
      .catch(() => {})
      .finally(() => !cancelled && setLoaded(true));
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  // The uploaded photo is fetched only when it is in use
  const usesUpload = prefs.background?.type === "upload";
  useEffect(() => {
    if (!usesUpload || uploadedBackground) return;
    API.get("/api/user/me/background").then(({ data }) => setUploadedBackground(data.dataUrl || null)).catch(() => {});
  }, [usesUpload, uploadedBackground]);

  // Text size applies to the whole app while the dashboard is open
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.fontSize;
    root.style.fontSize = FONT_SIZES[prefs.fontScale] || "";
    return () => {
      root.style.fontSize = before;
    };
  }, [prefs.fontScale]);

  const flush = useCallback(async () => {
    const body = pending.current;
    pending.current = {};
    if (!Object.keys(body).length) return;
    try {
      const { data } = await API.put("/api/user/me/preferences", body);
      // A newer change made while this one was saving wins; it is saved next
      if (!Object.keys(pending.current).length) setPrefs(withDefaults(data.preferences));
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not save your dashboard settings");
    }
  }, []);

  // Apply immediately, save half a second after the last change
  const update = useCallback(
    (partial) => {
      setPrefs((p) => withDefaults({ ...p, ...partial }));
      pending.current = { ...pending.current, ...partial };
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, 500);
    },
    [flush]
  );

  const uploadBackground = useCallback(async (file) => {
    const dataUrl = await resizeImage(file);
    const { data } = await API.put("/api/user/me/background", { dataUrl });
    setUploadedBackground(dataUrl);
    setPrefs((p) => withDefaults({ ...p, background: data.preferences.background }));
  }, []);

  const reset = useCallback(async () => {
    clearTimeout(timer.current);
    pending.current = {};
    try {
      const { data } = await API.put("/api/user/me/preferences", { reset: true });
      setPrefs(withDefaults(data.preferences));
      setUploadedBackground(null);
      toast.success("Dashboard reset to the default look");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not reset");
    }
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <PreferencesContext.Provider value={{ prefs, update, reset, loaded, location, setLocation, uploadedBackground, uploadBackground }}>
      {children}
    </PreferencesContext.Provider>
  );
};

export const usePreferences = () => useContext(PreferencesContext);
