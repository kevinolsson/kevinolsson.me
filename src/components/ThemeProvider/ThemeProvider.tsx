import React from "react";

/**
 * Light or dark, applied as `.dark` on <html> (the colors themselves live in index.css).
 * It follows the OS setting until someone flips the toggle; their choice is remembered.
 */
type Theme = "light" | "dark";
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

  React.useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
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
