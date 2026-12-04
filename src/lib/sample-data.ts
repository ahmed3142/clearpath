// STUB: stand-in for the verified consignment module.
//
// The authoritative module is ../deliverables/sample-data/consignment.ts (content workflow).
// It did not exist when Task 1 ran, so this file holds a typed placeholder built only from
// the verified research in ../research/tariff.md, bsw.md and sad.md (FY2026-27 rates,
// BSW agencies, SAD box labels). When the real module lands, copy it over this file
// verbatim (fix type errors only) and re-point DeclarationRail's box readers.
//
// Everything here is sample data for the Round 1 prototype. Company names, BIN/AIN,
// quantities, prices and confidence scores are illustrative, not real records.

export const SAMPLE_DATA_IS_STUB = true;

// ---------- types ----------

export type CountryCode = "CN" | "BD";

/** Rates in percent of the stated base, as printed in the NBR Operative Tariff. */
export type Rates = { cd: number; rd: number; sd: number; vat: number; ait: number; at: number };

export type HsCandidate = {
  /** NBR dotted form, e.g. "8517.62.30" */
  code: string;
  /** FY2026-27 First Schedule wording */
  description: string;
  /** sample classifier confidence, 0–100 */
  confidence: number;
  reason: string;
  rates: Rates;
  /** Total tax incidence, percent of assessable value (NBR duty calculator) */
  tti: number;
};

export type LineItem = {
  id: string;
  /** SAD Box 32 item number */
  itemNo: number;
  /** text exactly as it reads on the commercial invoice */
  invoiceText: string;
  /** SAD Box 31 description of goods */
  description: string;
  /** SAD Box 34 country of origin */
  origin: CountryCode;
  quantity: number;
  unit: string;
  unitPriceUsd: number;
  /** SAD Box 42 item price (invoice currency) */
  amountUsd: number;
  /** SAD Box 38 */
  netKg: number;
  /** SAD Box 35 */
  grossKg: number;
  packages: number;
  /** where the line sits on the invoice, for highlight overlays */
  source: { document: "commercial-invoice"; row: number };
  /** top-3, best first */
  candidates: HsCandidate[];
  /** agent must pick: the classifier is not confident enough to pre-confirm */
  needsConfirmation: boolean;
};

export type Party = { name: string; address: string };

export type Consignment = {
  ref: string;
  /** SAD Box 1 */
  declarationType: "IM 4";
  officeCode: string;
  office: string;
  /** SAD Box 2 */
  consignor: Party;
  /** SAD Box 8 */
  consignee: Party & { bin: string };
  /** SAD Box 14 */
  declarant: Party & { ain: string };
  /** SAD Box 15 */
  countryOfExport: { name: string; code: CountryCode };
  deliveryTerms: string;
  vessel: string;
  billOfLading: string;
  lcNumber: string;
  portOfLoading: string;
  portOfDischarge: string;
  eta: string;
  /** SAD Box 22 */
  invoiceCurrency: "USD";
  invoiceTotalUsd: number;
  freightUsd: number;
  insuranceUsd: number;
  /** SAD Box 23, four decimals. Illustrative: Bangladesh Bank weighted average, 2 Dec 2026 */
  exchangeRate: number;
  exchangeRateSource: string;
  /** SAD Box 37 */
  cpc: { a: string; b: string };
};

export type DutyLine = {
  lineId: string;
  code: string;
  assessableBdt: number;
  cd: number;
  rd: number;
  sd: number;
  vat: number;
  ait: number;
  at: number;
  totalTax: number;
  tti: number;
};

export type PermitStatus = "missing" | "check" | "on-file" | "not-needed";

export type Permit = {
  id: string;
  agency: string;
  agencyBn: string;
  document: string;
  lineIds: string[];
  rule: string;
  status: PermitStatus;
  documentNo?: string;
  sourceUrl: string;
};

export type QueueStatus = "Draft" | "Needs permit" | "Ready to file" | "Filed";

