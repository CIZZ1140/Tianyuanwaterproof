import { syncChoiceLabel } from './choice-label';

// Only catalog options rendered by Astro can become inquiry fields.
// A buyer's message stays entirely separate from the selected product grade.
export function inquiryGrade(form: HTMLFormElement | null) {
  const label = form?.querySelector<HTMLLabelElement>('[data-inquiry-grade]');
  const field = label?.querySelector('select');
  if (!label || !field) return;
  const [empty, sheetEmpty, ...options] = Array.from(field.options);
  const gradeLabel = label.querySelector<HTMLElement>("[data-grade-title]")!;
  const sheetLabel = label.querySelector<HTMLElement>("[data-sheet-title]")!;

  const choose = (code: string) => {
    const match = Array.from(field.options).find(option => option.dataset.code === code);
    field.value = match?.value ?? '';
    if (match && !field.disabled) field.name = match.hasAttribute('data-sheet') ? 'Sheet type' : 'Grade';
    else field.removeAttribute('name');
    syncChoiceLabel(field);
  };
  const show = (slug = '', code = '') => {
    const matching = options.filter(option => option.dataset.product === slug);
    const sheet = matching[0]?.hasAttribute('data-sheet') ?? false;
    gradeLabel.hidden = sheet;
    sheetLabel.hidden = !sheet;
    field.replaceChildren(sheet ? sheetEmpty : empty, ...matching);
    label.hidden = field.disabled = !matching.length;
    choose(code);
  };
  const selected = () => field.selectedOptions[0]?.dataset.code ?? '';
  field.addEventListener('input', () => syncChoiceLabel(field));
  field.addEventListener('change', () => choose(selected()));
  return { field, selected, show, choose };
}

export function setupGradeComparison() {
  const picker = document.querySelector<HTMLFieldSetElement>('[data-grade-picker]');
  const form = document.querySelector<HTMLFormElement>('#quick-inquiry-form');
  const item = form?.querySelector<HTMLInputElement>('#quick-item input[type="checkbox"]');
  const category = form?.querySelector<HTMLSelectElement>('#interested-product');
  const request = inquiryGrade(form);
  if (!picker || !form || !item || !category || !request) return;
  const slug = picker.dataset.gradePicker!;
  const radios = Array.from(picker.querySelectorAll<HTMLInputElement>('input[type="radio"]'));
  const cells = document.querySelectorAll<HTMLElement>('[data-grade-column], [data-grade-row]');
  if (!cells.length) return;
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="/contact/?"]'))
    .filter(link => {
      const url = new URL(link.href);
      return url.origin === location.origin && url.searchParams.get('source') === location.pathname.replace(/\/?$/, '/') &&
        url.searchParams.has('intent') && url.searchParams.has('product');
    })
    .map(link => ({ link, original: link.getAttribute('href')! }));

  const documents = document.querySelector<HTMLAnchorElement>("a[data-document-row]");
  const listHref = documents?.getAttribute("href");
  const email = document.querySelector<HTMLAnchorElement>('body > nav[data-reader-actions] a[href^="mailto:"]');
  const baseEmail = email?.getAttribute('href');
  const active = () => item.checked && category.value === item.dataset.category;
  const choice = () => radios.find(radio => radio.checked)?.value ?? '';
  const compare = (code: string) => {
    const match = radios.find(radio => radio.value === code) ?? radios[0];
    match.checked = true;
    code = match.value;
    cells.forEach(cell => {
      if (code && (cell.dataset.gradeColumn ?? cell.dataset.gradeRow) === code) cell.setAttribute('aria-current', 'true');
      else cell.removeAttribute('aria-current');
    });
    for (const { link, original } of links) {
      const url = new URL(original, location.href);
      if (code) url.searchParams.set('grade', code);
      link.setAttribute('href', code ? url.pathname + url.search + url.hash : original);
    }
    if (documents && listHref) {
      const url = new URL(listHref, location.href);
      if (code && url.hash === "#request-" + slug) {
        url.searchParams.set("item", slug);
        url.searchParams.set("grade", code);
      }
      documents.setAttribute("href", code ? url.pathname + url.search + url.hash : listHref);
    }
    request.choose(active() ? code : '');
    if (email && baseEmail) {
      // Only the fixed English catalog option goes in the subject. Never copy draft fields.
      const grade = request.field.value;
      email.setAttribute('href', grade ? baseEmail + encodeURIComponent(' - ' + grade) : baseEmail);
    }
    document.dispatchEvent(new Event('wa:sync'));
  };
  const refresh = (code: string) => {
    request.show(active() ? slug : '');
    compare(active() ? code : '');
  };
  picker.addEventListener('change', () => compare(choice()));
  request.field.addEventListener('change', () => compare(request.selected()));
  // Removing the suggested product also clears its grade and every outgoing link.
  item.addEventListener('change', () => refresh(choice()));
  category.addEventListener('change', () => refresh(choice()));
  form.addEventListener('reset', () => queueMicrotask(() => refresh('')));
  window.addEventListener('pageshow', () => refresh(choice()));
  refresh(choice());
  picker.hidden = false;
}
