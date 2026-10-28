import { describe, expect, it } from "vitest";
import { generateCSV, parseCSV } from "@/server/services/data-exchange";

describe("data-exchange csv", () => {
  it("parses basic CSV lines correctly", () => {
    const csv = "Name,SKU,Unit\nCoffee,ING-01,g\nMilk,ING-02,ml";
    const rows = parseCSV(csv);
    expect(rows).toEqual([
      ["Name", "SKU", "Unit"],
      ["Coffee", "ING-01", "g"],
      ["Milk", "ING-02", "ml"],
    ]);
  });

  it("handles quoted fields containing commas", () => {
    const csv = 'Name,Address,Notes\n"Burger, Patty","Shop 1, Main Road","Extra spicy, no onions"';
    const rows = parseCSV(csv);
    expect(rows).toEqual([
      ["Name", "Address", "Notes"],
      ["Burger, Patty", "Shop 1, Main Road", "Extra spicy, no onions"],
    ]);
  });

  it("handles escaped quotes inside quoted fields", () => {
    const csv = 'Title,Description\n"Chef\'s Special","Served with ""secret sauce"""';
    const rows = parseCSV(csv);
    expect(rows).toEqual([
      ["Title", "Description"],
      ["Chef's Special", 'Served with "secret sauce"'],
    ]);
  });

  it("handles Windows CRLF and trailing empty lines", () => {
    const csv = "Item,Price\r\nBurger,180.00\r\nFries,90.00\r\n\r\n";
    const rows = parseCSV(csv);
    expect(rows).toEqual([
      ["Item", "Price"],
      ["Burger", "180.00"],
      ["Fries", "90.00"],
    ]);
  });

  it("generates CSV with proper quoting", () => {
    const headers = ["Product", "Category", "Notes"];
    const rows = [
      ["Double Espresso", "Beverages", "Rich crema"],
      ["Smash Burger, Classic", "Gourmet, Burgers", 'With "special" sauce'],
    ];

    const csv = generateCSV(headers, rows);
    const parsed = parseCSV(csv);

    expect(parsed[0]).toEqual(["Product", "Category", "Notes"]);
    expect(parsed[1]).toEqual(["Double Espresso", "Beverages", "Rich crema"]);
    expect(parsed[2]).toEqual(["Smash Burger, Classic", "Gourmet, Burgers", 'With "special" sauce']);
  });
});

describe("CSV formula injection", () => {
  it("prefixes formula-like text but keeps negative numbers", () => {
    const csv = generateCSV(["a"], [["=HYPERLINK(\"x\")"], ["+1+1"], ["@SUM(A1)"], ["-cmd"], ["-12.50"], [-5], ["-1+1"]]);
    const lines = csv.split("\n").slice(1);
    expect(lines[0].startsWith(`"'=`)).toBe(true);
    expect(lines[1]).toBe(`"'+1+1"`);
    expect(lines[2]).toBe(`"'@SUM(A1)"`);
    expect(lines[3]).toBe(`"'-cmd"`);
    expect(lines[4]).toBe(`"-12.50"`);
    expect(lines[5]).toBe(`"-5"`);
    expect(lines[6]).toBe(`"'-1+1"`);
  });
});
