import React from "react";
import { Router } from "Router";
import { ThemeProvider } from "components/ThemeProvider/ThemeProvider";

export const App = (): React.JSX.Element => {
  const [hasMounted, setHasMounted] = React.useState(false);

  React.useEffect(() => {
    setHasMounted(true);
  }, []);

  return (
    <div id="app" style={hasMounted ? { opacity: 1 } : undefined}>
      <ThemeProvider>
        <Router />
      </ThemeProvider>
    </div>
  );
};
