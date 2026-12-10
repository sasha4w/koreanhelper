import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { normalizeMode } from "./learnMode";

/** Langue apprise, mémorisée par appareil. */
const STORAGE_KEY = "kh:learn";

const LearnModeContext = createContext({ mode: "ko", setMode: () => {} });

function readMode() {
  try {
    return normalizeMode(localStorage.getItem(STORAGE_KEY));
  } catch {
    return "ko";
  }
}

export function LearnModeProvider({ children }) {
  const [mode, setModeState] = useState(readMode);

  const setMode = useCallback((next) => {
    const value = normalizeMode(next);
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      // stockage indisponible : le choix ne survivra pas au rechargement
    }
    setModeState(value);
  }, []);

  const value = useMemo(() => ({ mode, setMode }), [mode, setMode]);
  return (
    <LearnModeContext.Provider value={value}>{children}</LearnModeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLearnMode() {
  return useContext(LearnModeContext);
}
