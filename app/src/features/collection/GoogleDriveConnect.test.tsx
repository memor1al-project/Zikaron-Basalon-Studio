import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../../lib/storage/driveApi", async () => {
  const errors = await import("../../lib/storage/driveErrors");
  return {
    requestDriveAccessToken: vi.fn(async () => "tok"),
    listDriveFolder: vi.fn(),
    downloadDriveFile: vi.fn(),
    driveErrorMessage: errors.driveErrorMessage,
  };
});

import { GoogleDriveConnect } from "./GoogleDriveConnect";
import { listDriveFolder, requestDriveAccessToken } from "../../lib/storage/driveApi";
import { DriveError } from "../../lib/storage/driveErrors";

const items = [
  { id: "d1", name: "Sub", mimeType: "application/vnd.google-apps.folder", isFolder: true },
  { id: "f1", name: "a.jpg", mimeType: "image/jpeg", isFolder: false, sizeBytes: 1 },
  { id: "f2", name: "b.pdf", mimeType: "application/pdf", isFolder: false, sizeBytes: 2 },
  { id: "f3", name: "c.mp3", mimeType: "audio/mpeg", isFolder: false },
];

async function connect() {
  const onSelected = vi.fn();
  render(<GoogleDriveConnect onSelected={onSelected} onCancel={() => {}} />);
  await userEvent.click(screen.getByRole("button", { name: "Connect Google Drive" }));
  await screen.findByText("a.jpg");
  return onSelected;
}

beforeEach(() => {
  vi.mocked(requestDriveAccessToken).mockResolvedValue("tok");
  vi.mocked(listDriveFolder).mockResolvedValue({ folderName: "My Drive", items });
});

describe("GoogleDriveConnect", () => {
  it("offers the whole folder when nothing is ticked", async () => {
    const onSelected = await connect();
    await userEvent.click(screen.getByRole("button", { name: "Use this whole folder" }));
    const [, files, folderId, fileIds] = onSelected.mock.calls[0];
    expect(files.map((f: { name: string }) => f.name)).toEqual(["a.jpg", "b.pdf", "c.mp3"]);
    expect(folderId).toBe("root");
    expect(fileIds).toBeUndefined();
  });

  it("adds only the ticked files and reports their ids", async () => {
    const onSelected = await connect();
    await userEvent.click(screen.getByRole("checkbox", { name: "a.jpg" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "c.mp3" }));
    await userEvent.click(screen.getByRole("button", { name: "Add 2 selected files" }));
    const [conn, files, folderId, fileIds] = onSelected.mock.calls[0];
    expect(conn.providerId).toBe("google-drive");
    expect(files.map((f: { ref: { id: string } }) => f.ref.id)).toEqual(["f1", "f3"]);
    expect(folderId).toBe("root");
    expect(fileIds).toEqual(["f1", "f3"]);
  });

  it("clears the selection when navigating into a folder", async () => {
    await connect();
    await userEvent.click(screen.getByRole("checkbox", { name: "a.jpg" }));
    expect(screen.getByRole("button", { name: "Add 1 selected file" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Sub/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Use this whole folder" })).toBeInTheDocument());
  });

  it("shows a friendly message when connecting fails", async () => {
    vi.mocked(requestDriveAccessToken).mockRejectedValue(new DriveError("popup-blocked"));
    render(<GoogleDriveConnect onSelected={() => {}} onCancel={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Connect Google Drive" }));
    expect(await screen.findByText(/Allow pop-ups/)).toBeInTheDocument();
  });
});
