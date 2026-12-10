import { Routes, Route, Navigate, Link } from "react-router-dom";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import Cours from "./pages/Cours";
import Vocabulaire from "./pages/Vocabulaire";
import Entrainement from "./pages/Entrainement";
import Quiz from "./pages/Quiz";
import Exo from "./pages/Exo";
import Progres from "./pages/Progres";
import Compte from "./pages/Compte";
import { useLearnMode } from "./lib/LearnModeProvider";

function NotFound() {
  return (
    <div className="empty-state stack">
      <p>Cette page n'existe pas.</p>
      <Link className="btn primary" to="/">
        Retour à l'accueil
      </Link>
    </div>
  );
}

/** Pages de cours coréens : hors du mode français, retour à l'accueil. */
function KoOnly({ children }) {
  const { mode } = useLearnMode();
  return mode === "fr" ? <Navigate to="/" replace /> : children;
}

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/vocabulaire" element={<Vocabulaire />} />
        <Route path="/cours" element={<KoOnly><Cours /></KoOnly>} />
        <Route
          path="/grammaire"
          element={<KoOnly><Navigate to="/cours?type=grammaire" replace /></KoOnly>}
        />
        <Route
          path="/verbes"
          element={<KoOnly><Navigate to="/cours?type=verbes" replace /></KoOnly>}
        />
        <Route path="/entrainement" element={<Entrainement />} />
        <Route path="/quiz" element={<Quiz />} />
        <Route path="/exo" element={<KoOnly><Exo /></KoOnly>} />
        <Route path="/progres" element={<Progres />} />
        <Route path="/compte" element={<Compte />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}
