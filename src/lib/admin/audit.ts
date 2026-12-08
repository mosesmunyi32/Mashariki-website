import { db } from "../db";
import type { Prisma } from "../../generated/prisma/client";
export function audit(
  actorId: string,
  entity: string,
  entityId: string,
  action: string,
  data: Prisma.InputJsonValue = {},
  tx: Prisma.TransactionClient = db,
) {
  return tx.auditLog.create({
    data: { actorType: "ADMIN", actorId, entity, entityId, action, data },
  });
}
