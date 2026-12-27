"use server";

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { revalidatePath } from "next/cache";
import {
  SUMMER_PERIODS,
  getPeriodDates,
  type SummerPeriod,
} from "@/lib/summer-priorities";
import {
  getSummerSnapshot,
  checkPriorityToReserve,
  getFamilyHeadByName,
} from "@/lib/summer-state";
import { SUMMER_CHOICE_FREEDOM } from "@/lib/config";
import type { FamilyName } from "@/lib/families";
import { requireAuthUser } from "@/lib/supabase/auth";
import { friendlyDbError } from "@/lib/db-errors";

type ReserveResult =
  | {
      ok: true;
      autoAssigned: boolean;
      /** Famille restante dont l'attribution automatique a échoué. */
      autoAssignFailedFor?: FamilyName;
    }
  | { ok: false; error: string };

/**
 * Server Action : réserve une période d'été pour la famille de l'utilisateur.
 *
 * Toute la logique côté serveur (autorité) :
 * - Auth + récupération du profil
 * - Permission (chef de famille sauf si SUMMER_CHOICE_FREEDOM=true)
 * - Validation de la priorité (les familles plus prioritaires ont-elles pické ?)
 * - Validation que la période est encore libre
 * - Insert du booking
 * - Auto-assignment de la 3e famille si on est à 2/3 prises
 */
export async function reservePlaceholder(
  year: number,
  periodId: number
): Promise<ReserveResult> {
  
  // 1. Auth (middleware a déjà validé le JWT, on lit juste le cookie)
  const user = await requireAuthUser();
  const supabase = await createClient();

  // 2. Profil + famille
  const { data: profile } = await supabase
    .from("users")
    .select("family_id, is_family_head, families(name)")
    .eq("id", user.id)
    .single();
  if (!profile) return { ok: false, error: "Profil introuvable." };

  // @ts-ignore
  const myFamilyName: FamilyName | undefined = profile.families?.name;
  if (!myFamilyName) {
    return { ok: false, error: "Famille introuvable." };
  }

  // 3. Permission : seul le chef de famille peut, sauf si freedom flag activé
  if (!SUMMER_CHOICE_FREEDOM && !profile.is_family_head) {
    return {
      ok: false,
      error:
        "Seul le chef de famille peut réserver une période d'été pour la famille.",
    };
  }

  // 4. Période demandée
  const period = SUMMER_PERIODS.find((p) => p.id === periodId);
  if (!period) {
    return { ok: false, error: "Période d'été invalide." };
  }

  // 5. Snapshot actuel de l'été (qui a pris quoi)
  const snapshot = await getSummerSnapshot(year);

  // 6. Validation priorité
  const priorityError = checkPriorityToReserve(myFamilyName, snapshot);
  if (priorityError) {
    return { ok: false, error: priorityError };
  }

  // 7. La période demandée doit être encore libre
  const periodState = snapshot.periods[periodId as 1 | 2 | 3];
  if (periodState.state !== "free") {
    return {
      ok: false,
      error: `Cette période est déjà réservée par ${periodState.familyName}.`,
    };
  }

  // 8. La famille ne doit pas déjà avoir une période cette année (sécurité)
  if (snapshot.pickedFamilies.includes(myFamilyName)) {
    return {
      ok: false,
      error: `${myFamilyName} a déjà choisi une période cet été.`,
    };
  }

  // 9. Insert booking
  const { start, end } = getPeriodDates(year, period);
  const { error: insertError } = await supabase.from("bookings").insert({
    start_date: start,
    end_date: end,
    family_id: profile.family_id,
    created_by: user.id,
    status: "approved",
    note: `Réservation prioritaire été ${year} - ${period.label}`,
    is_admin_created: false,
  });

  if (insertError) {
    // Deux familles cliquent quasi simultanément sur la même période → la
    // contrainte EXCLUDE tranche la course côté base (23P01), là où la
    // validation applicative en 7/8 ci-dessus peut laisser passer.
    return { ok: false, error: friendlyDbError(insertError, "booking") };
  }

  // 10. Auto-assignment : on re-snapshot pour voir l'état après notre insert
  const after = await getSummerSnapshot(year);
  let autoAssigned = false;
  let autoAssignFailedFor: FamilyName | undefined;

  if (after.remainingFamilies.length === 1) {
    // Une seule famille n'a pas pické → on lui attribue la période restante
    const lastFamily = after.remainingFamilies[0];
    const freePeriod = (
      [1, 2, 3] as const
    ).find((id) => after.periods[id].state === "free");

    if (freePeriod) {
      const lastPeriod = SUMMER_PERIODS.find((p) => p.id === freePeriod)!;
      const assignError = await assignLastPeriod(year, lastPeriod, lastFamily);
      if (assignError) {
        // On ne rollback pas notre booking : la famille restante peut encore
        // choisir elle-même. Mais on le dit, au lieu d'échouer en silence.
        console.error(
          `[été ${year}] attribution automatique de ${lastPeriod.label} à ${lastFamily} :`,
          assignError
        );
        autoAssignFailedFor = lastFamily;
      } else {
        autoAssigned = true;
      }
    }
  }

  revalidatePath("/dashboard/calendrier");
  revalidatePath("/dashboard");

  return { ok: true, autoAssigned, autoAssignFailedFor };
}

/**
 * Attribue la dernière période libre à la famille restante, au nom de son chef.
 * Renvoie l'erreur, ou null si c'est fait.
 *
 * ⚠️ Client service-role : la RLS interdit à un membre d'insérer un séjour pour
 * une AUTRE famille (sauf admin calendrier). À n'appeler qu'après les contrôles
 * de reservePlaceholder ; ne pas exporter (ce serait une Server Action publique).
 */
async function assignLastPeriod(
  year: number,
  period: SummerPeriod,
  familyName: FamilyName
): Promise<unknown | null> {
  const headInfo = await getFamilyHeadByName(familyName);
  if (!headInfo) return "aucun chef de famille";

  const { start, end } = getPeriodDates(year, period);
  try {
    const { error } = await createServiceClient().from("bookings").insert({
      start_date: start,
      end_date: end,
      family_id: headInfo.familyId,
      created_by: headInfo.headUserId,
      status: "approved",
      note: `Attribution automatique été ${year} - ${period.label} (dernière période disponible)`,
      is_admin_created: false,
    });
    return error;
  } catch (error) {
    return error; // variables d'environnement manquantes
  }
}
