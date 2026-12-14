import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./lib/auth/AuthProvider";
import { LearnModeProvider } from "./lib/LearnModeProvider";
import "./index.css"; // ton CSS existant

// Data router (et non <BrowserRouter>) : nécessaire pour `useBlocker`, qui
// demande confirmation avant de quitter une session d'exercices en cours.
// Une seule route attrape-tout : le routage réel reste dans <App />.
const router = createBrowserRouter([
  {
    path: "*",
    element: (
      <AuthProvider>
        <LearnModeProvider>
          <App />
        </LearnModeProvider>
      </AuthProvider>
    ),
  },
]);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
);
