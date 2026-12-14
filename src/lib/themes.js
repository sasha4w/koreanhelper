/**
 * Libellés lisibles des thèmes de vocabulaire (colonne `vocabulaire.theme`,
 * stockée en minuscules, parfois en slug : `vie_quotidienne`).
 * Un thème absent des tables est affiché tel quel, « _ » remplacé par « / ».
 */
const FR = {
  vie_quotidienne: "Vie quotidienne",
  voyage_transport: "Voyage / transport",
};

const EN = {
  actions: "Actions",
  alimentation: "Food",
  animal: "Animals",
  argent: "Money",
  communication: "Communication",
  culture: "Culture",
  description: "Description",
  discours: "Speech",
  éducation: "Education",
  émotion: "Emotions",
  émotions: "Emotions",
  environnement: "Environment",
  état: "States",
  expression: "Expressions",
  famille: "Family",
  fruits: "Fruits",
  général: "General",
  lieu: "Places",
  loisir: "Leisure",
  maison: "Home",
  météo: "Weather",
  musique: "Music",
  nature: "Nature",
  objets: "Objects",
  quantité: "Quantities",
  relations: "Relationships",
  santé: "Health",
  sensation: "Sensations",
  shopping: "Shopping",
  société: "Society",
  sport: "Sport",
  technologie: "Technology",
  temps: "Time",
  travail: "Work",
  vêtements: "Clothes",
  vie_quotidienne: "Daily life",
  voyage_transport: "Travel / transport",
};

export function themeLabel(theme, lang = "fr") {
  if (!theme) return "—";
  const key = String(theme).trim().toLowerCase();
  const table = lang === "en" ? EN : FR;
  if (table[key]) return table[key];
  const text = key.replace(/_/g, " / ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
