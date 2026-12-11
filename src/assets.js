// The standalone build supplies data URLs instead of a public directory.
export const asset = (path) => globalThis.metroAssets?.[path] ?? path