export type QueueItem = {
  ref: string;
  importer: string;
  vessel: string;
  eta: string;
  lines: number;
  valueUsd: number;
  status: QueueStatus;
  freeDaysLeft: number;
};

export type SadBox = {
  box: number;
  /** exact label printed on NBR's ASYCUDA World SAD form */
  label: string;
  labelBn: string;
  value: string;
};

// ---------- rates (research/tariff.md, verified 2026-12-04) ----------

const R25: Rates = { cd: 25, rd: 5, sd: 0, vat: 15, ait: 5, at: 7.5 }; // TTI 64.25
const R10: Rates = { cd: 10, rd: 0, sd: 0, vat: 15, ait: 5, at: 7.5 }; // TTI 39.75

// ---------- consignment ----------

export const consignment: Consignment = {
  ref: "CP-2026-0142",
  declarationType: "IM 4",
  officeCode: "301",
  office: "Customs House, Chattogram",
  consignor: {
    name: "Shenzhen Lianxin Trading Co., Ltd.",
    address: "Bao'an District, Shenzhen, Guangdong, China",
  },
  consignee: {
    name: "Kolpona Electronics Ltd.",
    address: "Elephant Road, Dhaka 1205",
    bin: "004417283-0101",
  },
  declarant: {
    name: "Agrabad Clearing & Forwarding",
    address: "Agrabad C/A, Chattogram 4100",
    ain: "301194417",
  },
  countryOfExport: { name: "China", code: "CN" },
  deliveryTerms: "FOB Yantian",
  vessel: "MV Hai Xing 26",
  billOfLading: "YTN2611047CGP",
  lcNumber: "0123-26-01-0457",
  portOfLoading: "Yantian, Shenzhen",
  portOfDischarge: "Chattogram",
  eta: "2026-12-09",
  invoiceCurrency: "USD",
  invoiceTotalUsd: 22200,
  freightUsd: 1150,
  insuranceUsd: 222,
  exchangeRate: 124.75,
  exchangeRateSource:
    "Illustrative: Bangladesh Bank weighted average, 2 Dec 2026 (not a published customs rate)",
  cpc: { a: "4000", b: "000" },
};

// ---------- line items ----------

