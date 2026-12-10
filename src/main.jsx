import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./lib/auth/AuthProvider";
import { LearnModeProvider } from "./lib/LearnModeProvider";
import "./index.css"; // ton CSS existant

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <LearnModeProvider>
          <App />
        </LearnModeProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
