export type StepSlug =
  | "upload"
  | "extract"
  | "classify"
  | "duty"
  | "permits"
  | "bill-of-entry";

export type Step = {
  slug: StepSlug;
  label: string;
  labelBn: string;
  href: string;
};

export const STEPS: Step[] = [
  { slug: "upload", label: "Upload", labelBn: "নথি আপলোড", href: "/app/declaration/upload/" },
  { slug: "extract", label: "Extract", labelBn: "তথ্য আহরণ", href: "/app/declaration/extract/" },
  { slug: "classify", label: "Classify", labelBn: "এইচএস কোড", href: "/app/declaration/classify/" },
  { slug: "duty", label: "Duty", labelBn: "শুল্ক হিসাব", href: "/app/declaration/duty/" },
  { slug: "permits", label: "BSW permits", labelBn: "অনুমতিপত্র", href: "/app/declaration/permits/" },
  { slug: "bill-of-entry", label: "Bill of Entry", labelBn: "বিল অব এন্ট্রি", href: "/app/declaration/bill-of-entry/" },
];

export const STEP_SLUGS: StepSlug[] = STEPS.map((s) => s.slug);

export function stepBySlug(slug: StepSlug): Step {
  const step = STEPS.find((s) => s.slug === slug);
  if (!step) throw new Error(`Unknown step: ${slug}`);
  return step;
}

/** 0-based position in the flow. */
export function stepIndex(slug: StepSlug): number {
  return STEP_SLUGS.indexOf(slug);
}

export function nextStep(slug: StepSlug): Step | undefined {
  return STEPS[stepIndex(slug) + 1];
}

export function prevStep(slug: StepSlug): Step | undefined {
  const i = stepIndex(slug);
  return i > 0 ? STEPS[i - 1] : undefined;
}
