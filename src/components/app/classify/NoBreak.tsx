import { Fragment } from "react";

// Tokens that must not split at their hyphen: fiscal years ("FY2026-27") and SRO numbers
// ("SRO 127-Ain/2026/332-Mushak"). Without this, a line can end on "FY2026-".
const TOKEN = /(FY\d{4}-\d{2}|SRO [\w/-]+)/g;

/** Renders text with fiscal years and SRO numbers kept on one line. */
export function NoBreak({ text }: { text: string }) {
  const parts = text.split(TOKEN);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="whitespace-nowrap">
            {part}
          </span>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}
