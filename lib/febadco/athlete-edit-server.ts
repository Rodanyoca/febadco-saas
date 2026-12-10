import "server-only"
import { randomUUID } from "node:crypto"
import { requireBlock } from "./auth/server"
import { authStore } from "./auth/store"
import { createAthleteEditStore } from "./athlete-edit-store"
export const athleteEditDependencies = {
  async authorize() { return { id: (await requireBlock("AUT-SPT", "WRITE")).user.id } },
  store: createAthleteEditStore,
  async audit(userId: string, id: string, fields: string[]) {
    await authStore.append("JOURNAL_OPERATIONS", { id_operation: `OP-${randomUUID()}`, id_user: userId, action: "UPDATE_ATHLETE", type_objet: "ATHLETE", id_objet: id, date_operation: new Date().toISOString(), resultat: "SUCCES", request_id: randomUUID(), details_non_sensibles: JSON.stringify({ fields }) })
  },
}
