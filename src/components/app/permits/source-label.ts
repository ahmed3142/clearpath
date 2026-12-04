// Short, readable names for the source URLs the sample data cites. Labels only: the
// URLs themselves come from src/lib/sample-data.ts unchanged.

const KNOWN: Array<[match: string, label: string]> = [
  ["office-btrc", "BTRC radio equipment guideline 2024"],
  ["CLP-380138023803", "BSW manual for BTRC CLPs"],
  ["CLP-in-Prod", "BSW CLP list"],
  ["office-mincom", "Import Policy Order 2026–2029"],
  ["6922dcba", "BSTI list of mandatory products"],
  ["6922deed", "BSTI import clearance"],
  ["btrc-reinstates-ban", "Financial Express, Aug 2025"],
  ["nemko.com", "Nemko"],
  ["ccie.portal.gov.bd", "CCI&E"],
  ["files/IRC.pdf", "CCI&E IRC list"],
  ["ORDER120-2001", "NBR Order 120/2001"],
  ["Chapter_851", "NBR tariff schedule, chapter 85"],
  ["VAT_SRO-127", "SRO 127-Ain/2026/332-Mushak"],
  ["exchange_rate_02_12_2026", "Bangladesh Bank rate, 2 Dec 2026"],
  ["CustomsValuation", "Customs Valuation Rules 2000"],
  ["NSW_30062025", "NBR press release, 30 June 2025"],
  ["bssnews.net/news/313271", "BSS, Sep 2025"],
  ["Bill_of_Entry_SAD_form", "NBR SAD hardcopy"],
];

export function sourceLabel(url: string): string {
  const hit = KNOWN.find(([m]) => url.includes(m));
  if (hit) return hit[1];
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
