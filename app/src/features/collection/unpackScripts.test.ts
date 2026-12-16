import { describe, expect, it } from "vitest";
import { UNPACK_CMD, UNPACK_CMD_FILENAME, UNPACK_SH, UNPACK_SH_FILENAME } from "./unpackScripts";

describe("unpack scripts", () => {
  it("have the filenames the export bundle relies on", () => {
    expect(UNPACK_SH_FILENAME).toBe("unpack-story.sh");
    expect(UNPACK_CMD_FILENAME).toBe("unpack-story.cmd");
  });

  it("shell script is a strict bash script that never overwrites", () => {
    expect(UNPACK_SH.startsWith("#!/usr/bin/env bash\n")).toBe(true);
    expect(UNPACK_SH).toContain("set -euo pipefail");
    expect(UNPACK_SH).toContain("cp -Rn");
    expect(UNPACK_SH).toContain("unzip -q");
  });

  it("the template literal escaping survived: bash variables are not interpolated by JS", () => {
    expect(UNPACK_SH).toContain('${1:-}');
    expect(UNPACK_SH).toContain("${#matches[@]}");
    expect(UNPACK_SH).not.toContain("undefined");
  });

  it("the heredoc python block is balanced", () => {
    const opens = UNPACK_SH.match(/<<'PY'/g)?.length ?? 0;
    const closes = UNPACK_SH.match(/^PY$/gm)?.length ?? 0;
    expect(opens).toBe(1);
    expect(closes).toBe(1);
  });

  it("cmd script uses Expand-Archive and keeps existing files", () => {
    expect(UNPACK_CMD.startsWith("@echo off")).toBe(true);
    expect(UNPACK_CMD).toContain("Expand-Archive");
    expect(UNPACK_CMD).toContain("/D");
    expect(UNPACK_CMD).toContain("%STAGING%\\materials");
    expect(UNPACK_CMD).toContain(":failed");
  });
});
