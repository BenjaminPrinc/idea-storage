/** Validates the example, exercises the logic and generates the JSON Schema. */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { z } from "zod";
import { IdeaFile, Idea, SectionDefinition } from "../src/model/schema";
import { SECTION_CATALOG, STANDARD_TEMPLATE } from "../src/model/templates";
import {
  commit, compareForImport, createIdea, exportIdea, iceScore, parseIdeaFile, progress,
} from "../src/model/logic";

const text = readFileSync("examples/regionale-gemuesekiste.idea.json", "utf8");
const parsed = parseIdeaFile(text);
assert.ok(parsed.ok, JSON.stringify(parsed));
assert.equal(parsed.file.kind, "idea");
const example = parsed.file.kind === "idea" ? parsed.file.idea : null!;
assert.equal(iceScore(example.rating), 6.7);
assert.deepEqual(progress(example), { filled: 6, total: 7 });
console.log("example valid, ICE", iceScore(example.rating), "progress", progress(example));

// Rejections
const bad = (mut: (d: any) => void) => { const d = JSON.parse(text); mut(d); return parseIdeaFile(JSON.stringify(d)); };
assert.equal(parseIdeaFile("<xml/>").ok, false);
assert.equal(bad((d) => (d.formatVersion = 2)).ok === false && (bad((d) => (d.formatVersion = 2)) as any).reason, "newer-version");
assert.equal(bad((d) => (d.idea.evil = "<script>")).ok, false);                       // unknown key
assert.equal(bad((d) => (d.idea.revision = 9)).ok, false);                            // revision vs history
assert.equal(bad((d) => (d.idea.sections[3].content.rows[0].cells.x = "y")).ok, false); // unknown column
assert.equal(bad((d) => (d.idea.title = "x".repeat(500))).ok, false);                 // limit
assert.equal(bad((d) => (d.idea.assumptions[0].sectionId = crypto.randomUUID())).ok, false);
assert.equal(bad((d) => (d.idea.color = "red; background:url(x)")).ok, false);         // not in palette
assert.equal(bad((d) => (d.idea.color = "teal")).ok, true);
console.log("rejections ok");

// Create, change, export, re-import
const ben = { id: crypto.randomUUID(), name: "Ben" };
const sarah = { id: crypto.randomUUID(), name: "Sarah" };
let idea = createIdea(STANDARD_TEMPLATE, ben, "Werkzeugverleih im Wohnhaus");
idea = commit({ ...idea, pitch: "Gemeinsam genutzte Werkzeuge im Keller." }, ben, "updated", "pitch");
Idea.parse(idea);
const roundTrip = parseIdeaFile(JSON.stringify(exportIdea(idea, ben)));
assert.ok(roundTrip.ok);
assert.deepEqual(progress(idea), { filled: 1, total: 7 });

// Divergence detection
const benCopy = commit(idea, ben, "updated", "features");
const sarahCopy = commit(idea, sarah, "updated", "target-group");
assert.equal(compareForImport(undefined, idea), "new");
assert.equal(compareForImport(idea, idea), "identical");
assert.equal(compareForImport(idea, benCopy), "incoming-newer");
assert.equal(compareForImport(benCopy, idea), "local-newer");
assert.equal(compareForImport(benCopy, sarahCopy), "diverged");
assert.equal(benCopy.revision, sarahCopy.revision); // same number, different content
console.log("import decisions ok");

// Every example file must stay importable
for (const name of readdirSync("examples").filter((n) => n.endsWith(".idea.json"))) {
  const result = parseIdeaFile(readFileSync(`examples/${name}`, "utf8"));
  assert.ok(result.ok, `${name}: ${JSON.stringify(result)}`);
}
console.log("all examples valid");

// Section catalog: valid definitions, keys unique across all groups
const catalogKeys = SECTION_CATALOG.flatMap((g) => g.sections.map((s) => SectionDefinition.parse(s).key));
assert.equal(new Set(catalogKeys).size, catalogKeys.length);
console.log("section catalog ok,", catalogKeys.length, "sections");

mkdirSync("schema", { recursive: true });
const jsonSchema = z.toJSONSchema(IdeaFile, { target: "draft-2020-12" });
writeFileSync("schema/idea-file.schema.json", JSON.stringify(jsonSchema, null, 2) + "\n");
console.log("JSON Schema written");
