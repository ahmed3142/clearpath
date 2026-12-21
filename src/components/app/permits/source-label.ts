// Readable names for the source URLs the sample data cites. Labels only: the URLs
// themselves come from src/lib/sample-data.ts unchanged.

// [match, full label, short label (two words at most, for links in a dense row)]
const KNOWN: Array<[match: string, label: string, short: string]> = [
  ["office-btrc", "BTRC radio equipment guideline 2024", "BTRC guideline"],
  ["CLP-380138023803", "BSW manual for BTRC CLPs", "BSW manual"],
  ["CLP-in-Prod", "BSW CLP list", "BSW CLP list"],
  ["office-mincom", "Import Policy Order 2026–2029", "Import Policy"],
  ["6922dcba", "BSTI list of mandatory products", "BSTI list"],
  ["6922deed", "BSTI import clearance", "BSTI clearance"],
  ["btrc-reinstates-ban", "Financial Express, Aug 2025", "Financial Express"],
  ["nemko.com", "Nemko", "Nemko"],
  ["ccie.portal.gov.bd", "CCI&E", "CCI&E"],
  ["files/IRC.pdf", "CCI&E IRC list", "IRC list"],
  ["ORDER120-2001", "NBR Order 120/2001", "NBR Order 120"],
  ["Chapter_851", "NBR tariff schedule, chapter 85", "NBR tariff"],
  ["VAT_SRO-127", "SRO 127-Ain/2026/332-Mushak", "SRO 127"],
  ["exchange_rate_02_12_2026", "Bangladesh Bank rate, 2 Dec 2026", "Bangladesh Bank"],
  ["CustomsValuation", "Customs Valuation Rules 2000", "Valuation Rules"],
  ["NSW_30062025", "NBR press release, 30 June 2025", "NBR release"],
  ["bssnews.net/news/313271", "BSS, Sep 2025", "BSS"],
  ["Bill_of_Entry_SAD_form", "NBR SAD hardcopy", "NBR SAD"],
];

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function sourceLabel(url: string): string {
  return KNOWN.find(([m]) => url.includes(m))?.[1] ?? host(url);
}

/** The short form, for a link in a dense row; the full label goes in its title. */
export function sourceShort(url: string): string {
  return KNOWN.find(([m]) => url.includes(m))?.[2] ?? host(url);
}
