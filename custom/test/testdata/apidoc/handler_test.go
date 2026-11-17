package apidoc

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestDocumentationAssets(t *testing.T) {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	Register(router)
	for _, test := range []struct{ path, contentType string }{
		{"/api/v1/docs/", "text/html"},
		{"/api/v1/docs/init.js", "application/javascript"},
		{"/api/v1/docs/swagger-ui-bundle.js", "application/javascript"},
		{"/api/v1/docs/swagger-ui.css", "text/css"},
		{"/api/v1/openapi.json", "application/json"},
	} {
		t.Run(test.path, func(t *testing.T) {
			response := httptest.NewRecorder()
			router.ServeHTTP(response, httptest.NewRequest("GET", test.path, nil))
			if response.Code != 200 || !strings.HasPrefix(response.Header().Get("Content-Type"), test.contentType) || response.Body.Len() == 0 {
				t.Fatalf("unexpected asset response: %d %s", response.Code, response.Header().Get("Content-Type"))
			}
		})
	}
	response := httptest.NewRecorder()
	router.ServeHTTP(response, httptest.NewRequest("GET", "/api/v1/docs/handler.go", nil))
	if response.Code != 404 {
		t.Fatalf("unexpected asset exposed: %d", response.Code)
	}
}

func TestSpecContractsAndRouteCatalog(t *testing.T) {
	var spec map[string]any
	if err := json.Unmarshal(buildSpec(gin.RoutesInfo{{Method: "PATCH", Path: "/api/v1/example/:id/*name"}}), &spec); err != nil {
		t.Fatal(err)
	}
	if spec["openapi"] != "3.0.3" {
		t.Fatal("missing OpenAPI version")
	}
	paths := spec["paths"].(map[string]any)
	catalog := paths["/api/v1/example/{id}/{name}"].(map[string]any)["patch"].(map[string]any)
	if catalog["x-route-only"] != true || len(catalog["parameters"].([]any)) != 2 {
		t.Fatal("route catalog must identify undocumented routes and path parameters")
	}
	schemas := spec["components"].(map[string]any)["schemas"].(map[string]any)
	document := schemas["Document"].(map[string]any)["properties"].(map[string]any)
	if document["ingestion_status"] == nil || document["progress_msg"] == nil || document["run"] != nil {
		t.Fatal("document schema must describe the current ingestion contract")
	}
	structured := schemas["StructuredRequest"].(map[string]any)
	if len(structured["oneOf"].([]any)) != 3 {
		t.Fatal("structured query alternatives must be mutually exclusive")
	}
	structuredResult := schemas["StructuredResult"].(map[string]any)["properties"].(map[string]any)
	if structuredResult["related_excel_files"] != nil {
		t.Fatal("workbooks must be inside records.documents[]")
	}
	records := structuredResult["records"].(map[string]any)
	documents := records["properties"].(map[string]any)["documents"].(map[string]any)
	if records["type"] != "object" || documents["items"].(map[string]any)["$ref"] != "#/components/schemas/StructuredDocument" {
		t.Fatal("records.documents must reference the flat document result")
	}
	structuredDocument := schemas["StructuredDocument"].(map[string]any)["properties"].(map[string]any)
	if structuredDocument["fields"] == nil || structuredDocument["records"] != nil || structuredDocument["related_excel_files"].(map[string]any)["minItems"] != float64(1) {
		t.Fatal("documents must expose fields and optional nonempty attachments directly")
	}
	coverage := schemas["Coverage"].(map[string]any)["properties"].(map[string]any)
	documentCoverage := coverage["documents"].(map[string]any)["items"].(map[string]any)["properties"].(map[string]any)
	if documentCoverage["related_excel_files"] != nil || documentCoverage["records"] != nil || documentCoverage["initial_reg_cert_no"] == nil {
		t.Fatal("coverage must describe scan statistics with registration numbers")
	}
	for _, name := range []string{"KeywordChunk", "StructuredDocument", "RelatedExcelFile"} {
		properties := schemas[name].(map[string]any)["properties"].(map[string]any)
		if properties["initial_reg_cert_no"].(map[string]any)["type"] != "string" {
			t.Fatalf("%s must preserve the registration number as a string", name)
		}
	}
	var checkRefs func(any)
	checkRefs = func(value any) {
		switch value := value.(type) {
		case map[string]any:
			if ref, ok := value["$ref"].(string); ok {
				name := strings.TrimPrefix(ref, "#/components/schemas/")
				if schemas[name] == nil {
					t.Errorf("unresolved reference %s", ref)
				}
			}
			for _, item := range value {
				checkRefs(item)
			}
		case []any:
			for _, item := range value {
				checkRefs(item)
			}
		}
	}
	checkRefs(spec)
}
