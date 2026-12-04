// SAD box labels as printed on NBR's ASYCUDA World form, with a Bangla name for each.
// Shared by the app rail, the duty step and the landing hero, so the landing bundle does
// not pull in the rail component and the demo store just to print a label.

export const BOX_LABELS: Readonly<Record<number, { label: string; labelBn: string }>> = {
  1: { label: "Declaration", labelBn: "ঘোষণা" },
  2: { label: "Consignor/Exporter", labelBn: "রপ্তানিকারক" },
  8: { label: "Consignee/Importer", labelBn: "আমদানিকারক" },
  14: { label: "Declarant/Agent", labelBn: "ঘোষণাকারী" },
  15: { label: "Country of export", labelBn: "রপ্তানির দেশ" },
  22: { label: "Cur. Total Invoice Value", labelBn: "মোট চালান মূল্য" },
  23: { label: "Exch. rate", labelBn: "বিনিময় হার" },
  31: { label: "Packages and description of goods", labelBn: "পণ্যের বিবরণ" },
  33: { label: "HS Code", labelBn: "এইচএস কোড" },
  37: { label: "CPC", labelBn: "সিপিসি" },
  42: { label: "Item price", labelBn: "পণ্যের মূল্য" },
  46: { label: "Item Assessable value", labelBn: "শুল্কায়নযোগ্য মূল্য" },
  47: { label: "Calculation of taxes", labelBn: "করের হিসাব" },
};

export function boxLabel(box: number): { label: string; labelBn?: string } {
  return BOX_LABELS[box] ?? { label: `Box ${box}` };
}
