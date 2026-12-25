import { describe, expect, it } from "vitest";
import {
  TIDE_TIMES_YEARS,
  getTideTimesDay,
  getOfflineTides,
  upcomingTides,
  allTodayTides,
  timeToMinutes,
  tideTimesCoverageEnd,
} from "./tides-times";
import { TIDE_TIMES_2026 } from "./data/tides-times-2026";
import { TIDE_TIMES_2027 } from "./data/tides-times-2027";

/** "04h42" → minutes depuis minuit. */
function toMinutes(time: string): number {
  const m = /^(\d{2})h(\d{2})$/.exec(time);
  expect(m, `format horaire inattendu : ${time}`).not.toBeNull();
  return Number(m![1]) * 60 + Number(m![2]);
}

/** Jours ISO du 1er janvier à `lastISO` inclus (UTC pour éviter tout piège DST). */
function daysFromJan1To(lastISO: string): string[] {
  const year = Number(lastISO.slice(0, 4));
  const days: string[] = [];
  for (let d = Date.UTC(year, 0, 1); ; d += 24 * 3600 * 1000) {
    const iso = new Date(d).toISOString().slice(0, 10);
    days.push(iso);
    if (iso === lastISO) return days;
  }
}

/**
 * Années committées et dernier jour couvert par chacune.
 *
 * 2027 s'arrête au 30 novembre : la source publie douze mois glissants, décembre
 * 2027 n'y paraît qu'en janvier 2027. Quand il sera ajouté (cf. en-tête de
 * scripts/tides/html_to_raw.py), ce test échouera exprès : passer la borne à
 * "2027-12-31" et le compte à 365.
 */
const COMMITTED = [
  { year: 2026, data: TIDE_TIMES_2026, lastDay: "2026-12-31", dayCount: 365 },
  { year: 2027, data: TIDE_TIMES_2027, lastDay: "2027-11-30", dayCount: 334 },
] as const;

/** Dernier jour couvert, toutes années confondues : son lendemain n'existe pas. */
const LAST_COVERED = COMMITTED[COMMITTED.length - 1].lastDay;

describe.each(COMMITTED)(
  "TIDE_TIMES_$year — intégrité de la donnée committée",
  ({ data: TIDE_TIMES, lastDay, dayCount }) => {
    it(`couvre chaque jour du 1er janvier au ${lastDay}, sans trou ni clé parasite`, () => {
      const expected = daysFromJan1To(lastDay);
      expect(expected).toHaveLength(dayCount);
      for (const iso of expected) {
        expect(TIDE_TIMES[iso], `jour manquant : ${iso}`).toBeDefined();
      }
      expect(Object.keys(TIDE_TIMES)).toHaveLength(dayCount);
    });

    it("horaires strictement croissants sur chaque jour de l'année (garde-fou dev promu en test)", () => {
      for (const [iso, events] of Object.entries(TIDE_TIMES)) {
        const mins = events.map((e) => toMinutes(e.time));
        for (let i = 1; i < mins.length; i++) {
          expect(
            mins[i],
            `${iso} : horaires non croissants (${events[i - 1].time} puis ${events[i].time})`
          ).toBeGreaterThan(mins[i - 1]);
        }
      }
    });

    it("cohérence coef ↔ PM : toutes les PM ont un coef, jamais les BM", () => {
      for (const [iso, events] of Object.entries(TIDE_TIMES)) {
        const pmCount = events.filter((e) => e.type === "PM").length;
        const coefCount = events.filter((e) => e.coef !== undefined).length;
        expect(coefCount, `${iso} : ${pmCount} PM mais ${coefCount} coefs`).toBe(
          pmCount
        );
        for (const e of events) {
          if (e.type === "PM") {
            expect(e.coef, `${iso} : PM sans coef`).toBeTypeOf("number");
            expect(e.coef!).toBeGreaterThanOrEqual(20);
            expect(e.coef!).toBeLessThanOrEqual(120);
          } else {
            expect(e.coef, `${iso} : BM avec coef`).toBeUndefined();
          }
        }
      }
    });

    it("chaque jour a 2 à 4 marées, aux hauteurs plausibles pour Saint-Malo", () => {
      for (const [iso, events] of Object.entries(TIDE_TIMES)) {
        expect(events.length, `${iso}`).toBeGreaterThanOrEqual(2);
        expect(events.length, `${iso}`).toBeLessThanOrEqual(4);
        for (const e of events) {
          if (e.height !== null) {
            expect(e.height, `${iso} : hauteur aberrante`).toBeGreaterThanOrEqual(0);
            expect(e.height, `${iso} : hauteur aberrante`).toBeLessThanOrEqual(15);
          }
        }
      }
    });
  }
);