export const lineItems: LineItem[] = [
  {
    id: "L1",
    itemNo: 1,
    invoiceText: "WiFi6 Dual Band Router AX3000, 4 antenna, IPv6",
    description: "Wi-Fi 6 wireless router, dual-band 2.4/5 GHz, IPv6",
    origin: "CN",
    quantity: 400,
    unit: "pcs",
    unitPriceUsd: 18.5,
    amountUsd: 7400,
    netKg: 280,
    grossKg: 352,
    packages: 20,
    source: { document: "commercial-invoice", row: 1 },
    needsConfirmation: false,
    candidates: [
      { code: "8517.62.30", description: "Modem; Ethernet interface card; network switch; hub; router", confidence: 92, reason: "The tariff text names router explicitly", rates: { cd: 10, rd: 0, sd: 0, vat: 0, ait: 2, at: 7.5 }, tti: 20.25 },
      { code: "8517.62.50", description: "Wi-Fi/Wimax LAN card and access point; Firewall (security hardware)", confidence: 6, reason: "Fits only if the device is sold as an access point or mesh node", rates: R10, tti: 39.75 },
      { code: "8517.62.90", description: "Other", confidence: 2, reason: "Fallback if customs rejects router, e.g. a SIM-based 4G/5G CPE", rates: R25, tti: 64.25 },
    ],
  },
  {
    id: "L2",
    itemNo: 2,
    invoiceText: "TWS Bluetooth Earbuds w/ charging case",
    description: "Bluetooth earphones with microphone and charging case",
    origin: "CN",
    quantity: 600,
    unit: "pcs",
    unitPriceUsd: 6,
    amountUsd: 3600,
    netKg: 54,
    grossKg: 72,
    packages: 6,
    source: { document: "commercial-invoice", row: 2 },
    needsConfirmation: false,
    candidates: [
      { code: "8518.30.00", description: "Headphones and earphones, whether or not combined with a microphone, and sets consisting of a microphone and one or more loudspeakers", confidence: 88, reason: "Earphones with a built-in microphone", rates: R25, tti: 64.25 },
      { code: "8517.62.90", description: "Other", confidence: 8, reason: "Has a Bluetooth transceiver, so it can be read as data-transmission apparatus", rates: R25, tti: 64.25 },
      { code: "8518.22.00", description: "Multiple loudspeakers, mounted in the same enclosure", confidence: 4, reason: "Only if the product is really a Bluetooth speaker", rates: R25, tti: 64.25 },
    ],
  },
  {
    id: "L3",
    itemNo: 3,
    invoiceText: "LED light 9W E27 6500K",
    description: "LED lamp, 9 W, E27 cap, 6500 K",
    origin: "CN",
    quantity: 3000,
    unit: "pcs",
    unitPriceUsd: 0.8,
    amountUsd: 2400,
    netKg: 210,
    grossKg: 264,
    packages: 30,
    source: { document: "commercial-invoice", row: 3 },
    needsConfirmation: true,
    candidates: [
      { code: "8539.52.00", description: "Light-emitting diode (LED) lamps", confidence: 54, reason: "A finished LED lamp with a cap (E27)", rates: R25, tti: 64.25 },
      { code: "9405.11.00", description: "Luminaires and lighting fittings, ceiling or wall, designed for use solely with LED light sources", confidence: 31, reason: "\"LED light\" can mean an integrated fitting such as a downlight or panel", rates: { cd: 25, rd: 5, sd: 60, vat: 15, ait: 5, at: 7.5 }, tti: 159.8 },
      { code: "8539.51.00", description: "Light-emitting diode (LED) modules", confidence: 15, reason: "Fits only if shipped as boards or modules without a cap", rates: R25, tti: 64.25 },
    ],
  },
  {
    id: "L4",
    itemNo: 4,
    invoiceText: "Power Bank 10000mAh PD 20W",
    description: "Power bank for charging mobile phone, 10,000 mAh",
    origin: "CN",
    quantity: 300,
    unit: "pcs",
    unitPriceUsd: 8,
    amountUsd: 2400,
    netKg: 66,
    grossKg: 81,
    packages: 6,
    source: { document: "commercial-invoice", row: 4 },
    needsConfirmation: false,
    candidates: [
      { code: "8507.80.10", description: "Power bank for charging mobile phone", confidence: 86, reason: "The tariff text names power bank explicitly", rates: R10, tti: 39.75 },
      { code: "8507.60.00", description: "Lithium-ion", confidence: 11, reason: "The cells are Li-ion, so customs could push it to this subheading", rates: R25, tti: 64.25 },
      { code: "8507.80.90", description: "Other", confidence: 3, reason: "For large portable power stations not made for phones", rates: R25, tti: 64.25 },
    ],
  },
  {
    id: "L5",
    itemNo: 5,
    invoiceText: "USB-C PD Wall Charger 20W",
    description: "USB-C power delivery wall charger, 20 W",
    origin: "CN",
    quantity: 500,
    unit: "pcs",
    unitPriceUsd: 4,
    amountUsd: 2000,
    netKg: 45,
    grossKg: 58,
    packages: 5,
    source: { document: "commercial-invoice", row: 5 },
    needsConfirmation: false,
    candidates: [
      { code: "8504.40.90", description: "Other (static converters)", confidence: 79, reason: "A 20 W charger is above the 10 VA limit of 8504.40.10", rates: R10, tti: 39.75 },
      { code: "8504.40.10", description: "Mobile and other battery charger (less than 10 VA)", confidence: 17, reason: "The phone charger wording fits, but only below 10 VA", rates: R25, tti: 64.25 },
      { code: "8504.31.00", description: "Transformers, power handling capacity not exceeding 1 kVA", confidence: 4, reason: "Only if the invoice calls it a transformer", rates: R25, tti: 64.25 },
    ],
  },
  {
    id: "L6",
    itemNo: 6,
    invoiceText: "Smart Watch BT call, AMOLED 1.43in",
    description: "Smart watch with Bluetooth calling",
    origin: "CN",
    quantity: 200,
    unit: "pcs",
    unitPriceUsd: 22,
    amountUsd: 4400,
    netKg: 24,
    grossKg: 36,
    packages: 4,
    source: { document: "commercial-invoice", row: 6 },
    needsConfirmation: false,
    candidates: [
      { code: "8517.62.70", description: "Smart watch", confidence: 90, reason: "Its own national line since FY2026-27", rates: R25, tti: 64.25 },
      { code: "9102.12.00", description: "Wrist-watches, with opto-electronic display only", confidence: 7, reason: "Only for a basic digital watch with no communication function", rates: R10, tti: 39.75 },
      { code: "8517.62.90", description: "Other", confidence: 3, reason: "Probably the line used before FY2026-27", rates: R25, tti: 64.25 },
    ],
  },
];

