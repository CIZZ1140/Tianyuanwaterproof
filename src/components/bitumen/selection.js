import { setTechnicalText } from "../../i18n/technical-direction.mjs";
export function initRoll({
  roll,
  $,
  all,
  l,
  grade,
  kind,
  product,
  drafts,
  ask,
  show,
  modal,
  updateLinks,
  updateDraft,
}) {
  const config = {},
    initial = $("#sizeTag").textContent,
    buttons = all(".choice button");
  const sbs = roll === "SBS",
    app = roll === "APP",
    feltRoll = roll === "Felt";
  const finishes = {
    PY: ["PE film", "Mineral"],
    G: ["PE film"],
    PYG: ["PE film", "Sand"],
  };
  const compatible = (v) =>
    !config.felt ||
    (sbs
      ? finishes[config.felt].includes(v)
      : !(app && v === "Mineral" && config.felt === "G"));
  const key = (b) => b.closest(".choice").dataset.key;
  const qty = () =>
    kind.value === "Quote" ? $(".extra input").value : drafts.get("Quantity");
  // Keep the localized comparison intact so clearing the grade restores the original cells.
  const gradeRows = all(
    "#limits [data-grades], #limits tr[data-designation] td:last-child > span",
  ).map((value) => {
    const row = value.closest("tr");
    const cells = [row.cells[1], row.cells[0].querySelector("small"), value];
    const originals = cells.map((cell) => [...cell.childNodes]);
    const limits = value.dataset.grades?.split(" / ");
    return (index) => {
      if (!index)
        return cells.forEach((cell, i) =>
          cell.replaceChildren(...originals[i]),
        );
      const label = grade.options[index].textContent;
      setTechnicalText(cells[0], label);
      setTechnicalText(cells[1], label);
      setTechnicalText(
        value,
        limits
          ? "≥ " + limits[index - 1]
          : label + (index === 1 ? " (15#)" : " (30#)"),
      );
    };
  });
  function render() {
    if (config.top && !compatible(config.top)) config.top = "";
    const { mm, felt, side, top, role } = config,
      g = config.class,
      I = g === "Type I",
      II = g === "Type II";
    grade.selectedIndex = II ? 2 : I ? 1 : 0;
    gradeRows.forEach((update) => update(grade.selectedIndex));
    for (const b of buttons) {
      b.setAttribute(
        "aria-pressed",
        String(config[key(b)] === b.dataset.value),
      );
      b.disabled = key(b) === "top" && !compatible(b.dataset.value);
      b.title = b.disabled ? l.compatible : "";
    }
    const chosen = buttons.filter(
      (b) => b.getAttribute("aria-pressed") === "true",
    );
    const summary = chosen.map((b) => b.textContent).join(" · ") || l.help;
    $("#rollSpec").value =
      chosen.map((b) => b.dataset.value).join(" / ") || "Help me choose";
    all(".summary").forEach((el) => setTechnicalText(el, summary));
    setTechnicalText($("#sizeTag"), mm || initial);
    let use = { PY: l.py, G: l.g, PYG: l.pyg }[felt] || l.choose,
      warn = top === "Mineral" ? l.mineral : l.phase,
      value,
      highlight;
    if (sbs) {
      const special =
        (felt === "G" && mm === "5 mm") ||
        (felt === "PYG" && mm && mm !== "5 mm");
      if (special) warn = l.special;
      else if (g) warn += " " + (I ? "−20" : "−25") + " °C · " + l.flex;
      value =
        {
          "3 mm": "4,000–5,000 m²",
          "4 mm": "3,000–4,000 m²",
          "5 mm": "2,500–3,500 m²",
        }[mm] || l.select;
      highlight = [
        mm === "3 mm",
        mm === "4 mm",
        mm === "5 mm",
        felt === "PY" && II,
        felt === "PYG" && II,
        felt === "PY" && II,
        I,
        II,
        II,
        felt === "PY",
        false,
        top === "PE film" || top === "Sand",
      ];
      all("#loading tr")
        .slice(0, 4)
        .forEach((r, i) =>
          r.classList.toggle("match", !!mm && i === parseInt(mm) - 2),
        );
    } else if (app) {
      value = II ? "130°C · II" : I ? "105°C · I" : "105°C (I) / 130°C (II)";
      const ref = felt === "PY" && mm === "4 mm" && II && top === "Mineral";
      highlight = [ref, ref, ref, II, I, II, ref, ref, ref, ref];
    } else if (feltRoll) {
      use = I ? "I · No. 15" : II ? "II · No. 30" : l.grade;
      warn = role === "Built-up ply" ? l.ply : l.felt;
      value = I ? "560 g/m² · I" : II ? "1270 g/m² · II" : l.grade;
      highlight = [
        false,
        !!mm,
        !!config.color,
        false,
        !!g,
        false,
        false,
        !!g,
        !!g,
        false,
        !!g,
        !!g,
      ];
    } else {
      use = side === "Double-sided" ? l.double : side ? l.single : l.choose;
      warn = l.backing;
      value = chosen.find((b) => key(b) === "side")?.textContent || l.sides;
      highlight = [];
      highlight[6] = II;
    }
    setTechnicalText($("#use"), use);
    setTechnicalText($("#warn"), warn);
    setTechnicalText($(".tonnage"), value);
    setTechnicalText($("#freight"), l.checkLoad);
    all("[data-pick]").forEach((b) => {
      const match = Object.entries(JSON.parse(b.dataset.pick)).every(
        ([k, v]) =>
          config[k] === v ||
          (sbs && k === "top" && (!top || (top === "Sand" && felt === "PYG"))),
      );
      b.closest("tr").classList.toggle("match", match);
    });
    all("#limits tbody tr").forEach((r, i) =>
      r.classList.toggle("match", !!highlight[i]),
    );
    setTechnicalText(
      $("#scope"),
      (highlight.some(Boolean) ? l.highlight + " " : "") + l.verify,
    );
    updateDraft(
      [
        l.quote + " " + product,
        summary,
        l.qty + " · " + (qty() || "350 " + l.rolls),
        l.use + " […]",
        l.port + " […]",
        l.delivery,
      ].join("\n"),
    );
    updateLinks();
  }
  buttons.forEach(
    (b) =>
      (b.onclick = () => {
        const k = key(b),
          v = b.dataset.value;
        config[k] = config[k] === v ? "" : v;
        if (sbs && k === "top" && !config.felt)
          config.felt = { Mineral: "PY", Sand: "PYG" }[config.top] || "";
        render();
      }),
  );
  $("#resetSpec").onclick = () => {
    Object.keys(config).forEach((k) => delete config[k]);
    render();
  };
  grade.onchange = () => {
    config.class = grade.selectedIndex ? grade.value : "";
    render();
  };
  function compare(pick) {
    Object.assign(config, pick);
    render();
    $("#selection").scrollIntoView();
  }
  all("[data-pick]").forEach(
    (b) => (b.onclick = () => compare(JSON.parse(b.dataset.pick))),
  );
  $(".extra input").addEventListener("input", () => {
    if (kind.value === "Quote") render();
  });
  render();
  if (sbs) {
    $("#case").onclick = () =>
      compare({ mm: "4 mm", felt: "PY", top: "Mineral", class: "" });
    return;
  }
  const area = $("#covered"),
    net = $("#yieldArea"),
    amount = $("#unitAmount"),
    output = $("#result"),
    apply = $("#applyCount");
  let count;
  function estimate() {
    const a = area.valueAsNumber,
      y = net.valueAsNumber,
      u = amount.valueAsNumber;
    count = Math.ceil(a / y);
    apply.hidden = true;
    if (
      !(a > 0 && y > 0 && Number.isSafeInteger(count) && count > 0) ||
      amount.validity.badInput ||
      (amount.value && !(u > 0))
    ) {
      setTechnicalText(output, l.positive);
      return;
    }
    if (y > (app ? 10 : feltRoll ? Infinity : 20)) {
      setTechnicalText(output, l.size);
      return;
    }
    let result = l.rolls + " · " + count;
    if (u > 0)
      result += feltRoll
        ? " · " + ((u * count) / a).toFixed(2) + " " + l.cost
        : " · " + Number((count * u).toFixed(2)) + " kg";
    setTechnicalText(output, result);
    apply.hidden = false;
  }
  for (const el of [area, net, amount]) el.addEventListener("input", estimate);
  apply.onclick = () => {
    const next = count + " " + l.rolls;
    function copy() {
      ask("Quote");
      const field = $(".extra input");
      field.value = next;
      render();
      field.focus({ preventScroll: true });
    }
    if (!qty() || qty() === next) return copy();
    show(l.quantity);
    const b = document.createElement("button");
    setTechnicalText(b, next);
    b.onclick = () => {
      modal.close();
      copy();
    };
    $("#choices").append(b);
  };
}
