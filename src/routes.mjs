export const ROUTE_LETTERS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
export const EXTRA_VIZZION_ROUTES = ["d", "e", "f", "g", "h", "i", "j"];

const routes = new Set(ROUTE_LETTERS);
const vizzion = new Set(["a", "b", ...EXTRA_VIZZION_ROUTES]);

export function routeLetter(value) {
  const letter = String(value || "").toLowerCase();
  return routes.has(letter) ? letter : "a";
}

export function vizzionLetter(value) {
  const letter = String(value || "").toLowerCase();
  return vizzion.has(letter) ? letter : "a";
}

export function isNexusRoute(value) {
  return String(value || "").toLowerCase() === "c";
}
