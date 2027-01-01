// One source for visible choices, the submitted grade and its table column.
// Different product families store the same kind of value in different columns.
export type ProductGrade = {
  code: string;
  label: string;
  // Sheet types occupy a comparison row instead of a technical column.
  column?: 'standard' | 'requirement' | 'value';
};

const sheetTypes = (...codes: string[]) => codes.map(code => ({ code, label: 'Type ' + code }));

const catalog = new Map<string, ProductGrade[]>([
  ['spray-polyurea-waterproofing-coating', [
    { code: 'pure', label: 'Pure polyurea', column: 'requirement' },
    { code: 'hybrid', label: 'Hybrid polyurea', column: 'value' },
  ]],
  ['pvc-waterproofing-membrane-manufacturer', sheetTypes('H', 'P', 'L', 'G')],
  ['tpo-waterproofing-membrane-manufacturer', sheetTypes('H', 'L', 'P')],
  ['polymer-cement-js-waterproof-coating-factory', [
    { code: 'I', label: 'Type I', column: 'standard' },
    { code: 'II', label: 'Type II', column: 'requirement' },
    { code: 'III', label: 'Type III', column: 'value' },
  ]],
  ['polymer-modified-asphalt-waterproof-coating', [
    { code: 'L', label: 'L Grade', column: 'requirement' },
    { code: 'H', label: 'H Grade', column: 'value' },
  ]],
]);

export const gradesFor = (slug: string): readonly ProductGrade[] => catalog.get(slug) ?? [];
export const productGrades = Array.from(catalog, ([slug, grades]) => ({ slug, grades }));
