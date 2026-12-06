import React from "react";

/**
 * Light or dark, applied as `.dark` on <html> (the colors themselves live in index.css).
 * It follows the OS setting until someone flips the toggle; their choice is remembered.
 */
type Theme = "light" | "dark";

// how long every color takes to ease between light and dark (matches index.css)
const THEME_FADE_MS = 350;
const KEY = "theme";

const ThemeContext = React.createContext<{
  theme: Theme;
  toggle: () => void;
}>({ theme: "light", toggle: () => {} });

const initialTheme = (): Theme => {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // storage blocked: fall back to the OS setting
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
};

export const ThemeProvider = ({
  children
}: {
  children: React.ReactNode;
}): React.JSX.Element => {
  const [theme, setTheme] = React.useState<Theme>(initialTheme);

  // On a switch (not the first paint), every color on the page eases over together for a moment
  // (`.theme-switching` in index.css), so nothing flips instantly while the rest fades.
  const first = React.useRef(true);
  React.useEffect(() => {
    const root = document.documentElement;
    const animate =
      !first.current &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    first.current = false;
    if (animate) root.classList.add("theme-switching");
    root.classList.toggle("dark", theme === "dark");
    if (!animate) return;
    const t = window.setTimeout(
      () => root.classList.remove("theme-switching"),
      THEME_FADE_MS + 50
    );
    return () => {
      window.clearTimeout(t);
      root.classList.remove("theme-switching");
    };
  }, [theme]);

  const value = React.useMemo(
    () => ({
      theme,
      toggle: () =>
        setTheme(t => {
          const next = t === "dark" ? "light" : "dark";
          try {
            window.localStorage.setItem(KEY, next);
          } catch {
            // not remembered, still applied
          }
          return next;
        })
    }),
    [theme]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
};

export const useTheme = (): { theme: Theme; toggle: () => void } =>
  React.useContext(ThemeContext);
