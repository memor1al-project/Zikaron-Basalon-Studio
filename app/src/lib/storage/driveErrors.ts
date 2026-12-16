export type DriveErrorCode =
  | "not-configured"
  | "library-timeout"
  | "popup-blocked"
  | "popup-closed"
  | "access-denied"
  | "expired"
  | "forbidden"
  | "not-found"
  | "network"
  | "unknown";

/** A Drive failure with a stable code, so the UI can explain it in the visitor's language. */
export class DriveError extends Error {
  readonly code: DriveErrorCode;
  readonly status?: number;

  constructor(code: DriveErrorCode, message?: string, status?: number) {
    super(message ?? `Google Drive error: ${code}`);
    this.name = "DriveError";
    this.code = code;
    this.status = status;
  }
}

/** Maps the error type strings Google Identity Services reports onto our codes. */
export function driveErrorFromGis(type: string | undefined): DriveError {
  switch (type) {
    case "popup_failed_to_open":
      return new DriveError("popup-blocked", type);
    case "popup_closed":
      return new DriveError("popup-closed", type);
    case "access_denied":
      return new DriveError("access-denied", type);
    default:
      return new DriveError("unknown", type ?? "Google didn't grant Drive access");
  }
}

export function driveErrorFromStatus(status: number): DriveError {
  const code: DriveErrorCode =
    status === 401 ? "expired" : status === 403 ? "forbidden" : status === 404 ? "not-found" : "unknown";
  return new DriveError(code, `Google Drive request failed (${status})`, status);
}

/** A friendly, translatable sentence for any error thrown while talking to Drive. */
export function driveErrorMessage(err: unknown, t: (text: string) => string): string {
  const code: DriveErrorCode = err instanceof DriveError ? err.code : "unknown";
  switch (code) {
    case "not-configured":
      return t("Google Drive isn't set up for this site yet.");
    case "library-timeout":
      return t("Google's sign-in couldn't load. Check your connection and try again.");
    case "popup-blocked":
      return t("Your browser blocked Google's sign-in window. Allow pop-ups for this site and try again.");
    case "popup-closed":
      return t("The Google sign-in window was closed before it finished. Please try again.");
    case "access-denied":
      return t("Google Drive access wasn't granted. Allow read-only access to connect your files.");
    case "expired":
      return t("Your Google Drive session expired. Please connect again.");
    case "forbidden":
      return t("You don't have permission to open that in Google Drive.");
    case "not-found":
      return t("That file or folder wasn't found in Google Drive. It may have been moved or deleted.");
    case "network":
      return t("Couldn't reach Google Drive. Check your internet connection and try again.");
    default:
      return t("Something went wrong with Google Drive. Please try again.");
  }
}
