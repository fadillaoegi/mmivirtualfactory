/**
 * The realistic look (photographic characters and materials) is what guests see. `?classic` in the
 * address switches to the original low-poly look, which downloads far less and suits weak devices.
 */
export const REALISTIC = typeof location !== "undefined" && !new URLSearchParams(location.search).has("classic");

/** The same page in the light look. */
export const CLASSIC_URL = "/?classic";
