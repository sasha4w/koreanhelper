# PWA : installable et utilisable hors-ligne — design

Date : 2026-12-07 · Branche : `claude/pwa-ed82ea`

## Objectif

Rendre FromageKimbap installable (Chrome, Android, iOS) et permettre de
réviser sans réseau : l'app et les fiches se chargent hors-ligne, et les
réponses données hors-ligne sont envoyées au serveur dès le retour du réseau.

Contraintes : offre gratuite Supabase uniquement, aucun service payant,
aucune migration SQL nécessaire.

## Critères de fin

1. `npm run build` produit `dist/sw.js` et `dist/manifest.webmanifest`.
2. Chrome propose l'installation (manifest valide, icônes 192 et 512,
   service worker actif).
3. Après une première visite en ligne, un rechargement sans réseau affiche
   les fiches (vocabulaire, verbes, grammaire).
4. Une réponse donnée hors-ligne par un utilisateur connecté arrive dans
   `user_progress_items` au retour du réseau, sans action de sa part.
5. Le travail est commité sur la branche.

## État actuel (constaté)

- Lectures : `src/hooks/useTable.js` → `src/lib/fetchAll.js` charge les
  tables `vocabulaire`, `verbes`, `grammaire`, `exercices` par pages de
  1000 via `supabase.from(table).select("*").order(...).range(...)`.
  PostgREST reçoit la pagination en paramètres d'URL : chaque page a une URL
  stable, donc cachable.
- Écritures : une seule, `supabase.rpc("sync_progress")` dans
  `src/lib/progressSync.js`. La progression est déjà écrite d'abord en
  localStorage (`src/lib/progress.js`) ; le module garde `synced` (ce que le
  serveur a) et n'envoie que la différence. En cas d'échec, rien n'est perdu,
  mais l'envoi n'est relancé qu'à la prochaine réponse enregistrée.
- `index.html` a déjà `theme-color` `#5a3ea1`. Logo :
  `public/Baguette kimbap.svg` (2000×2000).
- Les icônes Material Symbols viennent de Google Fonts (CSS + woff2).

## Design

### 1. Plugin et manifest — `vite.config.js`

Dépendances de dev : `vite-plugin-pwa`, `@vite-pwa/assets-generator`.

```js
VitePWA({
  registerType: "autoUpdate",
  includeAssets: ["favicon.svg", "apple-touch-icon-180x180.png"],
  manifest: {
    name: "FromageKimbap — Révision de coréen",
    short_name: "FromageKimbap",
    description: "Réviser le coréen : vocabulaire, grammaire, terminaisons verbales et exercices.",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: "#5a3ea1",
    background_color: "#f5f0ff",
    icons: [ /* 64, 192, 512, maskable 512 */ ],
  },
  workbox: { /* voir §2 */ },
})
```

- `autoUpdate` : le nouveau service worker prend la main au rechargement
  suivant, sans invite « mettre à jour ».
- `background_color` : `#f5f0ff` = `--bg` de `src/styles/tokens.css`.

### 2. Service worker — Workbox (`generateSW`)

**Précache** : `globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"]`.
`navigateFallback: "/index.html"` pour que toutes les routes React
s'ouvrent hors-ligne. Le logo SVG (123 Ko) est inclus.

**Cache à l'exécution** (`runtimeCaching`), dans l'ordre :

| Requête | Stratégie | Cache | Expiration |
|---|---|---|---|
| `GET https://*.supabase.co/rest/v1/(vocabulaire\|verbes\|grammaire\|exercices)?…` | NetworkFirst, `networkTimeoutSeconds: 4` | `supabase-fiches` | 200 entrées, 30 jours |
| `https://fonts.googleapis.com/*` | StaleWhileRevalidate | `google-fonts-css` | 10 entrées |
| `https://fonts.gstatic.com/*` | CacheFirst | `google-fonts-files` | 20 entrées, 1 an |

- `cacheableResponse: { statuses: [0, 200] }` partout.
- Le cache Supabase est indexé sur l'URL seule (Workbox ignore les en-têtes
  `Authorization`/`apikey` pour la correspondance). Ces tables sont des
  contenus publics communs à tous : pas de fuite entre comptes.
- **Jamais mis en cache** : `/auth/v1/*`, `/rest/v1/rpc/*`, les tables
  `user_*` (progression personnelle, déjà gardée en localStorage).

### 3. File d'attente des écritures — `src/lib/progressSync.js`

On garde le mécanisme existant comme file : l'état local (localStorage) moins
`synced` = ce qui reste à envoyer. Pas de nouvelle structure, pas d'IndexedDB.

Ajouts :

