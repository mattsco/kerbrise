import { describe, expect, it } from "vitest";
import {
  COVERAGE_FAIL_DAYS,
  COVERAGE_WARN_DAYS,
  TIDE_COEFS_SOURCE,
  TIDE_TIMES_SOURCE,
  coverageStatus,
  dataCoverageCheck,
} from "./data-coverage";
import { addDays } from "./dates";

describe("coverageStatus — seuils de la spec #33", () => {
  it("les seuils sont ceux de la spec : warn à 60 j, fail sous 14 j", () => {
    expect(COVERAGE_WARN_DAYS).toBe(60);
    expect(COVERAGE_FAIL_DAYS).toBe(14);
  });

  it("plus de 60 j → ok", () => {
    expect(coverageStatus(365)).toBe("ok");
    expect(coverageStatus(61)).toBe("ok");
  });

  it("borne à 60 j : 60 est déjà warn, 61 encore ok", () => {
    expect(coverageStatus(61)).toBe("ok");
    expect(coverageStatus(60)).toBe("warn");
  });

  it("de 14 à 60 j → warn", () => {
    expect(coverageStatus(42)).toBe("warn");
  });

  it("borne à 14 j : 14 est encore warn, 13 déjà fail", () => {
    expect(coverageStatus(14)).toBe("warn");
    expect(coverageStatus(13)).toBe("fail");
  });

  it("moins de 14 j, dernier jour, échéance dépassée → fail", () => {
    expect(coverageStatus(1)).toBe("fail");
    expect(coverageStatus(0)).toBe("fail");
    expect(coverageStatus(-1)).toBe("fail");
    expect(coverageStatus(-400)).toBe("fail");
  });
});

describe("dataCoverageCheck — statut, jours restants et message", () => {
  const END = "2027-11-30";
  /** Le jour situé `n` jours avant la fin de couverture. */
  const daysBefore = (n: number) => addDays(END, -n);

  it("ok : date de fin au format français et jours restants", () => {
    // Le cas réel du jour où le contrôle a été écrit.
    expect(dataCoverageCheck(TIDE_TIMES_SOURCE, "2026-12-25", END)).toEqual({
      status: "ok",
      detail: "Horaires marées couverts jusqu'au 30/11/2027 (340 j)",
      daysLeft: 340,
    });
    expect(
      dataCoverageCheck(TIDE_COEFS_SOURCE, "2026-12-25", "2027-12-31")
    ).toEqual({
      status: "ok",
      detail: "Coefs marées couverts jusqu'au 31/12/2027 (371 j)",
      daysLeft: 371,
    });
  });

  it("bornes exactes, comptées en jours calendaires", () => {
    expect(dataCoverageCheck(TIDE_TIMES_SOURCE, daysBefore(61), END).status).toBe("ok");
    expect(dataCoverageCheck(TIDE_TIMES_SOURCE, daysBefore(60), END).status).toBe("warn");
    expect(dataCoverageCheck(TIDE_TIMES_SOURCE, daysBefore(14), END).status).toBe("warn");
    expect(dataCoverageCheck(TIDE_TIMES_SOURCE, daysBefore(13), END).status).toBe("fail");
  });

  it("warn : dit combien il reste et quoi faire", () => {
    const check = dataCoverageCheck(TIDE_TIMES_SOURCE, daysBefore(42), END);
    expect(check.status).toBe("warn");
    expect(check.daysLeft).toBe(42);
    expect(check.detail).toBe(
      "⚠️ Horaires marées : plus que 42 j de couverture — générer l'année suivante (cf. rituel #33)"
    );
  });

  it("fail avant l'échéance : annonce ce qui va se dégrader", () => {
    const check = dataCoverageCheck(TIDE_TIMES_SOURCE, daysBefore(5), END);
    expect(check.status).toBe("fail");
    expect(check.daysLeft).toBe(5);
    expect(check.detail).toBe(
      "❌ Horaires marées : expirent dans 5 j — bannière, TRMNL et Garmin bientôt en mode dégradé"
    );
  });

  it("dernier jour couvert : encore servi aujourd'hui, plus rien demain", () => {
    const check = dataCoverageCheck(TIDE_TIMES_SOURCE, END, END);
    expect(check.status).toBe("fail");
    expect(check.daysLeft).toBe(0);
    expect(check.detail).toContain("expirent ce soir");
  });

  it("échéance dépassée : fail, jours restants négatifs", () => {
    const check = dataCoverageCheck(TIDE_TIMES_SOURCE, "2027-12-01", END);
    expect(check.status).toBe("fail");
    expect(check.daysLeft).toBe(-1);
    expect(check.detail).toBe(
      "❌ Horaires marées expirés depuis le 30/11/2027 — bannière, TRMNL et Garmin en mode dégradé"
    );
    // Longtemps après : toujours fail, pas de retour à ok par un calcul signé.
    expect(dataCoverageCheck(TIDE_COEFS_SOURCE, "2029-06-15", "2027-12-31").status).toBe(
      "fail"
    );
  });

  it("le décompte traverse un changement d'heure sans perdre un jour", () => {
    // Du 20 mars au 30 novembre 2027 : passage à l'heure d'été puis d'hiver.
    expect(dataCoverageCheck(TIDE_TIMES_SOURCE, "2027-03-20", END).daysLeft).toBe(255);
  });

  it("aucune donnée committée → fail, sans jours restants", () => {
    const check = dataCoverageCheck(TIDE_TIMES_SOURCE, "2026-12-25", null);
    expect(check.status).toBe("fail");
    expect(check.daysLeft).toBeNull();
    expect(check.detail).toContain("aucune donnée committée");
  });
});
