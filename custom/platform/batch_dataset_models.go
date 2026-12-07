package platform

import (
	"sort"
	"strings"

	"ragflow/internal/common"
	"ragflow/internal/entity"

	"github.com/gin-gonic/gin"
)

type datasetModelRequest struct {
	Targets   []batchTarget `json:"targets"`
	ModelType string        `json:"model_type"`
}

type datasetModelOption struct {
	modelReference
	DatasetCount int `json:"dataset_count"`
}

// listDatasetModels lists saved models, scoped to each selected dataset's owner.
// listDatasetModels 按所选知识库的所有者查询已配置模型，不读取或返回模型凭据。
func (s *Server) listDatasetModels(c *gin.Context) {
	var input datasetModelRequest
	if !bind(c, &input) {
		return
	}
	if len(input.Targets) == 0 || len(input.Targets) > 1000 || (input.ModelType != "embedding" && input.ModelType != "ocr") {
		fail(c, 400, "Select 1 to 1000 datasets and model_type embedding or ocr")
		return
	}
	type owner struct{ user, tenant string }
	counts := map[owner]int{}
	seen := map[string]bool{}
	scopes := make([][]any, 0, len(input.Targets))
	for _, target := range input.Targets {
		if strings.TrimSpace(target.DatasetID) == "" || len(target.DatasetID) > 32 || seen[target.DatasetID] {
			fail(c, 400, "Dataset IDs must be nonempty, unique and at most 32 characters")
			return
		}
		seen[target.DatasetID] = true
		_, item, err := s.batchIdentity(c.Request.Context(), target, "datasets")
		if err != nil {
			fail(c, 400, err.Error())
			return
		}
		key := owner{item.UserID, item.TenantID}
		if counts[key] == 0 {
			scopes = append(scopes, []any{item.UserID, item.TenantID})
		}
		counts[key]++
	}
	var rows []struct {
		UserID, TenantID, Provider, Instance, Name string
	}
	err := s.db.WithContext(c.Request.Context()).Model(&entity.TenantModel{}).
		Distinct("p.user_id, p.tenant_id, p.provider_name AS provider, i.instance_name AS instance, tenant_model.model_name AS name").
		Joins("JOIN tenant_model_instance i ON i.id = tenant_model.instance_id").
		Joins("JOIN tenant_model_provider p ON p.id = i.provider_id").
		Where("(p.user_id, p.tenant_id) IN ?", scopes).
		Where("i.status = ? AND tenant_model.status = ? AND (tenant_model.model_type & ?) <> 0", "active", "active", entity.ModelTypeFromString(input.ModelType)).
		Scan(&rows).Error
	if err != nil {
		fail(c, 500, "Failed to load configured dataset models")
		return
	}
	// Count datasets, not owners: several selected datasets may share one workspace.
	// 按知识库数量统计覆盖范围，同一工作空间可以对应多个所选知识库。
	coverage := map[modelReference]int{}
	for _, row := range rows {
		coverage[modelReference{row.Provider, row.Instance, row.Name}] += counts[owner{row.UserID, row.TenantID}]
	}
	models := make([]datasetModelOption, 0, len(coverage))
	for ref, count := range coverage {
		models = append(models, datasetModelOption{ref, count})
	}
	sort.Slice(models, func(i, j int) bool {
		a, b := models[i], models[j]
		if a.Provider != b.Provider {
			return a.Provider < b.Provider
		}
		if a.Instance != b.Instance {
			return a.Instance < b.Instance
		}
		return a.Name < b.Name
	})
	common.RespondSuccess(c, gin.H{"models": models, "total_datasets": len(input.Targets)}, "success")
}