describe("tideTimesCoverageEnd", () => {
  it("rend le dernier jour réellement committé, pas le 31 décembre de la dernière année", () => {
    expect(tideTimesCoverageEnd()).toBe(LAST_COVERED);
    // Le jour rendu est servi, son lendemain ne l'est pas.
    expect(getTideTimesDay(LAST_COVERED)).not.toBeNull();
    expect(getOfflineTides(LAST_COVERED)!.days).toHaveLength(1);
  });
});

describe("getTideTimesDay", () => {
  it("jour couvert → événements, jour hors données → null", () => {
    expect(getTideTimesDay("2026-06-15")).not.toBeNull();
    expect(getTideTimesDay("2027-06-15")).not.toBeNull();
    expect(getTideTimesDay("2025-06-15")).toBeNull();
    expect(getTideTimesDay("2028-06-15")).toBeNull();
    expect(TIDE_TIMES_YEARS).toEqual([2026, 2027]);
  });
});

describe("getOfflineTides", () => {
  it("jour couvert : aujourd'hui + lendemain", () => {
    const tides = getOfflineTides("2026-06-15")!;
    expect(tides.port).toBe("Saint-Malo");
    expect(tides.days.map((d) => d.date)).toEqual(["2026-06-15", "2026-06-16"]);
    expect(tides.days[0].events.length).toBeGreaterThan(0);
  });

  it("jour non couvert → null (mode dégradé)", () => {
    expect(getOfflineTides("2025-06-15")).toBeNull();
    expect(getOfflineTides("2028-06-15")).toBeNull();
  });

  it("passage d'année : le 31 décembre 2026 enchaîne sur le 1er janvier 2027", () => {
    const tides = getOfflineTides("2026-12-31")!;
    expect(tides.days.map((d) => d.date)).toEqual(["2026-12-31", "2027-01-01"]);
    // Le soir du réveillon, la prochaine marée affichée est la première de 2027.
    expect(upcomingTides(tides, 23 * 60 + 59)[0].time).toBe(
      TIDE_TIMES_2027["2027-01-01"][0].time
    );
    expect(getOfflineTides("2027-01-01")!.days[0].events.length).toBeGreaterThan(0);
  });

  it("dernier jour couvert : lendemain absent → un seul jour, pas de crash", () => {
    const tides = getOfflineTides(LAST_COVERED)!;
    expect(tides.days.map((d) => d.date)).toEqual([LAST_COVERED]);
  });
});

describe("upcomingTides", () => {
  it("écarte les marées déjà passées et garde les 2 suivantes", () => {
    const data = getOfflineTides("2026-06-15")!;
    const events = data.days[0].events;
    const secondMins = toMinutes(events[1].time);

    // On se place juste après la 2e marée du jour.
    const result = upcomingTides(data, secondMins + 1);

    expect(result).toHaveLength(2);
    expect(result[0].time).toBe(events[2].time);
    // Aucune marée retournée ne doit être antérieure à "maintenant"...
    expect(toMinutes(result[0].time)).toBeGreaterThan(secondMins);
  });

  it("en fin de journée, déborde sur le lendemain", () => {
    const data = getOfflineTides("2026-06-15")!;
    const result = upcomingTides(data, 23 * 60 + 59);

    expect(result.length).toBeGreaterThan(0);
    // Ces marées viennent forcément de days[1].
    const tomorrow = data.days[1].events.map((e) => e.time);
    expect(tomorrow).toContain(result[0].time);
  });

  it("dernier jour couvert, sans lendemain : ne crashe pas", () => {
    const data = getOfflineTides(LAST_COVERED)!;
    expect(() => upcomingTides(data, 23 * 60 + 59)).not.toThrow();
    expect(upcomingTides(data, 23 * 60 + 59)).toEqual([]);
  });

  it("données absentes → liste vide", () => {
    expect(upcomingTides(null, 600)).toEqual([]);
  });
});

describe("allTodayTides", () => {
  it("rend toutes les marées du jour, passées comprises", () => {
    const data = getOfflineTides("2026-06-15")!;
    expect(allTodayTides(data)).toHaveLength(data.days[0].events.length);
  });

  it("données absentes → liste vide", () => {
    expect(allTodayTides(null)).toEqual([]);
  });
});

describe("timeToMinutes", () => {
  it("parse le format HHhMM, rejette le reste", () => {
    expect(timeToMinutes("04h05")).toBe(245);
    expect(timeToMinutes("00h00")).toBe(0);
    expect(timeToMinutes("23h59")).toBe(1439);
    expect(timeToMinutes("4:05")).toBeNull();
    expect(timeToMinutes("")).toBeNull();
  });
});
