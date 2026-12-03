import { randomInt } from "node:crypto";
import {
  existsSync,
  linkSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const directory = path.dirname(fileURLToPath(import.meta.url));
const template = readFileSync(path.join(directory, "config.yaml.in"), "utf8");
const config = path.join(directory, "config.yaml");

function generatePassword() {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!_+-=";
  let password;
  do {
    password = Array.from({ length: 16 }, () => alphabet[randomInt(alphabet.length)]).join("");
  } while (
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password) ||
    !/[0-9]/.test(password) ||
    !/[!_+=-]/.test(password)
  );
  return password;
}

// Publish the completed config only once, including during concurrent invocations.
// Re-running preparation preserves credentials already used to initialize volumes.
if (!existsSync(config)) {
  const stage = mkdtempSync(path.join(directory, ".prepare-"));
  try {
    const passwords = new Map();
    const text = template.replace(/GENERATE_[A-Z_]+/g, (key) => {
      if (!passwords.has(key)) passwords.set(key, generatePassword());
      return passwords.get(key);
    });
    const ready = path.join(stage, "config.yaml");
    writeFileSync(ready, text, { mode: 0o600 });
    try {
      linkSync(ready, config);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}
// An existing rendered ConfigMap can still belong to the previous namespace.
const namespaceLine = /^  namespace: [a-z0-9.-]+[ \t]*\r?$/m;
const namespace = template.match(namespaceLine)?.[0];
const saved = readFileSync(config, "utf8");
if (!namespace || !namespaceLine.test(saved))
  throw new Error("Missing ConfigMap metadata.namespace in " + config);
const updated = saved.replace(namespaceLine, namespace.trimEnd());
if (updated !== saved) {
  const stage = mkdtempSync(path.join(directory, ".prepare-"));
  try {
    const ready = path.join(stage, "config.yaml");
    writeFileSync(ready, updated, { mode: 0o600 });
    renameSync(ready, config);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

console.log("Prepared " + config);
