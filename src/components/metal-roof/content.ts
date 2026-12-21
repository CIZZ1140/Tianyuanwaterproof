import t from "./copy.json";

export const nodes = [
  {
    name: t.fast,
    note: t.fastTip,
    x: 25,
    y: 53,
    mark: "M113 73H187V99H113Z M132 105H168V164H132Z M108 100H192V112H108Z",
    seam: "M101 112H199",
  },
  {
    name: t.lap,
    note: t.lapTip,
    x: 54,
    y: 43,
    mark: "M18 92H188V104H18Z M116 106H282V118H116Z",
    seam: "M115 106H187V94",
  },
  {
    name: t.ridge,
    note: t.ridgeTip,
    x: 43,
    y: 22,
    mark: "M14 133L150 73L286 133V145L150 85L14 145Z M80 92L150 60L220 92V101L150 70L80 101Z",
    seam: "M80 92L150 60L220 92",
  },
  {
    name: t.pipe,
    note: t.pipeTip,
    x: 66,
    y: 35,
    mark: "M125 33H175V164H125Z M82 111L99 104L114 77H125V112Z M175 77H186L201 104L218 111H175Z",
    seam: "M82 111L99 104L114 77H125 M175 77H186L201 104L218 111",
  },
  {
    name: t.gutter,
    note: t.gutterTip,
    x: 45,
    y: 65,
    mark: "M51 61H63V136H237V61H249V148H51Z M116 126H184V136H116Z",
    seam: "M116 126H184",
  },
  {
    name: t.wall,
    note: t.wallTip,
    x: 85,
    y: 39,
    mark: "M184 23H264V155H184Z M99 110H171V56H185V122H99Z",
    seam: "M99 110H171V56H185",
  },
];
export const steps = [
  ["Check the Substrate", t.refurbInfo],
  ["Substrate Preparation", t.clean],
  [t.stageDetail, t.detail],
  ["Coating", t.lay],
];
export const faq = [
  [t.qRust, t.aRust, "selection"],
  [t.qFast, t.fastTip, "nodes"],
  [t.qPrimer, t.prime, "system"],
  [t.qPond, t.gutterTip, "selection"],
  [
    "How much coating do I need per square meter?",
    "Consumption depends on the designed film thickness and surface profile. Share the area, substrate and thickness for a grade-specific estimate.",
    "specs",
  ],
  [t.qPack, t.oem, "packing"],
].map(([question, answer, target]) => ({ question, answer, target }));
