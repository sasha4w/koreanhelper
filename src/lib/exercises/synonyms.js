import { G } from "./templates";

/**
 * Synonymes en contexte (voir docs/synonymes-design.md).
 *
 * Un groupe réunit des mots de même sens mais pas de même emploi. Chaque
 * phrase note TOUS les mots de son groupe :
 *   "ok"  naturel
 *   "meh" moins naturel : accepté, avec le mot qu'on dirait plutôt
 *   "no"  faux ici : refusé, avec l'explication
 *
 * Les jugements de naturel sont à faire relire par un locuteur natif.
 */

/**
 * word : forme du dictionnaire utilisée dans la phrase ;
 * keys : valeurs exactes de `hangul` en base qui désignent ce mot. La forme
 * exacte compte : « (물건을) 쓰다 » (utiliser) n'est pas 쓰다 (écrire).
 */
const m = (word, nuance, ...keys) => ({ word, nuance, keys: keys.length ? keys : [word] });

// La ligne « 휴대폰 / 핸드폰 » de la base porte deux mots à la fois
const PHONE_ROW = ["핸드폰/휴대전화", "헨드폰/휴대전화"];

export const SYNONYM_GROUPS = [
  {
    id: "utiliser", label: "utiliser", pos: "verb",
    words: [
      m("쓰다", "courant", "(물건을) 쓰다"),
      m("사용하다", "un peu plus formel"),
      m("이용하다", "profiter d'un service ou d'un lieu"),
    ],
  },
  {
    id: "telephone", label: "téléphone portable", pos: "noun",
    words: [
      m("휴대폰", "courant"),
      m("핸드폰", "courant, très oral", "핸드폰", ...PHONE_ROW),
      m("휴대전화", "officiel, écrit", "휴대전화", ...PHONE_ROW),
    ],
  },
  {
    id: "ensemble", label: "ensemble", pos: "adverb",
    words: [m("같이", "courant, oral"), m("함께", "plus soutenu, chaleureux")],
  },
  {
    id: "pleuvoir", label: "pleuvoir", pos: "verb",
    words: [m("비가 오다", "courant"), m("비가 내리다", "écrit, météo, descriptif")],
  },
  {
    id: "neiger", label: "neiger", pos: "verb",
    words: [m("눈이 오다", "courant"), m("눈이 내리다", "descriptif, poétique")],
  },
  {
    id: "aider", label: "aider", pos: "verb",
    words: [m("도와주다", "rendre service à quelqu'un"), m("돕다", "aider en général")],
  },
  {
    id: "avis", label: "avis / critique", pos: "noun",
    words: [
      m("후기", "retour après un achat ou une expérience"),
      m("리뷰", "avis ou critique, aussi d'une œuvre"),
    ],
  },
  {
    id: "client", label: "client", pos: "noun",
    words: [m("손님", "client qu'on accueille, invité"), m("고객", "terme commercial, formel")],
  },
  {
    id: "ennuyeux", label: "être ennuyeux", pos: "adj",
    words: [
      m("재미없다", "pas amusant"),
      m("지루하다", "long, on s'ennuie", "지루하다", "(내용이) 지루하다"),
    ],
  },
  {
    id: "maigrir", label: "perdre du poids", pos: "verb",
    words: [m("살이 빠지다", "courant, ça se voit"), m("몸무게가 줄다", "le chiffre sur la balance")],
  },
  {
    id: "grossir", label: "prendre du poids", pos: "verb",
    words: [m("살이 찌다", "courant, ça se voit"), m("몸무게가 늘다", "le chiffre sur la balance")],
  },
  {
    id: "prix", label: "prix", pos: "noun",
    words: [m("가격", "prix d'un article, commercial"), m("값", "mot courant, aussi « valeur »")],
  },
  {
    id: "reparer", label: "réparer", pos: "verb",
    words: [m("고치다", "réparer ou corriger"), m("수리하다", "réparation technique")],
  },
  {
    id: "taille", label: "taille", pos: "noun",
    words: [m("사이즈", "taille d'un vêtement"), m("크기", "dimension d'un objet")],
  },
  {
    id: "telecharger", label: "télécharger", pos: "verb",
    words: [
      m("다운로드하다", "neutre"),
      m("다운로드를 받다", "oral, souvent sans 를 devant un objet"),
    ],
  },
  {
    id: "vendre", label: "vendre", pos: "verb",
    words: [m("팔다", "courant"), m("판매하다", "commercial")],
  },
];

