package platform

import (
	"errors"
	"strings"
	"unicode/utf8"

	"ragflow/internal/common"
	"ragflow/internal/dao"
	"ragflow/internal/entity"
	"ragflow/internal/permission"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// targetWorkspace verifies ownership before creating a business identity for reused services.
// targetWorkspace 验证归属后，才为复用的业务服务建立业务身份。
func (s *Server) targetWorkspace(c *gin.Context) {
	user := target(c)
	if user.IsActive != "1" || (user.Status != nil && *user.Status != "1") {
		fail(c, 403, "Target user is inactive")
		return
	}
	tenantID := c.Param("tenant_id")
	var membership entity.UserTenant
	err := s.db.WithContext(c.Request.Context()).Where("user_id = ? AND tenant_id = ? AND role = ? AND status = ?", user.ID, tenantID, "owner", "1").Take(&membership).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		fail(c, 403, "User does not own this workspace")
		return
	}
	if err != nil {
		fail(c, 500, "Failed to read workspace membership")
		return
	}
	var tenant entity.Tenant
	err = s.db.WithContext(c.Request.Context()).Where("id = ? AND status = ?", tenantID, "1").Take(&tenant).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		fail(c, 404, "Workspace not found")
		return
	}
	if err != nil {
		fail(c, 500, "Failed to read workspace")
		return
	}
	c.Set("user", user)
	c.Set("user_id", user.ID)
	c.Set("tenant_id", tenantID)
	c.Set("platform_target_workspace", &tenant)
	c.Request = c.Request.WithContext(permission.WithIdentity(c.Request.Context(), user.ID, tenantID))
	c.Next()
}

func (s *Server) listWorkspaces(c *gin.Context) {
	tenants := []entity.Tenant{}
	err := s.db.WithContext(c.Request.Context()).Model(&entity.Tenant{}).Joins("JOIN user_tenant ON user_tenant.tenant_id = tenant.id").Where("user_tenant.user_id = ? AND user_tenant.role = ? AND user_tenant.status = ?", target(c).ID, "owner", "1").Order("tenant.id").Find(&tenants).Error
	if err != nil {
		fail(c, 500, "Failed to list workspaces")
		return
	}
	common.RespondSuccessList(c, tenants, "success")
}

func (s *Server) getWorkspace(c *gin.Context) {
	common.RespondSuccess(c, c.MustGet("platform_target_workspace"), "success")
}

type workspaceInput struct {
	Name string `json:"name"`
}

func readWorkspace(c *gin.Context) (workspaceInput, bool) {
	var input workspaceInput
	if !bind(c, &input) {
		return input, false
	}
	input.Name = strings.TrimSpace(input.Name)
	if input.Name == "" || utf8.RuneCountInString(input.Name) > 128 {
		fail(c, 400, "Workspace name must contain 1 to 128 characters")
		return input, false
	}
	return input, true
}

func (s *Server) createWorkspace(c *gin.Context) {
	input, ok := readWorkspace(c)
	if !ok {
		return
	}
	user := target(c)
	if user.IsActive != "1" {
		fail(c, 403, "Target user is inactive")
		return
	}
	status := "1"
	tenant := entity.Tenant{ID: common.GenerateToken(), Name: &input.Name, Status: &status, Credit: 512}
	err := s.db.WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		// Copy parser availability, never model credentials or another tenant's model IDs.
		// 仅复制解析器可用列表，不复制模型凭据或其他工作空间的模型 ID。
		var original entity.Tenant
		if err := tx.Where("id = ?", user.ID).Take(&original).Error; err != nil {
			return err
		}
		tenant.ParserIDs = original.ParserIDs
		if err := dao.ApplyDefaultTenantInviteEnabled(c.Request.Context(), tx, &tenant); err != nil {
			return err
		}
		if err := dao.NewTenantDAO().Create(c.Request.Context(), tx, &tenant); err != nil {
			return err
		}
		member := entity.UserTenant{ID: common.GenerateToken(), UserID: user.ID, TenantID: tenant.ID, Role: "owner", InvitedBy: user.ID, Status: &status}
		if err := tx.Create(&member).Error; err != nil {
			return err
		}
		rootID, location := common.GenerateToken(), ""
		root := entity.File{ID: rootID, ParentID: rootID, UserID: user.ID, TenantID: tenant.ID, CreatedBy: user.ID, Name: "/", Type: "folder", Location: &location}
		return tx.Create(&root).Error
	})
	if err != nil {
		fail(c, 500, "Failed to create workspace")
		return
	}
	common.RespondSuccess(c, tenant, "success")
}

func (s *Server) updateWorkspace(c *gin.Context) {
	input, ok := readWorkspace(c)
	if !ok {
		return
	}
	if err := s.db.WithContext(c.Request.Context()).Model(&entity.Tenant{}).Where("id = ?", c.Param("tenant_id")).Update("name", input.Name).Error; err != nil {
		fail(c, 500, "Failed to update workspace")
		return
	}
	tenant := *c.MustGet("platform_target_workspace").(*entity.Tenant)
	tenant.Name = &input.Name
	common.RespondSuccess(c, tenant, "success")
}

var errWorkspaceNotEmpty = errors.New("Workspace is not empty; delete its resources and other memberships first")

func (s *Server) deleteWorkspace(c *gin.Context) {
	tenantID := c.Param("tenant_id")
	if tenantID == target(c).ID {
		fail(c, 409, "Delete the user to remove the default workspace")
		return
	}
	err := s.db.WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		var tenant entity.Tenant
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("id = ?", tenantID).Take(&tenant).Error; err != nil {
			return err
		}
		// Inspect all tenant-scoped tables so newly added resource types cannot be silently orphaned.
		// 检查所有按 tenant_id 归属的表，避免新增资源类型被静默遗留。
		tables, err := tx.Migrator().GetTables()
		if err != nil {
			return err
		}
		for _, table := range tables {
			columns, err := tx.Migrator().ColumnTypes(table)
			if err != nil {
				return err
			}
			hasTenant := false
			for _, column := range columns {
				if column.Name() == "tenant_id" {
					hasTenant = true
					break
				}
			}
			if !hasTenant || table == "api_token" {
				continue
			}
			query := tx.Table(table).Where("tenant_id = ?", tenantID)
			if table == "user_tenant" {
				query = query.Where("user_id <> ? OR role <> ?", target(c).ID, "owner")
			}
			if table == "file" {
				query = query.Where("id <> parent_id OR name <> ? OR type <> ?", "/", "folder")
			}
			var count int64
			if err := query.Count(&count).Error; err != nil {
				return err
			}
			if count != 0 {
				return errWorkspaceNotEmpty
			}
		}
		for _, model := range []any{&entity.APIToken{}, &entity.UserTenant{}, &entity.File{}} {
			if err := tx.Where("tenant_id = ?", tenantID).Delete(model).Error; err != nil {
				return err
			}
		}
		return tx.Where("id = ?", tenantID).Delete(&entity.Tenant{}).Error
	})
	if errors.Is(err, errWorkspaceNotEmpty) {
		fail(c, 409, err.Error())
		return
	}
	if err != nil {
		fail(c, 500, "Failed to delete workspace")
		return
	}
	common.RespondSuccess(c, gin.H{"deleted": true}, "success")
}