// ---------- duty ----------

/** NBR TTI formula, rates as percents → percent of AV. */
export function ttiOf(r: Rates): number {
  const cd = r.cd / 100, rd = r.rd / 100, sd = r.sd / 100, vat = r.vat / 100, ait = r.ait / 100, at = r.at / 100;
  const sdBase = 1 + cd + rd;
  const vatBase = sdBase + sd * sdBase;
  return (cd + rd + sd * sdBase + vat * vatBase + ait + at * vatBase) * 100;
}

/** Assessable value in BDT: (FOB share + freight + insurance) + 1% landing charge, × exchange rate. */
export function assessableBdt(line: LineItem, c: Consignment = consignment): number {
  const share = line.amountUsd / c.invoiceTotalUsd;
  const cif = line.amountUsd + (c.freightUsd + c.insuranceUsd) * share;
  return cif * 1.01 * c.exchangeRate;
}

export function dutyFor(line: LineItem, code: string): DutyLine {
  const cand = line.candidates.find((k) => k.code === code) ?? line.candidates[0];
  const av = assessableBdt(line);
  const r = cand.rates;
  const cd = (av * r.cd) / 100;
  const rd = (av * r.rd) / 100;
  const sd = ((av + cd + rd) * r.sd) / 100;
  const vatBase = av + cd + rd + sd;
  const vat = (vatBase * r.vat) / 100;
  const ait = (av * r.ait) / 100;
  const at = (vatBase * r.at) / 100;
  const totalTax = cd + rd + sd + vat + ait + at;
  return { lineId: line.id, code: cand.code, assessableBdt: av, cd, rd, sd, vat, ait, at, totalTax, tti: cand.tti };
}

/** Precomputed with each line's top candidate (the LED line before the agent confirms). */
export const dutyTable: DutyLine[] = lineItems.map((l) => dutyFor(l, l.candidates[0].code));

// ---------- BSW permits (research/bsw.md) ----------

