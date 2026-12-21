/*
 * SAMPLE DATA for the Round 1 static prototype. Tariff codes and rates: NBR FY2026-27 operative tariff (verified 2026-12-04, sources below). Companies, people, vessels and document numbers are fictional.
 *
 * ClearPath, Team TI_TO. Aethermind 2026, Round 1 static mockup.
 *
 * Every "AI" result in this file is precomputed sample data: extracted lines, HS
 * suggestions, confidence values, permit flags and validation results. Nothing here
 * runs OCR, an LLM or a rule engine. That work starts on 11 Dec 2026, as the
 * competition rules require. Confidence values are illustrative, not measured accuracy.
 * Time-saved figures are our estimates, not measurements.
 *
 * Sources
 *
 * Tariff, FY2026-27 (fetched again 2026-12-04)
 *   Operative Tariff (CD, SD, VAT, AIT, RD, AT per code):
 *     https://bangladeshcustoms.gov.bd/trade_info/operating_center
 *     per code: https://bangladeshcustoms.gov.bd/users/search_operative_tariff?description=<8-digit code>
 *   Duty calculator (TTI): https://bangladeshcustoms.gov.bd/trade_info/duty_calculator?hscode=<8-digit code>
 *   First Schedule Ch. 85: https://nbr.gov.bd/uploads/tariff_schedule/Chapter_851.pdf
 *   First Schedule Ch. 91: https://nbr.gov.bd/uploads/tariff_schedule/Chapter_91.pdf
 *   First Schedule Ch. 94: https://nbr.gov.bd/uploads/tariff_schedule/Chapter_94.pdf
 *   Finance Bill 2026-27, SD Table-1: https://bangladeshcustoms.gov.bd/budget/Finance-BILL-2026-2027.pdf
 *   RD, SRO 248-Ain/2026/78: https://nbr.gov.bd/uploads/sros/248._%E2%80%8DSRO-RD-2026-New_.pdf
 *   VAT exemption, SRO 127-Ain/2026/332-Mushak: https://nbr.gov.bd/uploads/sros/VAT_SRO-127.pdf
 *   AT exemption, SRO 139-Ain/2026/344-Mushak: https://nbr.gov.bd/uploads/sros/VAT_SRO-139.pdf
 *
 * Bill of Entry (SAD), valuation, exchange rate
 *   NBR SAD hardcopy (ASYCUDA World): https://bangladeshcustoms.gov.bd/download/Bill_of_Entry_SAD_form.pdf
 *   Customs office codes: https://customs.gov.bd/portal/services/billTracking/billTracking.jsf
 *   Customs Valuation Rules 2000, rule 10(2):
 *     https://bangladeshcustoms.gov.bd/sro/9._SRO57-Law-2000-1821-Cus_2000_CustomsValuation(DeterminationOfValueForImportedGoods)Rules-2000_.pdf
 *   Customs Act 2023 (s.27, s.30): https://bdlaws.minlaw.gov.bd/upload/act/2026-01-18-15-26-57-124.-Customs-Act,-2023.pdf
 *   Bangladesh Bank USD/BDT, 2 Dec 2026: https://www.bb.org.bd/econdata/exchange_rate/exchange_rate_02_12_2026.pdf
 *   Tax bases (KPMG/RRH, Bangladesh Tax 2026): https://assets.kpmg.com/content/dam/kpmg/bd/pdf/Tax/Bangladesh_Tax_2026.pdf
 *   NBR Order 120/2001 (documents filed with the B/E):
 *     https://bangladeshcustoms.gov.bd/download/11._ORDER120-2001-Cus_2001_PrescribedBillOfEntryAndBillOfExportOrder-2001_.pdf
 *   CPC national codes: https://customs.gov.bd/files/CPC_New_2022.pdf
 *
 * Bangladesh Single Window (BSW) and permits
 *   NBR press release, BSW mandatory from 1 Jul 2025:
 *     https://nbr.gov.bd/uploads/public-notice/%E0%A6%AA%E0%A7%8D%E0%A6%B0%E0%A7%87%E0%A6%B8_%E0%A6%B0%E0%A6%BF%E0%A6%B2%E0%A6%BF%E0%A6%9C-NSW_30062025.pdf
 *   BSW CLP type list: https://bswnbr.gov.bd/trade-server/wp-content/uploads/2024/02/CLP-in-Prod.pdf
 *   BTRC BSW manual (CLP 3801-3813): https://bswnbr.gov.bd/trade-server/wp-content/uploads/2026/04/CLP-380138023803-38053811-3813-Submission-Manual.pdf
 *   BTRC radio equipment guideline 2024:
 *     https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-btrc/2026/7/7290ebc4-0992-4ddb-ac5c-38d9fe5c20c6.pdf
 *   Import Policy Order 2026-2029:
 *     https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-mincom/2026/8/0ef3d693-fb24-479c-9f66-77c0dbb356c1.pdf
 *   BSTI list of 335 mandatory products: https://bsti.gov.bd/pages/static-pages/6922dcba933eb65569e11af8
 */

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

/** Bangladeshi taka, whole taka. */
export type Money = number;
/** US dollars, two decimals. */
export type Usd = number;
/** Percentage points, e.g. 7.5 means 7.5%. */
export type Percent = number;

/** Tax rates as percentages of assessable value, in Operative Tariff column order. */
export interface TaxRates {
  cd: Percent;
  sd: Percent;
  vat: Percent;
  ait: Percent;
  rd: Percent;
  at: Percent;
}

/** Highlight box on a document page, in % of page width and height. */
export interface BBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type SourceDocument =
  | "commercial-invoice"
  | "packing-list"
  | "bill-of-lading"
  | "letter-of-credit";

export interface SourceRef {
  document: SourceDocument;
  page: number;
  row: number;
  bbox: BBox;
}

export interface LineItem {
  lineNo: number;
  shortName: string;
  /** Description exactly as the supplier's invoice prints it. */
  rawText: string;
  quantity: number;
  unit: "PCS";
  unitPriceUsd: Usd;
  /** Invoice line value, FOB. */
  lineValueUsd: Usd;
  /** Freight plus insurance allocated to this line, pro rata by FOB value. */
  freightInsuranceUsd: Usd;
  cifUsd: Usd;
  countryOfOrigin: "CN";
  netKg: number;
  grossKg: number;
  cartons: number;
  cartonNos: string;
  invoiceSource: SourceRef;
  packingListSource: SourceRef;
}

export type ConfidenceBand = "high" | "medium" | "low";

export interface HsCandidate {
  rank: 1 | 2 | 3;
  /** NBR dotted format, as in the First Schedule. */
  code: string;
  /** 8 digits, as in the Operative Tariff and duty calculator. */
  code8: string;
  /** FY2026-27 First Schedule text for this line. */
  description: string;
  /** Parent heading text or a plain-English pointer, for lines that read only "Other". */
  context?: string;
  rates: TaxRates;
  ttiPct: Percent;
  /** Sample value for the mockup. Not measured accuracy. */
  confidence: number;
  reason: string;
  /** Total tax on this line's assessable value if this code were chosen. */
  taxIfChosenBdt: Money;
  /** taxIfChosenBdt minus the tax at the confirmed code. */
  deltaVsConfirmedBdt: Money;
  note?: string;
}

export interface LineClassification {
  lineNo: number;
  candidates: HsCandidate[];
  band: ConfidenceBand;
  needsReview: boolean;
  confirmedCode: string;
  confirmedBy: "agent";
  agentNote: string;
}

export interface DutyResult {
  lineNo: number;
  hsCode: string;
  rates: TaxRates;
  cifUsd: Usd;
  landingChargeUsd: Usd;
  avUsd: Usd;
  exchangeRate: number;
  avBdt: Money;
  cd: Money;
  rd: Money;
  sdBase: Money;
  sd: Money;
  vatBase: Money;
  vat: Money;
  at: Money;
  ait: Money;
  totalTax: Money;
  /** AV plus all taxes. Excludes port, shipping-line, C&F and bank charges. */
  avPlusTax: Money;
  /** totalTax / avBdt, in %. */
  effectivePct: Percent;
  /** TTI from the tariff formula for these rates, in %. */
  ttiPct: Percent;
}

export type PermitStatus = "missing" | "on file" | "not required";
/** "required" = the source says so; "check" = the source is uncertain, confirm before filing. */
export type PermitConfidence = "required" | "check";

export interface PermitCheck {
  id: string;
  agencyShort: string;
  agencyFull: string;
  /** Document name as the source calls it. */
  document: string;
  clpCode: string | null;
  clpCodeNote?: string;
  lines: number[];
  reason: string;
  status: PermitStatus;
  confidence: PermitConfidence;
  whereToApply: string;
  sources: string[];
}

export interface SadPart {
  label: string;
  value: string;
}

export interface SadField {
  /** SAD box number, or the header field name. */
  box: string;
  /** Label exactly as printed on NBR's SAD hardcopy, or "(no label printed)". */
  label: string;
  value: string;
  parts?: SadPart[];
  /** True when the box label and the value convention are confirmed by a primary source. */
  verified: boolean;
  note?: string;
}

export type SadTaxType = "CD" | "RD" | "SD" | "VAT" | "AT" | "AIT";

export interface SadTaxRow {
  type: SadTaxType;
  taxBase: Money;
  ratePct: Percent;
  amount: Money;
  mp: string;
}

export interface SadItem {
  itemNo: number;
  lineNo: number;
  /** The code the API worked the line out at, confirmed or not; null if it had none. Absent in the sample. */
  hsCode?: string | null;
  boxes: SadField[];
  /** Box 47 "Calculation of taxes". The template prints no rows; these rows are our layout. */
  taxes: SadTaxRow[];
  taxTotal: Money;
  /** Why the line has no taxes worked out (no code, outside the tariff, duty set by hand). */
  noTaxReason?: string;
}

export interface SadDraft {
  form: string;
  formSource: string;
  colourBand: string;
  header: SadField[];
  general: SadField[];
  items: SadItem[];
  accounting: SadField[];
  notes: string[];
}

/** "confirm": the check waits for the agent (an unconfirmed HS code, a tax worked out by hand). */
export type CheckResult = "pass" | "warn" | "fail" | "confirm";

export interface ValidationCheck {
  id: string;
  title: string;
  result: CheckResult;
  detail: string;
  lines: number[];
  sadBoxes: string[];
  source?: string;
}

export type QueueStatus = "Draft" | "Needs permit" | "Ready to file" | "Filed" | "Assessed";

export interface QueueItem {
  id: string;
  importer: string;
  sector: string;
  goods: string;
  status: QueueStatus;
  /** Short reason shown next to the status, if any. */
  flag: string | null;
  vessel: string;
  /** ISO date. */
  eta: string;
  landed: boolean;
  lines: number;
  valueUsd: Usd;
  /** Our estimate for the mockup. Not measured. */
  timeSavedHoursEstimate: number;
  /** Sample value. null = not landed yet, so the demurrage clock has not started. */
  freeDaysLeft: number | null;
  /** Sample B/E reference for filed declarations. */
  beRef: string | null;
}

/* ------------------------------------------------------------------ */
/* Labels for the UI                                                   */
/* ------------------------------------------------------------------ */

export const sampleBadge = "Sample data · Round 1 prototype";

export const sampleNotes = {
  confidence:
    "Confidence values are sample numbers for the static mockup. They are not measured model accuracy.",
  timeSaved:
    "Time saved is our estimate. No published figure exists for hours per declaration.",
  freeDays:
    "Free days left are sample values. Port free-time rules were not checked for this mockup.",
  tariff:
    "Codes and rates: NBR FY2026-27 Operative Tariff and First Schedule, checked 2026-12-04.",
} as const;

