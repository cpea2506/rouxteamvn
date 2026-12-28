import { expect, test } from "bun:test";
import { anchorOf, marksIn, readMarks, toggledMark } from "../src/lib/reader-marks.ts";

test.each([null, "", "{", "null", "7", '{"a":1}'])("reads %p as no marks", (saved) => {
    expect(readMarks(saved).size).toBe(0);
});

test("keeps the names and drops the rest of an old value", () => {
    expect([...readMarks('["a", 1, null, "b", "a"]')]).toEqual(["a", "b"]);
});

test("marks a case and takes the mark away again", () => {
    const marked = toggledMark(readMarks('["a"]'), "b");

    expect(marked).toBe('["a","b"]');
    expect(toggledMark(readMarks(marked), "a")).toBe('["b"]');
});

test.each([
    { favourites: ["fb-f1", "sb-c2"], learned: ["eo-3"] },
    { favourites: ["fb-f1"], learned: [] },
    { favourites: [], learned: ["eo-3"] },
])("%j travel in a link and back", (marks) => {
    expect(marksIn(anchorOf(marks))).toEqual(marks);
    // Some messengers leave a sign at the end out of a link.
    expect(anchorOf(marks)).toMatch(/\w$/);
});

test.each(["", "fb-f1", "marks", "marks=<b>", "marks=a;b;c"])("%p holds no marks", (anchor) => {
    expect(marksIn(anchor)).toBeUndefined();
});
