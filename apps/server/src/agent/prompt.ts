// Nonna's system prompt: persona, rules and the codemode habit. Lives in AGENTS.md next to this file.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const PERSONA = readFileSync(resolve(import.meta.dir, "AGENTS.md"), "utf8").trim();

export function systemPrompt(): string {
  return PERSONA;
}
