/** The bar's fonts are printable ASCII only. */
export function ascii(text: string): string {
  return text.replace(/[\u2018\u2019]/g, "'").replace(/[^\x20-\x7E]/g, "");
}
