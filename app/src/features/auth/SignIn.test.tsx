import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const firebaseAuth = vi.hoisted(() => ({
  isSignInWithEmailLink: vi.fn(() => false),
  signInWithEmailLink: vi.fn(),
  sendSignInLinkToEmail: vi.fn(),
  onAuthStateChanged: vi.fn((_auth: unknown, cb: (u: unknown) => void) => {
    cb(null);
    return () => {};
  }),
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
  GoogleAuthProvider: vi.fn(),
}));
vi.mock("firebase/auth", () => firebaseAuth);
vi.mock("../../lib/firebase", () => ({ auth: {}, firebaseConfigured: true }));
vi.mock("./GalleryBackground", () => ({ GalleryBackground: () => null }));

import { SignIn } from "./SignIn";
import {
  completeEmailSignIn,
  emailLinkErrorMessage,
  resetEmailSignInForTests,
  sendEmailSignInLink,
} from "./useAuth";
import { LocaleProvider } from "../../i18n/LocaleProvider";

const KEY = "zikaron-email-for-signin";
const LINK = "http://localhost:3000/sign-in?apiKey=k&oobCode=abc&mode=signIn";

function renderSignIn(locale: "en" | "he" = "en") {
  return render(
    <LocaleProvider locale={locale}>
      <MemoryRouter initialEntries={["/sign-in"]}>
        <Routes>
          <Route path="/sign-in" element={<SignIn />} />
          <Route path="/profile" element={<p>profile page</p>} />
        </Routes>
      </MemoryRouter>
    </LocaleProvider>
  );
}

function openFromLink() {
  window.history.replaceState(null, "", LINK);
  firebaseAuth.isSignInWithEmailLink.mockImplementation(() => window.location.search.includes("oobCode"));
}

beforeEach(() => {
  vi.clearAllMocks();
  resetEmailSignInForTests();
  window.localStorage.clear();
  window.history.replaceState(null, "", "/sign-in");
  firebaseAuth.isSignInWithEmailLink.mockImplementation(() => false);
});
afterEach(() => window.history.replaceState(null, "", "/"));

describe("sendEmailSignInLink", () => {
  it("sends a link back to this page without an old link's query, and remembers the address", async () => {
    window.history.replaceState(null, "", "/he/sign-in?oobCode=old&mode=signIn");
    firebaseAuth.sendSignInLinkToEmail.mockResolvedValue(undefined);
    await sendEmailSignInLink("a@example.com");
    expect(firebaseAuth.sendSignInLinkToEmail).toHaveBeenCalledWith({}, "a@example.com", {
      url: `${window.location.origin}/he/sign-in`,
      handleCodeInApp: true,
    });
    expect(window.localStorage.getItem(KEY)).toBe("a@example.com");
  });
});

describe("completeEmailSignIn", () => {
  it("signs in once per link even when called twice (StrictMode), and forgets the stored address", async () => {
    window.localStorage.setItem(KEY, "a@example.com");
    firebaseAuth.signInWithEmailLink.mockResolvedValue({});
    await Promise.all([completeEmailSignIn("a@example.com", LINK), completeEmailSignIn("a@example.com", LINK)]);
    expect(firebaseAuth.signInWithEmailLink).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it("lets a corrected address retry after a failure", async () => {
    firebaseAuth.signInWithEmailLink
      .mockRejectedValueOnce({ code: "auth/invalid-email" })
      .mockResolvedValueOnce({});
    await expect(completeEmailSignIn("wrong@example.com", LINK)).rejects.toEqual({ code: "auth/invalid-email" });
    await completeEmailSignIn(" right@example.com ", LINK);
    expect(firebaseAuth.signInWithEmailLink).toHaveBeenLastCalledWith({}, "right@example.com", LINK);
  });
});

describe("emailLinkErrorMessage", () => {
  it.each([
    ["auth/invalid-action-code", /expired or was already used/],
    ["auth/expired-action-code", /expired or was already used/],
    ["auth/invalid-email", /isn't the email address/],
    ["auth/network-request-failed", /internet connection/],
    ["auth/too-many-requests", /Too many attempts/],
    ["auth/something-else", /Something went wrong/],
  ])("%s", (code, message) => {
    expect(emailLinkErrorMessage({ code })).toMatch(message);
  });
  it("copes with a non-Firebase error", () => {
    expect(emailLinkErrorMessage(null)).toMatch(/Something went wrong/);
  });
});

describe("SignIn page", () => {
  it("without a link, offers Google and an emailed link", () => {
    renderSignIn();
    expect(screen.getByRole("button", { name: "Continue with Google" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Email me a sign-in link" })).toBeInTheDocument();
  });

  it("is in Hebrew on the Hebrew site", () => {
    renderSignIn("he");
    expect(screen.getByRole("button", { name: "שלחו לי קישור להתחברות" })).toBeInTheDocument();
    expect(screen.queryByText("Welcome back to your story.")).not.toBeInTheDocument();
  });

  it("says when a link couldn't be sent, and lets the user try again", async () => {
    firebaseAuth.sendSignInLinkToEmail.mockRejectedValue({ code: "auth/invalid-email" });
    renderSignIn();
    await userEvent.type(screen.getByPlaceholderText("you@example.com"), "a@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Email me a sign-in link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't send the link");
    expect(screen.getByRole("button", { name: "Email me a sign-in link" })).toBeEnabled();
  });

  it("opened from a link in the same browser: signs in and clears the code from the address bar", async () => {
    openFromLink();
    window.localStorage.setItem(KEY, "a@example.com");
    firebaseAuth.signInWithEmailLink.mockResolvedValue({});
    renderSignIn();
    expect(screen.getByRole("status")).toHaveTextContent("Signing you in");
    await waitFor(() => expect(firebaseAuth.signInWithEmailLink).toHaveBeenCalledWith({}, "a@example.com", LINK));
    await waitFor(() => expect(window.location.search).toBe(""));
  });

  it("opened from a link elsewhere: asks for the address, refuses a wrong one, accepts the right one", async () => {
    openFromLink();
    firebaseAuth.signInWithEmailLink
      .mockRejectedValueOnce({ code: "auth/invalid-email" })
      .mockResolvedValueOnce({});
    renderSignIn();
    const input = screen.getByLabelText(/different browser/);
    await userEvent.type(input, "wrong@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Finish signing in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("isn't the email address");

    await userEvent.clear(screen.getByLabelText(/different browser/));
    await userEvent.type(screen.getByLabelText(/different browser/), "right@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Finish signing in" }));
    await waitFor(() =>
      expect(firebaseAuth.signInWithEmailLink).toHaveBeenLastCalledWith({}, "right@example.com", LINK)
    );
  });

  it("an expired link says so and goes back to the normal form", async () => {
    openFromLink();
    window.localStorage.setItem(KEY, "a@example.com");
    firebaseAuth.signInWithEmailLink.mockRejectedValue({ code: "auth/invalid-action-code" });
    renderSignIn();
    expect(await screen.findByRole("alert")).toHaveTextContent("expired or was already used");
    expect(screen.getByRole("button", { name: "Email me a sign-in link" })).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });
});
