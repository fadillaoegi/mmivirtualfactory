/**
 * Preview switch for the realistic look (photographic characters and materials): add `?realistic`
 * to the address. Without it the app is unchanged, and none of the extra files are downloaded.
 */
export const REALISTIC = typeof location !== "undefined" && new URLSearchParams(location.search).has("realistic");
