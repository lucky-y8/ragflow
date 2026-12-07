// Package platform manages platform keys and explicitly scoped provisioning APIs.
// platform 包管理多个平台 Key 及具有明确接口范围的资源配置 API。
package platform

import (
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"ragflow/custom/platform/access"
	"ragflow/custom/platform/schema"
	"ragflow/internal/common"

	"github.com/gin-gonic/gin"
	"go.uber.org/zap"
	"gorm.io/gorm"
)

const managementPrefix = "/api/v1/admin/platform"

// Policy uses optimistic concurrency so two administrator tabs cannot overwrite each other.
// Policy 使用乐观锁，避免两个管理员页面互相覆盖配置。
type Policy struct {
	Name      string     `json:"name"`
	Version   int64      `json:"version"`
	Enabled   bool       `json:"enabled"`
	AllScopes bool       `json:"all_scopes"`
	Scopes    []string   `json:"scopes"`
	ExpiresAt *time.Time `json:"expires_at"`
}

type keyState struct {
	Policy
	ID         int64      `json:"id"`
	Hint       string     `json:"hint"`
	LastUsedAt *time.Time `json:"last_used_at"`
	UpdatedAt  time.Time  `json:"updated_at"`
	UpdatedBy  string     `json:"updated_by"`
}

func fail(c *gin.Context, status int, message string) {
	common.Respond(c, status, common.ErrorCode(status), nil, message)
	c.Abort()
}

func bind(c *gin.Context, value any) bool {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 1<<20)
	decoder := json.NewDecoder(c.Request.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(value); err != nil {
		fail(c, http.StatusBadRequest, "Invalid request body")
		return false
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		fail(c, http.StatusBadRequest, "Invalid request body")
		return false
	}
	return true
}

func (s *Server) state(key schema.Key) keyState {
	scopes := []string{}
	_ = json.Unmarshal([]byte(key.Scopes), &scopes)
	return keyState{
		Policy: Policy{Name: key.Name, Version: key.Version, Enabled: key.Enabled, AllScopes: key.AllScopes, Scopes: scopes, ExpiresAt: key.ExpiresAt},
		ID:     key.ID, Hint: key.Hint, LastUsedAt: key.LastUsedAt, UpdatedAt: key.UpdatedAt, UpdatedBy: key.UpdatedBy,
	}
}

func (s *Server) listPlatformKeys(c *gin.Context) {
	var keys []schema.Key
	if err := s.db.WithContext(c.Request.Context()).Order("id ASC").Find(&keys).Error; err != nil {
		fail(c, 500, "Failed to list platform keys")
		return
	}
	states := make([]keyState, 0, len(keys))
	for _, key := range keys {
		states = append(states, s.state(key))
	}
	c.Header("Cache-Control", "no-store")
	common.RespondSuccess(c, gin.H{"keys": states, "catalog": s.catalog()}, "success")
}

func (s *Server) readPlatformKey(c *gin.Context) (schema.Key, bool) {
	var key schema.Key
	id, err := strconv.ParseInt(c.Param("key_id"), 10, 64)
	if err != nil || id <= 0 {
		fail(c, 400, "Invalid platform key ID")
		return key, false
	}
	err = s.db.WithContext(c.Request.Context()).Where("id = ?", id).Take(&key).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		fail(c, 404, "Platform key not found")
		return key, false
	}
	if err != nil {
		fail(c, 500, "Failed to read platform key")
		return key, false
	}
	return key, true
}

func (s *Server) validatePolicy(c *gin.Context, policy *Policy, current schema.Key) bool {
	if !bind(c, policy) {
		return false
	}
	policy.Name = strings.TrimSpace(policy.Name)
	if policy.Name == "" || utf8.RuneCountInString(policy.Name) > 80 || policy.Version < 0 || len(policy.Scopes) > len(s.catalog()) {
		fail(c, 400, "Invalid platform key policy")
		return false
	}
	if (current.ID == 0 && policy.Version != 0) || (current.ID != 0 && current.Version != policy.Version) {
		fail(c, 409, "Platform key changed; reload and retry")
		return false
	}
	// An expired key can still be renamed or disabled without extending its lifetime.
	// 已过期 Key 仍可改名或停用，无需延长其有效期。
	unchangedExpiry := current.ExpiresAt != nil && policy.ExpiresAt != nil && current.ExpiresAt.Equal(*policy.ExpiresAt)
	if policy.ExpiresAt != nil && !unchangedExpiry && !policy.ExpiresAt.After(time.Now()) {
		fail(c, 400, "Expiration must be in the future")
		return false
	}
	for _, scope := range policy.Scopes {
		if !slices.ContainsFunc(s.catalog(), func(r access.Endpoint) bool { return r.ID == scope }) {
			fail(c, 400, "Unknown platform scope")
			return false
		}
	}
	slices.Sort(policy.Scopes)
	policy.Scopes = slices.Compact(policy.Scopes)
	if policy.Scopes == nil {
		policy.Scopes = []string{}
	}
	return true
}

