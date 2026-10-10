import { createAuditService } from "../../server/services/audit";

describe("audit service", () => {
  it("persists an immutable operation through its repository", async () => {
    const write = jest.fn().mockResolvedValue(undefined);
    const service = createAuditService({ write });
    const operation = {
      type: "delete" as const,
      path: "user-1/report.pdf",
      metadata: {},
    };

    await service.record(operation);
    expect(write).toHaveBeenCalledWith(operation);
  });
});
