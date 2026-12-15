import type { Template } from "./schema";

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
