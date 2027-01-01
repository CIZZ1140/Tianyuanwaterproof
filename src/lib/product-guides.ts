// Each link points to a specific buying question on an existing technical guide.
// The localized build keeps the English section IDs and translates the link text.
const sections = {
  tunnelOrder: {
    title: "Compare tunnel membrane options",
    detail: "See how the construction sequence affects the choice of PVC, pre-applied HDPE or SBS.",
    href: "/blog/tunnel-waterproofing-membrane-selection/#compare-pvc-pre-applied-hdpe-and-sbs-by-construction-sequence",
  },
  tunnelCheck: {
    title: "Prepare a tunnel enquiry",
    detail: "List the construction sequence, groundwater conditions and drawings needed for a quotation.",
    href: "/blog/tunnel-waterproofing-membrane-selection/#tunnel-waterproofing-procurement-checklist",
  },
  pvcTds: {
    title: "Does the quoted PVC thickness include the backing?",
    detail: "Check nominal and minimum thickness before comparing roll prices.",
    href: "/blog/pvc-roofing-membrane-specifications-tds-checklist/#define-thickness-before-comparing-prices",
  },
  roofCompare: {
    title: "Compare PVC and TPO offers",
    detail: "Use the same checklist for sheets, accessories, quantities and delivery.",
    href: "/blog/pvc-vs-tpo-roofing-membrane-selection/#compare-quotations-on-the-same-supply-scope",
  },
  tpoDetail: {
    title: "Which TPO construction is being quoted?",
    detail: "Check what to ask about homogeneous, fabric-backed and reinforced sheets.",
    href: "/blog/tpo-roofing-membrane-types-procurement-guide/#tpo-configurations",
  },
  walkFit: {
    title: "Will the walkway pad suit this roof?",
    detail: "Check the roof membrane code, attachment method and expected traffic.",
    href: "/blog/tpo-walkway-pad-selection-guide/#match-the-pad-to-the-roof-system",
  },
  walkInquiry: {
    title: "Include walkway pads in the roof quotation",
    detail: "Mark cut lengths, widths and the roof membrane code on the drawing.",
    href: "/blog/tpo-walkway-pad-selection-guide/#what-to-include-in-a-request-for-quotation",
  },
  puCost: {
    title: "What does each polyurethane system cost per m²?",
    detail: "Compare delivered prices and material consumption at the same dry film thickness.",
    href: "/blog/one-component-vs-two-component-polyurethane-waterproofing/#pu11",
  },
};

type Section = keyof typeof sections;
const reading = new Map<string, Section[]>([
  ["pre-applied-hdpe-membrane-supplier", ["tunnelCheck"]],
  ["pvc-waterproofing-membrane-manufacturer", ["pvcTds", "roofCompare", "tunnelOrder"]],
  ["tpo-walkway-pad-manufacturer", ["walkFit"]],
  ["tpo-waterproofing-membrane-manufacturer", ["tpoDetail", "roofCompare", "walkInquiry"]],
  ["two-component-polyurethane-waterproof-coating", ["puCost"]],
]);

export function guidesFor(slug: string) {
  return (reading.get(slug) ?? []).map(key => sections[key]);
}
