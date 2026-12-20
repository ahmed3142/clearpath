import type { Metadata, Viewport } from "next";
import { Anek_Bangla, Anek_Latin } from "next/font/google";
import "./globals.css";

const anekLatin = Anek_Latin({
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  variable: "--font-anek-latin",
  display: "swap",
});

// Bangla runs at the normal width everywhere, so the wdth axis is not shipped (smaller file).
const anekBangla = Anek_Bangla({
  subsets: ["bengali"],
  variable: "--font-anek-bangla",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: {
    default: "ClearPath: Bill of Entry drafts for Chattogram",
    template: "%s · ClearPath",
  },
  description:
    "ClearPath turns a commercial invoice into a file-ready Bangladesh Bill of Entry: line items, HS codes the agent confirms, the duty stack and the BSW permits to clear before filing. A working prototype, not customs or legal advice.",
  applicationName: "ClearPath",
  authors: [{ name: "Team TI_TS" }],
};

export const viewport: Viewport = {
  themeColor: "#f6f7f4",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${anekLatin.variable} ${anekBangla.variable}`}>
      <body className="bg-paper text-ink">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
