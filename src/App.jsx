import { useEffect, useState } from "react";
import Home from "./pages/Home";
import Host from "./pages/Host";
import Play from "./pages/Play";
import Solo from "./pages/Solo";

const THEME_KEY = "party-game-hub-theme";

export default function App() {
  const [screen, setScreen] = useState("home"); // home | host | join | solo
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || "playful");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  if (screen === "host") {
    return <Host theme={theme} setTheme={setTheme} onExit={() => setScreen("home")} />;
  }
  if (screen === "join") {
    return <Play onExit={() => setScreen("home")} />;
  }
  if (screen === "solo") {
    return <Solo theme={theme} setTheme={setTheme} onExit={() => setScreen("home")} />;
  }
  return <Home onHost={() => setScreen("host")} onJoin={() => setScreen("join")} onSolo={() => setScreen("solo")} />;
}
