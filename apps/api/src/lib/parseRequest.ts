/**
 * Turn a sentence like "A 3-seater sofa from Calgary to Edmonton this week, needs help on the stairs" into a draft shipment.
 *
 * Plain rules, no outside service. It never decides anything for the person: every field it fills in comes back marked as either read from
 * their words or estimated, and the screen asks them to check before anything is posted. Anything it cannot find is returned as missing.
 */
export type ItemCategory = 'furniture' | 'appliances' | 'boxes' | 'tires' | 'bikes' | 'equipment' | 'building_materials' | 'vehicle_parts' | 'electronics' | 'other';
export interface Place { city: string; province: string }
export interface Understood { field: 'item' | 'route' | 'dates' | 'size' | 'help' | 'budget'; label: string; value: string; estimated: boolean }
export interface Draft {
  title: string; item_category: ItemCategory; quantity: number; weight_kg: number; length_cm?: number; width_cm?: number; height_cm?: number;
  fragile: boolean; needs_loading_help: boolean; needs_unloading_help: boolean; special_handling?: string;
  origin_city?: string; origin_province?: string; dest_city?: string; dest_province?: string;
  pickup_from: string; pickup_to: string; budget_cents?: number;
}
export interface Parsed { draft: Draft; understood: Understood[]; missing: ('origin' | 'destination')[]; estimates: string[] }

