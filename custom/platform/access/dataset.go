package access

import (
	"errors"
	"strings"

	"ragflow/internal/entity"
	"ragflow/internal/permission"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

// UseDatasetWorkspace resolves persisted ownership only after platform/admin authentication.
// UseDatasetWorkspace 在平台或超管鉴权通过后，根据数据库中的归属建立工作空间身份。
func UseDatasetWorkspace(c *gin.Context, db *gorm.DB) bool {
	tenantID := strings.TrimSpace(c.GetHeader("X-RAGFlow-Tenant-ID"))
	if datasetID := c.Param("dataset_id"); datasetID != "" {
		parsed, err := uuid.Parse(datasetID)
		if err != nil || parsed == uuid.Nil {
			Reject(c, 404, "Dataset not found")
			return false
		}
		datasetID = strings.ReplaceAll(parsed.String(), "-", "")
		var kb entity.Knowledgebase
		err = db.WithContext(c.Request.Context()).Select("id", "tenant_id").Where("id = ? AND status = ?", datasetID, "1").Take(&kb).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			Reject(c, 404, "Dataset not found")
			return false
		}
		if err != nil {
			Reject(c, 500, "Failed to resolve dataset workspace")
			return false
		}
		if tenantID != "" && tenantID != kb.TenantID {
			Reject(c, 400, "Dataset does not belong to the selected workspace")
			return false
		}
		tenantID = kb.TenantID
		// Pass the canonical ID to the existing document and dataset handlers.
		// 向原有文档及知识库处理器传递规范化 ID。
		for index := range c.Params {
			if c.Params[index].Key == "dataset_id" {
				c.Params[index].Value = datasetID
			}
		}
	}
	if tenantID == "" {
		Reject(c, 400, "X-RAGFlow-Tenant-ID is required for collection operations")
		return false
	}
	var tenant entity.Tenant
	if err := db.WithContext(c.Request.Context()).Select("id").Where("id = ? AND status = ?", tenantID, "1").Take(&tenant).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			Reject(c, 404, "Workspace not found")
		} else {
			Reject(c, 500, "Failed to read workspace")
		}
		return false
	}
	var owners []entity.UserTenant
	if err := db.WithContext(c.Request.Context()).Where("tenant_id = ? AND role = ? AND status = ?", tenantID, "owner", "1").Limit(2).Find(&owners).Error; err != nil {
		Reject(c, 500, "Failed to resolve workspace owner")
		return false
	}
	if len(owners) != 1 {
		Reject(c, 409, "Workspace must have exactly one active owner membership")
		return false
	}
	var owner entity.User
	if err := db.WithContext(c.Request.Context()).Where("id = ?", owners[0].UserID).Take(&owner).Error; err != nil {
		Reject(c, 409, "Workspace owner is missing")
		return false
	}
	// No credentials are borrowed or issued; existing dataset services retain their validations.
	// 不借用或签发用户凭据，现有知识库服务仍执行原有校验。
	c.Set("user", &owner)
	c.Set("user_id", owner.ID)
	c.Set("tenant_id", tenantID)
	c.Set("email", owner.Email)
	c.Request = c.Request.WithContext(permission.WithIdentity(c.Request.Context(), owner.ID, tenantID))
	c.Header("Cache-Control", "no-store")
	return true
}