export const permits: Permit[] = [
  {
    id: "btrc-router",
    agency: "Bangladesh Telecommunication Regulatory Commission (BTRC)",
    agencyBn: "বিটিআরসি",
    document: "Import NOC for radio communication apparatus",
    lineIds: ["L1"],
    rule: "Radio equipment needs BTRC's prior import permission. Routers must be dual-band and support IPv6.",
    status: "missing",
    sourceUrl: "https://bswnbr.gov.bd/trade-server/wp-content/uploads/2026/04/CLP-380138023803-38053811-3813-Submission-Manual.pdf",
  },
  {
    id: "btrc-earbuds",
    agency: "Bangladesh Telecommunication Regulatory Commission (BTRC)",
    agencyBn: "বিটিআরসি",
    document: "Import NOC, likely required",
    lineIds: ["L2"],
    rule: "The BTRC radio equipment guideline's wording covers 2.4 GHz Bluetooth devices. Confirm whether customs asks for it.",
    status: "check",
    sourceUrl: "https://bswnbr.gov.bd/en/",
  },
  {
    id: "btrc-smartwatch",
    agency: "Bangladesh Telecommunication Regulatory Commission (BTRC)",
    agencyBn: "বিটিআরসি",
    document: "Import NOC, likely required",
    lineIds: ["L6"],
    rule: "Bluetooth smart watches fall under the same guideline wording. Confirm before filing.",
    status: "check",
    sourceUrl: "https://bswnbr.gov.bd/en/",
  },
  {
    id: "bsti-led",
    agency: "Bangladesh Standards and Testing Institution (BSTI)",
    agencyBn: "বিএসটিআই",
    document: "Import clearance, BDS IEC 62612:2015",
    lineIds: ["L3"],
    rule: "Self-ballasted LED lamps are on BSTI's mandatory certification list.",
    status: "on-file",
    documentNo: "BSTI-IC-2026-11873 (sample)",
    sourceUrl: "https://bswnbr.gov.bd/en/",
  },
];

// ---------- declarations queue (sample) ----------

export const queue: QueueItem[] = [
  { ref: "CP-2026-0142", importer: "Kolpona Electronics Ltd.", vessel: "MV Hai Xing 26", eta: "2026-12-09", lines: 6, valueUsd: 22200, status: "Draft", freeDaysLeft: 4 },
  { ref: "CP-2026-0139", importer: "Rupsha Home Appliances", vessel: "MV Kota Ratu", eta: "2026-12-07", lines: 3, valueUsd: 41850, status: "Needs permit", freeDaysLeft: 2 },
  { ref: "CP-2026-0137", importer: "Padma Pharma Supplies", vessel: "MV Hai Xing 26", eta: "2026-12-09", lines: 2, valueUsd: 12600, status: "Ready to file", freeDaysLeft: 4 },
  { ref: "CP-2026-0131", importer: "Teesta Textiles Ltd.", vessel: "MV Maersk Chattogram", eta: "2026-12-02", lines: 5, valueUsd: 58300, status: "Filed", freeDaysLeft: 0 },
];

// ---------- SAD general boxes (labels from NBR's ASYCUDA World SAD form) ----------

export const sadBoxes: SadBox[] = [
  { box: 1, label: "Declaration", labelBn: "ঘোষণা", value: consignment.declarationType },
  { box: 2, label: "Consignor/Exporter", labelBn: "রপ্তানিকারক", value: consignment.consignor.name },
  { box: 8, label: "Consignee/Importer", labelBn: "আমদানিকারক", value: `${consignment.consignee.name}, BIN ${consignment.consignee.bin}` },
  { box: 14, label: "Declarant/Agent", labelBn: "ঘোষণাকারী", value: `${consignment.declarant.name}, AIN ${consignment.declarant.ain}` },
  { box: 15, label: "Country of export", labelBn: "রপ্তানির দেশ", value: `${consignment.countryOfExport.name} (${consignment.countryOfExport.code})` },
  { box: 20, label: "Delivery terms", labelBn: "সরবরাহ শর্ত", value: consignment.deliveryTerms },
  { box: 22, label: "Cur. Total Invoice Value", labelBn: "মোট চালান মূল্য", value: `USD ${consignment.invoiceTotalUsd.toFixed(2)}` },
  { box: 23, label: "Exch. rate", labelBn: "বিনিময় হার", value: consignment.exchangeRate.toFixed(4) },
  { box: 28, label: "Financial and banking data", labelBn: "ব্যাংক তথ্য", value: `LC No ${consignment.lcNumber}` },
  { box: 37, label: "CPC", labelBn: "সিপিসি", value: `${consignment.cpc.a} ${consignment.cpc.b}` },
  { box: 40, label: "BL/AWB/TR/RR No", labelBn: "বিল অব লেডিং", value: consignment.billOfLading },
];
