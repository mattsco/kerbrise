# Kerbrise — Roadmap

> Ce qui reste à faire, par horizon. Pour les versions déjà livrées, voir `CHANGELOG.md`.
>
> **Principe de séquencement** : l'app dort entre juillet et octobre (toutes les résas été sont faites ; la prochaine vraie activité = planification 2027 entre novembre et février). La saison dicte les priorités, pas un ratio impact/effort abstrait.

---

## 🏖️ Été 2026 — sur place, rythme vacances

> **#26 Mode vacances livré (v1.3.0, 16 juin)** — conditions du jour (marées + coef, temp. eau, météo + coucher du soleil, tendance semaine) dans la bannière contextuelle. La version « lite » de juin a été dépassée d'emblée par la version complète. Détail : `CHANGELOG.md` + `docs/specs/vacation-mode-home.md`. Restent les chantiers connexes ci-dessous.

- **Unifier les fragments « la maison maintenant »** : décider si la **webcam** et les **poubelles** rejoignent la bannière contextuelle (intégration in-place, pas de widget). Issu du périmètre élargi de #26.
- **Événements / sorties** : non faits faute de source fiable — à ne ré-ouvrir qu'en **curation admin manuelle** (#26 a tranché : pas de reco auto, risque d'info fausse).
- **#14 (évolué) Monitoring wifi par Raspberry Pi** : RPi sur place qui ping internet toutes les 5 min, statut wifi de la maison visible dans l'app. Côté app codable avant ; installation physique sur place. Le mot de passe wifi rejoint les infos pratiques d'À propos (l'ex-#14 « password en DB » est absorbé). *(Avancé : carte statut Freebox online/offline via `/api/maison-status` + bouton mdp wifi livrés — cf. `CHANGELOG.md`. Reste le monitoring RPi physique.)*
- **Documents & infos pratiques dans À propos** : manuels, assurance, infos d'arrivée — au fil de l'eau. C'est le rôle confirmé de la page À propos, pas d'une nouvelle surface. *(En cours : refonte À propos en lecture seule + guide télé Philips livrés.)*

## 🍂 Septembre–octobre 2026

