import type { Idea, Section, SectionDefinition } from "../model/schema";
import { SECTION_CATALOG } from "../model/templates";

const ORDER = new Map<string, number>();
const DEFINITIONS = new Map<string, SectionDefinition>();
const GROUP_OF = new Map<string, { id: string; title: string }>();
SECTION_CATALOG.forEach((group) =>
  group.sections.forEach((def) => {
    ORDER.set(def.key, ORDER.size);
    DEFINITIONS.set(def.key, def);
    GROUP_OF.set(def.key, { id: group.id, title: group.title });
  }),
);

/** Group for imported sections whose key is not in the catalog. */
export const OTHER_GROUP = { id: "other", title: "Weitere" };

export function groupOf(key: string): { id: string; title: string } {
  return GROUP_OF.get(key) ?? OTHER_GROUP;
}

/** Title of a catalog section, e.g. for history entries of removed sections. */
export function catalogTitle(key: string | undefined): string | undefined {
  return key ? DEFINITIONS.get(key)?.title : undefined;
}

const orderOf = (key: string) => ORDER.get(key) ?? Number.POSITIVE_INFINITY;

/** Inserts at its catalog position, so the page always stays sorted by group. */
export function insertSection(sections: Section[], section: Section): Section[] {
  const index = sections.findIndex((s) => orderOf(s.key) > orderOf(section.key));
  if (index === -1) return [...sections, section];
  return [...sections.slice(0, index), section, ...sections.slice(index)];
}

/** Drops links from assumptions to sections that no longer exist. */
export function pruneAssumptionLinks(idea: Idea): Idea {
  const ids = new Set(idea.sections.map((s) => s.id));
  if (idea.assumptions.every((a) => !a.sectionId || ids.has(a.sectionId))) return idea;
  return {
    ...idea,
    assumptions: idea.assumptions.map((a) => {
      if (!a.sectionId || ids.has(a.sectionId)) return a;
      const { sectionId: _removed, ...rest } = a;
      return rest;
    }),
  };
}

export function removeSection(idea: Idea, sectionId: string): Idea {
  return pruneAssumptionLinks({
    ...idea,
    sections: idea.sections.filter((s) => s.id !== sectionId),
  });
}
