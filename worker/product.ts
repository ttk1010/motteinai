/**
 * 商品ページの HTML から、画像・商品名・ブランド・価格・色を取り出す。
 *
 * 優先順：構造化データ（JSON-LD の Product）→ meta タグ（og:・product:）→ microdata（itemprop）。
 * どれも取れない項目は null。価格は日本円のときだけ採用する（他の通貨は換算しない）。
 */
export interface ProductInfo {
  image: string | null;
  name: string | null;
  brand: string | null;
  price: number | null;
  color: string | null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decodeEntities(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? Number.parseInt(e.slice(2), 16) : Number(e.slice(1));
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

function clean(v: unknown, max = 120): string | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const s = decodeEntities(String(v)).replace(/\s+/g, " ").trim();
  return s ? s.slice(0, max) : null;
}

/** "¥4,990" "4990.0" "4,990円" → 4990。読めなければ null */
export function parsePrice(v: unknown): number | null {
  if (typeof v === "number") return v > 0 && v < 10_000_000 ? Math.round(v) : null;
  if (typeof v !== "string") return null;
  const m = v.replace(/[,，\s]/g, "").match(/\d+(?:\.\d+)?/);
  if (!m) return null;
  const n = Math.round(Number(m[0]));
  return n > 0 && n < 10_000_000 ? n : null;
}

const isYen = (currency: unknown) =>
  currency == null || currency === "" || /^(JPY|円|¥)$/i.test(String(currency));

/* ───────── meta タグ ───────── */

function attrs(tag: string) {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g))
    out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
  return out;
}

function metaMap(html: string) {
  const map = new Map<string, string>();
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    const key = (a.property ?? a.name ?? a.itemprop)?.toLowerCase();
    if (key && a.content != null && !map.has(key)) map.set(key, a.content);
  }
  return map;
}

/* ───────── JSON-LD ───────── */

type Json = Record<string, unknown>;

function isProduct(o: Json) {
  const t = o["@type"];
  const types = Array.isArray(t) ? t : [t];
  return types.some((x) => x === "Product" || x === "ProductGroup" || x === "IndividualProduct");
}

function findProduct(node: unknown, depth = 0): Json | null {
  if (!node || typeof node !== "object" || depth > 6) return null;
  if (Array.isArray(node)) {
    for (const n of node) {
      const p = findProduct(n, depth + 1);
      if (p) return p;
    }
    return null;
  }
  const o = node as Json;
  if (isProduct(o)) return o;
  for (const key of ["@graph", "mainEntity", "itemListElement", "item"]) {
    const p = findProduct(o[key], depth + 1);
    if (p) return p;
  }
  return null;
}

function jsonLdProduct(html: string): Json | null {
  for (const m of html.matchAll(
    /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      const p = findProduct(JSON.parse(m[1].trim()));
      if (p) return p;
    } catch {
      // 壊れた JSON-LD は無視して次を見る
    }
  }
  return null;
}

function firstImage(v: unknown): string | null {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return firstImage(v[0]);
  if (v && typeof v === "object") return firstImage((v as Json).url ?? (v as Json).contentUrl);
  return null;
}

function nameOf(v: unknown): string | null {
  if (Array.isArray(v)) return nameOf(v[0]);
  if (v && typeof v === "object") return clean((v as Json).name);
  return clean(v);
}

function offerPrice(offers: unknown): number | null {
  const list = Array.isArray(offers) ? offers : [offers];
  for (const o of list) {
    if (!o || typeof o !== "object") continue;
    const of = o as Json;
    const spec = of.priceSpecification as Json | undefined;
    const currency = of.priceCurrency ?? spec?.priceCurrency;
    if (!isYen(currency)) continue;
    const p = parsePrice(of.price ?? of.lowPrice ?? spec?.price);
    if (p) return p;
  }
  return null;
}

/* ───────── microdata ───────── */

function itemprop(html: string, prop: string) {
  const re = new RegExp(`<[^>]+itemprop\\s*=\\s*["']${prop}["'][^>]*>([^<]*)`, "i");
  const m = html.match(re);
  if (!m) return null;
  const a = attrs(m[0]);
  return a.content ?? m[1] ?? null;
}

/* ───────── まとめ ───────── */

export function parseProduct(html: string, base: URL): ProductInfo {
  const ld = jsonLdProduct(html);
  const meta = metaMap(html);

  const rawImage =
    firstImage(ld?.image) ??
    meta.get("og:image") ??
    meta.get("og:image:url") ??
    meta.get("twitter:image") ??
    null;
  let image: string | null = null;
  if (rawImage) {
    try {
      const u = new URL(decodeEntities(rawImage), base);
      if (u.protocol === "http:" || u.protocol === "https:") image = u.toString();
    } catch {}
  }

  const name =
    clean(ld?.name) ?? clean(meta.get("og:title")) ?? clean(html.match(/<title[^>]*>([^<]*)/i)?.[1]);

  const brand =
    nameOf(ld?.brand) ??
    nameOf(ld?.manufacturer) ??
    clean(meta.get("product:brand")) ??
    clean(meta.get("og:brand")) ??
    clean(itemprop(html, "brand"), 60);

  const metaCurrency = meta.get("product:price:currency") ?? meta.get("og:price:currency");
  const price =
    offerPrice(ld?.offers) ??
    (isYen(metaCurrency)
      ? parsePrice(meta.get("product:price:amount") ?? meta.get("og:price:amount"))
      : null) ??
    (isYen(itemprop(html, "priceCurrency")) ? parsePrice(itemprop(html, "price")) : null);

  const color = clean(ld?.color, 40) ?? clean(meta.get("product:color"), 40);

  return { image, name, brand: brand?.slice(0, 60) ?? null, price, color };
}
