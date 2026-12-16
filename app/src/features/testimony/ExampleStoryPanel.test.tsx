import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ExampleStoryPanel } from "./ExampleStoryPanel";
import { LocaleProvider } from "../../i18n/LocaleProvider";
import type { ExampleStoryFile, TestimonySegment } from "./types";

// Story files keep the wizard's titles and questions in English; the page translates them.
const story: ExampleStoryFile = {
  videoId: "v",
  title: "עדות",
  generatedAt: "",
  language: "Hebrew",
  dir: "rtl",
  sections: [
    {
      key: "scene",
      slug: "scene",
      title: "Setting the scene",
      answers: [{ key: "a", label: "What time period does this story cover?", answer: "סבתא", sourceSegmentIds: ["s1"] }],
    },
  ],
  events: [],
};
const segments: TestimonySegment[] = [
  { id: "s1", title: "ילדות", summary: "", keySubjects: [], startTime: 75, endTime: 90 },
];

function renderPanel(locale: "en" | "he") {
  return render(
    <MemoryRouter>
      <LocaleProvider locale={locale}>
        <ExampleStoryPanel story={story} segments={segments} colorFor={() => "#000"} segmentHref={() => "/x"} />
      </LocaleProvider>
    </MemoryRouter>
  );
}

describe("ExampleStoryPanel", () => {
  it("shows section titles and questions in Hebrew on the Hebrew site", () => {
    renderPanel("he");
    expect(screen.getByText("שאלות מרכזיות")).toBeInTheDocument();
    expect(screen.getByText("מהי תקופת הזמן בה מתרחש הסיפור?")).toBeInTheDocument();
    expect(screen.queryByText("Setting the scene")).not.toBeInTheDocument();
    expect(screen.queryByText("What time period does this story cover?")).not.toBeInTheDocument();
    const chip = screen.getByRole("link", { name: /ילדות/ });
    expect(chip.getAttribute("title")).toMatch(/^צפייה מ-/);
  });

  it("keeps English on the English site", () => {
    renderPanel("en");
    expect(screen.getByText("Setting the scene")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ילדות/ }).getAttribute("title")).toMatch(/^Watch from /);
  });
});
