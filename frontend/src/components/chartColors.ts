// Цвета графиков: проверенная палитра (dataviz, references/palette.md), светлая тема.
// Одна серия → один цвет (series-1). Severity на карте — порядковая шкала одного тона,
// прошла validate_palette.js --ordinal (светлый конец 2.06:1 к фону).
export const SERIES_1 = '#257de0';
export const SEVERITY_RAMP: Record<number, string> = { 1: '#84b9f3', 2: '#338ced', 3: '#1b64be', 4: '#0e3d7e' };
export const TEXT_SECONDARY = '#666666';