func (s *Server) createPlatformKey(c *gin.Context) { s.writePlatformKey(c, true, true) }
func (s *Server) savePlatformKey(c *gin.Context)   { s.writePlatformKey(c, false, false) }
func (s *Server) rotatePlatformKey(c *gin.Context) { s.writePlatformKey(c, false, true) }

func (s *Server) writePlatformKey(c *gin.Context, create, rotate bool) {
	var key schema.Key
	if !create {
		var ok bool
		key, ok = s.readPlatformKey(c)
		if !ok {
			return
		}
	}
	var policy Policy
	if create {
		policy.Enabled, policy.AllScopes = true, true
	}
	if !s.validatePolicy(c, &policy, key) {
		return
	}
	scopes, _ := json.Marshal(policy.Scopes)
	updated := time.Now().UTC()
	changes := map[string]any{"name": policy.Name, "enabled": policy.Enabled, "all_scopes": policy.AllScopes, "scopes": string(scopes), "expires_at": policy.ExpiresAt, "version": policy.Version + 1, "updated_at": updated, "updated_by": c.GetString("user_id")}
	token, hint := "", ""
	if rotate {
		bytes := make([]byte, 32)
		if _, err := rand.Read(bytes); err != nil {
			fail(c, 500, "Failed to generate platform key")
			return
		}
		token = "rf_platform_" + base64.RawURLEncoding.EncodeToString(bytes)
		hint = "rf_platform_…" + token[len(token)-4:]
		changes["digest"], changes["hint"] = access.Digest(token), hint
		changes["last_used_at"] = nil
	}
	var result *gorm.DB
	db := s.db.WithContext(c.Request.Context())
	if create {
		key = schema.Key{Name: policy.Name, Digest: access.Digest(token), Hint: hint, Enabled: policy.Enabled, AllScopes: policy.AllScopes, Scopes: string(scopes), Version: 1, ExpiresAt: policy.ExpiresAt, UpdatedAt: updated, UpdatedBy: c.GetString("user_id")}
		result = db.Create(&key)
	} else {
		result = db.Model(&schema.Key{}).Where("id = ? AND version = ?", key.ID, policy.Version).Updates(changes)
	}
	if result.Error != nil {
		fail(c, 500, "Failed to save platform key")
		return
	}
	if result.RowsAffected != 1 {
		fail(c, 409, "Platform key changed; reload and retry")
		return
	}
	c.Header("Cache-Control", "no-store")
	common.Info("Platform key policy updated", zap.Int64("key_id", key.ID), zap.String("actor_id", c.GetString("user_id")), zap.Bool("rotated", rotate), zap.Int64("version", policy.Version+1))
	common.RespondSuccess(c, gin.H{"id": key.ID, "version": policy.Version + 1, "token": token}, "success")
}

func (s *Server) deletePlatformKey(c *gin.Context) {
	key, ok := s.readPlatformKey(c)
	if !ok {
		return
	}
	var body struct {
		Version int64 `json:"version"`
	}
	if !bind(c, &body) {
		return
	}
	result := s.db.WithContext(c.Request.Context()).Where("id = ? AND version = ?", key.ID, body.Version).Delete(&schema.Key{})
	if result.Error != nil {
		fail(c, 500, "Failed to delete platform key")
		return
	}
	if result.RowsAffected != 1 {
		fail(c, 409, "Platform key changed; reload and retry")
		return
	}
	c.Header("Cache-Control", "no-store")
	common.Info("Platform key deleted", zap.Int64("key_id", key.ID), zap.String("actor_id", c.GetString("user_id")))
	common.RespondSuccess(c, nil, "success")
}

// authorize applies the shared credential check and records the finished request.
// authorize 复用凭据校验，并记录完成后的请求。
func (s *Server) authorize(c *gin.Context) {
	if !access.Require(c, s.db) {
		return
	}
	defer access.Record(c, s.db)
	c.Next()
}
