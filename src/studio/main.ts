import { mount } from "svelte";
import "../styles/app.scss";
import "./editor.scss";
import { startScrollMemory } from "../lib/scroll.ts";
import Studio from "./Studio.svelte";

const target = document.getElementById("app");

if (!target) {
    throw new Error("Missing #app mount point");
}

// A lesson asks for its place as it opens, so the memory starts first.
startScrollMemory();

export default mount(Studio, { target });
