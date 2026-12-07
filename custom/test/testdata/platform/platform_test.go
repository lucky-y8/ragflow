package platform

import (
	"bytes"
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"ragflow/custom/platform/access"
	"ragflow/custom/platform/schema"
	"ragflow/internal/admin"
	"ragflow/internal/common"
	"ragflow/internal/dao"
	"ragflow/internal/entity"
	"ragflow/internal/server"
	"ragflow/internal/service"

	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

type fixture struct {
	db         *gorm.DB
	router     *gin.Engine
	adminToken string
	privateKey *rsa.PrivateKey
}

func setup(t *testing.T) fixture {
	t.Helper()
	dao.GetModelProviderManager()
	gin.SetMode(gin.TestMode)
	t.Setenv(common.EnvRAGFlowSecretKey, "platform-unit-test-secret")
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "config.yaml"), []byte("secret_key: platform-unit-test-secret\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := server.Init(filepath.Join(dir, "config.yaml")); err != nil {
		t.Fatal(err)
	}
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.Mkdir(filepath.Join(dir, "conf"), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "conf/private.pem"), pem.EncodeToMemory(&pem.Block{Type: "RSA PRIVATE KEY", Bytes: x509.MarshalPKCS1PrivateKey(key)}), 0600); err != nil {
		t.Fatal(err)
	}
	t.Chdir(dir)
	db, err := gorm.Open(sqlite.Open("file:"+url.QueryEscape(t.Name())+"?mode=memory&cache=shared"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	old := dao.DB
	dao.DB = db
	t.Cleanup(func() { dao.DB = old; sqlDB, _ := db.DB(); sqlDB.Close() })
	if err := db.AutoMigrate(&schema.Key{}, &schema.Batch{}, &schema.BatchItem{}, &entity.Document{}, &entity.IngestionTask{}, &entity.User{}, &entity.Tenant{}, &entity.UserTenant{}, &entity.File{}, &entity.APIToken{}, &entity.TenantModelProvider{}, &entity.TenantModelInstance{}, &entity.TenantModel{}, &entity.Knowledgebase{}); err != nil {
		t.Fatal(err)
	}
	status, access, isAdmin := "1", strings.Repeat("a", 32), true
	user := entity.User{ID: "admin", Email: "admin@example.test", Nickname: "Admin", IsSuperuser: &isAdmin, AccessToken: &access, IsActive: "1", Status: &status}
	if err := db.Create(&user).Error; err != nil {
		t.Fatal(err)
	}
	token, err := common.DumpAccessToken(access, "", "platform-unit-test-secret")
	if err != nil {
		t.Fatal(err)
	}
	svc := admin.NewService()
	router := gin.New()
	router.Use(gin.Recovery())
	New(db, svc).Register(router, admin.NewHandler(svc).AuthMiddleware())
	return fixture{db: db, router: router, adminToken: token, privateKey: key}
}

func (f fixture) request(t *testing.T, method, path, token string, body any, status int) map[string]any {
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
	res := httptest.NewRecorder()
	f.router.ServeHTTP(res, req)
	if res.Code != status {
		t.Fatalf("%s %s: status %d want %d: %s", method, path, res.Code, status, res.Body.String())
	}
	var response map[string]any
	if err := json.Unmarshal(res.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if status == 200 && response["code"] != float64(0) {
		t.Fatalf("%s %s: %s", method, path, res.Body.String())
	}
	return response
}

func (f fixture) issue(t *testing.T, policy Policy) string {
	t.Helper()
	if policy.Name == "" {
		policy.Name = "Test integration"
	}
	res := f.request(t, "POST", "/api/v1/admin/platform-keys", f.adminToken, policy, 200)
	return res["data"].(map[string]any)["token"].(string)
}

func (f fixture) seedUser(t *testing.T, id string) {
	t.Helper()
	status, access, name := "1", strings.Repeat(id, 32), id
	for _, row := range []any{
		&entity.User{ID: id, Email: id + "@example.test", Nickname: id, AccessToken: &access, IsActive: "1", Status: &status},
		&entity.Tenant{ID: id, Name: &name, Status: &status, ParserIDs: "naive:General"},
		&entity.UserTenant{ID: id, UserID: id, TenantID: id, Role: "owner", Status: &status},
	} {
		if err := f.db.Create(row).Error; err != nil {
			t.Fatal(err)
		}
	}
}

func TestPlatformKeyLifecycleAndMethodScopes(t *testing.T) {
	f := setup(t)
	const settings = "/api/v1/admin/platform-keys"
	scope := "GET " + managementPrefix + "/users"
	key := f.issue(t, Policy{Enabled: true, Scopes: []string{scope}})
	var saved schema.Key
	if err := f.db.First(&saved).Error; err != nil {
		t.Fatal(err)
	}
	if saved.Digest == key || saved.Digest != access.Digest(key) {
		t.Fatal("plaintext key stored or incorrect digest")
	}
	path := settings + "/" + strconv.FormatInt(saved.ID, 10)
	otherKey := f.issue(t, Policy{Name: "Second integration", Enabled: true, AllScopes: true})
	f.request(t, "GET", managementPrefix+"/users", key, nil, 200)
	f.request(t, "POST", managementPrefix+"/users", key, gin.H{}, 403)
	f.request(t, "GET", managementPrefix+"/users", "ragflow-business", nil, 401)
	f.request(t, "GET", managementPrefix+"/users", f.adminToken, nil, 401)
	f.request(t, "PUT", path, key, Policy{Version: 1}, 401)
	state := f.request(t, "GET", settings, f.adminToken, nil, 200)
	if len(state["data"].(map[string]any)["keys"].([]any)) != 2 {
		t.Fatal("expected two independent platform keys")
	}
	encoded, _ := json.Marshal(state)
	if strings.Contains(string(encoded), key) || strings.Contains(string(encoded), saved.Digest) {
		t.Fatal("read exposes platform secret")
	}
	f.request(t, "PUT", path, f.adminToken, Policy{Name: "Renamed", Version: 1, Enabled: false, AllScopes: true}, 200)
	f.request(t, "GET", managementPrefix+"/users", key, nil, 401)
	f.request(t, "GET", managementPrefix+"/users", otherKey, nil, 200)
	f.request(t, "PUT", path, f.adminToken, Policy{Name: "Stale", Version: 1, Enabled: true}, 409)
	rotated := f.request(t, "POST", path+"/rotate", f.adminToken, Policy{Name: "Renamed", Version: 2, Enabled: true, AllScopes: true}, 200)
	newKey := rotated["data"].(map[string]any)["token"].(string)
	f.request(t, "GET", managementPrefix+"/users", key, nil, 401)
	f.request(t, "GET", managementPrefix+"/users", newKey, nil, 200)
	f.request(t, "POST", managementPrefix+"/users", newKey, gin.H{"username": "x@example.test", "password": "x", "role": "admin"}, 400)
	f.request(t, "GET", managementPrefix+"/users/admin", newKey, nil, 403)
	f.request(t, "PUT", path, f.adminToken, Policy{Name: "Renamed", Version: 3, Enabled: true, Scopes: []string{"GET /api/v1/not-registered"}}, 400)
	past := time.Now().Add(-time.Hour).UTC().Truncate(time.Second)
	if err := f.db.Model(&schema.Key{}).Where("id = ?", saved.ID).Update("expires_at", past).Error; err != nil {
		t.Fatal(err)
	}
	f.request(t, "GET", managementPrefix+"/users", newKey, nil, 401)
	f.request(t, "GET", managementPrefix+"/users", otherKey, nil, 200)
	f.request(t, "PUT", path, f.adminToken, Policy{Name: "Expired", Version: 3, Enabled: false, ExpiresAt: &past}, 200)
	f.request(t, "DELETE", path, f.adminToken, gin.H{"version": 3}, 409)
	f.request(t, "DELETE", path, f.adminToken, gin.H{"version": 4}, 200)
	f.request(t, "GET", managementPrefix+"/users", newKey, nil, 401)
	f.request(t, "GET", managementPrefix+"/users", otherKey, nil, 200)
	f.request(t, "PUT", path, f.adminToken, Policy{Name: "Deleted", Version: 4}, 404)
}

func TestPlatformKeyPolicyValidation(t *testing.T) {
	f := setup(t)
	const path = "/api/v1/admin/platform-keys"
	past := time.Now().Add(-time.Hour)
	for _, policy := range []Policy{
		{Name: "   "},
		{Name: strings.Repeat("中", 81)},
		{Name: "Expired", ExpiresAt: &past},
		{Name: "Unknown scope", Scopes: []string{"GET /api/v1/users"}},
	} {
		f.request(t, "POST", path, f.adminToken, policy, 400)
	}
	f.request(t, "POST", path, f.adminToken, Policy{Name: "Invalid version", Version: 1}, 409)
	f.request(t, "DELETE", path+"/abc", f.adminToken, gin.H{"version": 1}, 400)
	f.request(t, "DELETE", path+"/0", f.adminToken, gin.H{"version": 1}, 400)
	for _, days := range []int{7, 30} {
		expires := time.Now().Add(time.Duration(days) * 24 * time.Hour).UTC().Truncate(time.Millisecond)
		token := f.issue(t, Policy{Name: "Timed", Enabled: true, AllScopes: true, ExpiresAt: &expires})
		var key schema.Key
		if err := f.db.Where("digest = ?", access.Digest(token)).Take(&key).Error; err != nil || key.ExpiresAt == nil || !key.ExpiresAt.Equal(expires) {
			t.Fatal("expiration not preserved", err)
		}
		f.request(t, "GET", managementPrefix+"/users", token, nil, 200)
	}
}

func TestProvisioningWorkspaceAndBusinessIdentity(t *testing.T) {
	f := setup(t)
	f.seedUser(t, "owner")
	f.seedUser(t, "other")
	key := f.issue(t, Policy{Enabled: true, AllScopes: true})
	base := managementPrefix + "/users/owner/workspaces"
	created := f.request(t, "POST", base, key, gin.H{"name": "采购空间"}, 200)["data"].(map[string]any)
	tenantID := created["id"].(string)
	workspace := base + "/" + tenantID
	f.request(t, "PATCH", workspace, key, gin.H{"name": "采购测试"}, 200)
	f.request(t, "GET", workspace, key, nil, 200)
	f.request(t, "GET", managementPrefix+"/users/other/workspaces/"+tenantID, key, nil, 403)
	keyData := f.request(t, "POST", workspace+"/keys", key, gin.H{}, 200)["data"].(map[string]any)
	business := keyData["key"].(map[string]any)["token"].(string)
	keyID := keyData["id"].(string)
	resolved, _, err := service.NewUserService().ResolveAPIToken(t.Context(), "Bearer "+business)
	if err != nil || resolved.TenantID != tenantID || resolved.User.ID != "owner" {
		t.Fatalf("business identity: %+v %v", resolved, err)
	}
	f.request(t, "GET", managementPrefix+"/users", business, nil, 401)
	list := f.request(t, "GET", workspace+"/keys", key, nil, 200)
	data, _ := json.Marshal(list)
	if strings.Contains(string(data), business) {
		t.Fatal("list exposes business token")
	}
	f.request(t, "POST", workspace+"/keys/"+keyID+"/rotate", key, gin.H{}, 200)
	if _, _, err := service.NewUserService().ResolveAPIToken(t.Context(), business); err == nil {
		t.Fatal("rotated business token still accepted")
	}
	provider := entity.TenantModelProvider{ID: "provider", TenantID: tenantID, UserID: "owner", ProviderName: "OpenAI"}
	if err := f.db.Create(&provider).Error; err != nil {
		t.Fatal(err)
	}
	f.request(t, "DELETE", workspace, key, nil, 409)
	if err := f.db.Delete(&provider).Error; err != nil {
		t.Fatal(err)
	}
	f.request(t, "DELETE", base+"/owner", key, nil, 409)
	f.request(t, "DELETE", workspace, key, nil, 200)
	var remaining int64
	if err := f.db.Model(&entity.APIToken{}).Where("tenant_id = ?", tenantID).Count(&remaining).Error; err != nil || remaining != 0 {
		t.Fatal("workspace keys not revoked", err)
	}
	if err := f.db.Model(&entity.User{}).Where("id = ?", "owner").Update("is_active", "0").Error; err != nil {
		t.Fatal(err)
	}
	f.request(t, "POST", base+"/owner/keys", key, gin.H{}, 403)
}

func TestAccountCreationUsesOrdinaryRole(t *testing.T) {
	f := setup(t)
	key := f.issue(t, Policy{Enabled: true, AllScopes: true})
	encrypted, err := rsa.EncryptPKCS1v15(rand.Reader, &f.privateKey.PublicKey, []byte("test-password-123"))
	if err != nil {
		t.Fatal(err)
	}
	created := f.request(t, "POST", managementPrefix+"/users", key, gin.H{"username": "new@example.test", "password": base64.StdEncoding.EncodeToString(encrypted)}, 200)["data"].(map[string]any)
	id := created["id"].(string)
	if created["is_superuser"] != false {
		t.Fatal("new account is privileged")
	}
	f.request(t, "GET", managementPrefix+"/users/"+id+"/workspaces/"+id, key, nil, 200)
	f.request(t, "PATCH", managementPrefix+"/users/"+id, key, gin.H{"nickname": "新账号"}, 200)
	f.request(t, "PUT", managementPrefix+"/users/"+id+"/activate", key, gin.H{"active": false}, 200)
	f.request(t, "POST", managementPrefix+"/users/"+id+"/workspaces/"+id+"/keys", key, gin.H{}, 403)
}
