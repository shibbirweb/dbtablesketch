// Sizes for the memory panel (PF-02.2): binary units, one decimal under 10 (`1.5 GB`, `24 MB`).

const unitNames = ["B", "KB", "MB", "GB"] as const;
const bytesPerUnit = 1024;

export function formatBytes(bytes: number): string {
  let size = Math.max(0, bytes);
  let unitIndex = 0;
  while (size >= bytesPerUnit && unitIndex < unitNames.length - 1) {
    size /= bytesPerUnit;
    unitIndex += 1;
  }
  const unitName = unitNames[unitIndex];
  if (unitIndex === 0) {
    return `${Math.round(size)} ${unitName}`;
  }
  const rounded = size < 10 ? size.toFixed(1) : String(Math.round(size));
  return `${rounded} ${unitName}`;
}