interface Kind { re: RegExp; category: ItemCategory; name: string; kg: number; dims?: [number, number, number]; fragile?: boolean }
// Typical weights and sizes for common things, used only as a labelled estimate when the person gave none.
const KINDS: Kind[] = [
  { re: /\b(sofa|couch|sectional|loveseat)\b/i, category: 'furniture', name: 'sofa', kg: 55, dims: [200, 90, 90] },
  { re: /\b(mattress)\b/i, category: 'furniture', name: 'mattress', kg: 25, dims: [200, 150, 25] },
  { re: /\b(dresser|wardrobe|cabinet|bookcase|bookshelf|shelf|sideboard)\b/i, category: 'furniture', name: 'dresser', kg: 45, dims: [120, 50, 90] },
  { re: /\b(table|desk)\b/i, category: 'furniture', name: 'table', kg: 35, dims: [150, 80, 75] },
  { re: /\b(chair|stool|bench)\b/i, category: 'furniture', name: 'chair', kg: 8, dims: [55, 55, 90] },
  { re: /\b(bed frame|bed|headboard)\b/i, category: 'furniture', name: 'bed frame', kg: 40, dims: [210, 160, 40] },
  { re: /\b(fridge|refrigerator|freezer)\b/i, category: 'appliances', name: 'fridge', kg: 90, dims: [180, 70, 70] },
  { re: /\b(washer|dryer|washing machine|dishwasher|stove|oven|microwave)\b/i, category: 'appliances', name: 'appliance', kg: 70, dims: [85, 65, 65] },
  { re: /\b(tire|tires|tyre|tyres|wheels?)\b/i, category: 'tires', name: 'tire', kg: 9, dims: [65, 65, 25] },
  { re: /\b(bike|bicycle|e-bike|ebike)\b/i, category: 'bikes', name: 'bike', kg: 15, dims: [180, 60, 100] },
  { re: /\b(box|boxes|bins?|totes?|moving boxes)\b/i, category: 'boxes', name: 'box', kg: 12, dims: [50, 40, 40] },
  { re: /\b(tv|television|monitor|computer|laptop|console)\b/i, category: 'electronics', name: 'TV', kg: 15, dims: [130, 20, 80], fragile: true },
  { re: /\b(lumber|drywall|plywood|tiles?|shingles?|bricks?|paint|insulation)\b/i, category: 'building_materials', name: 'building materials', kg: 30 },
  { re: /\b(bumper|engine|transmission|hood|fender|car part|auto part|rims?)\b/i, category: 'vehicle_parts', name: 'car part', kg: 25 },
  { re: /\b(tools?|generator|mower|lawnmower|ladder|treadmill|piano|equipment)\b/i, category: 'equipment', name: 'equipment', kg: 30 },
];
const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12 };
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function dates(text: string, today: Date): { from: string; to: string; label: string; estimated: boolean } {
  const t = text.toLowerCase(); const dow = today.getUTCDay();
  const win = (a: Date, b: Date, label: string) => ({ from: iso(a), to: iso(b), label, estimated: false });
  if (/\b(today|tonight)\b/.test(t)) return win(today, today, 'Today');
  if (/\btomorrow\b/.test(t)) return win(addDays(today, 1), addDays(today, 1), 'Tomorrow');
  if (/\bthis weekend\b/.test(t)) { const sat = addDays(today, (6 - dow + 7) % 7 || 0); return win(sat, addDays(sat, 1), 'This weekend'); }
  if (/\bnext week\b/.test(t)) { const mon = addDays(today, ((8 - dow) % 7) || 7); return win(mon, addDays(mon, 6), 'Next week'); }
  if (/\bthis week\b/.test(t)) return win(today, addDays(today, (7 - dow) % 7), 'This week');
  const inDays = t.match(/\bin (\d{1,2}|a|one|two|three|four|five|six|seven) days?\b/);
  if (inDays) { const n = NUM[inDays[1]] ?? Number(inDays[1]); return win(addDays(today, n), addDays(today, n + 1), `In about ${n} days`); }
  const iso8601 = t.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso8601) { const d = new Date(`${iso8601[0]}T12:00:00Z`); if (!isNaN(+d) && d >= today) return win(d, d, iso8601[0]); }
  const md = t.match(new RegExp(`\\b(${MONTHS.join('|')})[a-z]*\\.? (\\d{1,2})(?:st|nd|rd|th)?\\b`));
  if (md) { const m = MONTHS.indexOf(md[1]); let d = new Date(Date.UTC(today.getUTCFullYear(), m, Number(md[2]), 12)); if (d < today) d = new Date(Date.UTC(today.getUTCFullYear() + 1, m, Number(md[2]), 12)); if (!isNaN(+d)) return win(d, d, `${md[1][0].toUpperCase()}${md[1].slice(1)} ${md[2]}`); }
  const by = t.match(new RegExp(`\\b(by|before|until) (${DAYS.join('|')})\\b`));
  const on = t.match(new RegExp(`\\b(on |this |next )?(${DAYS.join('|')})\\b`));
  const pick = by ?? (on && (on[1] || /\b(on|this|next)\b/.test(on[0])) ? on : null);
  if (pick) {
    const idx = DAYS.indexOf(pick[2]); const ahead = ((idx - dow + 7) % 7) || 7; const d = addDays(today, ahead);
    return by ? win(today, d, `By ${pick[2][0].toUpperCase()}${pick[2].slice(1)}`) : win(d, d, `${pick[2][0].toUpperCase()}${pick[2].slice(1)}`);
  }
  return { from: iso(addDays(today, 1)), to: iso(addDays(today, 7)), label: 'Any day in the next week', estimated: true };
}

function cities(text: string, places: Place[], home?: Place | null): { origin?: Place; dest?: Place } {
  const hits: { p: Place; at: number; len: number; before: string }[] = [];
  const sorted = [...places].sort((a, b) => b.city.length - a.city.length);
  const taken: [number, number][] = [];
  for (const p of sorted) {
    const re = new RegExp(`(^|[^a-z])${esc(p.city)}(?![a-z])`, 'ig'); let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const at = m.index + m[1].length; const end = at + p.city.length;
      if (taken.some(([s, e]) => at < e && end > s)) continue;
      taken.push([at, end]); hits.push({ p, at, len: p.city.length, before: text.slice(Math.max(0, at - 12), at).toLowerCase() });
    }
  }
  hits.sort((a, b) => a.at - b.at);
  const isTo = (h: { before: string }) => /(\bto|\binto|→|->|\bfor|\bdeliver(ed)? to)\s*$/.test(h.before);
  const isFrom = (h: { before: string }) => /(\bfrom|\bout of|\bleaving|\bpick ?up in|\bin)\s*$/.test(h.before);
  if (hits.length >= 2) {
    const first = hits[0], second = hits[1];
    if (isTo(first) && !isTo(second)) return { origin: second.p, dest: first.p };
    return { origin: first.p, dest: second.p };
  }
  if (hits.length === 1) {
    const h = hits[0];
    if (isTo(h)) return { origin: home ?? undefined, dest: h.p };
    if (isFrom(h) || !home) return { origin: h.p };
    return { origin: h.p };
  }
  return { origin: home ?? undefined };
}

