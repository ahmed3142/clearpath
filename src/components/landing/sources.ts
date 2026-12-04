// Numbered sources for the landing page, in order of first citation on the page.
// Wording on the page follows research/stats.md and research/bsw.md (verified 2026-12-04).

export type Source = {
  id: string;
  /** What the source is, as listed in the footer */
  title: string;
  /** What the page cites it for */
  note: string;
  links: Array<{ label: string; href: string }>;
};

export const SOURCES: Source[] = [
  {
    id: "trs-2026",
    title: "NBR Time Release Study 2026, as reported by The Daily Star, 23 Oct 2026",
    note: "Chattogram containerised imports: 13.2 days on average, 7.4 of them before the Bill of Entry is filed, 5.8 after",
    links: [
      {
        label: "thedailystar.net",
        href: "https://www.thedailystar.net/business/economy/news/ctg-port-clearance-slows-post-declaration-delays-double-4305231",
      },
    ],
  },
  {
    id: "trs-2022",
    title: "NBR Time Release Study 2022, Figure IIC",
    note: "Chattogram: importers and their customs brokers 75% of clearance time, port 14%, customs 8%, other agencies 2%, shipping agent 1%",
    links: [{ label: "nbr.gov.bd (PDF)", href: "https://nbr.gov.bd/uploads/publications/TRS_2022.pdf" }],
  },
  {
    id: "bsw-2025",
    title: "NBR press release on the Bangladesh Single Window, 30 Jun 2025",
    note: "From 1 July 2025, certificates, licences and permits from 19 organisations go through BSW for customs clearance",
    links: [
      {
        label: "nbr.gov.bd (PDF)",
        href: "https://nbr.gov.bd/uploads/public-notice/%E0%A6%AA%E0%A7%8D%E0%A6%B0%E0%A7%87%E0%A6%B8_%E0%A6%B0%E0%A6%BF%E0%A6%B2%E0%A6%BF%E0%A6%9C-NSW_30062025.pdf",
      },
    ],
  },
  {
    id: "fe-2026",
    title: "The Financial Express, 17 Aug 2026",
    note: "About 2,205 import Bills of Entry a day at Chattogram Custom House",
    links: [
      {
        label: "thefinancialexpress.com.bd",
        href: "https://today.thefinancialexpress.com.bd/public/last-page/capital-machinery-faces-longest-port-delays-1786905133",
      },
    ],
  },
  {
    id: "tbs-2026",
    title: "The Business Standard, 12 Oct 2026",
    note: "Chattogram Custom House processes an average of 2,205 import Bills of Entry daily",
    links: [
      {
        label: "tbsnews.net",
        href: "https://www.tbsnews.net/bangladesh/pay-48-more-container-cargo-clearance-time-drags-11-days-1569816",
      },
    ],
  },
  {
    id: "tariff",
    title: "NBR Operative Tariff FY2026-27 and duty calculator",
    note: "HS codes and CD, RD, SD, VAT, AT and AIT rates in the sample data, checked 4 Dec 2026",
    links: [
      { label: "Operative Tariff", href: "https://bangladeshcustoms.gov.bd/trade_info/operating_center" },
      { label: "Duty calculator", href: "https://bangladeshcustoms.gov.bd/trade_info/duty_calculator" },
    ],
  },
  {
    id: "btrc",
    title: "BTRC radio equipment guideline 2024 and BSW CLP submission manual",
    note: "Prior import permission (NOC) for Wi-Fi routers; BSW CLP 3803 is the likely code",
    links: [
      {
        label: "BTRC guideline (PDF)",
        href: "https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-btrc/2026/7/7290ebc4-0992-4ddb-ac5c-38d9fe5c20c6.pdf",
      },
      {
        label: "BSW manual (PDF)",
        href: "https://bswnbr.gov.bd/trade-server/wp-content/uploads/2026/04/CLP-380138023803-38053811-3813-Submission-Manual.pdf",
      },
    ],
  },
  {
    id: "sad-form",
    title: "NBR, Bill of Entry (SAD) hardcopy for ASYCUDA World",
    note: "Box numbers and labels used in the demo",
    links: [
      { label: "bangladeshcustoms.gov.bd (PDF)", href: "https://bangladeshcustoms.gov.bd/download/Bill_of_Entry_SAD_form.pdf" },
    ],
  },
  {
    id: "free-tools",
    title: "Free duty tools, public pages",
    note: "What DutyBD, dutycalculatorbd and the NBR duty calculator offer",
    links: [
      { label: "dutybd.app", href: "https://dutybd.app/" },
      { label: "dutycalculatorbd.com", href: "https://www.dutycalculatorbd.com/" },
      { label: "NBR duty calculator", href: "https://bangladeshcustoms.gov.bd/trade_info/duty_calculator" },
    ],
  },
];

export type SourceId = (typeof SOURCES)[number]["id"];

export function sourceNumber(id: string): number {
  const i = SOURCES.findIndex((s) => s.id === id);
  if (i < 0) throw new Error(`Unknown source: ${id}`);
  return i + 1;
}
