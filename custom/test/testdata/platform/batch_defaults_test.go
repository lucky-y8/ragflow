package platform

import (
	"ragflow/internal/entity"
	"testing"
)

// Defaults must resolve to each recipient's model ID, preserving unspecified settings.
// 默认模型必须解析为各接收用户自己的模型 ID，未指定类型保持原值。
func TestBatchDefaultsResolvePerRecipient(t *testing.T) {
	f := setup(t)
	for _, user := range []string{"alice", "bob"} {
		f.seedUser(t, user)
		if err := f.db.Model(&entity.UserTenant{}).Where("user_id = ?", user).Update("embd_id", "existing-embedding").Error; err != nil {
			t.Fatal(err)
		}
	}
	input := modelBatch("batch-default-models-01", "alice", "bob")
	input.Models.Defaults = map[string]string{"chat": "unit-chat"}
	const base = managementPrefix + "/batches"
	f.request(t, "POST", base+"/preview", f.adminToken, input, 200)
	var before entity.UserTenant
	if err := f.db.Where("user_id = ?", "alice").Take(&before).Error; err != nil {
		t.Fatal(err)
	}
	if before.TenantLLMID != nil {
		t.Fatal("preview changed default model")
	}
	f.request(t, "POST", base, f.adminToken, input, 200)
	s := New(f.db, nil)
	for range 3 {
		if err := s.batchTick(t.Context()); err != nil {
			t.Fatal(err)
		}
	}
	ids := map[string]bool{}
	for _, user := range []string{"alice", "bob"} {
		var membership entity.UserTenant
		if err := f.db.Where("user_id = ? AND tenant_id = ?", user, user).Take(&membership).Error; err != nil {
			t.Fatal(err)
		}
		if membership.TenantLLMID == nil || membership.EmbdID != "existing-embedding" {
			t.Fatalf("default not applied or unspecified setting changed: %+v", membership)
		}
		var model entity.TenantModel
		if err := f.db.Where("id = ?", *membership.TenantLLMID).Take(&model).Error; err != nil {
			t.Fatal(err)
		}
		if model.ModelName != "unit-chat" || ids[model.ID] {
			t.Fatal("default points to another recipient's model")
		}
		ids[model.ID] = true
	}
}
