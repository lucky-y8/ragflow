package platform

import (
	"encoding/json"
	"strings"
	"testing"

	"ragflow/internal/entity"
)

// Exercise the real admin route and SQL across owners, types and inactive instances.
// 通过真实管理员路由和 SQL 验证用户隔离、类型筛选、停用实例和知识库覆盖数量。
func TestDatasetModelOptionsScopeAndCoverage(t *testing.T) {
	f := setup(t)
	status := "1"
	for _, user := range []string{"alice", "bob", "other"} {
		f.seedUser(t, user)
		for _, row := range []any{
			&entity.Knowledgebase{ID: user + "-kb", TenantID: user, CreatedBy: user, Name: user, Status: &status},
			&entity.TenantModelProvider{ID: user + "-provider", UserID: user, TenantID: user, ProviderName: "MinerU"},
			&entity.TenantModelInstance{ID: user + "-instance", ProviderID: user + "-provider", InstanceName: "platform", APIKey: "secret-not-in-options"},
			&entity.TenantModel{ID: user + "-shared", ProviderID: user + "-provider", InstanceID: user + "-instance", ModelName: "shared", ModelType: int(entity.ModelTypeOCR)},
			&entity.TenantModel{ID: user + "-only", ProviderID: user + "-provider", InstanceID: user + "-instance", ModelName: user + "-only", ModelType: int(entity.ModelTypeOCR)},
			&entity.TenantModel{ID: user + "-embed", ProviderID: user + "-provider", InstanceID: user + "-instance", ModelName: "embed", ModelType: int(entity.ModelTypeEmbedding | entity.ModelTypeChat)},
			&entity.TenantModel{ID: user + "-disabled", ProviderID: user + "-provider", InstanceID: user + "-instance", ModelName: "disabled", Status: "inactive", ModelType: int(entity.ModelTypeOCR)},
		} {
			if err := f.db.Create(row).Error; err != nil {
				t.Fatal(err)
			}
		}
	}
	if err := f.db.Create(&entity.Knowledgebase{ID: "alice-second", TenantID: "alice", CreatedBy: "alice", Name: "Second", Status: &status}).Error; err != nil {
		t.Fatal(err)
	}
	// A member's model in the owner's workspace must not become the owner's choice.
	// 同工作空间内其他成员的模型不能出现在所有者的可选模型中。
	if err := f.db.Model(&entity.TenantModelProvider{}).Where("id = ?", "other-provider").Update("tenant_id", "alice").Error; err != nil {
		t.Fatal(err)
	}
	const path = managementPrefix + "/batches/dataset-models"
	input := datasetModelRequest{Targets: []batchTarget{{DatasetID: "alice-kb"}, {DatasetID: "alice-second"}, {DatasetID: "bob-kb"}}, ModelType: "ocr"}
	check := func(want map[string]int) {
		t.Helper()
		data := f.request(t, "POST", path, f.adminToken, input, 200)["data"]
		encoded, _ := json.Marshal(data)
		if strings.Contains(string(encoded), "secret-not-in-options") || strings.Contains(string(encoded), "api_key") {
			t.Fatal("model options leaked credentials")
		}
		var result struct {
			Models []datasetModelOption `json:"models"`
			Total  int                  `json:"total_datasets"`
		}
		if err := json.Unmarshal(encoded, &result); err != nil || result.Total != 3 || len(result.Models) != len(want) {
			t.Fatalf("unexpected options: %s %v", encoded, err)
		}
		for _, option := range result.Models {
			if option.Provider != "MinerU" || option.Instance != "platform" || want[option.Name] != option.DatasetCount {
				t.Fatalf("unexpected model or coverage: %+v", option)
			}
		}
	}
	check(map[string]int{"shared": 3, "alice-only": 2, "bob-only": 1})
	input.ModelType = "embedding"
	check(map[string]int{"embed": 3})
	input.ModelType = "ocr"
	if err := f.db.Model(&entity.TenantModelInstance{}).Where("id = ?", "bob-instance").Update("status", "inactive").Error; err != nil {
		t.Fatal(err)
	}
	check(map[string]int{"shared": 2, "alice-only": 2})
	readOnly := f.issue(t, Policy{Enabled: true, Scopes: []string{"GET " + managementPrefix + "/batches"}})
	f.request(t, "POST", path, readOnly, input, 403)
	key := f.issue(t, Policy{Enabled: true, Scopes: []string{"POST " + path}})
	f.request(t, "POST", path, key, input, 200)
	for _, invalid := range []datasetModelRequest{
		{Targets: input.Targets, ModelType: "chat"},
		{Targets: []batchTarget{}, ModelType: "ocr"},
		{Targets: []batchTarget{{DatasetID: "missing"}}, ModelType: "ocr"},
		{Targets: []batchTarget{{DatasetID: "alice-kb"}, {DatasetID: "alice-kb"}}, ModelType: "ocr"},
	} {
		f.request(t, "POST", path, f.adminToken, invalid, 400)
	}
	if err := f.db.Model(&entity.TenantModelInstance{}).Where("id = ?", "alice-instance").Update("status", "inactive").Error; err != nil {
		t.Fatal(err)
	}
	check(map[string]int{})
}
