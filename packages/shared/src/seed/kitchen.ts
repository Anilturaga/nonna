import type { Kitchen } from "../domain";

export const kitchen: Kitchen = {
  tools: [
    {
      id: "oven",
      kind: "oven",
      label: "Oven",
      slots: [
        { id: "top", label: "Top rack" },
        { id: "bottom", label: "Bottom rack" },
      ],
      convection: true,
      maxTempF: 550,
    },
    {
      id: "stove",
      kind: "burner",
      label: "Stovetop",
      slots: [
        { id: "fl", label: "Front left" },
        { id: "fr", label: "Front right" },
        { id: "bl", label: "Back left" },
        { id: "br", label: "Back right" },
      ],
    },
    { id: "airfryer", kind: "air_fryer", label: "Air fryer", slots: [], maxTempF: 400 },
    { id: "board", kind: "board", label: "Cutting board", slots: [] },
    {
      id: "counter",
      kind: "counter",
      label: "Counter",
      slots: [
        { id: "rest", label: "Rest area" },
        { id: "rack", label: "Cooling rack" },
        { id: "warm", label: "Warm spot" },
      ],
    },
  ],
  utensils: ["whisk", "masher", "tongs", "ladle", "thermometer", "rolling pin", "peeler", "spatula", "wooden spoon", "chef's knife"],
};
