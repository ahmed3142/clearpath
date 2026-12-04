/**
 * The bar that carries a step's forward action. It is the last child of the step panel
 * (<main>, p-4 / sm:p-6): it bleeds to the panel's edges, takes its bottom corners (16px
 * panel radius minus the 1px border), and from lg it stays pinned to the bottom of the
 * window, so the next action is in reach without scrolling the whole step.
 */
export const STEP_BAR =
  "-mx-4 -mb-4 mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 rounded-b-[15px] border-t border-rule bg-card px-4 py-3 sm:-mx-6 sm:-mb-6 sm:px-6 lg:sticky lg:bottom-0 lg:z-10";
