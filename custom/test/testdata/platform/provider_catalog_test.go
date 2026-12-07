package platform

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"

	"ragflow/internal/common"
	"ragflow/internal/entity"
	"ragflow/internal/handler"
	"ragflow/internal/service"
)

func TestBatchProviderCatalogAuthorizationAndIsolation(t *testing.T) {
	f := setup(t)
	f.seedUser(t, "alice")
	for _, row := range []any{
		&entity.TenantModelProvider{ID: "alice-provider", TenantID: "alice", UserID: "alice", ProviderName: "OpenAI"},
		&entity.TenantModelInstance{ID: "alice-instance", ProviderID: "alice-provider", InstanceName: "private-instance", APIKey: "private-provider-key"},
	} {
		if err := f.db.Create(row).Error; err != nil {
			t.Fatal(err)
		}
	}
	const path = managementPrefix + "/batches/providers"
	// Catalog access never switches to tenant credentials based on query parameters.
	// 目录访问不允许通过查询参数切换到租户凭据查询。
	for _, query := range []string{"", "?available=false"} {
		response := f.request(t, "GET", path+query, f.adminToken, nil, 200)
		providers := response["data"].([]any)
		found := false
		for _, item := range providers {
			provider := item.(map[string]any)
			if provider["name"] == "OpenAI" {
				found = true
			}
			if provider["name"] == "MinerU.Net" {
				t.Fatal("unsupported provider exposed")
			}
			for _, field := range []string{"api_key", "instances", "url_suffix", "tags"} {
				if _, exists := provider[field]; exists {
					t.Fatalf("unexpected catalog field: %s", field)
				}
			}
		}
		if !found {
			t.Fatal("OpenAI missing from provider catalog")
		}
		encoded, err := json.Marshal(response)
		if err != nil {
			t.Fatal(err)
		}
		for _, private := range []string{"private-instance", "private-provider-key"} {
			if strings.Contains(string(encoded), private) {
				t.Fatal("tenant configuration leaked into catalog")
			}
		}
	}
	anonymous := httptest.NewRecorder()
	f.router.ServeHTTP(anonymous, httptest.NewRequest("GET", path, nil))
	var anonymousBody struct {
		Code int `json:"code"`
	}
	if err := json.Unmarshal(anonymous.Body.Bytes(), &anonymousBody); err != nil || anonymous.Code != 200 || anonymousBody.Code != 401 {
		t.Fatalf("anonymous access was not rejected: %d %s", anonymous.Code, anonymous.Body.String())
	}
	ordinary, err := common.DumpAccessToken(strings.Repeat("alice", 32), "", "platform-unit-test-secret")
	if err != nil {
		t.Fatal(err)
	}
	f.request(t, "GET", path, ordinary, nil, 403)
	allowed := f.issue(t, Policy{Enabled: true, Scopes: []string{"GET " + path}})
	f.request(t, "GET", path, allowed, nil, 200)
	denied := f.issue(t, Policy{Enabled: true, Scopes: []string{"GET " + managementPrefix + "/users"}})
	f.request(t, "GET", path, denied, nil, 403)

	// The business endpoint must retain its existing superuser restriction.
	// 普通业务接口仍须保留原有的超管访问限制。
	providers := handler.NewProviderHandler(service.NewUserService(), service.NewModelProviderService(), service.NewModelCallService())
	f.router.GET("/api/v1/providers", handler.NewAuthHandler().AuthMiddleware(), providers.ListProviders)
	response := f.request(t, "GET", "/api/v1/providers?available=true", f.adminToken, nil, 403)
	if response["message"] != "Super user shouldn't access the URL" {
		t.Fatalf("unexpected business authorization result: %v", response["message"])
	}
}
