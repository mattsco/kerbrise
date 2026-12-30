// lib/data-coverage.ts
//
// Contrôle « couverture données » de /admin/health (#33, spec
// docs/specs/data-coverage-health.md).
//
// Les marées sont committées offline et expirent à date connue. Le repli est
// propre par design (lignes masquées, pas d'erreur), donc la régression est
// silencieuse : ce module transforme l'échéance en statut lisible des mois à
// l'avance. Logique PURE — la date du jour et la fin de couverture sont passées
// en argument, pour être testable sans horloge.

import { daysBetween } from "./dates";

/** Au-delà de ce nombre de jours restants : `ok`. De 14 à 60 inclus : `warn`. */
export const COVERAGE_WARN_DAYS = 60;
/** En dessous de ce nombre de jours restants (ou échéance dépassée) : `fail`. */
export const COVERAGE_FAIL_DAYS = 14;

export type CoverageStatus = "ok" | "warn" | "fail";

/** Statut d'une source selon ses jours restants (négatif = échéance dépassée). */
export function coverageStatus(daysLeft: number): CoverageStatus {
  if (daysLeft > COVERAGE_WARN_DAYS) return "ok";
  if (daysLeft >= COVERAGE_FAIL_DAYS) return "warn";
  return "fail";
}

/** Ce qui change d'une source à l'autre dans les messages. */
export type CoverageSource = {
  /** Sujet de la phrase, au masculin pluriel : « Horaires marées ». */
  label: string;
  /** Quoi faire quand ça approche : « générer l'année suivante ». */
  action: string;
  /** Ce qui s'appauvrit à l'échéance : « bannière, TRMNL et Garmin ». */
  impact: string;
};

export const TIDE_TIMES_SOURCE: CoverageSource = {
  label: "Horaires marées",
  action: "générer l'année suivante",
  impact: "bannière, TRMNL et Garmin",
};

export const TIDE_COEFS_SOURCE: CoverageSource = {
  label: "Coefs marées",
  action: "ajouter l'année suivante",
  impact: "vue marées du calendrier et coef du jour",
};

export type CoverageCheck = {
  status: CoverageStatus;
  detail: string;
  /** Jours restants, dernier jour couvert inclus (0 = c'est aujourd'hui). null si aucune donnée. */
  daysLeft: number | null;
};

/** "2027-11-30" → "30/11/2027". */
function formatFR(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/**
 * Statut et message d'une source de données committée.
 *
 * @param todayISO       jour courant, en heure de Paris (`todayInParis()`)
 * @param coverageEndISO dernier jour couvert, ou null si rien n'est committé
 */
export function dataCoverageCheck(
  source: CoverageSource,
  todayISO: string,
  coverageEndISO: string | null
): CoverageCheck {
  const { label, action, impact } = source;

  if (coverageEndISO === null) {
    return {
      status: "fail",
      detail: `❌ ${label} : aucune donnée committée — ${impact} en mode dégradé`,
      daysLeft: null,
    };
  }

  const daysLeft = daysBetween(todayISO, coverageEndISO);
  const status = coverageStatus(daysLeft);
  const end = formatFR(coverageEndISO);

  if (status === "ok") {
    return {
      status,
      detail: `${label} couverts jusqu'au ${end} (${daysLeft} j)`,
      daysLeft,
    };
  }

  if (status === "warn") {
    return {
      status,
      detail: `⚠️ ${label} : plus que ${daysLeft} j de couverture — ${action} (cf. rituel #33)`,
      daysLeft,
    };
  }

  if (daysLeft < 0) {
    return {
      status,
      detail: `❌ ${label} expirés depuis le ${end} — ${impact} en mode dégradé`,
      daysLeft,
    };
  }

  const when = daysLeft === 0 ? "ce soir" : `dans ${daysLeft} j`;
  return {
    status,
    detail: `❌ ${label} : expirent ${when} — ${impact} bientôt en mode dégradé`,
    daysLeft,
  };
}
