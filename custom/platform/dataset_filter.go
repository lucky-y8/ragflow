package platform

import (
	"strings"

	"ragflow/internal/common"
	"ragflow/internal/entity"

	"github.com/gin-gonic/gin"
)

type datasetFilterOption struct {
	Value       string `json:"value"`
	Label       string `json:"label"`
	Description string `json:"description"`
}

type datasetFilterRow struct {
	ID    string
	Name  string
	Extra string
}

// filterPattern performs literal substring matching, including percent signs and underscores.
// filterPattern 按字面子串匹配，百分号和下划线不作为通配符。
func filterPattern(keyword string) string {
	escaper := strings.NewReplacer("!", "!!", "%", "!%", "_", "!_")
	return "%" + escaper.Replace(strings.ToLower(keyword)) + "%"
}

// listDatasetFilterOptions loads only a bounded page of display fields after admin/platform auth.
// listDatasetFilterOptions 在超管或平台鉴权后分页读取下拉选项，仅返回展示字段。
func (s *Server) listDatasetFilterOptions(c *gin.Context) {
	page, size, ok := datasetPage(c)
	if !ok {
		return
	}
	db := s.db.WithContext(c.Request.Context())
	keyword := strings.TrimSpace(c.Query("keywords"))
	pattern := filterPattern(keyword)
	query := db
	projection, order := "", ""
	switch c.Query("kind") {
	case "dataset":
		query = db.Model(&entity.Knowledgebase{}).
			Joins("LEFT JOIN tenant ON tenant.id = knowledgebase.tenant_id").
			Where("knowledgebase.status = ?", "1")
		projection = "knowledgebase.id, knowledgebase.name, tenant.name AS extra"
		order = "knowledgebase.name ASC, knowledgebase.id ASC"
		if keyword != "" {
			query = query.Where("LOWER(knowledgebase.name) LIKE ? ESCAPE '!' OR LOWER(knowledgebase.id) LIKE ? ESCAPE '!'", pattern, pattern)
		}
	case "user":
		query = db.Model(&entity.User{}).Where("status = ?", "1")
		projection, order = "id, nickname AS name, email AS extra", "nickname ASC, id ASC"
		if keyword != "" {
			query = query.Where("LOWER(nickname) LIKE ? ESCAPE '!' OR LOWER(email) LIKE ? ESCAPE '!' OR LOWER(id) LIKE ? ESCAPE '!'", pattern, pattern, pattern)
		}
	case "workspace":
		query = db.Model(&entity.Tenant{}).
			Joins("JOIN (?) owners ON owners.tenant_id = tenant.id", workspaceOwners(db)).
			Joins("JOIN (?) account ON account.id = owners.owner_user_id", db.Model(&entity.User{}).Select("id", "email", "nickname")).
			Where("tenant.status = ?", "1")
		projection, order = "tenant.id, tenant.name, account.email AS extra", "tenant.name ASC, tenant.id ASC"
		if keyword != "" {
			query = query.Where("LOWER(tenant.name) LIKE ? ESCAPE '!' OR LOWER(tenant.id) LIKE ? ESCAPE '!' OR LOWER(account.email) LIKE ? ESCAPE '!' OR LOWER(account.nickname) LIKE ? ESCAPE '!'", pattern, pattern, pattern, pattern)
		}
	default:
		fail(c, 400, "kind must be dataset, user or workspace")
		return
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		fail(c, 500, "Failed to count filter options")
		return
	}
	var rows []datasetFilterRow
	if err := query.Select(projection).Order(order).Limit(size).Offset((page - 1) * size).Scan(&rows).Error; err != nil {
		fail(c, 500, "Failed to list filter options")
		return
	}
	options := make([]datasetFilterOption, 0, len(rows))
	for _, row := range rows {
		label := strings.TrimSpace(row.Name)
		if label == "" {
			label = row.ID
		}
		description := row.ID
		if row.Extra != "" {
			description = row.Extra + " · " + row.ID
		}
		options = append(options, datasetFilterOption{Value: row.ID, Label: label, Description: description})
	}
	c.Header("Cache-Control", "no-store")
	common.RespondSuccess(c, gin.H{"options": options, "total": total, "page": page, "page_size": size}, "success")
}
