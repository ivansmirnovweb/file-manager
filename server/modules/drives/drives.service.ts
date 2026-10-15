import { randomUUID } from "node:crypto";
import type { CreateDriveInput } from "#shared/schemas/drives";
import type { Drive } from "#shared/types/drives";

import {
  createDrive as createDriveRecord,
  deleteDrive as deleteDriveRecord,
  findDriveById,
  findDrivesByOwner,
} from "./drives.repository";
import {
  createDriveDirectory,
  moveDriveToTrash,
  removeTrashedDrive,
} from "./drives.storage";
import { isUniqueDriveNameError } from "./helpers/isUniqueDriveNameError";
import { getMetadataUsedBytes } from "../files/files.repository";
import { withDriveLock } from "./drives.queue";

type DriveRecord = Awaited<ReturnType<typeof createDriveRecord>>;

export class DriveNotFoundError extends Error {
  constructor() {
    super("Drive not found");
    this.name = "DriveNotFoundError";
  }
}

export class DriveAlreadyExistsError extends Error {
  constructor() {
    super("Drive with this name already exists");
    this.name = "DriveAlreadyExistsError";
  }
}

const toDrive = (drive: DriveRecord, usedBytes: number): Drive => ({
  id: drive.id,
  name: drive.name,
  capacity: drive.capacity,
  usedBytes,
  createdAt: drive.createdAt.toISOString(),
});

export const listUserDrives = async (ownerId: string): Promise<Drive[]> => {
  const records = await findDrivesByOwner(ownerId);

  return Promise.all(
    records.map(async (drive) => {
      const usedBytes = await getMetadataUsedBytes(drive.id);

      return toDrive(drive, usedBytes);
    }),
  );
};

export const createUserDrive = async (
  ownerId: string,
  data: CreateDriveInput,
): Promise<Drive> => {
  let drive: DriveRecord;
  const id = randomUUID();
  await createDriveDirectory(ownerId, id);

  try {
    drive = await createDriveRecord(ownerId, data.name, id);
  } catch (error) {
    if (isUniqueDriveNameError(error)) {
      throw new DriveAlreadyExistsError();
    }

    throw error;
  }

  return toDrive(drive, 0);
};

export const deleteUserDrive = async (
  id: string,
  ownerId: string,
): Promise<void> =>
  withDriveLock(id, async () => {
    const drive = await findDriveById(id, ownerId);

    if (!drive) {
      throw new DriveNotFoundError();
    }

    // Commit first: a crash or ambiguous COMMIT must never hide an accessible drive.
    const deleted = await deleteDriveRecord(id, ownerId);
    if (!deleted) {
      throw new DriveNotFoundError();
    }
    try {
      const trashPath = await moveDriveToTrash(ownerId, drive.id);
      await removeTrashedDrive(trashPath);
    } catch {
      console.warn("Deferred storage cleanup for a deleted drive");
    }
  });
