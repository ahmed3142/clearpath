// What a Bill of Entry needs and a commercial invoice does not say. The agent types these in;
// nothing is filled in for them. One table describes every field, for the form and the checks;
// the limits are those of backend/app/boe/models.py.

export const DETAIL_KEYS = [
  "exchangeRate",
  "exchangeRateDate",
  "exchangeRateSource",
  "rateIsCustoms",
  "importerName",
  "importerBin",
  "importerAddress",
  "exporterName",
  "exporterCountry",
  "exporterAddress",
  "agentName",
  "agentAin",
  "agentReference",
  "officeCode",
  "agentAddress",
  "transportMode",
  "blNumber",
  "packages",
  "packageCode",
  "lcNumber",
  "lcAmount",
  "lcDate",
  "lcBank",
  "lcBranch",
  "vessel",
  "flag",
  "portOfEntry",
  "manifest",
  "manifestLine",
  "containers",
  "grossKg",
  "inlandMode",
  "shippingMarks",
  "cpc",
  "paymentMode",
] as const;
export type DetailKey = (typeof DETAIL_KEYS)[number];
export type Details = Readonly<Record<DetailKey, string>>;

export const EMPTY_DETAILS: Details = Object.freeze(
  Object.fromEntries(DETAIL_KEYS.map((k) => [k, ""])) as Record<DetailKey, string>,
);

type Option = { value: string; label: string };

export type DetailField = {
  label: string;
  /** The SAD box it lands in. */
  box?: string;
  hint?: string;
  input?: "text" | "decimal" | "numeric" | "date" | "checkbox";
  options?: readonly Option[];
  /** What to say while a required field is empty. Absent: the field may stay empty. */
  needed?: string;
  check?(value: string): string | undefined;
};

const MODES: readonly Option[] = [
  { value: "sea", label: "Sea" },
  { value: "air", label: "Air" },
  { value: "road", label: "Road" },
  { value: "rail", label: "Rail" },
];

/** UN/ECE Recommendation 21 codes. Whether ASYCUDA takes the same list was not checked. */
export const PACKAGES: readonly (Option & { kind: string })[] = [
  { value: "CT", label: "Cartons (CT)", kind: "cartons" },
  { value: "BX", label: "Boxes (BX)", kind: "boxes" },
  { value: "BG", label: "Bags (BG)", kind: "bags" },
  { value: "BL", label: "Bales (BL)", kind: "bales" },
  { value: "DR", label: "Drums (DR)", kind: "drums" },
  { value: "PX", label: "Pallets (PX)", kind: "pallets" },
  { value: "RO", label: "Rolls (RO)", kind: "rolls" },
  { value: "PK", label: "Packages (PK)", kind: "packages" },
];

/** "1,234.5" → 1234.5, or undefined. */
const number = (v: string): number | undefined =>
  /^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(v) ? Number(v.replace(/,/g, "")) : undefined;
const decimalsOf = (v: string) => v.split(".")[1]?.length ?? 0;

