const PO_ORIGIN = "https://preorder18-digimap.alight-joy-6813.chatgpt.site";
export const PO_DASHBOARD_URL = `${PO_ORIGIN}/dashboard`;
export const PO_INVOICE_LABEL_URL = `${PO_ORIGIN}/api/labels?store=M238&year=2026`;
export const LABELS_PER_VARIANT = 81;
export const TOM_JERRY_VARIANTS = ["iPhone 18 Pro", "iPhone 18 Pro Max"].flatMap(model =>
  ["256GB", "512GB", "1TB", "2TB"].flatMap(storage =>
    ["BLACK", "BURGUNDY", "GLACIER", "SILVER"].map(color =>
      ({ id: [model, storage, color].join("|"), model, storage, color }),
    ),
  ),
);

export function tomJerryProductDownload(id: string, month: string): string | null {
  const date = /^([0-9]{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!date || date[1] !== "2026") return null;
  const period = `${date[2]}/${date[1]}`;
  const variant = TOM_JERRY_VARIANTS.find(item => item.id === id);
  if (!variant && id !== "all") return null;
  const params = new URLSearchParams(variant
    ? { model: variant.model, storage: variant.storage, color: variant.color, period }
    : { all: "1", period });
  return `${PO_ORIGIN}/api/product-labels?${params}`;
}

export function tomJerryLabelText(model: string, storage: string, color: string, period: string) {
  const product = model.replace(/^iPhone /, "").replace(/\b(pro|max|plus|duo)\b/gi, value => value.toUpperCase());
  return [`iPhone ${product} ${storage.replace(/GB$/, "")}`, color, period] as const;
}
