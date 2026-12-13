import { describe, expect, it } from "vitest";
import { classifyDroppedFile, dropCardAnchor, partitionDroppedFiles } from "./droppedFiles";

describe("classifyDroppedFile", () => {
  it("treats a project bundle as a project, whatever the extension case", () => {
    expect(classifyDroppedFile({ name: "take.webmpc.json", type: "" })).toBe("project");
    expect(classifyDroppedFile({ name: "TAKE.JSON", type: "" })).toBe("project");
  });

  it("recognises audio by type or by an audio extension", () => {
    expect(classifyDroppedFile({ name: "kick.wav", type: "" })).toBe("audio");
    expect(classifyDroppedFile({ name: "kick", type: "audio/wav" })).toBe("audio");
    expect(classifyDroppedFile({ name: "loop.MP3", type: "" })).toBe("audio");
  });

  it("calls everything else unsupported instead of guessing", () => {
    expect(classifyDroppedFile({ name: "notes.txt", type: "text/plain" })).toBe("unsupported");
    expect(classifyDroppedFile({ name: "photo.png", type: "image/png" })).toBe("unsupported");
    expect(classifyDroppedFile({ name: "", type: "" })).toBe("unsupported");
  });

  it("keeps a file that is both named .json and typed audio as a project", () => {
    expect(classifyDroppedFile({ name: "bundle.json", type: "audio/wav" })).toBe("project");
  });
});

describe("partitionDroppedFiles", () => {
  it("splits a mixed drop without losing or duplicating a file", () => {
    const project = new File(["{}"], "take.webmpc.json", { type: "application/json" });
    const wav = new File(["RIFF"], "kick.wav", { type: "audio/wav" });
    const text = new File(["hi"], "notes.txt", { type: "text/plain" });
    const partition = partitionDroppedFiles([project, wav, text]);
    expect(partition.projects).toEqual([project]);
    expect(partition.audio).toEqual([wav]);
    expect(partition.unsupported).toEqual([text]);
    expect(partition.projects.length + partition.audio.length + partition.unsupported.length).toBe(3);
  });

  it("returns empty lists for an empty drop", () => {
    expect(partitionDroppedFiles([])).toEqual({ projects: [], audio: [], unsupported: [] });
  });
});

describe("dropCardAnchor", () => {
  it("moves the card to the bottom half when the pad is in the top half", () => {
    expect(dropCardAnchor(120, 200, 800)).toBe("bottom");
  });

  it("moves the card to the top half when the pad is in the bottom half", () => {
    expect(dropCardAnchor(500, 580, 800)).toBe("top");
  });

  it("picks the top for a pad centred in the viewport, so the card never sits on it", () => {
    expect(dropCardAnchor(370, 430, 800)).toBe("top");
  });
});
