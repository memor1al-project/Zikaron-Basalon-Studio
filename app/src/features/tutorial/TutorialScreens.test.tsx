import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Chapter, Face, MockApp, Node, Note, Shot, Tile } from "./TutorialScreens";

describe("tutorial building blocks", () => {
  it("Chapter renders its number, title, anchor id and optional subtitle", () => {
    const { container, rerender } = render(<Chapter n={4} title="אחסון" sub="איפה החומרים חיים" />);
    expect(container.querySelector("#ch4")).not.toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "אחסון" })).toBeInTheDocument();
    expect(screen.getByText("איפה החומרים חיים")).toBeInTheDocument();
    rerender(<Chapter n={4} title="אחסון" />);
    expect(screen.queryByText("איפה החומרים חיים")).not.toBeInTheDocument();
  });

  it("Note takes a sage variant", () => {
    const { container, rerender } = render(<Note>hello</Note>);
    expect(container.firstChild).toHaveClass("tut-note");
    expect(container.firstChild).not.toHaveClass("is-sage");
    rerender(<Note sage>hello</Note>);
    expect(container.firstChild).toHaveClass("is-sage");
  });

  it("Shot shows its caption beneath the content", () => {
    render(<Shot caption="מסך הפתיחה"><span>inner</span></Shot>);
    expect(screen.getByText("מסך הפתיחה")).toBeInTheDocument();
    expect(screen.getByText("inner")).toBeInTheDocument();
  });

  it("Face, Node and Tile show their labels", () => {
    render(
      <>
        <Face initial="א" name="אנה" on />
        <Node initial="י" name="יוסף" subject />
        <Tile glyph="PDF" name="diary.pdf" tag="יומן" />
      </>
    );
    for (const text of ["אנה", "יוסף", "diary.pdf", "יומן"]) expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("MockApp lists the rail steps it is given", () => {
    render(
      <MockApp
        steps={[
          { label: "הרשמה", state: "done" },
          { label: "איסוף", sub: "7 קבצים" },
        ]}
      >
        <p>body</p>
      </MockApp>
    );
    expect(screen.getByText("הרשמה")).toBeInTheDocument();
    expect(screen.getByText("7 קבצים")).toBeInTheDocument();
    expect(screen.getByText("body")).toBeInTheDocument();
  });
});
