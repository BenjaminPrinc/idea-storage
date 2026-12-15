import type { SectionDefinition, Template } from "./schema";

/**
 * Default template. Pitch and rating are fixed fields on every idea,
 * so together with these five sections an idea has seven parts.
 */
export const STANDARD_TEMPLATE: Template = {
  id: "standard",
  name: "Standard",
  version: 1,
  sections: [
    {
      key: "features",
      title: "Hauptfunktionen",
      hint: "Was muss das Produkt können, damit es jemand nutzt?",
      type: "list",
    },
    {
      key: "use-cases",
      title: "Use-Cases",
      hint: "Wer nutzt es in welcher Situation?",
      type: "cards",
    },
    {
      key: "target-group",
      title: "Zielgruppe",
      hint: "Für wen genau ist es gedacht?",
      type: "tags",
    },
    {
      key: "competition",
      title: "Wettbewerb",
      hint: "Was nutzen die Leute heute stattdessen?",
      type: "table",
      columns: [
        { id: "name", label: "Alternative" },
        { id: "strength", label: "Stärke" },
        { id: "weakness", label: "Schwäche" },
      ],
    },
    {
      key: "open-questions",
      title: "Offene Fragen",
      hint: "Was müsst ihr klären, bevor ihr weitermacht?",
      type: "list",
    },
  ],
};

/** A group of section definitions in the "Abschnitt hinzufügen" catalog. */
export interface SectionGroup {
  id: string;
  title: string;
  sections: SectionDefinition[];
}

/**
 * Sections that can be added to an idea. The order here is also the order in
 * which sections appear on the page. Keys are unique across the catalog.
 */
export const SECTION_CATALOG: SectionGroup[] = [
  { id: "basics", title: "Grundlagen", sections: STANDARD_TEMPLATE.sections },
  {
    id: "problem-solution",
    title: "Problem & Lösung",
    sections: [
      { key: "problem", title: "Problem", hint: "Welches Problem haben die Leute heute, und wie oft?", type: "text" },
      { key: "solution", title: "Lösung", hint: "Wie löst die Idee das Problem, in einfachen Worten?", type: "text" },
      { key: "usp", title: "Alleinstellungsmerkmal", hint: "Warum ist das besser als die Alternativen?", type: "text" },
    ],
  },
  {
    id: "business-model",
    title: "Geschäftsmodell",
    sections: [
      {
        key: "revenue",
        title: "Einnahmequellen",
        hint: "Wofür zahlt wer wie viel?",
        type: "table",
        columns: [
          { id: "source", label: "Quelle" },
          { id: "price", label: "Preis" },
          { id: "assumption", label: "Annahme" },
        ],
      },
      {
        key: "costs",
        title: "Kosten",
        hint: "Was kosten Aufbau und Betrieb?",
        type: "table",
        columns: [
          { id: "item", label: "Posten" },
          { id: "amount", label: "Betrag" },
          { id: "interval", label: "Rhythmus" },
        ],
      },
      { key: "channels", title: "Vertriebskanäle", hint: "Wie erfahren Kundinnen und Kunden davon?", type: "list" },
    ],
  },
  {
    id: "risk-metrics",
    title: "Risiko & Messung",
    sections: [
      {
        key: "risks",
        title: "Risiken",
        hint: "Was könnte schiefgehen, und was tut ihr dagegen?",
        type: "table",
        columns: [
          { id: "risk", label: "Risiko" },
          { id: "likelihood", label: "Wahrscheinlichkeit" },
          { id: "mitigation", label: "Gegenmaßnahme" },
        ],
      },
      {
        key: "metrics",
        title: "Kennzahlen",
        hint: "Woran merkt ihr, dass es funktioniert?",
        type: "table",
        columns: [
          { id: "metric", label: "Kennzahl" },
          { id: "target", label: "Ziel" },
          { id: "actual", label: "Ist" },
        ],
      },
    ],
  },
  {
    id: "execution",
    title: "Umsetzung",
    sections: [
      { key: "next-steps", title: "Nächste Schritte", hint: "Was macht ihr als Nächstes, um die Idee zu prüfen?", type: "list" },
      { key: "team", title: "Team & Ressourcen", hint: "Wer oder was wird gebraucht?", type: "cards" },
      { key: "notes", title: "Notizen", hint: "Alles, was sonst nirgends hinpasst.", type: "text" },
    ],
  },
];
