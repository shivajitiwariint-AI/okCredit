"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";

const PwaCtx = createContext(null);
export function usePwa() { return useContext(PwaCtx); }

const DISMISS_KEY = "dk_install_dismissed_at";
const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;

function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.navigator.standalone === true
  );
}

export function PwaProvider({ children }) {
  const [deferred, setDeferred] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState(null);
  const [online, setOnline] = useState(true);
  const acceptedUpdate = useRef(false);

  useEffect(() => {
    setStandalone(isStandalone());
    setOnline(navigator.onLine);

    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    let bannerTimer;
    const onBIP = (e) => {
      e.preventDefault();
      setDeferred(e);
      // show banner after meaningful interaction, unless dismissed recently or standalone
      const dismissed = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (!isStandalone() && Date.now() - dismissed > SEVEN_DAYS) {
        // delay slightly
        clearTimeout(bannerTimer);
        bannerTimer = setTimeout(() => setBannerVisible(true), 4000);
      }
    };
    window.addEventListener("beforeinstallprompt", onBIP);

    const onInstalled = () => {
      clearTimeout(bannerTimer);
      setInstalled(true);
      setDeferred(null);
      setBannerVisible(false);
    };
    window.addEventListener("appinstalled", onInstalled);

    // Service worker registration (production only)
    let cleanupSw = () => {};
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      const sw = navigator.serviceWorker;
      let swRegistration = null;
      let updateCheckTimer = null;
      let hadController = Boolean(sw.controller);

      const checkForUpdate = () => {
        swRegistration?.update().catch(() => {});
      };

      const onControllerChange = () => {
        if (!hadController) {
          // First install: clients.claim() gives us a controller, no reload needed.
          hadController = true;
          return;
        }
        if (acceptedUpdate.current) {
          window.location.reload();
          return;
        }
        // A newer version activated in the background. Prompt for a refresh so
        // the open tab/PWA loads the new HTML and hashed assets.
        setWaitingWorker(null);
        setUpdateAvailable(true);
      };
      sw.addEventListener("controllerchange", onControllerChange);

      sw.register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then((reg) => {
          swRegistration = reg;
          if (reg.waiting) {
            setWaitingWorker(reg.waiting);
            setUpdateAvailable(true);
          }
          reg.addEventListener("updatefound", () => {
            const nw = reg.installing;
            if (!nw) return;
            nw.addEventListener("statechange", () => {
              if (nw.state === "installed" && sw.controller) {
                setWaitingWorker(reg.waiting || nw);
                setUpdateAvailable(true);
              }
            });
          });
          checkForUpdate();
        })
        .catch(() => {});

      const onVisibility = () => {
        if (document.visibilityState === "visible") checkForUpdate();
      };
      const onOnlineUpdate = () => checkForUpdate();
      document.addEventListener("visibilitychange", onVisibility);
      window.addEventListener("online", onOnlineUpdate);
      updateCheckTimer = setInterval(checkForUpdate, 15 * 60 * 1000);

      cleanupSw = () => {
        sw.removeEventListener("controllerchange", onControllerChange);
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("online", onOnlineUpdate);
        clearInterval(updateCheckTimer);
      };
    }

    return () => {
      clearTimeout(bannerTimer);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBIP);
      window.removeEventListener("appinstalled", onInstalled);
      cleanupSw();
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferred) return { outcome: "unavailable" };
    deferred.prompt();
    const choice = await deferred.userChoice;
    setDeferred(null);
    if (choice.outcome === "dismissed") {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
      setBannerVisible(false);
    }
    return choice;
  }, [deferred]);

  const dismissBanner = useCallback(() => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setBannerVisible(false);
  }, []);

  const closeBanner = useCallback(() => setBannerVisible(false), []);

  const updateNow = useCallback(() => {
    acceptedUpdate.current = true;
    if (waitingWorker && waitingWorker.state === "installed") {
      waitingWorker.postMessage("SKIP_WAITING");
      // controllerchange reloads immediately; this is the fallback.
      setTimeout(() => window.location.reload(), 1500);
      return;
    }
    // The new worker is already active; a reload fetches fresh HTML/assets.
    window.location.reload();
  }, [waitingWorker]);

  const updateLater = useCallback(() => setUpdateAvailable(false), []);

  const value = {
    deferred,
    installed,
    standalone,
    bannerVisible,
    updateAvailable,
    online,
    promptInstall,
    dismissBanner,
    closeBanner,
    updateNow,
    updateLater,
  };

  return (
    <PwaCtx.Provider value={value}>
      {children}
      {bannerVisible && deferred && !standalone && <InstallBanner />}
      {updateAvailable && <UpdateNotice />}
      {!online && <OfflineIndicator />}
    </PwaCtx.Provider>
  );
}

