/** Keep the native control responsible for focus, keyboard and submission. */
export function syncChoiceLabel(select: HTMLSelectElement) {
  const label = select.parentElement?.querySelector<HTMLElement>('[data-choice-label]');
  if (!label) return;
  label.textContent = select.selectedOptions[0]?.textContent?.trim() || '';
  label.hidden = !label.textContent;
  select.parentElement?.toggleAttribute('data-ready', !label.hidden);
}
