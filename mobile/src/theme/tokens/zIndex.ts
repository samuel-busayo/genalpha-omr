/** Z-index layering tokens */
export const Z_INDEX = {
  behind: -1,
  base: 0,
  raised: 1,
  dropdown: 100,
  sticky: 200,
  overlay: 300,
  modal: 400,
  toast: 500,
  tooltip: 600,
  max: 9999,
} as const;

export type ZIndexKey = keyof typeof Z_INDEX;