function InstallBanner() {
  const { promptInstall, dismissBanner, closeBanner } = usePwa();
  return (
    <div
      className="dk-banner"
      role="region"
      aria-label="Install Digital Khata"
      style={{
        position: "fixed",
        left: 16,
        right: 16,
        bottom: 16,
        zIndex: 50,
        maxWidth: 420,
        margin: "0 auto",
        background: "linear-gradient(115deg,#494cea,#7533dd)",
        color: "#fff",
        borderRadius: 16,
        padding: "16px 18px",
        boxShadow: "0 12px 32px rgba(15,23,42,.25)",
        animation: "dk-slide-up .3s ease",
      }}
    >
      <style>{`@keyframes dk-slide-up{from{transform:translateY(120%);opacity:0}to{transform:translateY(0);opacity:1}}@media(prefers-reduced-motion:reduce){.dk-banner{animation:none}}`}</style>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <div style={{ width: 44, height: 44, borderRadius: 12, background: "rgba(255,255,255,.18)", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 18, flex: "none" }}>DK</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 16, letterSpacing: -0.3 }}>Install Digital Khata</div>
          <div style={{ fontSize: 13, opacity: 0.9, marginTop: 2 }}>Access your ledger directly from your home screen.</div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14, justifyContent: "flex-end" }}>
        <button onClick={closeBanner} style={{ background: "rgba(255,255,255,.15)", color: "#fff", border: 0, borderRadius: 8, padding: "8px 12px", fontWeight: 600, cursor: "pointer" }}>Close</button>
        <button onClick={dismissBanner} style={{ background: "rgba(255,255,255,.15)", color: "#fff", border: 0, borderRadius: 8, padding: "8px 12px", fontWeight: 600, cursor: "pointer" }}>Maybe Later</button>
        <button onClick={promptInstall} style={{ background: "#fff", color: "#494cea", border: 0, borderRadius: 8, padding: "8px 14px", fontWeight: 700, cursor: "pointer" }}>Install Now</button>
      </div>
    </div>
  );
}

function UpdateNotice() {
  const { updateNow, updateLater } = usePwa();
  return (
    <div
      role="status"
      style={{
        position: "fixed",
        top: 16,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 60,
        background: "#fff",
        color: "#181e39",
        borderRadius: 12,
        padding: "12px 16px",
        boxShadow: "0 12px 32px rgba(15,23,42,.18)",
        display: "flex",
        gap: 12,
        alignItems: "center",
        maxWidth: "90vw",
      }}
    >
      <span style={{ fontSize: 14 }}>A new version of Digital Khata is available.</span>
      <button onClick={updateNow} style={{ background: "#5743DF", color: "#fff", border: 0, borderRadius: 8, padding: "6px 12px", fontWeight: 600, cursor: "pointer" }}>Update Now</button>
      <button onClick={updateLater} style={{ background: "none", border: 0, color: "#64748b", fontWeight: 600, cursor: "pointer" }}>Later</button>
    </div>
  );
}

function OfflineIndicator() {
  return (
    <div
      role="status"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 70,
        background: "#dc2626",
        color: "#fff",
        textAlign: "center",
        padding: "6px 12px",
        fontSize: 13,
        fontWeight: 600,
      }}
    >
      You are offline — changes will not be saved.
    </div>
  );
}

export default PwaProvider;
