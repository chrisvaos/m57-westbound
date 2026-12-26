// When to ask for a donation: once twenty minutes have been driven in all, then at most once per calendar day, and never in the first two minutes of a later visit.
export function giveDue(total, day, asked, now) { return total >= 1200 && asked !== now && (!asked || day >= 120); }
