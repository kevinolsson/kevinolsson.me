import React from "react";

/**
 * Follows the OS light/dark setting (read once at load) by toggling `.dark` on <html>.
 * The colors themselves live in index.css.
 */
export const ThemeProvider = ({
  children
}: {
  children: React.ReactNode;
}): React.JSX.Element => {
  React.useEffect(() => {
    const prefersDark = window.matchMedia(
      "(prefers-color-scheme: dark)"
    ).matches;
    document.documentElement.classList.toggle("dark", prefersDark);
  }, []);

  return <React.Fragment>{children}</React.Fragment>;
};