export const confidenceBands = {
  high: 0.85,
  medium: 0.65,
  note: "high >= 0.85, medium 0.65 to 0.85, low < 0.65. Low lines need the agent to confirm before the draft moves on.",
} as const;

/* ------------------------------------------------------------------ */
/* Consignment                                                         */
/* ------------------------------------------------------------------ */

export const consignment = {
  id: "CP-2611-0412",
  label: "Sample consignment (fictional)",
  importer: {
    name: "Dhanshiri Digital Ltd. (sample)",
    address: "Tejgaon Industrial Area, Dhaka 1208 (sample address)",
    city: "Dhaka",
    importerType: "commercial",
    bin: "0012345670101",
    binNote:
      "Sample number. A BIN has 13 digits; 9- and 11-digit BINs are not valid for import or export (Financial Express, 7 May 2021). The 9+4 hyphenated display is unverified, so it is shown unhyphenated.",
    irc: "260326120731422",
    ircNote:
      "Sample number. 15-digit pattern from CCI&E's industrial IRC list (customs.gov.bd/files/IRC.pdf). The commercial IRC format is unverified.",
  },
  exporter: {
    name: "Shenzhen Qianhai Brightlink Electronics Co., Ltd. (sample)",
    address: "Bao'an District, Shenzhen, Guangdong, China (sample address)",
    country: "CN",
  },
  cfAgent: {
    name: "Agrabad Harbour Clearing Agency (sample)",
    address: "Agrabad C/A, Chattogram (sample address)",
    ain: "301189731",
    licenceNo: "9731/18",
    ainNote:
      "Sample number. 9 digits = office 301 + licence year 18 + licence serial 9731, the pattern in NBR's agent code sheet. That C&F agents follow it is our inference.",
    agentReference: "2026 AHC-1187",
  },
  customsOffice: {
    code: "301",
    name: "Customs House, Chattogram",
    source: "https://customs.gov.bd/portal/services/billTracking/billTracking.jsf",
  },
  declaration: {
    type: "IM 4",
    typeMeaning: "Commercial import for home use",
    typeSource: "https://customs.gov.bd/files/e-PaymentBrochureV2.pdf",
    cpcA: "4000",
    cpcB: "000",
    cpcNote:
      "4000 = home use with no previous procedure; 000 = no national code. Both meanings are unverified.",
    registration: null,
    registrationNote:
      "Assigned by ASYCUDA World on registration: Office Code + Registration Serial + Number + Year.",
  },
  transport: {
    mode: "Sea",
    vessel: "MV Bay Lantern (sample)",
    voyage: "2611W",
    vesselFlag: "SG",
    portOfLoading: { code: "CNSZX", name: "Shenzhen" },
    portOfDischarge: { code: "BDCGP", name: "Chittagong (Chattogram)" },
    blNumber: "BYLN2611SZX0479",
    blDate: "2026-11-18",
    eta: "2026-12-06",
    igmRotation: "2026/3187",
    igmLine: 47,
    igmNote: "Sample. The rotation number format is our assumption, not verified.",
    container: {
      number: "SMPU 418273 3",
      size: "20' GP",
      seal: "QB2611047",
      load: "FCL",
    },
  },
  invoice: {
    number: "QHB-2611-0387",
    date: "2026-11-12",
    incoterm: "CIF",
    namedPlace: "Chittagong",
    currency: "USD",
    fobTotalUsd: 68960.0,
    freightUsd: 1640.0,
    insuranceUsd: 84.0,
    cifTotalUsd: 70684.0,
    pages: 1,
  },
  lc: {
    number: "108826010457",
    date: "2026-10-20",
    amountUsd: 71000.0,
    bankName: "Sample Commercial Bank PLC (fictional)",
    branch: "Gulshan, Dhaka",
    note: "Sample. LC number formats differ by bank.",
  },
  exchangeRate: {
    usdBdt: 124.75,
    display: "124.7500",
    asOf: "2026-12-02",
    source: "Bangladesh Bank weighted average USD/BDT, 2 Dec 2026",
    url: "https://www.bb.org.bd/econdata/exchange_rate/exchange_rate_02_12_2026.pdf",
    isCustomsRate: false,
    approximate: true,
    note:
      "Illustrative. This is not a published customs rate; the December 2026 customs rate was not found. Under Customs Act 2023 s.30 the rate in force on the registration date applies. Our estimate of the December rate is about 124.3 to 124.6.",
  },
  valuation: {
    landingChargePct: 1,
    landingChargeBasis: "1% of CIF",
    landingChargeNote:
      "Customs Valuation Rules 2000, rule 10(2), proviso (আ). The wording is ambiguous; 1% of CIF is the common reading (secondary sources).",
    freightCapPctOfFob: 20,
    allocation:
      "Freight and insurance are spread over the lines pro rata by FOB value (our assumption). Here that is 2.5% of each line's FOB.",
    rounding:
      "USD to cents and BDT to whole taka, half up. Each tax is rounded before the next base is built. ASYCUDA's own rounding rules are unverified.",
  },
  packages: { count: 260, kind: "cartons", code: "CT" },
  /** Shipping marks as the invoice and packing list print them, before the carton numbers. */
  shippingMarks: "DDL/CTG",
  grossKg: 2199.0,
  netKg: 1475.0,
  volumeCbm: 15.6,
  documents: [
    { name: "L/C", status: "on file" },
    { name: "B/L", status: "on file" },
    { name: "Invoice", status: "on file" },
    { name: "Packing list", status: "on file" },
    { name: "LCA (where applicable)", status: "on file" },
    { name: "VAT/BIN certificate", status: "on file" },
    { name: "Value declaration", status: "draft" },
    { name: "Admissibility or exemption documents", status: "missing" },
  ],
  documentsNote:
    "Document list from NBR Order 120/2001, para 5. Admissibility is missing because the BTRC NOC for the routers is not on file.",
  documentsSource:
    "https://bangladeshcustoms.gov.bd/download/11._ORDER120-2001-Cus_2001_PrescribedBillOfEntryAndBillOfExportOrder-2001_.pdf",
} as const;

/* ------------------------------------------------------------------ */
/* Line items (as read from the commercial invoice and packing list)   */
/* ------------------------------------------------------------------ */

export const lineItems: LineItem[] = [
  {
    lineNo: 1,
    shortName: "Wi-Fi 6 router",
    rawText: "WIFI6 AX3000 DUAL BAND ROUTER W/ 4 ANT, 2.4G+5.8G, GIGABIT WAN/LAN, IPV6",
    quantity: 600,
    unit: "PCS",
    unitPriceUsd: 28.5,
    lineValueUsd: 17100.0,
    freightInsuranceUsd: 427.5,
    cifUsd: 17527.5,
    countryOfOrigin: "CN",
    netKg: 270.0,
    grossKg: 468.0,
    cartons: 60,
    cartonNos: "1-60",
    invoiceSource: { document: "commercial-invoice", page: 1, row: 1, bbox: { x: 5, y: 37, w: 90, h: 5 } },
    packingListSource: { document: "packing-list", page: 1, row: 1, bbox: { x: 5, y: 35, w: 90, h: 5.5 } },
  },
  {
    lineNo: 2,
    shortName: "Bluetooth earbuds",
    rawText: "TWS BT5.3 EARBUDS ENC W/CHARGING CASE ASSTD COLOR (BLK/WHT)",
    quantity: 2000,
    unit: "PCS",
    unitPriceUsd: 6.8,
    lineValueUsd: 13600.0,
    freightInsuranceUsd: 340.0,
    cifUsd: 13940.0,
    countryOfOrigin: "CN",
    netKg: 100.0,
    grossKg: 190.0,
    cartons: 20,
    cartonNos: "61-80",
    invoiceSource: { document: "commercial-invoice", page: 1, row: 2, bbox: { x: 5, y: 42.5, w: 90, h: 5 } },
    packingListSource: { document: "packing-list", page: 1, row: 2, bbox: { x: 5, y: 41, w: 90, h: 5.5 } },
  },
  {
    lineNo: 3,
    shortName: "LED bulbs",
    rawText: "LED BULB LIGHT 12W E27 A60 6500K AC220-240V (CEILING LAMP USE)",
    quantity: 10000,
    unit: "PCS",
    unitPriceUsd: 0.62,
    lineValueUsd: 6200.0,
    freightInsuranceUsd: 155.0,
    cifUsd: 6355.0,
    countryOfOrigin: "CN",
    netKg: 600.0,
    grossKg: 780.0,
    cartons: 100,
    cartonNos: "81-180",
    invoiceSource: { document: "commercial-invoice", page: 1, row: 3, bbox: { x: 5, y: 48, w: 90, h: 5 } },
    packingListSource: { document: "packing-list", page: 1, row: 3, bbox: { x: 5, y: 47, w: 90, h: 5.5 } },
  },
  {
    lineNo: 4,
    shortName: "Power bank",
    rawText: "POWER BANK 10000MAH 22.5W PD+QC LI-POLYMER W/ TYPE-C CABLE",
    quantity: 1500,
    unit: "PCS",
    unitPriceUsd: 7.9,
    lineValueUsd: 11850.0,
    freightInsuranceUsd: 296.25,
    cifUsd: 12146.25,
    countryOfOrigin: "CN",
    netKg: 330.0,
    grossKg: 435.0,
    cartons: 30,
    cartonNos: "181-210",
    invoiceSource: { document: "commercial-invoice", page: 1, row: 4, bbox: { x: 5, y: 53.5, w: 90, h: 5 } },
    packingListSource: { document: "packing-list", page: 1, row: 4, bbox: { x: 5, y: 53, w: 90, h: 5.5 } },
  },
  {
    lineNo: 5,
    shortName: "USB-C PD charger",
    rawText: "PD 20W USB-C FAST CHARGER WALL ADAPTOR 5V3A/9V2.22A UK PIN",
    quantity: 3000,
    unit: "PCS",
    unitPriceUsd: 2.95,
    lineValueUsd: 8850.0,
    freightInsuranceUsd: 221.25,
    cifUsd: 9071.25,
    countryOfOrigin: "CN",
    netKg: 135.0,
    grossKg: 216.0,
    cartons: 30,
    cartonNos: "211-240",
    invoiceSource: { document: "commercial-invoice", page: 1, row: 5, bbox: { x: 5, y: 59, w: 90, h: 5 } },
    packingListSource: { document: "packing-list", page: 1, row: 5, bbox: { x: 5, y: 59, w: 90, h: 5.5 } },
  },
  {
    lineNo: 6,
    shortName: "Smartwatch",
    rawText: 'SMART WATCH 1.85" AMOLED BT CALLING HR/SPO2 IP67 MODEL QW-W18',
    quantity: 800,
    unit: "PCS",
    unitPriceUsd: 14.2,
    lineValueUsd: 11360.0,
    freightInsuranceUsd: 284.0,
    cifUsd: 11644.0,
    countryOfOrigin: "CN",
    netKg: 40.0,
    grossKg: 110.0,
    cartons: 20,
    cartonNos: "241-260",
    invoiceSource: { document: "commercial-invoice", page: 1, row: 6, bbox: { x: 5, y: 64.5, w: 90, h: 5 } },
    packingListSource: { document: "packing-list", page: 1, row: 6, bbox: { x: 5, y: 65, w: 90, h: 5.5 } },
  },
];

/* ------------------------------------------------------------------ */
/* HS candidates (top 3 per line, from research/tariff.md)             */
/* ------------------------------------------------------------------ */