/** Groupes auxquels appartient un mot du vocabulaire (par son `hangul`). */
export function synonymGroupsOf(hangul) {
  const key = String(hangul || "").trim();
  return SYNONYM_GROUPS.filter((g) => g.words.some((w) => w.keys.includes(key)));
}

/* ───────────────── Phrases ───────────────── */

const OK = ["ok"];
const meh = (reason, extra) => ["meh", reason, extra];
const no = (reason) => ["no", reason];

const SUBJECT = [G.iGa, G.eunNeun];

/**
 * Parties d'une phrase, comme dans templates.js, plus :
 *  - { text: [a, b, …] } : tournures toutes acceptées ("" = facultatif)
 *  - { syn: true, g?, also?, ending? } : la place du mot à choisir
 * `avec` : mots coréens donnés à l'apprenant (le synonyme, lui, est en français).
 */
export const SYNONYM_TEMPLATES = [
  {
    id: "syn-utiliser-ici", group: "utiliser",
    fr: "Puis-je utiliser mon téléphone ici ?",
    avec: ["여기", "휴대폰"],
    parts: [
      { text: ["여기에서", "여기서"] },
      { text: ["", "제", "내"] },
      { text: ["휴대폰을", "핸드폰을", "휴대전화를"] },
      { syn: true, ending: "eodo-doeda" },
    ],
    ratings: {
      쓰다: OK,
      사용하다: OK,
      이용하다: meh("이용하다 s'emploie plutôt pour un service ou un lieu, pas pour son propre téléphone."),
    },
  },
  {
    id: "syn-utiliser-metro", group: "utiliser",
    fr: "Je prends (utilise) souvent le métro.",
    avec: ["지하철", "자주"],
    parts: [
      { text: ["", "저는"] },
      { text: ["지하철을 자주", "자주 지하철을"] },
      { syn: true, ending: "present" },
    ],
    ratings: {
      쓰다: no("쓰다, c'est se servir d'un objet. Un transport est un service."),
      사용하다: no("사용하다, c'est se servir d'un objet. Un transport est un service."),
      이용하다: OK,
    },
  },
  {
    id: "syn-telephone", group: "telephone",
    fr: "Je veux acheter un téléphone.",
    avec: ["사다"],
    parts: [{ syn: true, g: G.eulReul }, { verb: "사다", ending: "go-sipeoyo" }],
    ratings: {
      휴대폰: OK,
      핸드폰: OK,
      휴대전화: meh("휴대전화 fait officiel ou écrit, peu naturel pour parler d'un achat."),
    },
  },
  {
    id: "syn-ensemble-ami", group: "ensemble",
    fr: "J'y vais avec un ami.",
    avec: ["친구", "가다"],
    parts: [
      { text: ["", "저는"] },
      { text: ["", "거기에", "거기"] },
      { text: ["친구하고", "친구랑", "친구와"] },
      { syn: true },
      { verb: "가다", ending: "present" },
    ],
    ratings: {
      같이: OK,
      함께: meh("함께 est plus soutenu que cette phrase de tous les jours."),
    },
  },
  {
    id: "syn-ensemble-formel", group: "ensemble",
    fr: "(style formel) Travaillons ensemble.",
    avec: ["일하다"],
    parts: [{ syn: true }, { verb: "일하다", ending: "bsida" }],
    ratings: { 같이: OK, 함께: OK },
  },
  {
    id: "syn-pleuvoir", group: "pleuvoir",
    fr: "S'il pleut, je lirai un livre à la maison.",
    avec: ["집", "책", "읽다"],
    parts: [
      { syn: true, ending: "myeon" },
      { text: ["집에서 책을", "책을 집에서"] },
      { verb: "읽다", ending: "future" },
    ],
    ratings: {
      "비가 오다": OK,
      "비가 내리다": meh("비가 내리다 est descriptif (écrit, météo)."),
    },
  },
  {
    id: "syn-neiger", group: "neiger",
    fr: "S'il neige, je resterai à la maison.",
    avec: ["집", "있다"],
    parts: [{ syn: true, ending: "myeon" }, { text: "집에" }, { verb: "있다", ending: "future" }],
    ratings: {
      "눈이 오다": OK,
      "눈이 내리다": meh("눈이 내리다 est descriptif, voire poétique."),
    },
  },
  {
    id: "syn-aider-moi", group: "aider",
    fr: "Aidez-moi, s'il vous plaît.",
    avec: [],
    parts: [{ text: ["", "저를", "저 좀", "좀", "저를 좀"] }, { syn: true, ending: "seyo" }],
    ratings: {
      도와주다: OK,
      돕다: no("Pour demander un service pour soi, on emploie 도와주다."),
    },
  },
  {
    id: "syn-aider-ami", group: "aider",
    fr: "J'aide mon ami.",
    avec: ["친구"],
    parts: [{ text: ["친구를", "제 친구를", "저는 친구를"] }, { syn: true, ending: "present" }],
    ratings: { 도와주다: OK, 돕다: OK },
  },
  {
    id: "syn-avis-achat", group: "avis",
    fr: "J'ai lu les avis avant d'acheter.",
    avec: ["사다", "읽다"],
    parts: [{ text: "사기 전에" }, { syn: true, g: G.eulReul }, { verb: "읽다", ending: "past" }],
    ratings: { 후기: OK, 리뷰: OK },
  },
  {
    id: "syn-avis-film", group: "avis",
    fr: "J'ai écrit une critique de film.",
    avec: ["영화", "쓰다"],
    parts: [{ text: "영화" }, { syn: true, g: G.eulReul }, { verb: "쓰다", ending: "past" }],
    ratings: {
      후기: meh("후기 est un retour d'expérience. Pour la critique d'une œuvre, on dit 리뷰."),
      리뷰: OK,
    },
  },
  {
    id: "syn-client-restaurant", group: "client",
    fr: "Un client est arrivé au restaurant.",
    avec: ["식당", "오다"],
    parts: [{ text: "식당에" }, { syn: true, g: G.iGa }, { verb: "오다", ending: "past" }],
    ratings: {
      손님: OK,
      고객: meh("고객 est un terme d'entreprise. Un restaurant accueille un 손님."),
    },
  },
  {
    id: "syn-client-societe", group: "client",
    fr: "La société appelle ses clients.",
    avec: ["회사", "전화하다"],
    parts: [
      { text: ["회사가", "회사에서", "회사는"] },
      { syn: true, g: G.hante },
      { verb: "전화하다", ending: "present" },
    ],
    ratings: {
      손님: no("손님 est la personne qu'on accueille sur place. Pour une société : 고객."),
      고객: OK,
    },
  },
  {
    id: "syn-ennuyeux-film", group: "ennuyeux",
    fr: "Ce film est ennuyeux.",
    avec: ["이 영화"],
    parts: [{ text: ["이 영화는", "이 영화가"] }, { syn: true, ending: "present" }],
    ratings: { 재미없다: OK, 지루하다: OK },
  },
  {
    id: "syn-ennuyeux-blague", group: "ennuyeux",
    fr: "Cette blague n'est pas drôle.",
    avec: ["이 농담"],
    parts: [{ text: ["이 농담은", "이 농담이"] }, { syn: true, ending: "present" }],
    ratings: {
      재미없다: OK,
      지루하다: no("지루하다, c'est ce qui traîne en longueur. Une blague ratée est 재미없다."),
    },
  },
  {
    id: "syn-maigrir", group: "maigrir",
    fr: "J'ai maigri, ces temps-ci.",
    avec: ["요즘"],
    parts: [{ text: ["요즘", "요즘에"] }, { syn: true, ending: "past" }],
    ratings: {
      "살이 빠지다": OK,
      "몸무게가 줄다": meh("몸무게가 줄다 parle du chiffre sur la balance."),
    },
  },
  {
    id: "syn-grossir", group: "grossir",
    fr: "J'ai grossi, ces temps-ci.",
    avec: ["요즘"],
    parts: [{ text: ["요즘", "요즘에"] }, { syn: true, ending: "past" }],
    ratings: {
      "살이 찌다": OK,
      "몸무게가 늘다": meh("몸무게가 늘다 parle du chiffre sur la balance."),
    },
  },
  {
    id: "syn-prix-produit", group: "prix",
    fr: "Quel est le prix de ce produit ?",
    avec: ["이 상품", "얼마"],
    parts: [
      { text: ["이 상품의", "이 상품", "이 제품의", "이 제품"] },
      { syn: true, g: G.iGa, also: SUBJECT },
      { text: "얼마예요" },
    ],
    ratings: {
      가격: OK,
      값: meh("Pour le prix d'un produit en magasin, on dit plutôt 가격."),
    },
  },
  {
    id: "syn-prix-cher", group: "prix",
    fr: "C'est trop cher (le prix est élevé).",
    avec: ["너무", "비싸다"],
    parts: [
      { syn: true, g: G.iGa, also: SUBJECT },
      { text: "너무" },
      { verb: "비싸다", pos: "adj", ending: "present" },
    ],
    ratings: { 가격: OK, 값: OK },
  },
  {
    id: "syn-reparer-ordinateur", group: "reparer",
    fr: "J'ai réparé l'ordinateur.",
    avec: ["컴퓨터"],
    parts: [{ text: "컴퓨터를" }, { syn: true, ending: "past" }],
    ratings: { 고치다: OK, 수리하다: OK },
  },
  {
    id: "syn-reparer-habitude", group: "reparer",
    fr: "J'ai corrigé une mauvaise habitude.",
    avec: ["나쁘다", "습관"],
    parts: [{ text: "나쁜 습관을" }, { syn: true, ending: "past" }],
    ratings: {
      고치다: OK,
      수리하다: no("수리하다 ne vaut que pour une réparation technique. Une habitude se corrige : 고치다."),
    },
  },
  {
    id: "syn-taille-vetement", group: "taille",
    fr: "Avez-vous une plus grande taille (vêtement) ?",
    avec: ["더", "크다", "있다"],
    parts: [
      { text: "더 큰" },
      { syn: true, g: G.iGa, also: SUBJECT },
      { verb: "있다", ending: "present" },
    ],
    ratings: {
      사이즈: OK,
      크기: meh("Pour un vêtement, on dit plutôt 사이즈."),
    },
  },
  {
    id: "syn-taille-boite", group: "taille",
    fr: "La taille de la boîte est bonne.",
    avec: ["상자", "좋다"],
    parts: [
      { text: ["상자", "상자의"] },
      { syn: true, g: G.iGa, also: SUBJECT },
      { text: ["", "딱"] },
      { verb: "좋다", pos: "adj", ending: "present" },
    ],
    ratings: {
      사이즈: meh("Pour les dimensions d'un objet, on dit plutôt 크기."),
      크기: OK,
    },
  },
  {
    id: "syn-telecharger", group: "telecharger",
    fr: "J'ai téléchargé une application.",
    avec: ["앱"],
    parts: [{ text: ["앱을", "어플을"] }, { syn: true, ending: "past" }],
    ratings: {
      다운로드하다: OK,
      // sans 를, la tournure orale est naturelle : « 앱을 다운로드 받았어요 »
      "다운로드를 받다": meh("Après 앱을, un second 를 alourdit : on dit « 다운로드 받다 ».", {
        natural: "다운로드 받다",
      }),
    },
  },
  {
    id: "syn-vendre-velo", group: "vendre",
    fr: "J'ai vendu mon vélo à un ami.",
    avec: ["친구", "자전거"],
    parts: [
      { text: ["", "저는"] },
      { text: ["친구한테 자전거를", "친구에게 자전거를", "자전거를 친구한테", "자전거를 친구에게"] },
      { syn: true, ending: "past" },
    ],
    ratings: {
      팔다: OK,
      판매하다: meh("판매하다 fait commerce. Entre amis, on dit 팔다."),
    },
  },
  {
    id: "syn-vendre-magasin", group: "vendre",
    fr: "(style formel) Ce magasin vend des fruits.",
    avec: ["이 가게", "과일"],
    parts: [
      { text: ["이 가게는", "이 가게에서는", "이 가게에서"] },
      { text: "과일을" },
      { syn: true, ending: "seumnida" },
    ],
    ratings: { 팔다: OK, 판매하다: OK },
  },
];
