/**
 * Participant text redaction. Applied BEFORE text reaches either assistant, the LLM provider, the
 * database or an export. Conservative by design: it may over-redact long digit runs (e.g. "₹15000000")
 * but it keeps ordinary prices like "₹4,000" or "5k".
 */
export interface Redaction { text: string; count: number }

const RULES: { name: string; re: RegExp; replace: string }[] = [
  { name: "email", re: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, replace: "[email removed]" },
  { name: "url", re: /\bhttps?:\/\/\S+|\bwww\.\S+/gi, replace: "[link removed]" },
  // Phone numbers: +91 98xxxxxxxx, 10+ digit runs, separated groups.
  { name: "phone", re: /(?:\+?\d{1,3}[\s-]?)?(?:\d[\s-]?){9,13}\d/g, replace: "[number removed]" },
  // Indian PAN, Aadhaar-like 12 digit groups, card-like 13-19 digit runs (caught by phone rule too).
  { name: "pan", re: /\b[A-Z]{5}\d{4}[A-Z]\b/g, replace: "[id removed]" },
  { name: "aadhaar", re: /\b\d{4}\s?\d{4}\s?\d{4}\b/g, replace: "[id removed]" },
  // Postal codes (6-digit Indian PIN) when preceded by an address-like word.
  { name: "pin", re: /\b(pin|pincode|zip|postcode)\s*[:-]?\s*\d{5,6}\b/gi, replace: "[location removed]" },
  // Self-identification: "my name is X", "I am X Y" (only capitalised words after "my name is").
  { name: "name", re: /\b([Mm]y name is|[Mm]y name's|[Ii] am called|[Ii]'m called|[Cc]all me)\s+[A-Za-z][a-z'-]+(\s+[A-Z][a-z'-]+)?/g, replace: "$1 [name removed]" },
  { name: "address", re: /\b(i live (at|in|on)|my address is|address:)\s+[^.,!?\n]{3,80}/gi, replace: "$1 [address removed]" },
];

export function redact(input: string): Redaction {
  let text = input.normalize("NFKC").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  let count = 0;
  for (const r of RULES) {
    text = text.replace(r.re, (...args: unknown[]) => {
      count++;
      const m = args[0] as string;
      if (r.replace.includes("$1")) {
        const g1 = args[1] as string;
        return r.replace.replace("$1", g1);
      }
      return m && r.replace;
    });
  }
  return { text: text.trim(), count };
}
