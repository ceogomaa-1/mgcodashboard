// Some storage-js versions wrap the provider's JSON 404 in StorageUnknownError.
// Recognize only a missing object; permission and network failures remain errors.
export async function isMissingStorageObject(error: unknown): Promise<boolean> {
  if (!error || typeof error !== "object") return false;
  const value = error as { message?: string; originalError?: Response; statusCode?: string };
  if (/object not found|no such key/i.test(value.message || "")) return true;
  if (value.originalError instanceof Response) {
    try {
      const body = await value.originalError.clone().json();
      return body.code === "NoSuchKey" || (String(body.statusCode) === "404" && /object not found/i.test(body.message || ""));
    } catch { return false; }
  }
  return false;
}
