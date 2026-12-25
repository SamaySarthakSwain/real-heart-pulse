import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

type Theme = "dark" | "light";

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  toggleTheme: () => {},
});

function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  const stored = localStorage.getItem("hp-theme") as Theme | null;
  if (stored === "dark" || stored === "light") return stored;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Always start "dark" for SSR + initial client render to guarantee zero hydration mismatch;
  // themeInitScript already applied the saved class to <html> before paint.
  const [theme, setTheme] = useState<Theme>("dark");
  const initializedRef = useRef(false);

  useEffect(() => {
    const root = document.documentElement;
    if (!initializedRef.current) {
      initializedRef.current = true;
      const resolved = getInitialTheme();
      root.classList.toggle("dark", resolved === "dark");
      setTheme(resolved);
      return;
    }
    root.classList.toggle("dark", theme === "dark");
    localStorage.setItem("hp-theme", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      if (typeof document !== "undefined") {
        document.documentElement.classList.toggle("dark", next === "dark");
        try {
          localStorage.setItem("hp-theme", next);
        } catch {
          /* ignore storage quota/privacy mode */
        }
      }
      return next;
    });
  };

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}

/**
 * Inline script string to inject into <head> to prevent FOUC.
 * Reads localStorage before React hydrates and applies the class immediately.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem('hp-theme');if(t==='dark'||t==='light'){if(t==='dark')document.documentElement.classList.add('dark');return;}if(window.matchMedia('(prefers-color-scheme: dark)').matches){document.documentElement.classList.add('dark');}}catch(e){}})();`;
