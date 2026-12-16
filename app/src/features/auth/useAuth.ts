import { useEffect, useState } from "react";
import {
  GoogleAuthProvider,
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { auth, firebaseConfigured } from "../../lib/firebase";

const EMAIL_LINK_STORAGE_KEY = "zikaron-email-for-signin";

export interface AuthState {
  user: User | null;
  loading: boolean;
}

export function useAuth(): AuthState {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(firebaseConfigured);

  useEffect(() => {
    if (!auth) return;
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  return { user, loading };
}

function requireAuth() {
  if (!auth) throw new Error("Firebase is not configured — see app/.env.example");
  return auth;
}

export async function signInWithGoogle(): Promise<void> {
  const provider = new GoogleAuthProvider();
  await signInWithPopup(requireAuth(), provider);
}

export async function sendEmailSignInLink(email: string): Promise<void> {
  // Back to this page (with its /he prefix, if any) but without a previous link's query,
  // so an old one-time code can't ride along into the new link.
  await sendSignInLinkToEmail(requireAuth(), email, {
    url: `${window.location.origin}${window.location.pathname}`,
    handleCodeInApp: true,
  });
  window.localStorage.setItem(EMAIL_LINK_STORAGE_KEY, email);
}

/** True when the page was opened from an emailed sign-in link. */
export function isEmailSignInLink(href: string = window.location.href): boolean {
  return Boolean(auth) && isSignInWithEmailLink(auth!, href);
}

/** The address the link was requested for, if it was requested in this browser. */
export function storedEmailForSignIn(): string | null {
  return window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY);
}

// A link's code works once. React's StrictMode runs effects twice in development, so a
// second call for the same link joins the first instead of failing with "already used".
let inFlight: { href: string; promise: Promise<void> } | null = null;

/**
 * Finishes signing in from an emailed link. The email must be the one the link was sent
 * to: Firebase checks it, which is what stops a forwarded link signing someone else in.
 */
export function completeEmailSignIn(email: string, href: string = window.location.href): Promise<void> {
  if (inFlight && inFlight.href === href) return inFlight.promise;
  const promise = signInWithEmailLink(requireAuth(), email.trim(), href).then(
    () => {
      window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
    },
    (error: unknown) => {
      // Let a corrected email try again.
      inFlight = null;
      throw error;
    }
  );
  inFlight = { href, promise };
  return promise;
}

/** Test hook: forget a link attempt between tests. */
export function resetEmailSignInForTests(): void {
  inFlight = null;
}

/** One sentence for a failed email-link step, in English (pass it through t). */
export function emailLinkErrorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? "";
  switch (code) {
    case "auth/invalid-action-code":
    case "auth/expired-action-code":
      return "This sign-in link has expired or was already used. Send yourself a new one below.";
    case "auth/invalid-email":
    case "auth/missing-email":
      return "That isn't the email address the link was sent to. Please check it and try again.";
    case "auth/network-request-failed":
      return "Couldn't reach the server. Check your internet connection and try again.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a few minutes and try again.";
    default:
      return "Something went wrong signing you in. Please try again.";
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(requireAuth());
}