const R25: TaxRates = { cd: 25, sd: 0, vat: 15, ait: 5, rd: 5, at: 7.5 };
const R10: TaxRates = { cd: 10, sd: 0, vat: 15, ait: 5, rd: 0, at: 7.5 };

export const hsCandidates: LineClassification[] = [
  {
    lineNo: 1,
    band: "high",
    needsReview: false,
    confirmedCode: "8517.62.30",
    confirmedBy: "agent",
    agentNote: "Confirmed. Invoice says dual-band router with WAN/LAN ports.",
    candidates: [
      {
        rank: 1,
        code: "8517.62.30",
        code8: "85176230",
        description: "Modem; Ethernet interface card; network switch; hub; router",
        rates: { cd: 10, sd: 0, vat: 0, ait: 2, rd: 0, at: 7.5 },
        ttiPct: 20.25,
        confidence: 0.91,
        reason: "The tariff text names \"router\". The invoice says dual-band router with gigabit WAN/LAN.",
        taxIfChosenBdt: 447205,
        deltaVsConfirmedBdt: 0,
        note:
          "VAT 0 per the Operative Tariff is in doubt. SRO 127-Ain/2026/332-Mushak exempts 8517.62.30 at import only as \"computer modem\". TTI is 36.75% if 15% VAT is charged. AIT 2% is the live tariff figure; whether this code stayed in the 2% band after FY2026-27 is unverified.",
      },
      {
        rank: 2,
        code: "8517.62.50",
        code8: "85176250",
        description: "Wi-Fi/Wimax LAN card and access point; Firewall (security hardware)",
        rates: R10,
        ttiPct: 39.75,
        confidence: 0.06,
        reason: "Fits if the device is sold as an access point or mesh node. The invoice does not say so.",
        taxIfChosenBdt: 877848,
        deltaVsConfirmedBdt: 430643,
      },
      {
        rank: 3,
        code: "8517.62.90",
        code8: "85176290",
        description: "Other",
        context:
          "Under 8517.62: machines for the reception, conversion and transmission or regeneration of voice, images or other data, including switching and routing apparatus",
        rates: R25,
        ttiPct: 64.25,
        confidence: 0.03,
        reason: "Fallback if customs rejects \"router\", for example a SIM-based 4G/5G CPE. Not this product.",
        taxIfChosenBdt: 1418911,
        deltaVsConfirmedBdt: 971706,
      },
    ],
  },
  {
    lineNo: 2,
    band: "high",
    needsReview: false,
    confirmedCode: "8518.30.00",
    confirmedBy: "agent",
    agentNote: "Confirmed. Earbuds with a microphone (ENC).",
    candidates: [
      {
        rank: 1,
        code: "8518.30.00",
        code8: "85183000",
        description:
          "Headphones and earphones, whether or not combined with a microphone, and sets consisting of a microphone and one or more loudspeakers",
        rates: R25,
        ttiPct: 64.25,
        confidence: 0.93,
        reason: "Invoice says TWS earbuds with ENC, so earphones with a microphone.",
        taxIfChosenBdt: 1128489,
        deltaVsConfirmedBdt: 0,
      },
      {
        rank: 2,
        code: "8517.62.90",
        code8: "85176290",
        description: "Other",
        context:
          "Under 8517.62: machines for the reception, conversion and transmission or regeneration of voice, images or other data, including switching and routing apparatus",
        rates: R25,
        ttiPct: 64.25,
        confidence: 0.05,
        reason: "Has a Bluetooth transceiver, so it can be read as data apparatus. This is reasoning, not a ruling.",
        taxIfChosenBdt: 1128489,
        deltaVsConfirmedBdt: 0,
      },
      {
        rank: 3,
        code: "8518.21.00",
        code8: "85182100",
        description: "Single loudspeakers, mounted in their enclosures",
        rates: R25,
        ttiPct: 64.25,
        confidence: 0.02,
        reason: "Only if the goods are really a Bluetooth speaker. The invoice says earbuds.",
        taxIfChosenBdt: 1128489,
        deltaVsConfirmedBdt: 0,
      },
    ],
  },
  {
    lineNo: 3,
    band: "low",
    needsReview: true,
    confirmedCode: "8539.52.00",
    confirmedBy: "agent",
    agentNote:
      "Confirmed after review. Supplier spec sheet shows an A60 bulb with an E27 cap in a retail box, no housing or fitting. (sample)",
    candidates: [
      {
        rank: 1,
        code: "8539.52.00",
        code8: "85395200",
        description: "Light-emitting diode (LED) lamps",
        rates: R25,
        ttiPct: 64.25,
        confidence: 0.58,
        reason: "E27 cap and 220-240 V on the invoice point to a finished LED lamp.",
        taxIfChosenBdt: 514460,
        deltaVsConfirmedBdt: 0,
      },
      {
        rank: 2,
        code: "9405.11.00",
        code8: "94051100",
        description: "Designed for use solely with light-emitting diode (LED) light sources",
        context:
          "Under 94.05: Chandeliers and other electric ceiling or wall lighting fittings, excluding those of a kind used for lighting public open spaces or thorough fares",
        rates: { cd: 25, sd: 60, vat: 15, ait: 5, rd: 5, at: 7.5 },
        ttiPct: 159.8,
        confidence: 0.31,
        reason:
          "Invoice says \"ceiling lamp use\". Integrated LED ceiling fittings fall in 94.05 with 60% SD. This is the most costly mistake in the set.",
        taxIfChosenBdt: 1279542,
        deltaVsConfirmedBdt: 765082,
        note: "The desk or floor lamp version, 9405.21.00, carries 45% SD (TTI 135.91%).",
      },
      {
        rank: 3,
        code: "8539.51.00",
        code8: "85395100",
        description: "Light-emitting diode (LED) modules",
        rates: R25,
        ttiPct: 64.25,
        confidence: 0.11,
        reason: "Fits only if shipped as LED boards or modules without a cap.",
        taxIfChosenBdt: 514460,
        deltaVsConfirmedBdt: 0,
      },
    ],
  },
  {
    lineNo: 4,
    band: "high",
    needsReview: false,
    confirmedCode: "8507.80.10",
    confirmedBy: "agent",
    agentNote: "Confirmed. Phone power bank with a Type-C cable.",
    candidates: [
      {
        rank: 1,
        code: "8507.80.10",
        code8: "85078010",
        description: "Power bank for charging mobile phone",
        rates: R10,
        ttiPct: 39.75,
        confidence: 0.88,
        reason: "The tariff text names \"power bank\". Invoice says a 10,000 mAh power bank with a Type-C cable.",
        taxIfChosenBdt: 608334,
        deltaVsConfirmedBdt: 0,
        note:
          "The Operative Tariff still shows an old generic description for 85078010. The First Schedule wording is the legal one.",
      },
      {
        rank: 2,
        code: "8507.60.00",
        code8: "85076000",
        description: "Lithium-ion",
        rates: R25,
        ttiPct: 64.25,
        confidence: 0.09,
        reason: "The cells are Li-ion, so customs could push it here. This is reasoning, not verified practice.",
        taxIfChosenBdt: 983280,
        deltaVsConfirmedBdt: 374946,
      },
      {
        rank: 3,
        code: "8507.80.90",
        code8: "85078090",
        description: "Other",
        context: "Under 85.07, other accumulators",
        rates: R25,
        ttiPct: 64.25,
        confidence: 0.03,
        reason: "Fits a large portable power station not meant for phones.",
        taxIfChosenBdt: 983280,
        deltaVsConfirmedBdt: 374946,
      },
    ],
  },
  {
    lineNo: 5,
    band: "medium",
    needsReview: false,
    confirmedCode: "8504.40.90",
    confirmedBy: "agent",
    agentNote: "Confirmed. 20 W output, so above the 10 VA limit of 8504.40.10.",
    candidates: [
      {
        rank: 1,
        code: "8504.40.90",
        code8: "85044090",
        description: "Other",
        context: "Under 8504.40: Static converters",
        rates: R10,
        ttiPct: 39.75,
        confidence: 0.78,
        reason:
          "A 20 W PD charger is above the 10 VA limit of 8504.40.10. This is a reading of the tariff text, not an NBR ruling.",
        taxIfChosenBdt: 454326,
        deltaVsConfirmedBdt: 0,
      },
      {
        rank: 2,
        code: "8504.40.10",
        code8: "85044010",
        description: "Mobile and other battery charger (less than 10 VA)",
        rates: R25,
        ttiPct: 64.25,
        confidence: 0.17,
        reason:
          "The phone-charger wording fits. Right line for 5 W and 10 W chargers, and customs may push all phone chargers here.",
        taxIfChosenBdt: 734349,
        deltaVsConfirmedBdt: 280023,
        note: "The Operative Tariff shows a different text: \"Mobile battery charger (less than 6V)\".",
      },
      {
        rank: 3,
        code: "8504.31.00",
        code8: "85043100",
        description: "Having a power handling capacity not exceeding 1 kVA",
        context: "Under 8504.3: other transformers",
        rates: R25,
        ttiPct: 64.25,
        confidence: 0.05,
        reason: "The invoice says \"adaptor\". A transformer reading would land here. CD rose from 10% to 25% in FY2026-27.",
        taxIfChosenBdt: 734349,
        deltaVsConfirmedBdt: 280023,
      },
    ],
  },
  {
    lineNo: 6,
    band: "medium",
    needsReview: false,
    confirmedCode: "8517.62.70",
    confirmedBy: "agent",
    agentNote: "Confirmed. Watch makes Bluetooth calls, so not a plain watch.",
    candidates: [
      {
        rank: 1,
        code: "8517.62.70",
        code8: "85176270",
        description: "Smart watch",
        rates: R25,
        ttiPct: 64.25,
        confidence: 0.72,
        reason: "Its own national line since FY2026-27. New line, so there are few past declarations to compare against.",
        taxIfChosenBdt: 942623,
        deltaVsConfirmedBdt: 0,
      },
      {
        rank: 2,
        code: "9102.12.00",
        code8: "91021200",
        description: "With opto-electronic display only",
        context: "Under 91.02: wrist-watches, electrically operated",
        rates: R10,
        ttiPct: 39.75,
        confidence: 0.19,
        reason:
          "Fits a basic digital watch or fitness band with no communication function. This one makes BT calls, so declaring it here would under-declare.",
        taxIfChosenBdt: 583179,
        deltaVsConfirmedBdt: -359444,
      },
      {
        rank: 3,
        code: "8517.62.90",
        code8: "85176290",
        description: "Other",
        context:
          "Under 8517.62: machines for the reception, conversion and transmission or regeneration of voice, images or other data, including switching and routing apparatus",
        rates: R25,
        ttiPct: 64.25,
        confidence: 0.09,
        reason: "Probably the line used before FY2026-27 (not confirmed).",
        taxIfChosenBdt: 942623,
        deltaVsConfirmedBdt: 0,
      },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Pure helpers                                                        */
/* ------------------------------------------------------------------ */

/** pct% of an integer base, rounded half up, in integer arithmetic. */
const pctHalfUp = (base: number, pct: Percent): number =>
  Math.floor((base * Math.round(pct * 100) + 5000) / 10000);

const toCents = (usd: Usd): number => Math.round(usd * 100);

const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * TTI from tariff.md: CD + RD + SD x (1+CD+RD) + VAT x (1+CD+RD+SD) + AIT + AT x (1+CD+RD+SD),
 * rates as fractions of AV, where SD is the SD amount as a fraction of AV.
 */
export const ttiFor = (r: TaxRates): Percent => {
  const cd = r.cd / 100;
  const rd = r.rd / 100;
  const sd = (r.sd / 100) * (1 + cd + rd);
  const vatBase = 1 + cd + rd + sd;
  const tti = cd + rd + sd + (r.vat / 100) * vatBase + r.ait / 100 + (r.at / 100) * vatBase;
  return Math.round(tti * 10000) / 100;
};

export const confirmedPick = (lineNo: number): HsCandidate => {
  const entry = hsCandidates.find((h) => h.lineNo === lineNo);
  const pick = entry?.candidates.find((c) => c.code === entry.confirmedCode);
  if (!pick) throw new Error(`No confirmed HS code for line ${lineNo}`);
  return pick;
};

/**
 * Duty stack for one line (research/sad.md section c):
 *   AV  = (CIF + 1% landing charge) x exchange rate
 *   CD, RD, AIT on AV; SD on AV+CD+RD; VAT and AT on AV+CD+RD+SD.
 * Pass another candidate to see what a different code would cost.
 * The UI should read dutyTable; this helper exists to show and check the method.
 */
export const dutyFor = (
  line: LineItem,
  candidate: Pick<HsCandidate, "code" | "rates"> = confirmedPick(line.lineNo),
  usdBdt: number = consignment.exchangeRate.usdBdt,
): DutyResult => {
  const rates = candidate.rates;
  const cifCents = toCents(line.lineValueUsd) + toCents(line.freightInsuranceUsd);
  const landingCents = pctHalfUp(cifCents, consignment.valuation.landingChargePct);
  const avCents = cifCents + landingCents;
  const avBdt = Math.floor((avCents * Math.round(usdBdt * 10000) + 500000) / 1000000);
  const cd = pctHalfUp(avBdt, rates.cd);
  const rd = pctHalfUp(avBdt, rates.rd);
  const sdBase = avBdt + cd + rd;
  const sd = pctHalfUp(sdBase, rates.sd);
  const vatBase = sdBase + sd;
  const vat = pctHalfUp(vatBase, rates.vat);
  const at = pctHalfUp(vatBase, rates.at);
  const ait = pctHalfUp(avBdt, rates.ait);
  const totalTax = cd + rd + sd + vat + at + ait;
  return {
    lineNo: line.lineNo,
    hsCode: candidate.code,
    rates,
    cifUsd: cifCents / 100,
    landingChargeUsd: landingCents / 100,
    avUsd: avCents / 100,
    exchangeRate: usdBdt,
    avBdt,
    cd,
    rd,
    sdBase,
    sd,
    vatBase,
    vat,
    at,
    ait,
    totalTax,
    avPlusTax: avBdt + totalTax,
    effectivePct: round2((totalTax / avBdt) * 100),
    ttiPct: ttiFor(rates),
  };
};

/** Groups digits the Bangladeshi way: 13001445 -> "1,30,01,445". */
export const groupLakh = (n: number): string => {
  const neg = n < 0;
  const s = Math.abs(Math.round(n)).toString();
  if (s.length <= 3) return (neg ? "-" : "") + s;
  let rest = s.slice(0, -3);
  const parts: string[] = [];
  while (rest.length > 2) {
    parts.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest.length > 0) parts.unshift(rest);
  return (neg ? "-" : "") + parts.join(",") + "," + s.slice(-3);
};

/** Western grouping with fixed decimals: 70684 -> "70,684.00". */
export const groupWestern = (n: number, decimals = 2): string => {
  const neg = n < 0;
  const [int = "0", frac] = Math.abs(n).toFixed(decimals).split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-" : "") + grouped + (frac ? "." + frac : "");
};

export const formatBdt = (n: Money): string => `৳${groupLakh(n)}`;
export const formatUsd = (n: Usd): string => `USD ${groupWestern(n, 2)}`;
export const formatPct = (n: Percent, decimals = 2): string => `${n.toFixed(decimals)}%`;
export const formatKg = (n: number): string => `${groupWestern(n, 1)} kg`;

/* ------------------------------------------------------------------ */
/* Duty: precomputed results (the UI reads these, not the helper)      */
/* ------------------------------------------------------------------ */

export const dutyTable: DutyResult[] = [
  {
    lineNo: 1,
    hsCode: "8517.62.30",
    rates: { cd: 10, sd: 0, vat: 0, ait: 2, rd: 0, at: 7.5 },
    cifUsd: 17527.50,
    landingChargeUsd: 175.28,
    avUsd: 17702.78,
    exchangeRate: 124.75,
    avBdt: 2208422,
    cd: 220842,
    rd: 0,
    sdBase: 2429264,
    sd: 0,
    vatBase: 2429264,
    vat: 0,
    at: 182195,
    ait: 44168,
    totalTax: 447205,
    avPlusTax: 2655627,
    effectivePct: 20.25,
    ttiPct: 20.25,
  },
  {
    lineNo: 2,
    hsCode: "8518.30.00",
    rates: { cd: 25, sd: 0, vat: 15, ait: 5, rd: 5, at: 7.5 },
    cifUsd: 13940.00,
    landingChargeUsd: 139.40,
    avUsd: 14079.40,
    exchangeRate: 124.75,
    avBdt: 1756405,
    cd: 439101,
    rd: 87820,
    sdBase: 2283326,
    sd: 0,
    vatBase: 2283326,
    vat: 342499,
    at: 171249,
    ait: 87820,
    totalTax: 1128489,
    avPlusTax: 2884894,
    effectivePct: 64.25,
    ttiPct: 64.25,
  },
  {
    lineNo: 3,
    hsCode: "8539.52.00",
    rates: { cd: 25, sd: 0, vat: 15, ait: 5, rd: 5, at: 7.5 },
    cifUsd: 6355.00,
    landingChargeUsd: 63.55,
    avUsd: 6418.55,
    exchangeRate: 124.75,
    avBdt: 800714,
    cd: 200179,
    rd: 40036,
    sdBase: 1040929,
    sd: 0,
    vatBase: 1040929,
    vat: 156139,
    at: 78070,
    ait: 40036,
    totalTax: 514460,
    avPlusTax: 1315174,
    effectivePct: 64.25,
    ttiPct: 64.25,
  },
  {
    lineNo: 4,
    hsCode: "8507.80.10",
    rates: { cd: 10, sd: 0, vat: 15, ait: 5, rd: 0, at: 7.5 },
    cifUsd: 12146.25,
    landingChargeUsd: 121.46,
    avUsd: 12267.71,
    exchangeRate: 124.75,
    avBdt: 1530397,
    cd: 153040,
    rd: 0,
    sdBase: 1683437,
    sd: 0,
    vatBase: 1683437,
    vat: 252516,
    at: 126258,
    ait: 76520,
    totalTax: 608334,
    avPlusTax: 2138731,
    effectivePct: 39.75,
    ttiPct: 39.75,
  },
  {
    lineNo: 5,
    hsCode: "8504.40.90",
    rates: { cd: 10, sd: 0, vat: 15, ait: 5, rd: 0, at: 7.5 },
    cifUsd: 9071.25,
    landingChargeUsd: 90.71,
    avUsd: 9161.96,
    exchangeRate: 124.75,
    avBdt: 1142955,
    cd: 114296,
    rd: 0,
    sdBase: 1257251,
    sd: 0,
    vatBase: 1257251,
    vat: 188588,
    at: 94294,
    ait: 57148,
    totalTax: 454326,
    avPlusTax: 1597281,
    effectivePct: 39.75,
    ttiPct: 39.75,
  },
  {
    lineNo: 6,
    hsCode: "8517.62.70",
    rates: { cd: 25, sd: 0, vat: 15, ait: 5, rd: 5, at: 7.5 },
    cifUsd: 11644.00,
    landingChargeUsd: 116.44,
    avUsd: 11760.44,
    exchangeRate: 124.75,
    avBdt: 1467115,
    cd: 366779,
    rd: 73356,
    sdBase: 1907250,
    sd: 0,
    vatBase: 1907250,
    vat: 286088,
    at: 143044,
    ait: 73356,
    totalTax: 942623,
    avPlusTax: 2409738,
    effectivePct: 64.25,
    ttiPct: 64.25,
  },
];

export const dutyTotals = {
  avBdt: 8906008,
  cd: 1494237,
  rd: 201212,
  sd: 0,
  vat: 1225830,
  at: 795110,
  ait: 379048,
  totalTax: 4095437,
  avPlusTax: 13001445,
  effectivePct: 45.99,
  note:
    "Sum of the six lines. AV computed once on the whole CIF would be 8,906,007 (1 taka rounding difference). Excludes the 10% AIT on the C&F commission (ITA 2023 s.122), port, shipping-line and bank charges.",
} as const;

/** Router line if customs charges 15% VAT (see validation "router-vat-wording"). */
export const routerVatExposure = {
  lineNo: 1,
  vatBase: 2429264,
  vatPctIfCharged: 15,
  extraVatBdt: 364390,
  totalTaxIfCharged: 811595,
  ttiIfChargedPct: 36.75,
  consignmentTotalIfCharged: 4459827,
  note:
    "The duty calculator gives 36.75% for 85176210, a line with the same rates plus 15% VAT. Which figure ASYCUDA applies to 85176230 is unverified.",
} as const;

/* ------------------------------------------------------------------ */
/* BSW permit checks (research/bsw.md)                                 */
/* ------------------------------------------------------------------ */

const SRC_BTRC_MANUAL =
  "https://bswnbr.gov.bd/trade-server/wp-content/uploads/2026/04/CLP-380138023803-38053811-3813-Submission-Manual.pdf";
const SRC_BTRC_GUIDELINE =
  "https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-btrc/2026/7/7290ebc4-0992-4ddb-ac5c-38d9fe5c20c6.pdf";
const SRC_IPO =
  "https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-mincom/2026/8/0ef3d693-fb24-479c-9f66-77c0dbb356c1.pdf";
const SRC_CLP_LIST = "https://bswnbr.gov.bd/trade-server/wp-content/uploads/2024/02/CLP-in-Prod.pdf";

export const permits: PermitCheck[] = [
  {
    id: "btrc-noc-router",
    agencyShort: "BTRC",
    agencyFull: "Bangladesh Telecommunication Regulatory Commission",
    document: "NOC to import radio communication apparatus (no release certificate needed)",
    clpCode: "3803",
    clpCodeNote:
      "3803 is the likely BSW code; 3805 (release certificate for radio apparatus) applies where a release certificate is needed. The exact code for routers is unverified.",
    lines: [1],
    reason:
      "Wi-Fi routers transmit in the 2.4 and 5 GHz ISM bands. BTRC's 2024 radio equipment guideline requires prior import permission for them (§1, §8(ঝ), §12). The router must be dual-band and support IPv6. This invoice says dual-band and IPv6.",
    status: "missing",
    confidence: "required",
    whereToApply: "Bangladesh Single Window, bswnbr.gov.bd (BTRC CLP)",
    sources: [
      SRC_BTRC_GUIDELINE,
      SRC_BTRC_MANUAL,
      "https://thefinancialexpress.com.bd/trade/btrc-reinstates-ban-on-single-band-router-import-production",
    ],
  },
  {
    id: "btrc-noc-bluetooth",
    agencyShort: "BTRC",
    agencyFull: "Bangladesh Telecommunication Regulatory Commission",
    document: "NOC to import radio communication apparatus (no release certificate needed)",
    clpCode: "3803",
    clpCodeNote: "Whether 3811 (mobile handset accessories) applies instead is unverified.",
    lines: [2, 6],
    reason:
      "Bluetooth uses the 2.4 GHz ISM band. The guideline covers that band and has no low-power exemption. Whether customs asks for an NOC for earbuds and smartwatches at clearance is unverified. A smartwatch may also count as IoT under §8(জ), which adds a cybersecurity or ISO/IEC 30141 certificate.",
    status: "missing",
    confidence: "check",
    whereToApply: "Bangladesh Single Window, bswnbr.gov.bd (BTRC CLP)",
    sources: [
      SRC_BTRC_GUIDELINE,
      SRC_BTRC_MANUAL,
      "https://www.nemko.com/blog/updates-on-regulations-for-telecom-equipment-in-bangladesh",
    ],
  },
  {
    id: "btrc-enlistment",
    agencyShort: "BTRC",
    agencyFull: "Bangladesh Telecommunication Regulatory Commission",
    document: "Enlistment certificate (radio equipment importer), valid 2 years",
    clpCode: null,
    lines: [1, 2, 6],
    reason:
      "The guideline requires importers of radio equipment to hold an enlistment certificate. It is valid for 2 years (§7).",
    status: "on file",
    confidence: "required",
    whereToApply: "BTRC. Not a per-shipment BSW CLP.",
    sources: [SRC_BTRC_GUIDELINE],
  },
  {
    id: "bsti-led",
    agencyShort: "BSTI",
    agencyFull: "Bangladesh Standards and Testing Institution",
    document:
      "Import clearance for a mandatory-certification product: self-ballasted LED lamps, BDS IEC 62612:2015 (CM list item 301)",
    clpCode: null,
    clpCodeNote:
      "No BSW CLP code found for BSTI's general import clearance. Whether it goes through BSW is unverified.",
    lines: [3],
    reason:
      "LED lamps are on BSTI's list of 335 mandatory products and in Import Policy Order 2026-2029 Appendix-4 (item 73). On file: the exporter's accredited-lab certificate to BDS IEC 62612:2015, so customs can release without testing, subject to random checks (Art. 30(39)(ক)). Without it, BSTI tests a sample: 5 to 22 working days.",
    status: "on file",
    confidence: "required",
    whereToApply: "BSTI e-application, bstieapp.gov.bd",
    sources: [
      "https://bsti.gov.bd/pages/static-pages/6922dcba933eb65569e11af8",
      "https://bsti.gov.bd/pages/static-pages/6922deed933eb65569e1e712",
      SRC_IPO,
    ],
  },
  {
    id: "none-battery-charger",
    agencyShort: "None found",
    agencyFull: "No agency permit detected",
    document: "No agency permit detected for power banks or USB chargers",
    clpCode: null,
    lines: [4, 5],
    reason:
      "BSTI's list and Appendix-4 cover only primary batteries (HS 85.06), not Li-ion power banks. DoEX and DoE BSW permits do not cover them either. Sea transport of lithium batteries follows IMDG dangerous-goods rules, which are a shipping rule, not a Bangladesh import permit. An absence cannot be proven, so confirm.",
    status: "not required",
    confidence: "check",
    whereToApply: "Nothing to apply for",
    sources: [SRC_CLP_LIST, SRC_IPO, "https://bsti.gov.bd/pages/static-pages/6922dcba933eb65569e11af8"],
  },
  {
    id: "ccie-irc",
    agencyShort: "CCI&E",
    agencyFull: "Office of the Chief Controller of Imports & Exports",
    document: "Import Registration Certificate (IRC)",
    clpCode: null,
    clpCodeNote:
      "CCI&E's BSW CLP 2912 is an Import Permit for restricted or conditional goods. The telecom lines are conditional on the BTRC NOC above, not on a CCI&E permit.",
    lines: [1, 2, 3, 4, 5, 6],
    reason: "The importer's registration with CCI&E. A one-time registration, not a per-shipment permit.",
    status: "on file",
    confidence: "required",
    whereToApply: "CCI&E (ccie.portal.gov.bd)",
    sources: ["https://ccie.portal.gov.bd/site/page/a6e988ff-47a2-4e79-bc70-13a378d3d07a/-", "https://customs.gov.bd/files/IRC.pdf"],
  },
  {
    id: "bank-lc-lca",
    agencyShort: "Bank",
    agencyFull: "LC-opening bank",
    document: "L/C and LCA (where applicable)",
    clpCode: null,
    lines: [1, 2, 3, 4, 5, 6],
    reason: "NBR Order 120/2001 para 5 lists the L/C and the LCA among the documents filed with the Bill of Entry.",
    status: "on file",
    confidence: "required",
    whereToApply: "Importer's bank",
    sources: [
      "https://bangladeshcustoms.gov.bd/download/11._ORDER120-2001-Cus_2001_PrescribedBillOfEntryAndBillOfExportOrder-2001_.pdf",
    ],
  },
];

export const bswFacts = {
  mandatoryFrom: "2025-07-01",
  organisations: 19,
  clpsIssued: 578491,
  clpsIssuedAsOf: "2025-09 (BSS, 18 Sep 2025)",
  registration: "Traders register on bswnbr.gov.bd with their BIN. Hotline 16139.",
  sources: [
    "https://nbr.gov.bd/uploads/public-notice/%E0%A6%AA%E0%A7%8D%E0%A6%B0%E0%A7%87%E0%A6%B8_%E0%A6%B0%E0%A6%BF%E0%A6%B2%E0%A6%BF%E0%A6%9C-NSW_30062025.pdf",
    "https://www.bssnews.net/news/313271",
  ],
} as const;

/* ------------------------------------------------------------------ */
/* Bill of Entry draft (SAD boxes, research/sad.md)                    */
/* ------------------------------------------------------------------ */

export const sadBoxes: SadDraft = {
  form: "Detailed Declaration - New [2014] - S.A.D., hardcopy (ASYCUDA World)",
  formSource: "https://bangladeshcustoms.gov.bd/download/Bill_of_Entry_SAD_form.pdf",
  colourBand: "Blue (import), NBR Order 120/2001 para 4(iv). Printed on A4, para 4(i).",
  header: [
    { box: "Office Code", label: "Office Code", value: "301", verified: true, note: "Customs House, Chattogram." },
    {
      box: "Registration",
      label: "Registration",
      value: "",
      verified: true,
      note: "Blank in the draft. ASYCUDA World assigns it on registration.",
    },
    {
      box: "Manifest",
      label: "Manifest",
      value: "2026/3187",
      verified: false,
      note: "IGM rotation number. Sample; the format is our assumption.",
    },
  ],
  general: [
    {
      box: "1",
      label: "DECLARATION",
      value: "IM 4",
      verified: true,
      note: "IM 4 = commercial import for home use (NBR e-payment brochure; NBR IM-4 statement).",
    },
    {
      box: "2",
      label: "Consignor/Exporter",
      value: "Shenzhen Qianhai Brightlink Electronics Co., Ltd. (sample), Bao'an District, Shenzhen, Guangdong, China",
      parts: [{ label: "BIN:", value: "" }],
      verified: true,
      note: "Exporter BIN left blank.",
    },
    { box: "3", label: "Page", value: "1 / 1", verified: true },
    { box: "4", label: "N/A", value: "", verified: true, note: "Not used." },
    { box: "5", label: "Items", value: "6", verified: true },
    { box: "6", label: "Tot pack.", value: "260", verified: true },
    {
      box: "7",
      label: "Agent Reference number",
      value: "2026 AHC-1187",
      verified: true,
      note: "Year plus the agent's own reference.",
    },
    {
      box: "8",
      label: "Consignee/Importer",
      value: "Dhanshiri Digital Ltd. (sample), Tejgaon Industrial Area, Dhaka 1208",
      parts: [{ label: "BIN:", value: "0012345670101" }],
      verified: true,
    },
    { box: "9", label: "N/A", value: "", verified: true, note: "Not used." },
    { box: "11", label: "N/A", value: "", verified: true, note: "Not used." },
    { box: "13", label: "N/A", value: "", verified: true, note: "Not used." },
    {
      box: "14",
      label: "Declarant/Agent",
      value: "Agrabad Harbour Clearing Agency (sample), Agrabad C/A, Chattogram",
      parts: [{ label: "AIN:", value: "301189731" }],
      verified: true,
    },
    {
      box: "15",
      label: "Country of export",
      value: "China",
      parts: [{ label: "15 C. E. Code", value: "CN" }],
      verified: false,
      note: "ISO alpha-2 codes per a secondary source (unverified).",
    },
    { box: "16", label: "Country of origin", value: "China", verified: true },
    {
      box: "17",
      label: "Country of destination",
      value: "Bangladesh",
      parts: [{ label: "17 C. D. Code", value: "BD" }],
      verified: false,
      note: "ISO alpha-2 code per a secondary source (unverified).",
    },
    {
      box: "18",
      label: "(no label printed)",
      value: "MV BAY LANTERN (sample) 2611W / SG",
      verified: false,
      note: "Vessel name and nationality per a secondary source (unverified).",
    },
    { box: "19", label: "CF", value: "1", verified: false, note: "Container flag. 1 = containerised is our assumption." },
    { box: "20", label: "Delivery terms", value: "CIF CHITTAGONG", verified: true },
    { box: "21", label: "N/A", value: "", verified: true, note: "Not used." },
    { box: "22", label: "Cur. Total Invoice Value", value: "USD 70,684.00", verified: true },
    {
      box: "23",
      label: "Exch. rate",
      value: "124.7500",
      verified: false,
      note: "Illustrative: Bangladesh Bank weighted average, 2 Dec 2026. Replace with the customs rate in force on the registration date.",
    },
    { box: "24", label: "Nature of transac.", value: "01", verified: false, note: "01 = LC per a secondary source (unverified)." },
    { box: "25", label: "MOT", value: "1", verified: false, note: "1 = sea per a secondary source (unverified)." },
    {
      box: "26",
      label: "MOT Domestic",
      value: "3",
      verified: false,
      note: "3 = road per a secondary source (unverified). Road from Chattogram to Dhaka is our assumption.",
    },
    {
      box: "27",
      label: "(no label printed)",
      value: "BDCGP",
      verified: false,
      note: "Port of entry per a secondary source (unverified).",
    },
    {
      box: "28",
      label: "Financial and banking data",
      value: "LC 108826010457",
      parts: [
        { label: "Bank Code", value: "" },
        { label: "Branch", value: "Gulshan, Dhaka" },
        { label: "LC No", value: "108826010457" },
        { label: "Bank Name", value: "Sample Commercial Bank PLC (fictional)" },
        { label: "Sector & Fund Src", value: "" },
      ],
      verified: true,
      note: "The LC number goes here. Bank code and sector/fund codes are left blank in the sample.",
    },
    {
      box: "29",
      label: "(no label printed)",
      value: "301",
      verified: false,
      note: "Office of entry per a secondary source (unverified). 301 = Customs House, Chattogram.",
    },
    {
      box: "30",
      label: "Location of goods",
      value: "",
      verified: false,
      note: "Filled after discharge. The code format is unverified.",
    },
    {
      box: "40",
      label: "BL/AWB/TR/RR No",
      value: "BYLN2611SZX0479",
      parts: [{ label: "S/L", value: "47" }],
      verified: true,
      note: "S/L as the IGM line number is our assumption.",
    },
    {
      box: "44",
      label: "Add. info Documents Produced Certificates and authorization",
      value: "INV QHB-2611-0387 / 12-11-2026",
      parts: [
        { label: "CRF/EXP No", value: "" },
        { label: "UP/UD", value: "" },
        { label: "A.D.", value: "" },
        { label: "INV", value: "QHB-2611-0387 / 12-11-2026" },
      ],
      verified: true,
      note: "Putting IRC or LCA in this box is unverified, so they are not entered.",
    },
    { box: "48", label: "Account Current No", value: "", verified: true },
    { box: "49", label: "Warehouse Number / Period", value: "", verified: true, note: "Not warehoused." },
  ],
  items: [
    {
      itemNo: 1,
      lineNo: 1,
      boxes: [
        {
          box: "31",
          label: "Packages and description of goods",
          value: "Wi-Fi 6 dual-band wireless router (AX3000)",
          parts: [
            { label: "Marks and numbers", value: "DDL/CTG C/NO. 1-60" },
            { label: "Fine/Penalty", value: "" },
            { label: "Nber of Pkgs", value: "60" },
            { label: "Pkg Code", value: "CT" },
            { label: "Containers No(s)", value: "SMPU 418273 3" },
            { label: "Description of Goods", value: "Wi-Fi 6 dual-band wireless router (AX3000)" },
          ],
          verified: true,
          note: "Pkg Code CT (carton) is our assumption; the BD package code list was not checked.",
        },
        { box: "32", label: "Item No.", value: "1", verified: true },
        { box: "33", label: "HS Code", value: "8517.62.30", verified: true, note: "8-digit code 85176230 in the Operative Tariff. ASYCUDA input format not checked." },
        { box: "34", label: "C. O. Code", value: "CN", verified: false, note: "ISO alpha-2 country codes per a secondary source (unverified)." },
        { box: "35", label: "Gross weight (kg)", value: "468.00", verified: true },
        {
          box: "37",
          label: "CPC",
          value: "4000 000",
          parts: [
            { label: "a", value: "4000" },
            { label: "b", value: "000" },
          ],
          verified: false,
          note: "4000 = home use with no previous procedure; 000 = no national code. Both meanings unverified.",
        },
        { box: "38", label: "Net weight (kg)", value: "270.00", verified: true },
        { box: "41", label: "Quant./Units", value: "600 PCS", verified: true },
        {
          box: "42",
          label: "(no label printed)",
          value: "17,527.50",
          verified: false,
          note: "Item price in USD: FOB 17,100.00 plus allocated freight and insurance 427.50. Box meaning from a secondary source (unverified).",
        },
        { box: "46", label: "Item Assessable value", value: "2,208,422.00", verified: true, note: "BDT. (CIF 17,527.50 + 1% landing 175.28) x 124.7500, rounded to whole taka." },
      ],
      taxes: [
        { type: "CD", taxBase: 2208422, ratePct: 10, amount: 220842, mp: "" },
        { type: "RD", taxBase: 2208422, ratePct: 0, amount: 0, mp: "" },
        { type: "SD", taxBase: 2429264, ratePct: 0, amount: 0, mp: "" },
        { type: "VAT", taxBase: 2429264, ratePct: 0, amount: 0, mp: "" },
        { type: "AT", taxBase: 2429264, ratePct: 7.5, amount: 182195, mp: "" },
        { type: "AIT", taxBase: 2208422, ratePct: 2, amount: 44168, mp: "" },
      ],
      taxTotal: 447205,
    },
    {
      itemNo: 2,
      lineNo: 2,
      boxes: [
        {
          box: "31",
          label: "Packages and description of goods",
          value: "Bluetooth true-wireless earbuds with charging case",
          parts: [
            { label: "Marks and numbers", value: "DDL/CTG C/NO. 61-80" },
            { label: "Fine/Penalty", value: "" },
            { label: "Nber of Pkgs", value: "20" },
            { label: "Pkg Code", value: "CT" },
            { label: "Containers No(s)", value: "SMPU 418273 3" },
            { label: "Description of Goods", value: "Bluetooth true-wireless earbuds with charging case" },
          ],
          verified: true,
          note: "Pkg Code CT (carton) is our assumption; the BD package code list was not checked.",
        },
        { box: "32", label: "Item No.", value: "2", verified: true },
        { box: "33", label: "HS Code", value: "8518.30.00", verified: true, note: "8-digit code 85183000 in the Operative Tariff. ASYCUDA input format not checked." },
        { box: "34", label: "C. O. Code", value: "CN", verified: false, note: "ISO alpha-2 country codes per a secondary source (unverified)." },
        { box: "35", label: "Gross weight (kg)", value: "190.00", verified: true },
        {
          box: "37",
          label: "CPC",
          value: "4000 000",
          parts: [
            { label: "a", value: "4000" },
            { label: "b", value: "000" },
          ],
          verified: false,
          note: "4000 = home use with no previous procedure; 000 = no national code. Both meanings unverified.",
        },
        { box: "38", label: "Net weight (kg)", value: "100.00", verified: true },
        { box: "41", label: "Quant./Units", value: "2,000 PCS", verified: true },
        {
          box: "42",
          label: "(no label printed)",
          value: "13,940.00",
          verified: false,
          note: "Item price in USD: FOB 13,600.00 plus allocated freight and insurance 340.00. Box meaning from a secondary source (unverified).",
        },
        { box: "46", label: "Item Assessable value", value: "1,756,405.00", verified: true, note: "BDT. (CIF 13,940.00 + 1% landing 139.40) x 124.7500, rounded to whole taka." },
      ],
      taxes: [
        { type: "CD", taxBase: 1756405, ratePct: 25, amount: 439101, mp: "" },
        { type: "RD", taxBase: 1756405, ratePct: 5, amount: 87820, mp: "" },
        { type: "SD", taxBase: 2283326, ratePct: 0, amount: 0, mp: "" },
        { type: "VAT", taxBase: 2283326, ratePct: 15, amount: 342499, mp: "" },
        { type: "AT", taxBase: 2283326, ratePct: 7.5, amount: 171249, mp: "" },
        { type: "AIT", taxBase: 1756405, ratePct: 5, amount: 87820, mp: "" },
      ],
      taxTotal: 1128489,
    },
    {
      itemNo: 3,
      lineNo: 3,
      boxes: [
        {
          box: "31",
          label: "Packages and description of goods",
          value: "LED lamps, 12 W, E27 cap, 220-240 V",
          parts: [
            { label: "Marks and numbers", value: "DDL/CTG C/NO. 81-180" },
            { label: "Fine/Penalty", value: "" },
            { label: "Nber of Pkgs", value: "100" },
            { label: "Pkg Code", value: "CT" },
            { label: "Containers No(s)", value: "SMPU 418273 3" },
            { label: "Description of Goods", value: "LED lamps, 12 W, E27 cap, 220-240 V" },
          ],
          verified: true,
          note: "Pkg Code CT (carton) is our assumption; the BD package code list was not checked.",
        },
        { box: "32", label: "Item No.", value: "3", verified: true },
        { box: "33", label: "HS Code", value: "8539.52.00", verified: true, note: "8-digit code 85395200 in the Operative Tariff. ASYCUDA input format not checked." },
        { box: "34", label: "C. O. Code", value: "CN", verified: false, note: "ISO alpha-2 country codes per a secondary source (unverified)." },
        { box: "35", label: "Gross weight (kg)", value: "780.00", verified: true },
        {
          box: "37",
          label: "CPC",
          value: "4000 000",
          parts: [
            { label: "a", value: "4000" },
            { label: "b", value: "000" },
          ],
          verified: false,
          note: "4000 = home use with no previous procedure; 000 = no national code. Both meanings unverified.",
        },
        { box: "38", label: "Net weight (kg)", value: "600.00", verified: true },
        { box: "41", label: "Quant./Units", value: "10,000 PCS", verified: true },
        {
          box: "42",
          label: "(no label printed)",
          value: "6,355.00",
          verified: false,
          note: "Item price in USD: FOB 6,200.00 plus allocated freight and insurance 155.00. Box meaning from a secondary source (unverified).",
        },
        { box: "46", label: "Item Assessable value", value: "800,714.00", verified: true, note: "BDT. (CIF 6,355.00 + 1% landing 63.55) x 124.7500, rounded to whole taka." },
      ],
      taxes: [
        { type: "CD", taxBase: 800714, ratePct: 25, amount: 200179, mp: "" },
        { type: "RD", taxBase: 800714, ratePct: 5, amount: 40036, mp: "" },
        { type: "SD", taxBase: 1040929, ratePct: 0, amount: 0, mp: "" },
        { type: "VAT", taxBase: 1040929, ratePct: 15, amount: 156139, mp: "" },
        { type: "AT", taxBase: 1040929, ratePct: 7.5, amount: 78070, mp: "" },
        { type: "AIT", taxBase: 800714, ratePct: 5, amount: 40036, mp: "" },
      ],
      taxTotal: 514460,
    },
    {
      itemNo: 4,
      lineNo: 4,
      boxes: [
        {
          box: "31",
          label: "Packages and description of goods",
          value: "Power banks for charging mobile phones, 10,000 mAh Li-ion",
          parts: [
            { label: "Marks and numbers", value: "DDL/CTG C/NO. 181-210" },
            { label: "Fine/Penalty", value: "" },
            { label: "Nber of Pkgs", value: "30" },
            { label: "Pkg Code", value: "CT" },
            { label: "Containers No(s)", value: "SMPU 418273 3" },
            { label: "Description of Goods", value: "Power banks for charging mobile phones, 10,000 mAh Li-ion" },
          ],
          verified: true,
          note: "Pkg Code CT (carton) is our assumption; the BD package code list was not checked.",
        },
        { box: "32", label: "Item No.", value: "4", verified: true },
        { box: "33", label: "HS Code", value: "8507.80.10", verified: true, note: "8-digit code 85078010 in the Operative Tariff. ASYCUDA input format not checked." },
        { box: "34", label: "C. O. Code", value: "CN", verified: false, note: "ISO alpha-2 country codes per a secondary source (unverified)." },
        { box: "35", label: "Gross weight (kg)", value: "435.00", verified: true },
        {
          box: "37",
          label: "CPC",
          value: "4000 000",
          parts: [
            { label: "a", value: "4000" },
            { label: "b", value: "000" },
          ],
          verified: false,
          note: "4000 = home use with no previous procedure; 000 = no national code. Both meanings unverified.",
        },
        { box: "38", label: "Net weight (kg)", value: "330.00", verified: true },
        { box: "41", label: "Quant./Units", value: "1,500 PCS", verified: true },
        {
          box: "42",
          label: "(no label printed)",
          value: "12,146.25",
          verified: false,
          note: "Item price in USD: FOB 11,850.00 plus allocated freight and insurance 296.25. Box meaning from a secondary source (unverified).",
        },
        { box: "46", label: "Item Assessable value", value: "1,530,397.00", verified: true, note: "BDT. (CIF 12,146.25 + 1% landing 121.46) x 124.7500, rounded to whole taka." },
      ],
      taxes: [
        { type: "CD", taxBase: 1530397, ratePct: 10, amount: 153040, mp: "" },
        { type: "RD", taxBase: 1530397, ratePct: 0, amount: 0, mp: "" },
        { type: "SD", taxBase: 1683437, ratePct: 0, amount: 0, mp: "" },
        { type: "VAT", taxBase: 1683437, ratePct: 15, amount: 252516, mp: "" },
        { type: "AT", taxBase: 1683437, ratePct: 7.5, amount: 126258, mp: "" },
        { type: "AIT", taxBase: 1530397, ratePct: 5, amount: 76520, mp: "" },
      ],
      taxTotal: 608334,
    },
    {
      itemNo: 5,
      lineNo: 5,
      boxes: [
        {
          box: "31",
          label: "Packages and description of goods",
          value: "USB-C PD wall chargers, 20 W",
          parts: [
            { label: "Marks and numbers", value: "DDL/CTG C/NO. 211-240" },
            { label: "Fine/Penalty", value: "" },
            { label: "Nber of Pkgs", value: "30" },
            { label: "Pkg Code", value: "CT" },
            { label: "Containers No(s)", value: "SMPU 418273 3" },
            { label: "Description of Goods", value: "USB-C PD wall chargers, 20 W" },
          ],
          verified: true,
          note: "Pkg Code CT (carton) is our assumption; the BD package code list was not checked.",
        },
        { box: "32", label: "Item No.", value: "5", verified: true },
        { box: "33", label: "HS Code", value: "8504.40.90", verified: true, note: "8-digit code 85044090 in the Operative Tariff. ASYCUDA input format not checked." },
        { box: "34", label: "C. O. Code", value: "CN", verified: false, note: "ISO alpha-2 country codes per a secondary source (unverified)." },
        { box: "35", label: "Gross weight (kg)", value: "216.00", verified: true },
        {
          box: "37",
          label: "CPC",
          value: "4000 000",
          parts: [
            { label: "a", value: "4000" },
            { label: "b", value: "000" },
          ],
          verified: false,
          note: "4000 = home use with no previous procedure; 000 = no national code. Both meanings unverified.",
        },
        { box: "38", label: "Net weight (kg)", value: "135.00", verified: true },
        { box: "41", label: "Quant./Units", value: "3,000 PCS", verified: true },
        {
          box: "42",
          label: "(no label printed)",
          value: "9,071.25",
          verified: false,
          note: "Item price in USD: FOB 8,850.00 plus allocated freight and insurance 221.25. Box meaning from a secondary source (unverified).",
        },
        { box: "46", label: "Item Assessable value", value: "1,142,955.00", verified: true, note: "BDT. (CIF 9,071.25 + 1% landing 90.71) x 124.7500, rounded to whole taka." },
      ],
      taxes: [
        { type: "CD", taxBase: 1142955, ratePct: 10, amount: 114296, mp: "" },
        { type: "RD", taxBase: 1142955, ratePct: 0, amount: 0, mp: "" },
        { type: "SD", taxBase: 1257251, ratePct: 0, amount: 0, mp: "" },
        { type: "VAT", taxBase: 1257251, ratePct: 15, amount: 188588, mp: "" },
        { type: "AT", taxBase: 1257251, ratePct: 7.5, amount: 94294, mp: "" },
        { type: "AIT", taxBase: 1142955, ratePct: 5, amount: 57148, mp: "" },
      ],
      taxTotal: 454326,
    },
    {
      itemNo: 6,
      lineNo: 6,
      boxes: [
        {
          box: "31",
          label: "Packages and description of goods",
          value: "Smart watches with Bluetooth calling",
          parts: [
            { label: "Marks and numbers", value: "DDL/CTG C/NO. 241-260" },
            { label: "Fine/Penalty", value: "" },
            { label: "Nber of Pkgs", value: "20" },
            { label: "Pkg Code", value: "CT" },
            { label: "Containers No(s)", value: "SMPU 418273 3" },
            { label: "Description of Goods", value: "Smart watches with Bluetooth calling" },
          ],
          verified: true,
          note: "Pkg Code CT (carton) is our assumption; the BD package code list was not checked.",
        },
        { box: "32", label: "Item No.", value: "6", verified: true },
        { box: "33", label: "HS Code", value: "8517.62.70", verified: true, note: "8-digit code 85176270 in the Operative Tariff. ASYCUDA input format not checked." },
        { box: "34", label: "C. O. Code", value: "CN", verified: false, note: "ISO alpha-2 country codes per a secondary source (unverified)." },
        { box: "35", label: "Gross weight (kg)", value: "110.00", verified: true },
        {
          box: "37",
          label: "CPC",
          value: "4000 000",
          parts: [
            { label: "a", value: "4000" },
            { label: "b", value: "000" },
          ],
          verified: false,
          note: "4000 = home use with no previous procedure; 000 = no national code. Both meanings unverified.",
        },
        { box: "38", label: "Net weight (kg)", value: "40.00", verified: true },
        { box: "41", label: "Quant./Units", value: "800 PCS", verified: true },
        {
          box: "42",
          label: "(no label printed)",
          value: "11,644.00",
          verified: false,
          note: "Item price in USD: FOB 11,360.00 plus allocated freight and insurance 284.00. Box meaning from a secondary source (unverified).",
        },
        { box: "46", label: "Item Assessable value", value: "1,467,115.00", verified: true, note: "BDT. (CIF 11,644.00 + 1% landing 116.44) x 124.7500, rounded to whole taka." },
      ],
      taxes: [
        { type: "CD", taxBase: 1467115, ratePct: 25, amount: 366779, mp: "" },
        { type: "RD", taxBase: 1467115, ratePct: 5, amount: 73356, mp: "" },
        { type: "SD", taxBase: 1907250, ratePct: 0, amount: 0, mp: "" },
        { type: "VAT", taxBase: 1907250, ratePct: 15, amount: 286088, mp: "" },
        { type: "AT", taxBase: 1907250, ratePct: 7.5, amount: 143044, mp: "" },
        { type: "AIT", taxBase: 1467115, ratePct: 5, amount: 73356, mp: "" },
      ],
      taxTotal: 942623,
    },
  ],
  accounting: [
    { box: "B", label: "Mode of payment", value: "CASH", verified: true },
    { box: "B", label: "Assessment number / Date", value: "", verified: true },
    { box: "B", label: "Receipt number / Date", value: "", verified: true },
    { box: "B", label: "Guarantee / Date", value: "", verified: true },
    { box: "B", label: "DF/CVAT/FP BDT", value: "", verified: true },
    {
      box: "B",
      label: "Total declaration BDT",
      value: "4,095,437.00",
      verified: true,
      note: "Sum of the six box 47 totals. Excludes the 10% AIT on the C&F commission (ITA 2023 s.122).",
    },
  ],
  notes: [
    "Box labels are copied from NBR's SAD hardcopy. Boxes 18, 27, 29, 42, 43 and 45 have no printed label; their meaning comes from a secondary source.",
    "Box 47 on the template has only column headers (Type, Tax base, Rate, Amount, MP). The CD, RD, SD, VAT, AT, AIT rows are our layout; ASYCUDA tax-type codes are unverified.",
    "Boxes 50 to 54 (principal and transit) are not used for IM 4.",
    "ClearPath prepares this draft. The agent keys it into ASYCUDA World; ClearPath does not submit.",
  ],
};

/* ------------------------------------------------------------------ */
/* Validation checklist                                                */
/* ------------------------------------------------------------------ */

export const validations: ValidationCheck[] = [
  {
    id: "invoice-sum",
    title: "Invoice total equals the sum of lines",
    result: "pass",
    detail:
      "Lines add up to FOB USD 68,960.00. Plus freight 1,640.00 and insurance 84.00 gives CIF USD 70,684.00, the invoice total.",
    lines: [1, 2, 3, 4, 5, 6],
    sadBoxes: ["22", "42"],
  },
  {
    id: "mass-packages",
    title: "Gross mass is at least net mass, and packages match the B/L",
    result: "pass",
    detail:
      "Gross 2,199.0 kg against net 1,475.0 kg, and gross is above net on every line. 260 cartons on the packing list and on the B/L.",
    lines: [1, 2, 3, 4, 5, 6],
    sadBoxes: ["6", "35", "38"],
  },
  {
    id: "hs-in-tariff",
    title: "Every HS code exists in the FY2026-27 tariff",
    result: "pass",
    detail:
      "All six confirmed codes are in the FY2026-27 Operative Tariff. 8517.62.70 (smart watch) is a new line this year.",
    lines: [1, 2, 3, 4, 5, 6],
    sadBoxes: ["33"],
    source: "https://nbr.gov.bd/uploads/tariff_schedule/Chapter_851.pdf",
  },
  {
    id: "hs-low-confidence",
    title: "Low-confidence HS line confirmed by the agent",
    result: "pass",
    detail:
      "LED bulbs came in at 0.58 confidence. The agent confirmed 8539.52.00 (TTI 64.25%). Declaring 9405.11.00 would have added ৳7,65,082 in tax (TTI 159.8%).",
    lines: [3],
    sadBoxes: ["33"],
  },
  {
    id: "btrc-noc-missing",
    title: "BTRC import NOC missing for Wi-Fi routers",
    result: "fail",
    detail:
      "600 Wi-Fi routers need BTRC's prior import permission (NOC, BSW CLP 3803 likely). None is on file. Apply on BSW before filing, or the B/E will stall. The earbuds and smartwatches may need the same NOC: confirm.",
    lines: [1, 2, 6],
    sadBoxes: ["44"],
    source: SRC_BTRC_GUIDELINE,
  },
  {
    id: "router-vat-wording",
    title: "Router VAT exemption wording does not match the tariff",
    result: "warn",
    detail:
      "The Operative Tariff shows VAT 0 for 8517.62.30. SRO 127-Ain/2026/332-Mushak exempts it at import only as \"computer modem\"; \"router\" appears only in the trader-stage table. If 15% VAT is charged, tax on this line rises by ৳3,64,390 (TTI 36.75% instead of 20.25%).",
    lines: [1],
    sadBoxes: ["47"],
    source: "https://nbr.gov.bd/uploads/sros/VAT_SRO-127.pdf",
  },
  {
    id: "lc-covers-invoice",
    title: "LC value covers the invoice",
    result: "pass",
    detail: "LC USD 71,000.00 against invoice CIF USD 70,684.00. USD 316.00 left on the LC.",
    lines: [],
    sadBoxes: ["28"],
  },
  {
    id: "exchange-rate-date",
    title: "Exchange rate is not yet the customs rate for the filing date",
    result: "warn",
    detail:
      "124.7500 is Bangladesh Bank's weighted average on 2 Dec 2026, not confirmed as the customs rate. Customs Act 2023 s.30 applies the rate in force on the registration date. Replace it before filing.",
    lines: [],
    sadBoxes: ["23"],
    source: "https://www.bb.org.bd/econdata/exchange_rate/exchange_rate_02_12_2026.pdf",
  },
  {
    id: "freight-cap",
    title: "Freight is within the valuation cap",
    result: "pass",
    detail:
      "Freight USD 1,640.00 is 2.38% of FOB. Valuation Rules 2000 rule 10(2) caps freight at 20% of FOB.",
    lines: [],
    sadBoxes: ["46"],
    source:
      "https://bangladeshcustoms.gov.bd/sro/9._SRO57-Law-2000-1821-Cus_2000_CustomsValuation(DeterminationOfValueForImportedGoods)Rules-2000_.pdf",
  },
];

/* ------------------------------------------------------------------ */
/* Declarations queue (dashboard)                                      */
/* ------------------------------------------------------------------ */

export const queue: QueueItem[] = [
  {
    id: "CP-2611-0412",
    importer: "Dhanshiri Digital Ltd. (sample)",
    sector: "Consumer electronics",
    goods: "Wi-Fi routers, earbuds, LED bulbs, power banks, chargers, smartwatches",
    status: "Needs permit",
    flag: "BTRC NOC missing for routers",
    vessel: "MV Bay Lantern (sample)",
    eta: "2026-12-06",
    landed: false,
    lines: 6,
    valueUsd: 70684.0,
    timeSavedHoursEstimate: 4.5,
    freeDaysLeft: null,
    beRef: null,
  },
  {
    id: "CP-2611-0409",
    importer: "Nabanna Foods Ltd. (sample)",
    sector: "FMCG",
    goods: "Full-cream milk powder, 25 kg bags",
    status: "Ready to file",
    flag: "BAEC radiation certificate (CLP 3502) on file",
    vessel: "MV Kestrel Bay (sample)",
    eta: "2026-12-02",
    landed: true,
    lines: 2,
    valueUsd: 186500.0,
    timeSavedHoursEstimate: 3.0,
    freeDaysLeft: 2,
    beRef: null,
  },
  {
    id: "CP-2611-0405",
    importer: "Lalmai Pharmaceuticals Ltd. (sample)",
    sector: "Pharma raw material",
    goods: "Paracetamol API and excipients",
    status: "Filed",
    flag: "DGDA block-list approval (CLP 4701) on file",
    vessel: "MV Orchid Strait (sample)",
    eta: "2026-11-29",
    landed: true,
    lines: 4,
    valueUsd: 92300.0,
    timeSavedHoursEstimate: 3.5,
    freeDaysLeft: 1,
    beRef: "301/2026/C-0000405 (sample)",
  },
  {
    id: "CP-2611-0398",
    importer: "Tongi Trims & Labels Ltd. (sample)",
    sector: "Garment accessories",
    goods: "Metal zippers, woven labels, buttons",
    status: "Assessed",
    flag: "Duty payment pending",
    vessel: "MV Coral Ridge (sample)",
    eta: "2026-11-27",
    landed: true,
    lines: 9,
    valueUsd: 41250.0,
    timeSavedHoursEstimate: 5.0,
    freeDaysLeft: 0,
    beRef: "301/2026/C-0000398 (sample)",
  },
  {
    id: "CP-2612-0418",
    importer: "Savar Knit Composite Ltd. (sample)",
    sector: "Machinery",
    goods: "Circular knitting machines (2 units) and spare parts",
    status: "Draft",
    flag: "Check BKMEA machinery release certificate (CLP 5103)",
    vessel: "MV Harbour Finch (sample)",
    eta: "2026-12-11",
    landed: false,
    lines: 3,
    valueUsd: 214000.0,
    timeSavedHoursEstimate: 2.5,
    freeDaysLeft: null,
    beRef: null,
  },
  {
    id: "CP-2611-0411",
    importer: "Coolbreeze HVAC Supplies (sample)",
    sector: "Refrigerants",
    goods: "HFC refrigerant R-134a",
    status: "Needs permit",
    flag: "DoE HFC import licence (CLP 4604) not on file",
    vessel: "MV Bay Lantern (sample)",
    eta: "2026-12-06",
    landed: false,
    lines: 2,
    valueUsd: 28600.0,
    timeSavedHoursEstimate: 2.0,
    freeDaysLeft: null,
    beRef: null,
  },
  {
    id: "CP-2611-0407",
    importer: "Uttara Mobile Accessories (sample)",
    sector: "Consumer electronics",
    goods: "Phone cases, USB-C cables, screen protectors",
    status: "Ready to file",
    flag: null,
    vessel: "MV Kestrel Bay (sample)",
    eta: "2026-12-02",
    landed: true,
    lines: 7,
    valueUsd: 23900.0,
    timeSavedHoursEstimate: 4.0,
    freeDaysLeft: 2,
    beRef: null,
  },
  {
    id: "CP-2611-0401",
    importer: "Sylhet Home Care Ltd. (sample)",
    sector: "FMCG",
    goods: "Soap noodles, fragrance compounds",
    status: "Filed",
    flag: null,
    vessel: "MV Coral Ridge (sample)",
    eta: "2026-11-27",
    landed: true,
    lines: 3,
    valueUsd: 64800.0,
    timeSavedHoursEstimate: 2.5,
    freeDaysLeft: 0,
    beRef: "301/2026/C-0000401 (sample)",
  },
];

export const queueNotes = {
  timeSaved: sampleNotes.timeSaved,
  freeDays: sampleNotes.freeDays,
  beRef:
    "B/E references are dummy sample numbers, zero-padded so they cannot match a real Chattogram filing.",
} as const;

/*
 * ------------------------------------------------------------------
 * Arithmetic (check of dutyTable)
 * ------------------------------------------------------------------
 * Inputs
 *   FOB total USD 68,960.00; freight 1,640.00; insurance 84.00; CIF 70,684.00.
 *   F&I = 1,724.00 = 2.5% of FOB, so each line gets F&I = 2.5% of its FOB.
 *   Landing charge 1% of CIF (Valuation Rules 2000 r.10(2)). Rate 124.75 (illustrative).
 *   Rounding: USD to cents, BDT to whole taka, half up, each tax before the next base.
 *   Bases (sad.md): CD, RD, AIT on AV. SD on AV+CD+RD. VAT and AT on AV+CD+RD+SD.
 *   TTI (tariff.md): CD + RD + SD(1+CD+RD) + VAT(1+CD+RD+SD) + AIT + AT(1+CD+RD+SD).
 *
 * Line 1  Wi-Fi 6 router  8517.62.30  (CD 10 / SD 0 / VAT 0 / AIT 2 / RD 0 / AT 7.5)
 *   FOB 17,100.00 + F&I 427.50 = CIF 17,527.50; landing 1% = 175.28; AV USD 17,702.78
 *   AV BDT = 17,702.78 x 124.75 = 2,208,421.8050 -> 2,208,422
 *   CD  10% x 2,208,422 = 220,842.20 -> 220,842
 *   RD  0% x 2,208,422 = 0.00 -> 0
 *   SD  0% x 2,429,264 (AV+CD+RD) = 0.00 -> 0
 *   VAT 0% x 2,429,264 (AV+CD+RD+SD) = 0.00 -> 0
 *   AT  7.5% x 2,429,264 = 182,194.800 -> 182,195
 *   AIT 2% x 2,208,422 = 44,168.44 -> 44,168
 *   Total 447,205; total / AV = 20.2500%; tariff TTI 20.25%
 *
 * Line 2  Earbuds  8518.30.00  (CD 25 / SD 0 / VAT 15 / AIT 5 / RD 5 / AT 7.5)
 *   FOB 13,600.00 + F&I 340.00 = CIF 13,940.00; landing 1% = 139.40; AV USD 14,079.40
 *   AV BDT = 14,079.40 x 124.75 = 1,756,405.1500 -> 1,756,405
 *   CD  25% x 1,756,405 = 439,101.25 -> 439,101
 *   RD  5% x 1,756,405 = 87,820.25 -> 87,820
 *   SD  0% x 2,283,326 (AV+CD+RD) = 0.00 -> 0
 *   VAT 15% x 2,283,326 (AV+CD+RD+SD) = 342,498.90 -> 342,499
 *   AT  7.5% x 2,283,326 = 171,249.450 -> 171,249
 *   AIT 5% x 1,756,405 = 87,820.25 -> 87,820
 *   Total 1,128,489; total / AV = 64.2499%; tariff TTI 64.25%
 *
 * Line 3  LED bulbs  8539.52.00  (CD 25 / SD 0 / VAT 15 / AIT 5 / RD 5 / AT 7.5)
 *   FOB 6,200.00 + F&I 155.00 = CIF 6,355.00; landing 1% = 63.55; AV USD 6,418.55
 *   AV BDT = 6,418.55 x 124.75 = 800,714.1125 -> 800,714
 *   CD  25% x 800,714 = 200,178.50 -> 200,179
 *   RD  5% x 800,714 = 40,035.70 -> 40,036
 *   SD  0% x 1,040,929 (AV+CD+RD) = 0.00 -> 0
 *   VAT 15% x 1,040,929 (AV+CD+RD+SD) = 156,139.35 -> 156,139
 *   AT  7.5% x 1,040,929 = 78,069.675 -> 78,070
 *   AIT 5% x 800,714 = 40,035.70 -> 40,036
 *   Total 514,460; total / AV = 64.2502%; tariff TTI 64.25%
 *
 * Line 4  Power banks  8507.80.10  (CD 10 / SD 0 / VAT 15 / AIT 5 / RD 0 / AT 7.5)
 *   FOB 11,850.00 + F&I 296.25 = CIF 12,146.25; landing 1% = 121.46; AV USD 12,267.71
 *   AV BDT = 12,267.71 x 124.75 = 1,530,396.8225 -> 1,530,397
 *   CD  10% x 1,530,397 = 153,039.70 -> 153,040
 *   RD  0% x 1,530,397 = 0.00 -> 0
 *   SD  0% x 1,683,437 (AV+CD+RD) = 0.00 -> 0
 *   VAT 15% x 1,683,437 (AV+CD+RD+SD) = 252,515.55 -> 252,516
 *   AT  7.5% x 1,683,437 = 126,257.775 -> 126,258
 *   AIT 5% x 1,530,397 = 76,519.85 -> 76,520
 *   Total 608,334; total / AV = 39.7501%; tariff TTI 39.75%
 *
 * Line 5  USB-C chargers  8504.40.90  (CD 10 / SD 0 / VAT 15 / AIT 5 / RD 0 / AT 7.5)
 *   FOB 8,850.00 + F&I 221.25 = CIF 9,071.25; landing 1% = 90.71; AV USD 9,161.96
 *   AV BDT = 9,161.96 x 124.75 = 1,142,954.5100 -> 1,142,955
 *   CD  10% x 1,142,955 = 114,295.50 -> 114,296
 *   RD  0% x 1,142,955 = 0.00 -> 0
 *   SD  0% x 1,257,251 (AV+CD+RD) = 0.00 -> 0
 *   VAT 15% x 1,257,251 (AV+CD+RD+SD) = 188,587.65 -> 188,588
 *   AT  7.5% x 1,257,251 = 94,293.825 -> 94,294
 *   AIT 5% x 1,142,955 = 57,147.75 -> 57,148
 *   Total 454,326; total / AV = 39.7501%; tariff TTI 39.75%
 *
 * Line 6  Smartwatches  8517.62.70  (CD 25 / SD 0 / VAT 15 / AIT 5 / RD 5 / AT 7.5)
 *   FOB 11,360.00 + F&I 284.00 = CIF 11,644.00; landing 1% = 116.44; AV USD 11,760.44
 *   AV BDT = 11,760.44 x 124.75 = 1,467,114.8900 -> 1,467,115
 *   CD  25% x 1,467,115 = 366,778.75 -> 366,779
 *   RD  5% x 1,467,115 = 73,355.75 -> 73,356
 *   SD  0% x 1,907,250 (AV+CD+RD) = 0.00 -> 0
 *   VAT 15% x 1,907,250 (AV+CD+RD+SD) = 286,087.50 -> 286,088
 *   AT  7.5% x 1,907,250 = 143,043.750 -> 143,044
 *   AIT 5% x 1,467,115 = 73,355.75 -> 73,356
 *   Total 942,623; total / AV = 64.2501%; tariff TTI 64.25%
 *
 * Totals
 *   AV 8,906,008 | CD 1,494,237 | RD 201,212 | SD 0 | VAT 1,225,830 | AT 795,110 | AIT 379,048
 *   Total tax 4,095,437 = 45.99% of AV. AV + tax 13,001,445.
 *   Cross-check: 70,684.00 x 1.01 = 71,390.84 x 124.75 = 8,906,007.29 -> 8,906,007, one taka
 *   below the line sum because each line is rounded separately.
 *
 * Router VAT risk (validation "router-vat-wording")
 *   15% x 2,429,264 = 364,389.60 -> 364,390. Line total 447,205 + 364,390 = 811,595
 *   = 36.7500% of AV, matching the 36.75% in tariff.md. Consignment total 4,459,827.
 *
 * Costly LED confusion (hsCandidates line 3, rank 2)
 *   9405.11.00 (CD 25 / SD 60 / VAT 15 / AIT 5 / RD 5 / AT 7.5) on AV 800,714:
 *   CD 200,179 + RD 40,036 + SD 60% x 1,040,929 = 624,557 + VAT 15% x 1,665,486 = 249,823
 *   + AT 7.5% x 1,665,486 = 124,911 + AIT 40,036 = 1,279,542 (159.80% of AV).
 *   Extra tax against 8539.52.00: 765,082.
 */
