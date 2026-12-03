package platform

import (
	"strings"
	"testing"

	"ragflow/internal/common"
	"ragflow/internal/dao"
	"ragflow/internal/entity"
	"ragflow/internal/service"

	"github.com/gin-gonic/gin"
)

func TestModelInstanceRoutesUseTargetWorkspace(t *testing.T) {
	dao.GetModelProviderManager()
	f := setup(t)
	f.seedUser(t, "alice")
	f.seedUser(t, "bob")
	key := f.issue(t, Policy{Enabled: true, AllScopes: true})
	for _, id := range []string{"alice", "bob"} {
		provider := entity.TenantModelProvider{ID: id + "-provider", TenantID: id, UserID: id, ProviderName: "OpenAI"}
		if err := f.db.Create(&provider).Error; err != nil {
			t.Fatal(err)
		}
	}
	base := managementPrefix + "/users/alice/workspaces/alice/providers/OpenAI/instances"
	f.request(t, "POST", base, key, gin.H{"instance_name": "aliceinstance"}, 200)
	f.request(t, "GET", base, key, nil, 200)
	f.request(t, "GET", base+"/aliceinstance", key, nil, 200)
	var instance entity.TenantModelInstance
	if err := f.db.Where("instance_name = ?", "aliceinstance").Take(&instance).Error; err != nil {
		t.Fatal(err)
	}
	if instance.ProviderID != "alice-provider" {
		t.Fatalf("wrong provider: %s", instance.ProviderID)
	}
	modelPath := base + "/aliceinstance/models"
	modelInfo := gin.H{"model_name": "platform-test-chat", "model_type": []string{"chat"}, "max_tokens": 8192}
	f.request(t, "POST", modelPath, key, modelInfo, 200)
	f.request(t, "GET", modelPath, key, nil, 200)
	f.request(t, "PATCH", modelPath+"/platform-test-chat", key, gin.H{"status": "inactive"}, 200)
	f.request(t, "PUT", base+"/aliceinstance", key, gin.H{"model_info": []any{modelInfo}, "base_url": "https://example.invalid/v1"}, 200)
	var modelCount int64
	if err := f.db.Model(&entity.TenantModel{}).Where("instance_id = ?", instance.ID).Count(&modelCount).Error; err != nil || modelCount != 1 {
		t.Fatal("retained model missing", err)
	}
	f.request(t, "PUT", base+"/aliceinstance", key, gin.H{"model_info": []any{}}, 200)
	if err := f.db.Model(&entity.TenantModel{}).Where("instance_id = ?", instance.ID).Count(&modelCount).Error; err != nil || modelCount != 0 {
		t.Fatal("empty replacement must clear models", err)
	}
	f.request(t, "DELETE", base, key, gin.H{"instances": []string{"aliceinstance"}}, 200)
	var count int64
	if err := f.db.Model(&entity.TenantModelInstance{}).Where("id = ?", instance.ID).Count(&count).Error; err != nil || count != 0 {
		t.Fatal("instance not deleted", err)
	}
}

func TestBusinessKeyRejectsRemovedMembershipAndInactiveUser(t *testing.T) {
	f := setup(t)
	f.seedUser(t, "alice")
	access, err := common.DumpAccessToken(strings.Repeat("alice", 32), "", "platform-unit-test-secret")
	if err != nil {
		t.Fatal(err)
	}
	f.request(t, "GET", "/api/v1/admin/platform-keys", access, nil, 403)
	key := f.issue(t, Policy{Enabled: true, AllScopes: true})
	path := managementPrefix + "/users/alice/workspaces/alice/keys"
	data := f.request(t, "POST", path, key, gin.H{}, 200)["data"].(map[string]any)
	token := data["key"].(map[string]any)["token"].(string)
	if err := f.db.Model(&entity.UserTenant{}).Where("user_id = ?", "alice").Update("status", "0").Error; err != nil {
		t.Fatal(err)
	}
	if _, _, err := service.NewUserService().ResolveAPIToken(t.Context(), token); err == nil {
		t.Fatal("removed member accepted")
	}
	if err := f.db.Model(&entity.UserTenant{}).Where("user_id = ?", "alice").Update("status", "1").Error; err != nil {
		t.Fatal(err)
	}
	if err := f.db.Model(&entity.User{}).Where("id = ?", "alice").Update("is_active", "0").Error; err != nil {
		t.Fatal(err)
	}
	if _, _, err := service.NewUserService().ResolveAPIToken(t.Context(), token); err == nil {
		t.Fatal("inactive user accepted")
	}
}
