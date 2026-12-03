package access

import (
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"slices"
	"strings"
	"time"

	"ragflow/custom/platform/schema"
	"ragflow/internal/common"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
	"gorm.io/gorm"
)

// Reject writes an HTTP error and stops all later Gin handlers.
// Reject 返回 HTTP 错误并终止后续 Gin 处理器。
func Reject(c *gin.Context, status int, message string) {
	common.Respond(c, status, common.ErrorCode(status), nil, message)
	c.Abort()
}

// IsCredential selects the platform verifier; it does not authenticate the token.
// IsCredential 仅用于选择平台凭据校验分支，本身不授予访问权限。
func IsCredential(header string) bool {
	parts := strings.Fields(header)
	return len(parts) > 0 && strings.HasPrefix(parts[len(parts)-1], "rf_platform_")
}

// Digest derives the lookup fingerprint without persisting the credential.
// Digest 生成用于查询的指纹，不保存凭据原文。
func Digest(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

// Require checks the exact matched method/template, never a caller-provided scope or URL prefix.
// Require 仅校验实际匹配的方法和路由模板，不接受调用方指定权限或按 URL 前缀放行。
func Require(c *gin.Context, db *gorm.DB) bool {
	parts := strings.Fields(c.GetHeader("Authorization"))
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") || !strings.HasPrefix(parts[1], "rf_platform_") || len(parts[1]) != 55 {
		Reject(c, 401, "Invalid platform key")
		return false
	}
	var key schema.Key
	err := db.WithContext(c.Request.Context()).Where("digest = ?", Digest(parts[1])).Take(&key).Error
	if err != nil || !key.Enabled || (key.ExpiresAt != nil && !key.ExpiresAt.After(time.Now())) || subtle.ConstantTimeCompare([]byte(key.Digest), []byte(Digest(parts[1]))) != 1 {
		Reject(c, 401, "Invalid platform key")
		return false
	}
	var scopes []string
	if json.Unmarshal([]byte(key.Scopes), &scopes) != nil || (!key.AllScopes && !slices.Contains(scopes, c.Request.Method+" "+c.FullPath())) {
		Reject(c, 403, "Platform scope denied")
		return false
	}
	c.Set("platform_credential", key)
	c.Header("Cache-Control", "no-store")
	return true
}

// Record keeps actor and target separate without recording bodies, queries or credentials.
// Record 分别记录操作人和目标，不记录请求体、查询参数或凭据。
func Record(c *gin.Context, db *gorm.DB) {
	fields := []zap.Field{zap.String("route", c.Request.Method+" "+c.FullPath()), zap.String("actor_id", c.GetString("platform_actor_id")), zap.String("tenant_id", c.GetString("tenant_id")), zap.String("target_user_id", c.GetString("user_id")), zap.Int("http_status", c.Writer.Status())}
	if value, ok := c.Get("platform_credential"); ok {
		key := value.(schema.Key)
		fields = append(fields, zap.Int64("key_id", key.ID), zap.Int64("key_version", key.Version))
		if err := db.Model(&schema.Key{}).Where("id = ? AND version = ?", key.ID, key.Version).UpdateColumn("last_used_at", time.Now().UTC()).Error; err != nil {
			common.Warn("Failed to update platform key usage", zap.Error(err))
		}
	}
	common.Info("Platform API request", fields...)
}
