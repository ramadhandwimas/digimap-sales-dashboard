import { M238_EXTRA_LABEL_MODELS } from "./tom-jerry-lob-catalog";
import { tomJerryLabelText } from "./tom-jerry-labels";

// Product names, capacities and colors only, from M238 Device Pricelist (9 Dec 2026).
export const M238_TOM_JERRY_MODELS = [["iPhone 15",[["128GB",["BLACK","PINK","YELLOW","BLUE","GREEN"]],["256GB",["BLACK","PINK","YELLOW","BLUE","GREEN"]],["512GB",["BLACK","PINK","YELLOW","BLUE","GREEN"]]]],
  ["iPhone 15 Plus",[["128GB",["BLACK","PINK","YELLOW","BLUE","GREEN"]],["256GB",["BLACK","PINK","YELLOW","BLUE","GREEN"]],["512GB",["BLACK","PINK","YELLOW","BLUE","GREEN"]]]],
  ["iPhone 16e",[["128GB",["BLACK","WHITE"]],["256GB",["BLACK","WHITE"]],["512GB",["BLACK","WHITE"]]]],
  ["iPhone 16",[["128GB",["BLACK","WHITE","PINK","ULTRAMARINE","TEAL"]],["256GB",["BLACK","WHITE","PINK","ULTRAMARINE","TEAL"]],["512GB",["BLACK","WHITE","PINK","ULTRAMARINE","TEAL"]]]],
  ["iPhone 16 Plus",[["128GB",["BLACK","WHITE","PINK","ULTRAMARINE","TEAL"]],["256GB",["BLACK","WHITE","PINK","ULTRAMARINE","TEAL"]],["512GB",["BLACK","WHITE","PINK","ULTRAMARINE","TEAL"]]]],
  ["iPhone 16 Pro",[["128GB",["BLACK TITANIUM","WHITE TITANIUM","DESERT TITANIUM","NATURAL TITANIUM"]],["256GB",["BLACK TITANIUM","WHITE TITANIUM","DESERT TITANIUM","NATURAL TITANIUM"]],["512GB",["BLACK TITANIUM","WHITE TITANIUM","DESERT TITANIUM","NATURAL TITANIUM"]],["1TB",["BLACK TITANIUM","WHITE TITANIUM","DESERT TITANIUM","NATURAL TITANIUM"]]]],
  ["iPhone 16 Pro Max",[["256GB",["BLACK TITANIUM","WHITE TITANIUM","DESERT TITANIUM","NATURAL TITANIUM"]],["512GB",["BLACK TITANIUM","WHITE TITANIUM","DESERT TITANIUM","NATURAL TITANIUM"]],["1TB",["BLACK TITANIUM","WHITE TITANIUM","DESERT TITANIUM","NATURAL TITANIUM"]]]],
  ["iPhone 17",[["256GB",["BLACK","WHITE","MIST BLUE","LAVENDER","SAGE"]],["512GB",["BLACK","WHITE","MIST BLUE","LAVENDER","SAGE"]]]],
  ["iPhone 17 Pro",[["256GB",["SILVER","COSMIC ORANGE","DEEP BLUE"]],["512GB",["SILVER","COSMIC ORANGE","DEEP BLUE"]],["1TB",["SILVER","COSMIC ORANGE","DEEP BLUE"]]]],
  ["iPhone 17 Pro Max",[["256GB",["SILVER","COSMIC ORANGE","DEEP BLUE"]],["512GB",["SILVER","COSMIC ORANGE","DEEP BLUE"]],["1TB",["SILVER","COSMIC ORANGE","DEEP BLUE"]],["2TB",["SILVER","COSMIC ORANGE","DEEP BLUE"]]]],
  ["iPhone 17e",[["256GB",["BLACK","WHITE","SOFT PINK"]],["512GB",["BLACK","WHITE","SOFT PINK"]]]],
  ["iPhone Duo",[["256GB",["STAR WHITE","NIGHT SKY"]],["512GB",["STAR WHITE","NIGHT SKY"]],["1TB",["STAR WHITE","NIGHT SKY"]],["2TB",["STAR WHITE","NIGHT SKY"]]]]] as const;

export const LOCAL_LABEL_FAMILIES = ["17", "16", "15", "duo", "ipad", "watch", "macbook"] as const;
export type LocalLabelFamily = typeof LOCAL_LABEL_FAMILIES[number];
export type LocalLabelVariant = { id: string; model: string; storage: string; color: string; family: LocalLabelFamily; labelDetail?: string };
const IPHONE_LABEL_VARIANTS: LocalLabelVariant[] = M238_TOM_JERRY_MODELS.flatMap(([model, storages]) => {
  const family = model === "iPhone Duo" ? "duo" : model.slice(7, 9) as LocalLabelFamily;
  return storages.flatMap(([storage, colors]) => colors.map(color => ({
    id: [model, storage, color].join("|"), model, storage, color, family,
  })));
});

export const LOCAL_LABEL_VARIANTS: LocalLabelVariant[] = [
  ...IPHONE_LABEL_VARIANTS,
  ...M238_EXTRA_LABEL_MODELS.flatMap(([family, model, variants]) => variants.map(([storage, color, labelDetail]) => ({
    id: [model, storage, color].join("|"), model, storage, color, family, labelDetail,
  }))),
];

export function isExtraLabelFamily(family: string): family is "ipad" | "watch" | "macbook" {
  return family === "ipad" || family === "watch" || family === "macbook";
}

export function productLabelText(variant: { model: string; storage: string; color: string; labelDetail?: string }, period: string): readonly [string, string, string] {
  if (variant.labelDetail) return [variant.model, variant.labelDetail, period];
  return tomJerryLabelText(variant.model, variant.storage, variant.color, period);
}

export function localLabelPeriod(month: string) {
  const hit = /^(20[0-9]{2})-(0[1-9]|1[0-2])$/.exec(month);
  return hit ? `${hit[2]}/${hit[1]}` : null;
}

