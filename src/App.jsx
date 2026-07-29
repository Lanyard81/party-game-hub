import { useEffect, useMemo, useState } from "react";
import Home from "./pages/Home";
import Host from "./pages/Host";
import Play from "./pages/Play";
import Solo from "./pages/Solo";

const THEME_KEY = "party-game-hub-theme";

export default function App() {
  const initialCodeFromUrl = useMemo(() => new URLSearchParams(window.location.search).get("code") || "", []);
  const [screen, setScreen] = useState(initialCodeFromUrl ? "join" : "home"); // home | host | join | solo
  const [resumeHostCode, setResumeHostCode] = useState(null);
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || "playful");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const goHome = () => {
    setResumeHostCode(null);
    setScreen("home");
  };

  if (screen === "host") {
    return <Host theme={theme} setTheme={setTheme} onExit={goHome} resumeCode={resumeHostCode} />;
  }
  if (screen === "join") {
    return <Play onExit={goHome} initialCode={initialCodeFromUrl} />;
  }
  if (screen === "solo") {
    return <Solo theme={theme} setTheme={setTheme} onExit={goHome} />;
  }
  return (
    <Home
      onHost={() => setScreen("host")}
      onJoin={() => setScreen("join")}
      onSolo={() => setScreen("solo")}
      onResumeHost={(code) => {
        setResumeHostCode(code);
        setScreen("host");
      }}
    />
  );
}
