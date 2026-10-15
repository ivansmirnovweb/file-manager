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
  getDriveUsedBytes,
  moveDriveToTrash,
  removeTrashedDrive,
  restoreDriveFromTrash,
} from "./drives.storage";
import { isUniqueDriveNameError } from "./helpers/isUniqueDriveNameError";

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
      const usedBytes = await getDriveUsedBytes(ownerId, drive.id);

      return toDrive(drive, usedBytes);
    }),
  );
};

export const createUserDrive = async (
  ownerId: string,
  data: CreateDriveInput,
): Promise<Drive> => {
  let drive: DriveRecord;

  try {
    drive = await createDriveRecord(ownerId, data.name);
  } catch (error) {
    if (isUniqueDriveNameError(error)) {
      throw new DriveAlreadyExistsError();
    }

    throw error;
  }

  try {
    await createDriveDirectory(ownerId, drive.id);
  } catch (error) {
    await deleteDriveRecord(drive.id, ownerId);
    throw error;
  }

  return toDrive(drive, 0);
};

export const deleteUserDrive = async (
  id: string,
  ownerId: string,
): Promise<void> => {
  const drive = await findDriveById(id, ownerId);

  if (!drive) {
    throw new DriveNotFoundError();
  }

  const trashPath = await moveDriveToTrash(ownerId, drive.id);

  try {
    const deleted = await deleteDriveRecord(id, ownerId);

    if (!deleted) {
      throw new DriveNotFoundError();
    }
  } catch (error) {
    if (trashPath !== undefined) {
      await restoreDriveFromTrash(ownerId, drive.id, trashPath);
    }

    throw error;
  }

  if (trashPath !== undefined) {
    await removeTrashedDrive(trashPath);
  }
};
