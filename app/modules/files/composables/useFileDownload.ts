import { getFileDownload } from "../api";

export const useFileDownload = () => {
  const downloadFileToComputer = async (
    driveId: string,
    fileId: string,
    name: string,
  ): Promise<void> => {
    const blob = await getFileDownload(driveId, fileId);
    const url = URL.createObjectURL(blob);
    try {
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };
  return { downloadFileToComputer };
};