const matches = (pattern: RegExp, message: string) => (v: string) => (pattern.test(v) ? undefined : message);
const upTo = (max: number) => (v: string) => (v.length > max ? `Use at most ${max} characters.` : undefined);
const between = (low: number, high: number, places: number, message: string) => (v: string) => {
  const n = number(v);
  return n === undefined || n < low || n > high || decimalsOf(v) > places ? message : undefined;
};
const country = matches(/^[A-Za-z]{2}$/, "Use the two-letter country code, such as CN.");
/** "2026-12-05", and a day that exists. */
export function isIsoDate(v: string): boolean {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00Z`) : undefined;
  return day !== undefined && !Number.isNaN(day.getTime()) && day.toISOString().startsWith(v);
}
const date = (v: string) => (isIsoDate(v) ? undefined : "Enter a date.");

/** BINs are printed with spaces or a hyphen; the form takes the 13 digits. */
export const binDigits = (typed: string): string => typed.replace(/[\s-]/g, "");
export const containersOf = (typed: string): string[] =>
  typed
    .split(/[,;\n]/)
    .map((c) => c.trim())
    .filter((c) => c !== "");

export const DETAIL_FIELDS: Readonly<Record<DetailKey, DetailField>> = {
  exchangeRate: {
    label: "Taka for one US dollar",
    box: "23",
    input: "decimal",
    needed: "Enter the exchange rate.",
    check: between(0.0001, 1000, 6, "Enter a rate, such as 121.5."),
  },
  exchangeRateDate: { label: "Date of the rate", input: "date", needed: "Enter the date of the rate.", check: date },
  exchangeRateSource: {
    label: "Where the rate is from",
    hint: "Such as “NBR customs rate” or “Bangladesh Bank weighted average”",
    needed: "Enter where the rate is from.",
    check: upTo(200),
  },
  rateIsCustoms: {
    label: "This is the customs rate in force on the day the Bill of Entry is registered",
    input: "checkbox",
  },
  importerName: { label: "Importer's name", box: "8", needed: "Enter the importer's name.", check: upTo(200) },
  importerBin: {
    label: "Importer's BIN",
    box: "8",
    input: "numeric",
    hint: "13 digits",
    needed: "Enter the importer's BIN.",
    check: (v) => (/^\d{13}$/.test(binDigits(v)) ? undefined : "A BIN for imports has 13 digits."),
  },
  importerAddress: { label: "Importer's address", box: "8", check: upTo(300) },
  exporterName: { label: "Exporter's name", box: "2", needed: "Enter the exporter's name.", check: upTo(200) },
  exporterCountry: {
    label: "Country of export",
    box: "15",
    hint: "Two-letter code, such as CN",
    needed: "Enter the country of export.",
    check: country,
  },
  exporterAddress: { label: "Exporter's address", box: "2", check: upTo(300) },
  agentName: { label: "C&F agent's name", box: "14", needed: "Enter the C&F agent's name.", check: upTo(200) },
  agentAin: {
    label: "Agent's AIN",
    box: "14",
    hint: "Agent Identification Number",
    needed: "Enter the agent's AIN.",
    check: upTo(40),
  },
  agentReference: {
    label: "Your reference",
    box: "7",
    hint: "Your own number for this job",
    needed: "Enter your reference.",
    check: upTo(40),
  },
  officeCode: {
    label: "Customs office code",
    input: "numeric",
    hint: "3 digits. 301 is Customs House, Chattogram",
    needed: "Enter the customs office code.",
    check: matches(/^\d{3}$/, "An office code has 3 digits."),
  },
  agentAddress: { label: "Agent's address", box: "14", check: upTo(300) },
  transportMode: {
    label: "Transport to Bangladesh",
    box: "25",
    options: MODES,
    needed: "Choose how the goods arrive.",
  },
  blNumber: { label: "B/L, air waybill or truck receipt number", box: "40", needed: "Enter the B/L number.", check: upTo(40) },
  packages: {
    label: "Packages on the B/L",
    box: "6",
    input: "numeric",
    needed: "Enter the number of packages on the B/L.",
    check: between(1, 1_000_000, 0, "Enter a whole number of packages."),
  },
  packageCode: { label: "Kind of package", box: "31", options: PACKAGES, needed: "Choose the kind of package." },
  lcNumber: { label: "L/C number", box: "28", check: upTo(40) },
  lcAmount: {
    label: "L/C amount, USD",
    input: "decimal",
    check: between(0.01, 1_000_000_000, 2, "Enter an amount, such as 50000.00."),
  },
  lcDate: { label: "L/C date", input: "date", check: date },
  lcBank: { label: "Bank", box: "28", check: upTo(300) },
  lcBranch: { label: "Branch", box: "28", check: upTo(300) },
  vessel: { label: "Vessel and voyage, or flight", box: "18", check: upTo(300) },
  flag: { label: "Vessel's flag", box: "18", hint: "Two-letter country code", check: country },
  portOfEntry: { label: "Port of entry", box: "27", hint: "UN/LOCODE, such as BDCGP", check: upTo(300) },
  manifest: { label: "Manifest (IGM) number", check: upTo(300) },
  manifestLine: {
    label: "Line on the manifest",
    box: "40",
    input: "numeric",
    check: between(1, 1_000_000, 0, "Enter a whole number."),
  },
  containers: {
    label: "Container numbers",
    box: "31",
    hint: "Separate them with commas",
    check: (v) =>
      containersOf(v).length > 50
        ? "Enter at most 50 containers."
        : containersOf(v).some((c) => c.length > 40)
          ? "Separate the numbers with commas."
          : undefined,
  },
  grossKg: {
    label: "Gross weight on the B/L, kg",
    input: "decimal",
    check: between(0, 100_000_000, 3, "Enter kilograms, with at most three decimals."),
  },
  inlandMode: { label: "Transport from the port", box: "26", options: MODES },
  shippingMarks: { label: "Shipping marks", box: "31", check: upTo(150) },
  cpc: {
    label: "Customs procedure code (CPC)",
    box: "37",
    hint: "Such as 4000 000",
    check: matches(/^\d{4} ?\d{3}$/, "Use 7 digits, such as 4000 000."),
  },
  paymentMode: { label: "Mode of payment", box: "B", check: upTo(300) },
};

export type DetailGroup = { title: string; keys: readonly DetailKey[] };

/** The form's groups. Everything required is here; the rest is under "More boxes". */
export const DETAIL_GROUPS: readonly DetailGroup[] = [
  { title: "Exchange rate", keys: ["exchangeRate", "exchangeRateDate", "exchangeRateSource", "rateIsCustoms"] },
  { title: "Importer", keys: ["importerName", "importerBin"] },
  { title: "Exporter", keys: ["exporterName", "exporterCountry"] },
  { title: "C&F agent", keys: ["agentName", "agentAin", "agentReference", "officeCode"] },
  { title: "Bill of lading", keys: ["transportMode", "blNumber", "packages", "packageCode"] },
];
export const OPTIONAL_GROUPS: readonly DetailGroup[] = [
  { title: "Letter of credit", keys: ["lcNumber", "lcAmount", "lcDate", "lcBank", "lcBranch"] },
  { title: "Addresses", keys: ["importerAddress", "exporterAddress", "agentAddress"] },
  {
    title: "Transport",
    keys: ["vessel", "flag", "portOfEntry", "manifest", "manifestLine", "containers", "grossKg", "inlandMode"],
  },
  { title: "Other boxes", keys: ["shippingMarks", "cpc", "paymentMode"] },
];

const LC_KEYS = ["lcNumber", "lcAmount", "lcDate", "lcBank", "lcBranch"] as const;
/** The L/C is optional, but the draft cannot show half of one. */
const LC_NEEDS: Partial<Record<DetailKey, string>> = {
  lcNumber: "Enter the L/C number, or clear the other L/C fields.",
  lcAmount: "Enter the L/C amount, or clear the other L/C fields.",
};
export const hasLc = (d: Details): boolean => LC_KEYS.some((k) => d[k].trim() !== "");

export type DetailProblem = { label: string; message: string; kind: "missing" | "invalid" };

export function detailProblem(key: DetailKey, d: Details): DetailProblem | undefined {
  const f = DETAIL_FIELDS[key];
  const value = d[key].trim();
  if (value === "") {
    const message = f.needed ?? (hasLc(d) ? LC_NEEDS[key] : undefined);
    return message === undefined ? undefined : { label: f.label, message, kind: "missing" };
  }
  const message = f.options
    ? f.options.some((o) => o.value === value)
      ? undefined
      : f.needed
    : f.check?.(value);
  return message === undefined ? undefined : { label: f.label, message, kind: "invalid" };
}
