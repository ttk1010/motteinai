import { describe, expect, it } from "vitest";
import { decodeEntities, parsePrice, parseProduct } from "../worker/product";

const base = new URL("https://shop.example.com/items/123");

describe("parsePrice", () => {
  it("reads yen strings and numbers", () => {
    expect(parsePrice("¥4,990")).toBe(4990);
    expect(parsePrice("4,990円")).toBe(4990);
    expect(parsePrice("12990.0")).toBe(12990);
    expect(parsePrice(3990)).toBe(3990);
  });
  it("rejects empty or absurd values", () => {
    expect(parsePrice("")).toBeNull();
    expect(parsePrice("価格未定")).toBeNull();
    expect(parsePrice(0)).toBeNull();
    expect(parsePrice(99_999_999)).toBeNull();
  });
});

describe("decodeEntities", () => {
  it("decodes named and numeric entities", () => {
    expect(decodeEntities("A&amp;B &quot;x&quot; &#12450;&#x30A2;")).toBe('A&B "x" アア');
  });
});

describe("parseProduct", () => {
  it("prefers JSON-LD Product data", () => {
    const html = `<html><head>
      <meta property="og:title" content="サイト名 | 商品">
      <script type="application/ld+json">{"@context":"https://schema.org","@graph":[
        {"@type":"BreadcrumbList"},
        {"@type":"Product","name":"ウールカーディガン","image":["/img/a.jpg"],
         "brand":{"@type":"Brand","name":"EXAMPLE"},"color":"キャメル",
         "offers":{"@type":"Offer","price":"7990","priceCurrency":"JPY"}}]}</script>
      </head></html>`;
    expect(parseProduct(html, base)).toEqual({
      image: "https://shop.example.com/img/a.jpg",
      name: "ウールカーディガン",
      brand: "EXAMPLE",
      price: 7990,
      color: "キャメル",
    });
  });

  it("falls back to meta tags in any attribute order", () => {
    const html = `<meta content="https://cdn.example.com/p.jpg?w=1&amp;h=2" property="og:image">
      <meta property="og:title" content="オックスフォードシャツ &amp; タイ">
      <meta property="product:brand" content="ACME">
      <meta property="product:price:amount" content="5,500">
      <meta property="product:price:currency" content="JPY">`;
    const p = parseProduct(html, base);
    expect(p.image).toBe("https://cdn.example.com/p.jpg?w=1&h=2");
    expect(p.name).toBe("オックスフォードシャツ & タイ");
    expect(p.brand).toBe("ACME");
    expect(p.price).toBe(5500);
  });

  it("ignores prices in other currencies", () => {
    const html = `<script type="application/ld+json">{"@type":"Product","name":"Tee",
      "offers":[{"price":"30","priceCurrency":"USD"}]}</script>`;
    expect(parseProduct(html, base).price).toBeNull();
  });

  it("uses AggregateOffer lowPrice and microdata brand", () => {
    const html = `<script type="application/ld+json">{"@type":"Product","name":"デニム",
      "offers":{"@type":"AggregateOffer","lowPrice":6990,"priceCurrency":"JPY"}}</script>
      <span itemprop="brand">Denim Co.</span>`;
    const p = parseProduct(html, base);
    expect(p.price).toBe(6990);
    expect(p.brand).toBe("Denim Co.");
  });

  it("survives broken JSON-LD and missing data", () => {
    const html = `<script type="application/ld+json">{broken</script><title> 何かのページ </title>`;
    expect(parseProduct(html, base)).toEqual({
      image: null,
      name: "何かのページ",
      brand: null,
      price: null,
      color: null,
    });
  });

  it("drops non-http image URLs", () => {
    const html = `<meta property="og:image" content="javascript:alert(1)">`;
    expect(parseProduct(html, base).image).toBeNull();
  });
});
