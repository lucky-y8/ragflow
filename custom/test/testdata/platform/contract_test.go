package platform

import (
	"encoding/json"
	"os"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestOpenAPIContainsEveryRegisteredPlatformRoute(t *testing.T) {
	content, err := os.ReadFile("../apidoc/openapi.json")
	if err != nil {
		t.Fatal(err)
	}
	var spec struct {
		Paths map[string]map[string]struct {
			Security []map[string][]string `json:"security"`
		} `json:"paths"`
	}
	if err := json.Unmarshal(content, &spec); err != nil {
		t.Fatal(err)
	}
	gin.SetMode(gin.TestMode)
	router := gin.New()
	New(nil, nil).Register(router, func(c *gin.Context) { c.AbortWithStatus(401) })
	for _, route := range router.Routes() {
		parts := strings.Split(route.Path, "/")
		for i, part := range parts {
			if strings.HasPrefix(part, ":") || strings.HasPrefix(part, "*") {
				parts[i] = "{" + part[1:] + "}"
			}
		}
		operation, exists := spec.Paths[strings.Join(parts, "/")][strings.ToLower(route.Method)]
		if !exists {
			t.Fatalf("missing contract: %s %s", route.Method, route.Path)
		}
		scheme := "PlatformKey"
		if strings.HasPrefix(route.Path, "/api/v1/admin/platform-keys") {
			scheme = "AdminSession"
		}
		expectedSchemes := 1
		if strings.HasSuffix(route.Path, "/datasets") || strings.HasSuffix(route.Path, "/dataset-workspaces") || strings.HasSuffix(route.Path, "/dataset-filter-options") || strings.Contains(route.Path, "/batches") {
			expectedSchemes = 2
		}
		if len(operation.Security) != expectedSchemes {
			t.Fatalf("missing authorization: %s", route.Path)
		}
		if _, ok := operation.Security[0][scheme]; !ok {
			t.Fatalf("wrong authorization: %s", route.Path)
		}
	}
}
