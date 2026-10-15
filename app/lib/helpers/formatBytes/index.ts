const units = ["Б", "КиБ", "МиБ", "ГиБ", "ТиБ"];
const formatter = new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: 1,
});

export const formatBytes = (bytes: number): string => {
  if (bytes <= 0 || !Number.isFinite(bytes)) {
    return "0 Б";
  }

  const unitIndex = Math.min(
    Math.max(0, Math.floor(Math.log(bytes) / Math.log(1024))),
    units.length - 1,
  );

  return `${formatter.format(bytes / 1024 ** unitIndex)} ${units[unitIndex]}`;
};
