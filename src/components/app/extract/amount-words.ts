// "SAY US DOLLARS ... ONLY": the amount in words that supplier invoices print under the total.

const ONES = [
  "",
  "ONE",
  "TWO",
  "THREE",
  "FOUR",
  "FIVE",
  "SIX",
  "SEVEN",
  "EIGHT",
  "NINE",
  "TEN",
  "ELEVEN",
  "TWELVE",
  "THIRTEEN",
  "FOURTEEN",
  "FIFTEEN",
  "SIXTEEN",
  "SEVENTEEN",
  "EIGHTEEN",
  "NINETEEN",
];
const TENS = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"];

function below100(n: number): string {
  if (n < 20) return ONES[n];
  const t = TENS[Math.floor(n / 10)];
  return n % 10 ? `${t}-${ONES[n % 10]}` : t;
}

function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return [h ? `${ONES[h]} HUNDRED` : "", rest ? below100(rest) : ""].filter(Boolean).join(" ");
}

function words(n: number): string {
  if (n === 0) return "ZERO";
  const parts: string[] = [];
  const scales: Array<[number, string]> = [
    [1_000_000, "MILLION"],
    [1_000, "THOUSAND"],
  ];
  let rest = n;
  for (const [size, name] of scales) {
    if (rest >= size) {
      parts.push(`${below1000(Math.floor(rest / size))} ${name}`);
      rest %= size;
    }
  }
  if (rest) parts.push(below1000(rest));
  return parts.join(" ");
}

/** usdInWords(70684) → "US DOLLARS SEVENTY THOUSAND SIX HUNDRED EIGHTY-FOUR ONLY" */
export function usdInWords(amount: number): string {
  const dollars = Math.floor(amount);
  const cents = Math.round((amount - dollars) * 100);
  const tail = cents ? ` AND CENTS ${below100(cents)}` : "";
  return `US DOLLARS ${words(dollars)}${tail} ONLY`;
}
