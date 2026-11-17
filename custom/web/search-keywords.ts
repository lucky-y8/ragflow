export function parseKeywordLines(value: string): string[] {
  return [
    ...new Set(
      value
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ];
}

export function validKeywords(keywords: string[], maxLength: number): boolean {
  return (
    keywords.length > 0 &&
    keywords.length <= 20 &&
    keywords.every((keyword) => Array.from(keyword).length <= maxLength)
  );
}