export function parseRequest(text: string, places: Place[], opts: { today?: Date; home?: Place | null } = {}): Parsed {
  const raw = text.replace(/\s+/g, ' ').trim().slice(0, 600);
  const today = new Date(`${iso(opts.today ?? new Date())}T12:00:00Z`);
  const estimates: string[] = []; const understood: Understood[] = [];

  // what is being moved
  const kind = KINDS.find((k) => k.re.test(raw)) ?? null;
  const category: ItemCategory = kind?.category ?? 'other';
  const km_ = kind ? raw.match(kind.re) : null;
  let qtyMatch: string[] | null = null;
  if (km_ && km_.index !== undefined) {
    const before = raw.slice(0, km_.index).split(' ').filter(Boolean).slice(-3).map((w) => w.replace(/[^a-z0-9]/gi, '').toLowerCase());
    const hit = before.find((w) => /^\d{1,3}$/.test(w) || (w in NUM && w !== 'a' && w !== 'an'));
    if (hit) qtyMatch = [hit, hit];
  }
  let quantity = 1;
  if (qtyMatch) { const q = qtyMatch[1].toLowerCase(); quantity = Math.max(1, Math.min(500, NUM[q] ?? Number(q))); if (!Number.isFinite(quantity)) quantity = 1; }
  if (kind && /\b(tire|tires|tyre|tyres)\b/i.test(raw) && !qtyMatch && /\bset\b/i.test(raw)) quantity = 4;

  // size and weight: their words first, then a labelled estimate
  const kgM = raw.match(/(\d{1,4}(?:\.\d+)?)\s*(kg|kilos?|kilograms?)\b/i); const lbM = raw.match(/(\d{1,4}(?:\.\d+)?)\s*(lbs?|pounds?)\b/i);
  const cmM = raw.match(/(\d{2,3})\s*(?:x|by|×)\s*(\d{2,3})\s*(?:x|by|×)\s*(\d{2,3})\s*(cm|centimet)/i);
  let weight = kind?.kg ?? 10; let weightEstimated = true;
  if (kgM) { weight = Number(kgM[1]) / (quantity > 1 && /\beach\b/i.test(raw) ? 1 : quantity); weightEstimated = false; }
  else if (lbM) { weight = (Number(lbM[1]) * 0.4536) / (quantity > 1 && /\beach\b/i.test(raw) ? 1 : quantity); weightEstimated = false; }
  weight = Math.max(0.1, Math.min(5000, Math.round(weight * 10) / 10));
  let dims = kind?.dims; let dimsEstimated = !!kind?.dims;
  if (cmM) { dims = [Number(cmM[1]), Number(cmM[2]), Number(cmM[3])]; dimsEstimated = false; }
  if (weightEstimated) estimates.push('weight');
  if (dims && dimsEstimated) estimates.push('size');

  // handling
  const stairs = /\b(stairs?|second floor|2nd floor|third floor|3rd floor|no elevator|walk-?up|basement)\b/i.test(raw);
  const help = stairs || /\b(help (?:me )?(?:carry|carrying|load|loading|lift|lifting)|carry (?:it )?(?:down|up)|need(?:s)? (?:a )?(?:hand|help))\b/i.test(raw);
  const unload = /\b(help unload|unloading|both ends|at the other end|up the stairs at)\b/i.test(raw);
  const fragile = !!kind?.fragile || /\b(fragile|glass|mirror|breakable|delicate|antique|piano)\b/i.test(raw);

  // budget
  const bM = raw.match(/\$\s?(\d{1,5})(?:\.\d{2})?/) ?? raw.match(/\bbudget(?: of| is)?\s*\$?\s?(\d{1,5})\b/i) ?? raw.match(/\b(\d{1,5})\s*(?:dollars|bucks)\b/i);
  const budget = bM ? Math.round(Number(bM[1]) * 100) : undefined;

  // where and when
  const { origin, dest } = cities(raw, places, opts.home);
  const d = dates(raw, today);
  const missing: Parsed['missing'] = []; if (!origin) missing.push('origin'); if (!dest) missing.push('destination');

  // a readable title: the item phrase before the route or date words
  let title = raw.replace(/^(?:hi|hello|hey)[, ]+/i, '').replace(/^(?:i|we)(?: really)? (?:need|want|have|would like)(?: to)?(?: get| have)?\s+/i, '').replace(/^(?:please )?(?:move|moving|transport|deliver|ship|haul|carry|take|pick up|pickup)\s+/i, '').replace(/^(?:my|our|the|some)\s+/i, '');
  const cut = title.search(/\b(from|to|in|this|next|by|tomorrow|today|on|before|for|needs?|with|and needs)\b/i); if (cut > 2) title = title.slice(0, cut);
  title = title.replace(/[,.;:\s]+$/, '').trim(); if (title.length < 3) title = kind ? `${quantity > 1 ? `${quantity} ` : ''}${kind.name}${quantity > 1 && !kind.name.endsWith('s') ? 's' : ''}` : 'Item to move';
  title = title.charAt(0).toUpperCase() + title.slice(1, 120);

  const draft: Draft = {
    title, item_category: category, quantity, weight_kg: weight, ...(dims ? { length_cm: dims[0], width_cm: dims[1], height_cm: dims[2] } : {}),
    fragile, needs_loading_help: help, needs_unloading_help: unload, ...(stairs ? { special_handling: 'Stairs at pickup' } : {}),
    origin_city: origin?.city, origin_province: origin?.province, dest_city: dest?.city, dest_province: dest?.province,
    pickup_from: d.from, pickup_to: d.to, ...(budget ? { budget_cents: budget } : {}),
  };
  understood.push({ field: 'item', label: title, value: `${category.replace('_', ' ')} · ${quantity} ${quantity === 1 ? 'item' : 'items'}`, estimated: false });
  understood.push({ field: 'route', label: origin && dest ? `${origin.city} to ${dest.city}` : origin ? `From ${origin.city}` : dest ? `To ${dest.city}` : 'Where is it going?', value: 'Pickup and drop-off cities', estimated: false });
  understood.push({ field: 'dates', label: d.label, value: d.from === d.to ? d.from : `Any day ${d.from} to ${d.to}`, estimated: d.estimated });
  understood.push({ field: 'size', label: dims ? `About ${dims.join(' x ')} cm, ${Math.round(weight * quantity)} kg` : `About ${Math.round(weight * quantity)} kg`, value: weightEstimated || dimsEstimated ? `An estimate${kind ? ` for a ${kind.name}` : ''}. Please check.` : 'From what you wrote', estimated: weightEstimated || dimsEstimated });
  if (help || fragile) understood.push({ field: 'help', label: [help ? 'Needs help carrying' : '', fragile ? 'Fragile' : ''].filter(Boolean).join(' · '), value: stairs ? 'Stairs at pickup' : 'From what you wrote', estimated: false });
  if (budget) understood.push({ field: 'budget', label: `Budget $${(budget / 100).toFixed(0)}`, value: 'From what you wrote', estimated: false });
  return { draft, understood, missing, estimates };
}
