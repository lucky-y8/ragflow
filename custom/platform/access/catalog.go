// Package access owns platform credential checks and the explicit knowledge API allowlist.
// access 包负责平台凭据验证和明确列出的知识库接口授权范围。
package access

import (
	_ "embed"
	"encoding/json"
	"slices"
)

// Endpoint is a method and route template exposed in the platform permission editor.
// Endpoint 表示平台权限编辑器中的 HTTP 方法和路由模板。
type Endpoint struct {
	ID     string `json:"id"`
	Group  string `json:"group"`
	Method string `json:"method"`
	Path   string `json:"path"`
}

//go:embed catalog.json
var catalogJSON []byte

var knowledgeCatalog = func() []Endpoint {
	var endpoints []Endpoint
	if err := json.Unmarshal(catalogJSON, &endpoints); err != nil {
		panic(err)
	}
	return endpoints
}()

// KnowledgeCatalog returns a copy of the explicit knowledge authorization surface.
// KnowledgeCatalog 返回知识库授权目录副本，避免调用方修改全局白名单。
func KnowledgeCatalog() []Endpoint { return slices.Clone(knowledgeCatalog) }

// IsKnowledgeRoute matches a method and Gin route template exactly.
// IsKnowledgeRoute 精确匹配 HTTP 方法和 Gin 路由模板。
func IsKnowledgeRoute(method, path string) bool {
	return slices.ContainsFunc(knowledgeCatalog, func(e Endpoint) bool { return e.Method == method && e.Path == path })
}
