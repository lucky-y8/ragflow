import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const testRoot = fileURLToPath(new URL("./testdata/", import.meta.url));
const customRoot = fileURLToPath(new URL("../", import.meta.url));
const replacements = {};

// Keep tests in their owning Go packages without moving files at test time.
function collect(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const source = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      collect(source);
    } else if (entry.isFile() && entry.name.endsWith("_test.go")) {
      replacements[path.join(customRoot, path.relative(testRoot, source))] = source;
    }
  }
}

collect(testRoot);
if (Object.keys(replacements).length === 0) {
  throw new Error("No custom Go tests found");
}
process.stdout.write(JSON.stringify({ Replace: replacements }));
