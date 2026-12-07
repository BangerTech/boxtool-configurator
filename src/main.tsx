import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { envOverrides, resolveConfig } from "./commerce/config";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App config={resolveConfig(envOverrides())} />
  </StrictMode>,
);
