import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "App";
import * as serviceWorker from "serviceWorker";
import "index.css";

createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

serviceWorker.unregister();
