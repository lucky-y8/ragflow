package platform

import (
	"strconv"
	"strings"

	"ragflow/internal/common"
	"ragflow/internal/entity"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type datasetView struct {
	ID            string `json:"id"`
	Name          string `json:"name"`
	Description   string `json:"description"`
	TenantID      string `json:"tenant_id"`
	WorkspaceName string `json:"workspace_name"`
	OwnerUserID   string `json:"owner_user_id"`
	OwnerEmail    string `json:"owner_email"`
	CreatedBy     string `json:"created_by"`
	CreatorEmail  string `json:"creator_email"`
	DocumentCount int64  `json:"document_count"`
	ChunkCount    int64  `json:"chunk_count"`
	ParserID      string `json:"parser_id"`
	Permission    string `json:"permission"`
	CreateTime    int64  `json:"create_time"`
}

type datasetWorkspaceView struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	OwnerUserID string `json:"owner_user_id"`
	OwnerEmail  string `json:"owner_email"`
}

func datasetPage(c *gin.Context) (int, int, bool) {
	page, e1 := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, e2 := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if e1 != nil || e2 != nil || page < 1 || page > 1000000 || size < 1 || size > 100 {
		fail(c, 400, "Invalid pagination")
		return 0, 0, false
	}
	return page, size, true
}

// workspaceOwners produces one row per workspace without exposing user credentials.
// workspaceOwners 为每个工作空间生成一行归属信息，不读取用户凭据。
func workspaceOwners(db *gorm.DB) *gorm.DB {
	return db.Model(&entity.UserTenant{}).Select("tenant_id, MIN(user_id) AS owner_user_id").Where("role = ? AND status = ?", "owner", "1").Group("tenant_id")
}

// listDatasets is a paginated cross-user inventory; mutations still use the dataset services.
// listDatasets 提供跨用户分页目录，增删改操作仍由原知识库服务执行。
func (s *Server) listDatasets(c *gin.Context) {
	page, size, ok := datasetPage(c)
	if !ok {
		return
	}
	db := s.db.WithContext(c.Request.Context())
	users := db.Model(&entity.User{}).Select("id", "email", "nickname")
	query := db.Model(&entity.Knowledgebase{}).
		Joins("LEFT JOIN tenant ON tenant.id = knowledgebase.tenant_id").
		Joins("LEFT JOIN (?) owners ON owners.tenant_id = knowledgebase.tenant_id", workspaceOwners(db)).
		Joins("LEFT JOIN (?) owner_account ON owner_account.id = owners.owner_user_id", users).
		Joins("LEFT JOIN (?) creator ON creator.id = knowledgebase.created_by", users).
		Where("knowledgebase.status = ?", "1")
	if datasetID := strings.TrimSpace(c.Query("dataset_id")); datasetID != "" {
		query = query.Where("knowledgebase.id = ?", datasetID)
	}
	if term := strings.TrimSpace(c.Query("keywords")); term != "" {
		query = query.Where("LOWER(knowledgebase.name) LIKE ?", "%"+strings.ToLower(term)+"%")
	}
	if userID := strings.TrimSpace(c.Query("user_id")); userID != "" {
		query = query.Where("knowledgebase.created_by = ? OR owners.owner_user_id = ?", userID, userID)
	}
	if user := strings.TrimSpace(c.Query("user")); user != "" {
		like := "%" + strings.ToLower(user) + "%"
		query = query.Where("LOWER(owner_account.email) LIKE ? OR LOWER(owner_account.nickname) LIKE ? OR LOWER(creator.email) LIKE ? OR LOWER(creator.nickname) LIKE ?", like, like, like, like)
	}
	if tenantID := strings.TrimSpace(c.Query("tenant_id")); tenantID != "" {
		query = query.Where("knowledgebase.tenant_id = ?", tenantID)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		fail(c, 500, "Failed to count datasets")
		return
	}
	rows := []datasetView{}
	err := query.Select("knowledgebase.id, knowledgebase.name, knowledgebase.description, knowledgebase.tenant_id, tenant.name AS workspace_name, owners.owner_user_id, owner_account.email AS owner_email, knowledgebase.created_by, creator.email AS creator_email, knowledgebase.doc_num AS document_count, knowledgebase.chunk_num AS chunk_count, knowledgebase.parser_id, knowledgebase.permission, knowledgebase.create_time").Order("knowledgebase.create_time DESC, knowledgebase.id ASC").Limit(size).Offset((page - 1) * size).Scan(&rows).Error
	if err != nil {
		fail(c, 500, "Failed to list datasets")
		return
	}
	c.Header("Cache-Control", "no-store")
	common.RespondSuccess(c, gin.H{"datasets": rows, "total": total, "page": page, "page_size": size}, "success")
}

func (s *Server) listDatasetWorkspaces(c *gin.Context) {
	page, size, ok := datasetPage(c)
	if !ok {
		return
	}
	db := s.db.WithContext(c.Request.Context())
	query := db.Model(&entity.Tenant{}).
		Joins("JOIN (?) owners ON owners.tenant_id = tenant.id", workspaceOwners(db)).
		Joins("JOIN (?) account ON account.id = owners.owner_user_id", db.Model(&entity.User{}).Select("id", "email", "nickname")).Where("tenant.status = ?", "1")
	if term := strings.TrimSpace(c.Query("keywords")); term != "" {
		like := "%" + strings.ToLower(term) + "%"
		query = query.Where("LOWER(tenant.name) LIKE ? OR LOWER(account.email) LIKE ? OR LOWER(account.nickname) LIKE ? OR tenant.id = ?", like, like, like, term)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		fail(c, 500, "Failed to count workspaces")
		return
	}
	rows := []datasetWorkspaceView{}
	if err := query.Select("tenant.id, tenant.name, owners.owner_user_id, account.email AS owner_email").Order("tenant.id ASC").Limit(size).Offset((page - 1) * size).Scan(&rows).Error; err != nil {
		fail(c, 500, "Failed to list workspaces")
		return
	}
	c.Header("Cache-Control", "no-store")
	common.RespondSuccess(c, gin.H{"workspaces": rows, "total": total, "page": page, "page_size": size}, "success")
}
