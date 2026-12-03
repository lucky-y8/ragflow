package platform

import (
	"bytes"
	"encoding/json"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"ragflow/custom/platform/access"
	"ragflow/custom/platform/schema"
	"ragflow/internal/common"
	"ragflow/internal/entity"
	"ragflow/internal/handler"
	"ragflow/internal/router"
	"ragflow/internal/server/local"
	"ragflow/internal/service/dataset"
	"ragflow/internal/storage"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// setupKnowledge exercises real authentication, router registration and dataset services.
// setupKnowledge 使用真实鉴权、路由注册与知识库服务，仅将持久化置于内存。
func setupKnowledge(t *testing.T) fixture {
	f := setup(t)
	if err := f.db.AutoMigrate(&entity.Document{}, &entity.Task{}, &entity.File2Document{}, &entity.Connector{}, &entity.Connector2Kb{}, &entity.SyncLogs{}, &entity.IngestionTask{}, &entity.IngestionTaskLog{}, &entity.API4Conversation{}, &entity.UserCanvas{}); err != nil {
		t.Fatal(err)
	}
	local.InitAdminStatus()
	local.SetAdminStatus(local.Available, "")
	factory := storage.GetStorageFactory()
	previous := factory.GetStorage()
	factory.SetStorage(storage.NewMemoryStorage())
	t.Cleanup(func() { factory.SetStorage(previous) })
	// Nil unused handlers still register their routes; only real dataset handlers are invoked here.
	// 未使用的处理器仍参与路由注册；请求仅执行真实知识库处理器。
	router.NewRouter(handler.NewAuthHandler(), nil, nil, nil, handler.NewDatasetsHandler(dataset.NewDatasetService(), nil), nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil).Setup(f.router)
	return f
}

func (f fixture) knowledgeRequest(t *testing.T, method, path, token, tenant string, body any, status int) map[string]any {
	t.Helper()
	data, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(method, path, bytes.NewReader(data))
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	if tenant != "" {
		req.Header.Set("X-RAGFlow-Tenant-ID", tenant)
	}
	res := httptest.NewRecorder()
	f.router.ServeHTTP(res, req)
	if res.Code != status {
		t.Fatalf("%s %s: status=%d body=%s", method, path, res.Code, res.Body.String())
	}
	var envelope map[string]any
	if err := json.Unmarshal(res.Body.Bytes(), &envelope); err != nil {
		t.Fatal(err)
	}
	return envelope
}

func successData(t *testing.T, response map[string]any) map[string]any {
	t.Helper()
	if response["code"] != float64(0) {
		t.Fatalf("business failure: %v", response)
	}
	return response["data"].(map[string]any)
}

func TestKnowledgeCatalogMatchesRegisteredRoutes(t *testing.T) {
	f := setupKnowledge(t)
	actual := map[string]bool{}
	for _, route := range f.router.Routes() {
		if route.Path == "/api/v1/datasets" || strings.HasPrefix(route.Path, "/api/v1/datasets/") || route.Path == "/api/v1/retrieval" {
			actual[route.Method+" "+route.Path] = true
		}
	}
	for _, entry := range access.KnowledgeCatalog() {
		if entry.ID != entry.Method+" "+entry.Path || !actual[entry.ID] {
			t.Fatalf("catalog contains a missing/duplicate route: %+v", entry)
		}
		delete(actual, entry.ID)
	}
	if len(actual) != 0 {
		t.Fatalf("knowledge routes missing from catalog: %v", actual)
	}
	key := f.issue(t, Policy{Enabled: true, Scopes: func() []string {
		var scopes []string
		for _, e := range access.KnowledgeCatalog() {
			scopes = append(scopes, e.ID)
		}
		return scopes
	}()})
	f.knowledgeRequest(t, "GET", "/api/v1/users/me", key, "", nil, 403)
}

func TestKnowledgeAdminAndPlatformCRUDPreservesCleanup(t *testing.T) {
	f := setupKnowledge(t)
	f.seedUser(t, "alice")
	f.seedUser(t, "bob")
	key := f.issue(t, Policy{Enabled: true, AllScopes: true})
	for _, token := range []string{f.adminToken, key} {
		created := successData(t, f.knowledgeRequest(t, "POST", "/api/v1/datasets", token, "alice", gin.H{"name": "采购资料", "parse_type": 1, "parser_id": "general", "permission": "me"}, 200))
		id := created["id"].(string)
		path := "/api/v1/datasets/" + id
		var saved entity.Knowledgebase
		if err := f.db.Where("id = ?", id).Take(&saved).Error; err != nil || saved.TenantID != "alice" || saved.CreatedBy != "alice" {
			t.Fatalf("wrong ownership: %+v %v", saved, err)
		}
		successData(t, f.knowledgeRequest(t, "PUT", path, token, "", gin.H{"name": "Updated", "description": "新描述"}, 200))
		detail := successData(t, f.knowledgeRequest(t, "GET", path, token, "", nil, 200))
		successData(t, f.knowledgeRequest(t, "GET", "/api/v1/datasets/"+uuid.MustParse(id).String(), token, "", nil, 200))
		if detail["name"] != "Updated" {
			t.Fatalf("not updated: %v", detail)
		}
		f.knowledgeRequest(t, "GET", path, token, "bob", nil, 400)
		location := "source.txt"
		docName := "source.txt"
		if err := f.db.Create(&entity.Document{ID: strings.Repeat("d", 32), KbID: id, Name: &docName, Location: &location, CreatedBy: "alice", ParserConfig: entity.JSONMap{}, ParserID: "general", Type: "txt", Suffix: "txt"}).Error; err != nil {
			t.Fatal(err)
		}
		store := storage.GetStorageFactory().GetStorage()
		if err := store.Put(t.Context(), id, location, []byte("original document")); err != nil {
			t.Fatal(err)
		}
		successData(t, f.knowledgeRequest(t, "DELETE", "/api/v1/datasets", token, "alice", gin.H{"ids": []string{id}}, 200))
		var count int64
		if err := f.db.Model(&entity.Document{}).Where("kb_id = ?", id).Count(&count).Error; err != nil || count != 0 {
			t.Fatal("document not deleted", err)
		}
		if store.ObjExist(t.Context(), id, location) || store.BucketExists(t.Context(), id) {
			t.Fatal("document storage retained")
		}
		f.knowledgeRequest(t, "GET", path, token, "", nil, 404)
	}
}

func TestKnowledgeScopesExpiryWorkspaceAndOrdinaryIdentity(t *testing.T) {
	f := setupKnowledge(t)
	f.seedUser(t, "alice")
	f.seedUser(t, "bob")
	key := f.issue(t, Policy{Enabled: true, Scopes: []string{"GET /api/v1/datasets/:dataset_id"}})
	full := f.issue(t, Policy{Enabled: true, AllScopes: true})
	created := successData(t, f.knowledgeRequest(t, "POST", "/api/v1/datasets", full, "bob", gin.H{"name": "Private", "parse_type": 1, "parser_id": "general"}, 200))
	path := "/api/v1/datasets/" + created["id"].(string)
	successData(t, f.knowledgeRequest(t, "GET", path, key, "", nil, 200))
	if err := f.db.Model(&entity.User{}).Where("id = ?", "bob").Update("is_active", "0").Error; err != nil {
		t.Fatal(err)
	}
	successData(t, f.knowledgeRequest(t, "GET", path, f.adminToken, "", nil, 200))
	status := "1"
	if err := f.db.Create(&entity.UserTenant{ID: "duplicate-owner", UserID: "alice", TenantID: "bob", Role: "owner", Status: &status}).Error; err != nil {
		t.Fatal(err)
	}
	f.knowledgeRequest(t, "GET", path, key, "", nil, 409)
	if err := f.db.Where("id = ?", "duplicate-owner").Delete(&entity.UserTenant{}).Error; err != nil {
		t.Fatal(err)
	}
	f.knowledgeRequest(t, "PUT", path, key, "", gin.H{"name": "Denied"}, 403)
	f.knowledgeRequest(t, "POST", "/api/v1/datasets", full, "", gin.H{}, 400)
	f.knowledgeRequest(t, "GET", "/api/v1/datasets", full, "missing", nil, 404)
	token, err := common.DumpAccessToken(strings.Repeat("alice", 32), "", "platform-unit-test-secret")
	if err != nil {
		t.Fatal(err)
	}
	ordinary := f.knowledgeRequest(t, "GET", path, token, "bob", nil, 200)
	if ordinary["code"] == float64(0) {
		t.Fatal("ordinary user impersonated the header workspace")
	}
	business := "ragflow-test-business"
	userID := "alice"
	if err := f.db.Create(&entity.APIToken{Token: business, TenantID: "alice", UserID: &userID}).Error; err != nil {
		t.Fatal(err)
	}
	ordinary = f.knowledgeRequest(t, "GET", path, business, "bob", nil, 200)
	if ordinary["code"] == float64(0) {
		t.Fatal("business key acquired global permissions")
	}
	f.knowledgeRequest(t, "GET", "/api/v1/users/me", full, "alice", nil, 403)
	f.knowledgeRequest(t, "GET", "/api/v1/users/me", f.adminToken, "alice", nil, 403)
	if err := f.db.Model(&schema.Key{}).Where("digest = ?", access.Digest(key)).Update("enabled", false).Error; err != nil {
		t.Fatal(err)
	}
	f.knowledgeRequest(t, "GET", path, key, "", nil, 401)
	if err := f.db.Model(&schema.Key{}).Where("digest = ?", access.Digest(full)).Update("expires_at", time.Now().Add(-time.Hour)).Error; err != nil {
		t.Fatal(err)
	}
	f.knowledgeRequest(t, "GET", path, full, "", nil, 401)
}

func TestDatasetInventoryAcrossUsersAndFilters(t *testing.T) {
	f := setupKnowledge(t)
	f.seedUser(t, "alice")
	f.seedUser(t, "bob")
	for _, owner := range []string{"alice", "bob"} {
		successData(t, f.knowledgeRequest(t, "POST", "/api/v1/datasets", f.adminToken, owner, gin.H{"name": owner + "采购", "parse_type": 1, "parser_id": "general"}, 200))
	}
	path := managementPrefix + "/datasets"
	for _, token := range []string{f.adminToken, f.issue(t, Policy{Enabled: true, Scopes: []string{"GET " + path}})} {
		data := successData(t, f.knowledgeRequest(t, "GET", path+"?page_size=1", token, "", nil, 200))
		if data["total"] != float64(2) || len(data["datasets"].([]any)) != 1 {
			t.Fatalf("bad pagination: %v", data)
		}
		for _, filter := range []string{"user_id=bob", "user=bob%40example.test", "tenant_id=bob", "keywords=bob"} {
			filtered := successData(t, f.knowledgeRequest(t, "GET", path+"?"+filter, token, "", nil, 200))
			if filtered["total"] != float64(1) || filtered["datasets"].([]any)[0].(map[string]any)["owner_user_id"] != "bob" {
				t.Fatalf("filter %s: %v", filter, filtered)
			}
		}
		raw, _ := json.Marshal(data)
		if strings.Contains(string(raw), "access_token") || strings.Contains(string(raw), "password") {
			t.Fatal("inventory exposes credentials")
		}
	}
	f.knowledgeRequest(t, "GET", path+"?page_size=101", f.adminToken, "", nil, 400)
	denied := f.knowledgeRequest(t, "GET", path, "", "", nil, 200)
	if denied["code"] == float64(0) {
		t.Fatal("unauthenticated inventory access")
	}
	workspaces := successData(t, f.knowledgeRequest(t, "GET", managementPrefix+"/dataset-workspaces?keywords=alice", f.adminToken, "", nil, 200))
	if workspaces["total"] != float64(1) {
		t.Fatalf("workspace selection: %v", workspaces)
	}
}

// TestDatasetFilterOptions uses the real route, authorization and SQL pagination.
// TestDatasetFilterOptions 验证实际路由、鉴权、模糊匹配与数据库分页。
func TestDatasetFilterOptions(t *testing.T) {
	f := setupKnowledge(t)
	f.seedUser(t, "alice")
	f.seedUser(t, "bob")
	for _, owner := range []string{"alice", "bob"} {
		successData(t, f.knowledgeRequest(t, "POST", "/api/v1/datasets", f.adminToken, owner, gin.H{"name": "采购_100%", "parse_type": 1, "parser_id": "general"}, 200))
	}
	successData(t, f.knowledgeRequest(t, "POST", "/api/v1/datasets", f.adminToken, "alice", gin.H{"name": "采购X100Y", "parse_type": 1, "parser_id": "general"}, 200))
	if err := f.db.Model(&entity.User{}).Where("id = ?", "bob").Updates(map[string]any{"nickname": "张采购", "is_active": "0"}).Error; err != nil {
		t.Fatal(err)
	}
	path := managementPrefix + "/dataset-filter-options"
	key := f.issue(t, Policy{Enabled: true, Scopes: []string{"GET " + path}})
	for _, token := range []string{f.adminToken, key} {
		for _, test := range []struct {
			kind, keywords string
			total          float64
		}{
			{"dataset", "采购", 3}, {"dataset", "%", 2}, {"dataset", "_", 2}, {"dataset", "' OR 1=1", 0},
			{"user", "ALICE@", 1}, {"user", "张采", 1}, {"workspace", "ali", 1}, {"workspace", "BOB@", 1},
		} {
			data := successData(t, f.knowledgeRequest(t, "GET", path+"?kind="+test.kind+"&keywords="+url.QueryEscape(test.keywords), token, "", nil, 200))
			if data["total"] != test.total {
				t.Fatalf("filter %+v: %v", test, data)
			}
			for _, raw := range data["options"].([]any) {
				option := raw.(map[string]any)
				if len(option) != 3 || option["value"] == "" || option["label"] == "" {
					t.Fatalf("unsafe/incomplete option: %v", option)
				}
			}
		}
		first := successData(t, f.knowledgeRequest(t, "GET", path+"?kind=dataset&keywords="+url.QueryEscape("%")+"&page_size=1", token, "", nil, 200))
		second := successData(t, f.knowledgeRequest(t, "GET", path+"?kind=dataset&keywords="+url.QueryEscape("%")+"&page_size=1&page=2", token, "", nil, 200))
		a := first["options"].([]any)[0].(map[string]any)
		b := second["options"].([]any)[0].(map[string]any)
		if a["value"] == b["value"] || a["label"] != b["label"] {
			t.Fatal("same-name options lost stable IDs or pagination", a, b)
		}
		f.knowledgeRequest(t, "GET", path+"?kind=invalid", token, "", nil, 400)
		f.knowledgeRequest(t, "GET", path+"?kind=user&page_size=101", token, "", nil, 400)
		f.knowledgeRequest(t, "GET", path+"?kind=user&page=0", token, "", nil, 400)
	}
	options := successData(t, f.knowledgeRequest(t, "GET", path+"?kind=dataset", f.adminToken, "", nil, 200))["options"].([]any)
	id := options[0].(map[string]any)["value"].(string)
	data := successData(t, f.knowledgeRequest(t, "GET", managementPrefix+"/datasets?dataset_id="+id, f.adminToken, "", nil, 200))
	if data["total"] != float64(1) || data["datasets"].([]any)[0].(map[string]any)["id"] != id {
		t.Fatal("selected dataset not filtered by exact ID", data)
	}
	deniedKey := f.issue(t, Policy{Enabled: true, Scopes: []string{"GET " + managementPrefix + "/datasets"}})
	f.knowledgeRequest(t, "GET", path+"?kind=user", deniedKey, "", nil, 403)
	denied := f.knowledgeRequest(t, "GET", path+"?kind=user", "", "", nil, 200)
	if denied["code"] == float64(0) {
		t.Fatal("unauthenticated option access")
	}
}