- **#33 Couverture des données offline — health check + rituel annuel**. ✅ **Échéance du 31/12/2026 levée le 25 décembre** : horaires 2027 committés (`lib/data/tides-times-2027.ts`, 1ᵉʳ janvier → 30 novembre ; détail dans `CHANGELOG.md`). ✅ **Check « couverture données » livré** dans `/admin/health` : deux lignes (horaires, coefs) avec les jours restants, `warn` de 60 à 14 j, `fail` en dessous — il sonnera le 1ᵉʳ octobre 2027 pour les horaires si décembre n'est pas ajouté d'ici là. **Reste à faire** : **(a)** décembre 2027 des horaires (cf. section janvier 2027) ; **(b)** coefs 2028 dans `RAW_BY_YEAR` — la source est à retrouver, le fichier `coeff_tide_saint_malo_2028.json` du dépôt est une réponse d'erreur ; **(c)** croiser 3-4 grandes marées 2027 avec maree.info ; **(d)** régénérer le widget Garmin pour 2027 (`scripts/garmin/generate_tide_data.py 2027` + recompilation). ⚠️ Le rituel ne se boucle pas en novembre : la source publie douze mois glissants, l'année N+1 n'y est complète qu'en janvier N+1. Spec `docs/specs/data-coverage-health.md`.
- **Versionner le reste du backend** : RLS policies, state machine d'approbation, contraintes — dans `db/migrations/`. Les triggers/fonctions email + le cron sont déjà versionnés (#28, migrations 0001-0005) ; cet item couvre **le reste**, à ne pas dupliquer.
- **Weekly digest = relance des décisions en souffrance** (prérequis de #22b). Principe : *toute décision en attente d'un acteur identifié qui ne l'a pas prise est relancée chaque semaine.*
  - **Déjà livré (v1.2.0)** : la section « demandes en attente » du digest liste les demandes pending avec les familles qui doivent encore voter ; le digest part même s'il n'y a QUE des pendings.
  - **Reste à faire** : la notion de **seuil de relance** (le digest part chaque dimanche tant qu'un pending existe, sans « depuis X jours » — `[Hypothèse]` 3 jours avant la première relance), et le **2ᵉ producteur** « famille n'a pas choisi sa période été » (via #22b, janvier).
  - **Forme cible** : une liste typée de « pendings actionnables » `{ acteur, type, since }` sur laquelle le weekly itère. Une demande non votée et une période non choisie sont le même objet sous deux formes. ⚠️ **Ne pas sur-construire** : pas de registry ni de moteur de règles configurable.
  - **Bloque** l'activation janvier de #22b (qui est le 2ᵉ producteur).
- **Checkpoint #28 (fin octobre)** : forcer un weekly réel + vérifier les logs Resend avant la saison de planification. Le système aura tourné à vide tout l'été — c'est le vrai test d'allumage.
- **Export agenda** : dans `BookingDetailModal`, sur un séjour futur approuvé de sa propre famille, bouton « Ajouter à mon agenda » → lien Google Calendar + fichier .ics (~2h).
- **Instrumentation légère** : latence d'approbation, logs d'envoi — pour décider #29 sur données, pas sur intuition.
- **Découper `stats/page.tsx` (518 l.)** : séparer fetch / agrégation / rendu. **`admin/analytics/page.tsx` (848 l.) : refonte complète** plutôt que refactor incrémental, orientée instrumentation produit.

## ❄️ Janvier 2027

- **Compléter décembre 2027 des horaires de marée** (#33, ~10 min) : la source ne publiait pas encore ce mois le 25 décembre 2026. Dès qu'il paraît : `html_to_raw.py` puis `generate.py 2027` (commandes dans l'en-tête de `scripts/tides/html_to_raw.py`), et passer la borne du test à `2027-12-31` / 365 jours dans `lib/tides-times.test.ts`. Sans ça, les horaires s'arrêtent le 30 novembre 2027.
- **#22b ON** : activer les rappels « choix été » dans le weekly, pour la famille qui doit choisir et n'a pas encore choisi. C'est le 2ᵉ producteur de la liste de « pendings actionnables » (item sept-oct). Si cette liste existe et est testée d'ici là, l'activation = ajouter le producteur « choix été » + bascule du flag.
- **Décision #29 Web Push** : GO seulement si, malgré des emails fiables, la latence d'approbation mesurée reste >48h. Sinon on n'en parle plus — valeur concentrée sur 3 chefs, des emails fiables suffisent peut-être.
- **Décider si la réservation d'été passe elle aussi en matching tolérant** (issu de #39) : la *reconnaissance* des périodes est désormais tolérante (`buildPeriodHolders`, ≥ 50 % des nuits) parce que 2 des 3 périodes de l'été 2026 sont saisies à un jour près ; la *réservation* d'un placeholder (`getSummerSnapshot`, #22a) reste sur dates exactes. Séparation volontaire et documentée (`docs/guides/pieges-connus.md`), mais elle mérite d'être revue une fois qu'on aura vu les warnings tourner une saison : si les familles saisissent systématiquement des dates approchantes, l'attribution automatique de la 3ᵉ période mérite peut-être la même tolérance. **Ne rien changer avant** d'avoir des données d'usage.

## 🤷 Un jour peut-être

- Carnet de maison / signalements — hors app pour l'instant, à revisiter si la demande émerge.
- Journal de séjour / livre d'or photos — pas convaincu, à revisiter.
- Accès invités lecture seule — si une vraie demande émerge ; coût RLS à chiffrer avant.
- **Indicateur qualité de l'eau de baignade** : afficher un statut « eau OK / déconseillée » dans la bannière vacances **si on trouve une source fiable et exploitable** (piste : données « Qualité des eaux de baignade » du ministère de la Santé / ARS Bretagne pour les plages de Saint-Malo–Rothéneuf). À creuser ; pas de source confirmée à ce jour.
- **Photo `house.jpg` saisonnière** : 4 visuels du hero dashboard selon la saison (printemps / été / automne / hiver). Le **code est trivial** (~30 min) : `house.jpg` est consommé en chemin string dans `app/dashboard/page.tsx` (hero, server component) → calculer la saison depuis la date Paris et passer `src={`/house-${saison}.jpg`}`, avec **repli sur `house.jpg`** si le visuel manque. ⚠️ **Le vrai coût n'est pas le code, c'est l'asset** : il faut 4 vraies photos de la maison, une par saison, sous le même cadrage — c'est ça le blocage, pas l'ingénierie. Bornes = saisons météo (hémisphère nord : mars/juin/sept/déc), pas besoin d'astronomique. À sortir d'ici quand les 4 photos existent.
- **#25** Page admin « Config » pour éditer les flags `lib/config.ts` via UI — quand on aura 2-3 flags. Spec `docs/specs/config-page-admin.md`. *(Pourrait devenir une sous-page `/admin/config` dans le hub désormais en place — cf. #30.)*

> **#37 Offline PWA minimal — finalement fait**, malgré son classement ici. Livré le 29 juillet 2026 : six pages hors ligne calquées sur l'architecture en ligne, service worker écrit à la main sans dépendance, snapshot calendrier et profil en lecture seule avec bandeau de fraîcheur à 3 états. Validé sur iPhone (Safari, mode avion) ; l'éviction de stockage iOS et la PWA installée restent du best-effort documenté, pas une garantie. Détail : `CHANGELOG.md` + `docs/specs/pwa-offline-minimal.md`.

## ⛔ Décidé skippé

- **#4** Affichage visuel des overlaps dans CalendarDayCell — règle anti-overlap déjà en place côté front, fix purement défensif.
- **#9** RLS placeholder été côté Supabase — pas de hackers dans la famille, RLS protège déjà les queries.
- Module charges / dépenses — on ne fait pas Tricount : autre produit, générateur de conflits.
- Flux iCal abonnement auto-sync — inutile, l'export ponctuel (bouton agenda) suffit pour 14 users.
- **Sentry / monitoring d'erreurs lourd** (revue juillet 2026) — les logs Vercel + la page `/admin/health` suffisent à 14 users ; un SDK de monitoring pèserait plus que le problème qu'il surveille.
- **Tests E2E / tests UI** (revue juillet 2026) — le filet utile est sur la logique pure de `lib/` (#34) ; de l'E2E à cette échelle est du théâtre de qualité.

> **#23 Animations Stats — finalement fait** (envie venue) malgré le « skip ». Réalisé **sans Framer Motion** (CSS + composant client) pour éviter la dépendance. Détail : `CHANGELOG.md`.
