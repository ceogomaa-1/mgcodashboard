export const REPORT_BUCKET = "client-reports";
export const REPORT_SIZE_LIMIT = 25 * 1024 * 1024;

const formats: Record<string, string> = {
  csv: "text/csv", pdf: "application/pdf", png: "image/png", jpg: "image/jpeg",
  jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
};
export const reportMimeTypes = [...new Set(Object.values(formats))];
export const reportAccept = Object.keys(formats).map(extension => "." + extension).join(",");

export function reportMimeType(name: string, type: string) {
  const extension = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  if (extension && Object.hasOwn(formats, extension)) return formats[extension];
  return type.startsWith("image/") && reportMimeTypes.includes(type) ? type : null;
}

export type SharedReport = {
  id: string;
  file_name: string;
  created_at: string;
  download_url: string | null;
};
