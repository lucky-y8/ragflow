// Package apidoc serves the API reference and local Swagger UI assets.
package apidoc

import (
	"embed"
	"encoding/json"
	"net/http"
	"strings"
	"sync"

	"github.com/gin-gonic/gin"
)

//go:embed openapi.json assets/*
var files embed.FS

// Register exposes documentation without changing authentication on business routes.
func Register(engine *gin.Engine) {
	var once sync.Once
	var spec []byte
	engine.GET("/api/v1/openapi.json", func(c *gin.Context) {
		once.Do(func() { spec = buildSpec(engine.Routes()) })
		c.Data(http.StatusOK, "application/json; charset=utf-8", spec)
	})
	engine.GET("/api/v1/docs/*asset", func(c *gin.Context) {
		name := strings.TrimPrefix(c.Param("asset"), "/")
		if name == "" {
			name = "index.html"
		}
		contentType, ok := map[string]string{
			"index.html":           "text/html; charset=utf-8",
			"swagger-ui.css":       "text/css; charset=utf-8",
			"swagger-ui-bundle.js": "application/javascript; charset=utf-8",
			"init.js":              "application/javascript; charset=utf-8",
			"LICENSE":              "text/plain; charset=utf-8",
			"NOTICE":               "text/plain; charset=utf-8",
		}[name]
		if !ok {
			c.Status(http.StatusNotFound)
			return
		}
		data, err := files.ReadFile("assets/" + name)
		if err != nil {
			c.Status(http.StatusNotFound)
			return
		}
		c.Header("X-Content-Type-Options", "nosniff")
		c.Header("Referrer-Policy", "no-referrer")
		c.Data(http.StatusOK, contentType, data)
	})
}

func buildSpec(routes gin.RoutesInfo) []byte {
	data, err := files.ReadFile("openapi.json")
	if err != nil {
		panic(err)
	}
	var spec map[string]any
	if err := json.Unmarshal(data, &spec); err != nil {
		panic(err)
	}
	paths := spec["paths"].(map[string]any)
	for _, route := range routes {
		if !strings.HasPrefix(route.Path, "/api/v1/") || strings.HasPrefix(route.Path, "/api/v1/docs") || route.Path == "/api/v1/openapi.json" {
			continue
		}
		path, params := pathParameters(route.Path)
		methods, ok := paths[path].(map[string]any)
		if !ok {
			methods = map[string]any{}
			paths[path] = methods
		}
		method := strings.ToLower(route.Method)
		if _, documented := methods[method]; documented {
			continue
		}
		methods[method] = map[string]any{
			"tags": []string{"其他路由目录"}, "summary": route.Method + " " + path,
			"description":  "当前服务已注册的路由。请求与响应字段尚未补充，此目录项仅供查阅，在线执行会被拦截。",
			"x-route-only": true, "parameters": params,
			"responses": map[string]any{"default": map[string]any{"description": "响应格式参见当前处理函数。"}},
		}
	}
	result, err := json.Marshal(spec)
	if err != nil {
		panic(err)
	}
	return result
}

func pathParameters(path string) (string, []any) {
	parts := strings.Split(path, "/")
	parameters := []any{}
	for i, part := range parts {
		if strings.HasPrefix(part, ":") || strings.HasPrefix(part, "*") {
			name := part[1:]
			parts[i] = "{" + name + "}"
			parameters = append(parameters, map[string]any{"name": name, "in": "path", "required": true, "schema": map[string]any{"type": "string"}})
		}
	}
	return strings.Join(parts, "/"), parameters
}
