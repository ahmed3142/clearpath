/**
 * Bangla second labels (anything with the `bn` class) are a reader preference, off unless the
 * reader turns them on in the app header. It lives in localStorage, so it outlives a demo
 * restart, and is mirrored on <html data-bangla="on"> so one rule in globals.css shows or hides
 * every label at once. No React here: the root layout (a server component) inlines BANGLA_BOOT.
 */
export const BANGLA_KEY = "clearpath-bangla";

/** Runs in <head> before first paint, so a saved "on" never flashes the labels in late. */
export const BANGLA_BOOT = `try{if(localStorage.getItem(${JSON.stringify(BANGLA_KEY)})==="on")document.documentElement.dataset.bangla="on"}catch(e){}`;
