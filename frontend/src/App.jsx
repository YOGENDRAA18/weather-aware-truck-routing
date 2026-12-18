import { useEffect, useState } from "react";
import Dashboard from "./Dashboard.jsx";
import Landing from "./LandingPage.jsx";

const isApp = () => window.location.hash.startsWith("#/app");

export default function App() {
  const [showApp, setShowApp] = useState(isApp);

  useEffect(() => {
    const onHash = () => {
      const next = isApp();
      setShowApp((prev) => {
        if (prev !== next) window.scrollTo(0, 0);
        return next;
      });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return showApp ? (
    <Dashboard />
  ) : (
    <Landing onLaunch={() => { window.location.hash = "#/app"; }} />
  );
}