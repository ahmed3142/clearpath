// An uploaded invoice with everything the Bill of Entry needs: the API's real reading of
// backend/eval/documents/clean-01-router-earbuds.pdf, and made-up shipment details that share
// nothing with the sample consignment.

import { EMPTY_DETAILS, type Details } from "@/lib/shipment-details";
import { fromExtraction, type Uploaded } from "@/lib/uploaded";
import type { Extraction } from "../extract";
import clean from "./extract-clean.json";

export const DETAILS: Details = {
  ...EMPTY_DETAILS,
  exchangeRate: "121.50",
  exchangeRateDate: "2026-11-30",
  exchangeRateSource: "Rate typed for a test",
  importerName: "Test Importer Ltd",
  importerBin: "9998887770001",
  exporterName: "Test Exporter Co",
  exporterCountry: "cn",
  agentName: "Test Clearing Agent",
  agentAin: "999000111",
  agentReference: "TEST-REF-1",
  officeCode: "301",
  transportMode: "sea",
  blNumber: "TESTBL0001",
  packages: "119",
  packageCode: "CT",
};

export const UPLOADED: Uploaded = {
  ...fromExtraction(clean.data as Extraction, "my-invoice.pdf", "test-key"),
  details: DETAILS,
};

/** The router, earbuds, charger and cable organiser, as the agent confirmed them. */
export const UPLOADED_PICK = { "1": "8517.62.30", "2": "8518.30.00", "3": "8504.40.90", "4": "3924.90.90" };