- `window.addEventListener("online", …)` → `push()` immédiat.
- `document.addEventListener("visibilitychange", …)` → `push()` quand l'app
  revient au premier plan et que `navigator.onLine` est vrai.
- Tant que le statut est `error`, relance toutes les 60 s (un seul
  minuteur, arrêté au succès ou à `stopSync`).
- `push()` ne tente rien si `navigator.onLine === false` : statut
  `offline` (nouveau) au lieu d'`error`, pour un affichage plus juste sur la
  page Compte.
- Si `startSync` a échoué hors-ligne (le `fetchRemote` initial n'a jamais
  abouti), `synced` est vide : le premier `push()` en ligne enverrait tout.
  C'est sans danger car `sync_progress` ignore les données plus anciennes
  que celles en base, mais on préfère relancer la fusion complète : au retour
  du réseau, si le chargement initial a échoué, on rappelle la séquence de
  fusion (fetch serveur → merge → push) au lieu d'un simple push.

Écouteurs posés dans `startSync`, retirés dans `stopSync`.

Pas de Background Sync dans le service worker : Chromium seulement, et il
faudrait transmettre le jeton d'accès Supabase au SW.

### 4. Interface — `src/components/PwaBanner.jsx` (+ `.css`)

Monté une fois dans `Layout`. Deux éléments indépendants :

- **Pastille hors-ligne** : hook `useOnline()` (`navigator.onLine` +
  événements `online`/`offline`, via `useSyncExternalStore`). Hors-ligne,
  petite pastille fixe en bas, couleurs du thème :
  « Hors-ligne · tes réponses seront envoyées au retour du réseau ».
  Disparaît au retour du réseau.
- **Invite d'installation** : capte `beforeinstallprompt`
  (`preventDefault`, on garde l'événement). Affiche un bouton discret
  « Installer l'app » avec une croix. Clic → `prompt()`. Masqué si :
  - l'app tourne déjà installée (`display-mode: standalone`) ;
  - l'événement `appinstalled` a eu lieu ;
  - l'utilisateur a fermé l'invite (`kh:pwa:install-dismissed` en
    localStorage).
  Sur iOS (pas de `beforeinstallprompt`), rien n'est affiché.

Icônes via le composant `Icon` existant ; les glyphes ajoutés
(`cloud_off`, `install_mobile`) sont ajoutés à la liste `icon_names` de
`index.html` (ordre alphabétique).

### 5. Icônes — `public/`

Générées une fois depuis le logo avec `@vite-pwa/assets-generator`
(preset `minimal-2023`), à partir d'une copie `public/favicon.svg` (nom
sans espace). Fichiers produits et commités :
`pwa-64x64.png`, `pwa-192x192.png`, `pwa-512x512.png`,
`maskable-icon-512x512.png`, `apple-touch-icon-180x180.png`, `favicon.ico`.
Script `npm run generate-pwa-assets` pour les regénérer.

`index.html` : `<link rel="apple-touch-icon">` ajouté ; le favicon pointe
vers `/favicon.svg`.

### 6. Hébergement

`public/_redirects` (`/* /index.html 200`) reste. `sw.js` et le manifest
sont des fichiers réels, servis avant la règle de réécriture.

## Gestion des erreurs

- Fiche jamais chargée en ligne puis demandée hors-ligne : NetworkFirst
  échoue, `useTable` passe en erreur comme aujourd'hui (message existant).
- Session Supabase expirée hors-ligne : le rafraîchissement du jeton échoue ;
  supabase-js garde la session en localStorage et réessaie au retour du
  réseau. Les réponses restent en local entre-temps.
- Quota de stockage plein : l'expiration Workbox (`purgeOnQuotaError: true`)
  vide le cache Supabase en premier.

## Vérification

1. `npm install`, `npm run build` : présence de `dist/sw.js`,
   `dist/manifest.webmanifest`, des icônes.
2. `npm run lint`.
3. `vite preview` dans le navigateur intégré :
   - manifest lu, service worker `activated` ;
   - après navigation sur Vocabulaire et Cours : entrées présentes dans
     `caches.open("supabase-fiches")`.
4. Arrêt du serveur de preview, rechargement : l'app et les fiches
   s'affichent (précache + cache Supabase).
5. File d'attente : simulée en appelant `push()` avec `navigator.onLine`
   forcé à faux, puis l'événement `online` → requête `rpc/sync_progress`
   observée.

Limite : le navigateur intégré ne coupe pas Supabase seul ; le repli
NetworkFirst est prouvé par le contenu du cache et le test 4, pas par une
vraie coupure réseau isolée.

## Hors périmètre

Écoute/dictée, FSRS/XP, textes de lecture, oral (sessions parallèles).
Notifications push. Background Sync. Mise en cache de la progression
`user_*` côté SW (déjà gérée en localStorage).
