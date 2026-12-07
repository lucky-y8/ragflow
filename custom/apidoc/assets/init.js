async function showDocumentation() {
  if (!window.SwaggerUIBundle) throw new Error("接口文档资源加载失败，请刷新重试。");
  const response = await fetch("../openapi.json");
  if (!response.ok) throw new Error("接口文档加载失败");
  const spec = await response.json();
  window.ui = SwaggerUIBundle({
    spec,
    dom_id: "#swagger-ui",
    deepLinking: true,
    filter: true,
    docExpansion: "list",
    defaultModelRendering: "model",
    defaultModelExpandDepth: 3,
    defaultModelsExpandDepth: -1,
    displayRequestDuration: true,
    persistAuthorization: false,
    validatorUrl: null,
    requestInterceptor(request) {
      const path = new URL(request.url, window.location.href).pathname;
      const method = request.method.toLowerCase();
      const operationPath =
        Object.keys(spec.paths).find((key) => key === path) ||
        Object.keys(spec.paths).find((key) => {
          const pattern = key
            .split("/")
            .map((part) =>
              part.startsWith("{") ? "[^/]+" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
            )
            .join("/");
          return new RegExp("^" + pattern + "$").test(path);
        });
      if (!operationPath || spec.paths[operationPath][method]?.["x-route-only"]) {
        throw new Error("此接口目前仅列出路由，请补充接口契约后再使用在线调试。");
      }
      return request;
    },
  });
}
showDocumentation().catch((error) => {
  document.getElementById("swagger-ui").textContent = error.message;
});
