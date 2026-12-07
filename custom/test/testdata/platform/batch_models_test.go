package platform

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"ragflow/internal/common"
	"ragflow/internal/entity"

	"github.com/gin-gonic/gin"
)

// Exercise the real MinerU driver through admin routes without saving any user settings.
// 通过管理员路由调用真实 MinerU 驱动，验证不会写入用户配置。
func TestBatchModelsDiscoverVerifyAndIsolateCredentials(t *testing.T) {
	f := setup(t)
	var calls atomic.Int32
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		if r.URL.Path != "/v1/health" || r.Header.Get("Authorization") != "Bearer draft-mineru-token" {
			t.Errorf("unexpected discovery request: %s", r.URL.Path)
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"status":"ok","version":"3.0"}`))
	}))
	t.Cleanup(upstream.Close)
	key, err := json.Marshal(gin.H{"mineru_apiserver": upstream.URL, "mineru_api_token": "draft-mineru-token", "mineru_backend": "pipeline"})
	if err != nil {
		t.Fatal(err)
	}
	connection := gin.H{"api_key": string(key), "base_url": upstream.URL}
	const base = managementPrefix + "/batches/providers/MinerU"
	response := f.request(t, "POST", base+"/models", f.adminToken, connection, 200)
	list := response["data"].([]any)
	found := false
	for _, raw := range list {
		model := raw.(map[string]any)
		if model["name"] == "MinerU-model" {
			found = true
		}
	}
	if !found || calls.Load() == 0 {
		t.Fatalf("live MinerU model missing: %v", response)
	}
	encoded, _ := json.Marshal(response)
	if strings.Contains(string(encoded), "draft-mineru-token") {
		t.Fatal("catalog leaked credentials")
	}
	connection["model_info"] = []gin.H{{"model_name": "MinerU-model", "model_type": []string{"ocr"}, "max_tokens": 0}}
	f.request(t, "POST", base+"/connection/verify", f.adminToken, connection, 200)
	if calls.Load() < 2 {
		t.Fatal("verification did not invoke the model driver")
	}
	for _, model := range []any{&entity.TenantModelProvider{}, &entity.TenantModelInstance{}, &entity.TenantModel{}} {
		var count int64
		if err := f.db.Model(model).Count(&count).Error; err != nil || count != 0 {
			t.Fatalf("draft changed persisted models: %d %v", count, err)
		}
	}
}

func TestBatchModelRoutesAuthorizationAndValidation(t *testing.T) {
	f := setup(t)
	f.seedUser(t, "alice")
	ordinary, err := common.DumpAccessToken(strings.Repeat("alice", 32), "", "platform-unit-test-secret")
	if err != nil {
		t.Fatal(err)
	}
	const template = managementPrefix + "/batches/providers/:provider_name"
	const base = managementPrefix + "/batches/providers/OpenAI"
	allowed := f.issue(t, Policy{Enabled: true, Scopes: []string{"POST " + template + "/models"}})
	denied := f.issue(t, Policy{Enabled: true, Scopes: []string{"GET " + managementPrefix + "/users"}})
	f.request(t, "POST", base+"/models", allowed, gin.H{}, 200)
	for _, suffix := range []string{"/models", "/connection/verify"} {
		f.request(t, "POST", base+suffix, ordinary, gin.H{}, 403)
		f.request(t, "POST", base+suffix, denied, gin.H{}, 403)
		for _, body := range []gin.H{{"instance_id": "private-instance"}, {"use_saved_credentials": true}, {"base_url": "file:///etc/passwd"}} {
			f.request(t, "POST", base+suffix, f.adminToken, body, 400)
		}
		f.request(t, "POST", managementPrefix+"/batches/providers/not-a-provider"+suffix, f.adminToken, gin.H{}, 400)
	}
	f.request(t, "POST", base+"/connection/verify", allowed, gin.H{}, 403)
	for _, models := range []any{[]any{}, []gin.H{{"model_name": "a", "model_type": []string{"invalid"}}}, []gin.H{{"model_name": "a", "model_type": []string{"chat"}, "max_tokens": -1}}, []gin.H{{"model_name": "a"}, {"model_name": "b"}}} {
		f.request(t, "POST", base+"/connection/verify", f.adminToken, gin.H{"model_info": models}, 400)
	}
}

func TestBatchModelVerificationReportsUpstreamFailure(t *testing.T) {
	f := setup(t)
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusUnauthorized) }))
	t.Cleanup(upstream.Close)
	body, _ := json.Marshal(gin.H{"base_url": upstream.URL, "model_info": []gin.H{{"model_name": "MinerU-model", "model_type": []string{"ocr"}}}})
	req := httptest.NewRequest("POST", managementPrefix+"/batches/providers/MinerU/connection/verify", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+f.adminToken)
	res := httptest.NewRecorder()
	f.router.ServeHTTP(res, req)
	var result struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
	}
	if err := json.Unmarshal(res.Body.Bytes(), &result); err != nil || result.Code == 0 || !strings.Contains(result.Message, "authentication failed") {
		t.Fatalf("upstream failure was not reported: %s", res.Body.String())
	}
}
