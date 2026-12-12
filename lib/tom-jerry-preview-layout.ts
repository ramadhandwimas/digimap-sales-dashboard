// Twips measured from the product-label Word template, not inferred from the sheet name.
export const LABEL_PAGE = { width: 12200, height: 16838, top: 173, left: 0 } as const;
export const LABEL_COLUMNS = [281, 1264, 1265, 1265, 236, 1265, 1265, 1265, 236, 1265, 1265, 1265] as const;
export const LABEL_ROW_HEIGHTS = [170, 979, 979, 979, 979, 979, 86, 979, 979, 979, 979] as const;
export const LABEL_COLUMN_INDICES = [1, 2, 3, 5, 6, 7, 9, 10, 11] as const;
export const LABEL_ROW_INDICES = [1, 2, 3, 4, 5, 7, 8, 9, 10] as const;

export const LABEL_BOXES = LABEL_ROW_INDICES.flatMap(row => LABEL_COLUMN_INDICES.map(col => ({
  x: LABEL_PAGE.left + LABEL_COLUMNS.slice(0, col).reduce<number>((sum, x) => sum + x, 0),
  y: LABEL_PAGE.top + LABEL_ROW_HEIGHTS.slice(0, row).reduce<number>((sum, x) => sum + x, 0),
  w: LABEL_COLUMNS[col],
  h: LABEL_ROW_HEIGHTS[row],
})));
