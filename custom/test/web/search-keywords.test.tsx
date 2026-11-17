import { parseKeywordLines, validKeywords } from "../../web/search-keywords";

test("keeps literal punctuation and spaces while splitting lines and removing duplicates", () => {
  expect(
    parseKeywordLines("  Supplier name\r\n财产描述\nSupplier name\n\n甲,乙\n金额.*  "),
  ).toEqual(["Supplier name", "财产描述", "甲,乙", "金额.*"]);
});

test("enforces keyword count and Unicode character limits", () => {
  expect(validKeywords([], 128)).toBe(false);
  expect(
    validKeywords(
      Array.from({ length: 21 }, (_, i) => String(i)),
      128,
    ),
  ).toBe(false);
  expect(validKeywords(["😀".repeat(128)], 128)).toBe(true);
  expect(validKeywords(["😀".repeat(129)], 128)).toBe(false);
  expect(validKeywords(["字".repeat(256)], 256)).toBe(true);
});
