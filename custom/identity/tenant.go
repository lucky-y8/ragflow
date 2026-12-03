// Package identity validates persisted business-key tenant bindings.
// identity 包验证已持久化的业务 Key 工作空间绑定。
package identity

import (
	"context"
	"errors"
	"strings"

	"ragflow/internal/entity"
	"ragflow/internal/permission"

	"gorm.io/gorm"
)

// ResolveTenant preserves the key's workspace after checking active membership.
// ResolveTenant 检查有效成员关系后，保留 Key 绑定的工作空间。
func ResolveTenant(ctx context.Context, db *gorm.DB, user *entity.User, tenantID string) (string, error) {
	tenantID = strings.TrimSpace(tenantID)
	if user == nil || user.ID == "" || user.IsActive != "1" || (user.Status != nil && *user.Status != "1") || tenantID == "" {
		return "", errors.New("invalid business key identity")
	}
	var tenant entity.Tenant
	if err := db.WithContext(ctx).Where("id = ? AND status = ?", tenantID, "1").Take(&tenant).Error; err != nil {
		return "", errors.New("business key workspace is unavailable")
	}
	ctx = permission.WithIdentity(ctx, user.ID, tenantID)
	if err := permission.NewDatabaseChecker(db).CheckTenant(ctx, tenantID, permission.TenantMember); err != nil {
		return "", err
	}
	return tenantID, nil
}
