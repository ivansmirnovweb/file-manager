import type { operations } from "../database/schema";

type AuditOperation = typeof operations.$inferInsert;

export interface AuditRepository {
  write(operation: AuditOperation): Promise<void>;
}

export function createAuditService(repository: AuditRepository) {
  return {
    async record(operation: AuditOperation) {
      await repository.write(operation);
    },
  };
}
