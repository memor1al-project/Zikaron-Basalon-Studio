// Read-only scope only — never request broader Drive access than this needs.
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly";

import { DriveError, driveErrorFromGis, driveErrorFromStatus } from "./driveErrors";

export { DriveError, driveErrorMessage } from "./driveErrors";
export type { DriveErrorCode } from "./driveErrors";

interface CachedToken {
  token: string;
  expiresAt: number;
}

let cachedToken: CachedToken | null = null;

/** Refresh a minute before Google says the token dies, so a request never races the expiry. */
const EXPIRY_MARGIN_MS = 60_000;

export function clearDriveToken(): void {
  cachedToken = null;
}

/**
 * Uses a plain Google Identity Services token client, deliberately
 * SEPARATE from Firebase Auth's signInWithPopup. Reusing Firebase's `auth`
 * object for this (via GoogleAuthProvider.addScope + signInWithPopup) was
 * tried first, but the popup handshake caused Firebase's onAuthStateChanged
 * to transiently emit a null/changed user, which bounced the app's route
 * guards back through /sign-in. A standalone GIS token request never
 * touches the app's auth session, so it can't cause that.
 *
 * Google access tokens last about an hour, so the cached one carries an expiry.
 */
export async function requestDriveAccessToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.token;
  cachedToken = null;

  const clientId = import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID;
  if (!clientId) throw new DriveError("not-configured", "Google Drive isn't configured (missing VITE_GOOGLE_OAUTH_CLIENT_ID)");

  await waitForGoogleIdentityServices();

  return new Promise((resolve, reject) => {
    // @ts-expect-error — google.accounts.oauth2 comes from the GIS script, not typed here
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (resp: { access_token?: string; error?: string; expires_in?: number | string }) => {
        if (resp.error || !resp.access_token) {
          reject(driveErrorFromGis(resp.error));
          return;
        }
        const seconds = Number(resp.expires_in) > 0 ? Number(resp.expires_in) : 3600;
        cachedToken = { token: resp.access_token, expiresAt: Date.now() + seconds * 1000 - EXPIRY_MARGIN_MS };
        resolve(resp.access_token);
      },
      error_callback: (err: { type?: string }) => {
        reject(driveErrorFromGis(err.type ?? "popup_closed"));
      },
    });
    client.requestAccessToken();
  });
}

function waitForGoogleIdentityServices(): Promise<void> {
  // @ts-expect-error — see above
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      // @ts-expect-error — see above
      if (window.google?.accounts?.oauth2) {
        clearInterval(timer);
        resolve();
      } else if (Date.now() - started > 8000) {
        clearInterval(timer);
        reject(new DriveError("library-timeout", "Google's sign-in library didn't load in time"));
      }
    }, 100);
  });
}

export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
  isFolder: boolean;
  sizeBytes?: number;
}

const FOLDER_MIME = "application/vnd.google-apps.folder";
// Google-native docs (Sheets/Docs/Slides/...) need a separate export
// endpoint, not alt=media — out of scope for Phase 0/1, so they're hidden
// from the file list rather than shown as unusable.
const OTHER_GOOGLE_NATIVE_PREFIX = "application/vnd.google-apps.";

export async function listDriveFolder(token: string, folderId: string): Promise<{ folderName: string; items: DriveItem[] }> {
  const [meta, children] = await Promise.all([
    folderId === "root"
      ? Promise.resolve({ name: "My Drive" })
      : driveFetch(token, `/files/${folderId}?fields=name`).then((r) => r.json()),
    driveFetch(
      token,
      `/files?q=${encodeURIComponent(`'${folderId}' in parents and trashed = false`)}&fields=files(id,name,mimeType,size)&pageSize=200&orderBy=folder,name`
    ).then((r) => r.json()),
  ]);

  const items: DriveItem[] = (children.files ?? [])
    .filter((f: { mimeType: string }) => f.mimeType === FOLDER_MIME || !f.mimeType.startsWith(OTHER_GOOGLE_NATIVE_PREFIX))
    .map((f: { id: string; name: string; mimeType: string; size?: string }) => ({
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      isFolder: f.mimeType === FOLDER_MIME,
      sizeBytes: f.size ? Number(f.size) : undefined,
    }));

  return { folderName: meta.name, items };
}

export async function downloadDriveFile(token: string, fileId: string): Promise<Blob> {
  const res = await driveFetch(token, `/files/${fileId}?alt=media`);
  return res.blob();
}

const objectUrlCache = new Map<string, Promise<string>>();

/** Downloads once and caches the object URL, so a re-rendered card doesn't refetch. */
export function getDriveObjectUrl(fileId: string): Promise<string> {
  let pending = objectUrlCache.get(fileId);
  if (!pending) {
    pending = requestDriveAccessToken()
      .then((token) => downloadDriveFile(token, fileId))
      .then((blob) => URL.createObjectURL(blob));
    objectUrlCache.set(fileId, pending);
    // A failure must not stick: drop it so the next render tries again.
    pending.catch(() => {
      if (objectUrlCache.get(fileId) === pending) objectUrlCache.delete(fileId);
    });
  }
  return pending;
}

/**
 * Calls Drive; if the token was rejected (expired or revoked) it asks for a fresh one
 * and retries once.
 */
async function driveFetch(token: string, path: string): Promise<Response> {
  try {
    return await driveFetchOnce(token, path);
  } catch (err) {
    if (err instanceof DriveError && err.code === "expired") {
      clearDriveToken();
      const fresh = await requestDriveAccessToken();
      return driveFetchOnce(fresh, path);
    }
    throw err;
  }
}

async function driveFetchOnce(token: string, path: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`https://www.googleapis.com/drive/v3${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new DriveError("network", "Couldn't reach Google Drive");
  }
  if (!res.ok) throw driveErrorFromStatus(res.status);
  return res;
}
