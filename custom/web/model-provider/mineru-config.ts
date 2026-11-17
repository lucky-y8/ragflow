const MinerUConfigFields = [
  "mineru_apiserver",
  "mineru_api_token",
  "mineru_output_dir",
  "mineru_backend",
] as const;

// Form state also contains saved-credential metadata and model selections.
// Only MinerU connection settings belong in the stored credential payload.
export function buildMineruApiKey(values: Record<string, unknown>) {
  const config: Record<string, string> = {};
  for (const field of MinerUConfigFields) {
    if (typeof values[field] === "string") {
      config[field] = values[field];
    }
  }
  config.mineru_delete_output =
    values.mineru_delete_output === true || values.mineru_delete_output === "1" ? "1" : "0";
  if (
    (values.mineru_backend === "vlm-http-client" ||
      values.mineru_backend === "hybrid-http-client") &&
    typeof values.mineru_server_url === "string"
  ) {
    config.mineru_server_url = values.mineru_server_url;
  }
  return config;
}
