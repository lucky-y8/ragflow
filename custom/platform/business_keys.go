package platform

import (
	"ragflow/custom/platform/access"
	"ragflow/internal/common"
	"ragflow/internal/entity"
	"ragflow/internal/service"

	"github.com/gin-gonic/gin"
)

type businessKeyView struct {
	ID       string  `json:"id"`
	Hint     string  `json:"hint"`
	UserID   *string `json:"user_id"`
	TenantID string  `json:"tenant_id"`
}

func viewKey(key entity.APIToken) businessKeyView {
	hint := "…"
	if len(key.Token) > 4 {
		hint += key.Token[len(key.Token)-4:]
	}
	return businessKeyView{ID: access.Digest(key.Token), Hint: hint, UserID: key.UserID, TenantID: key.TenantID}
}

func (s *Server) businessKeys(c *gin.Context) ([]entity.APIToken, bool) {
	keys := []entity.APIToken{}
	err := s.db.WithContext(c.Request.Context()).Where("tenant_id = ? AND user_id = ?", c.Param("tenant_id"), target(c).ID).Find(&keys).Error
	if err != nil {
		fail(c, 500, "Failed to list business keys")
		return nil, false
	}
	return keys, true
}

func (s *Server) listKeys(c *gin.Context) {
	keys, ok := s.businessKeys(c)
	if !ok {
		return
	}
	views := make([]businessKeyView, len(keys))
	for i, key := range keys {
		views[i] = viewKey(key)
	}
	common.RespondSuccessList(c, views, "success")
}

func (s *Server) createKey(c *gin.Context) {
	key, err := s.keys.CreateAPIKey(c.Request.Context(), &service.CreateAPIKeyRequest{})
	if err != nil {
		fail(c, 500, "Failed to create business key")
		return
	}
	c.Header("Cache-Control", "no-store")
	common.RespondSuccess(c, gin.H{"id": access.Digest(key.Token), "key": key}, "success")
}

// A non-secret fingerprint identifies a business key in URLs and logs.
// URL 和日志使用非机密指纹标识业务 Key。
func (s *Server) findKey(c *gin.Context) (entity.APIToken, bool) {
	keys, ok := s.businessKeys(c)
	if !ok {
		return entity.APIToken{}, false
	}
	for _, key := range keys {
		if access.Digest(key.Token) == c.Param("key_id") {
			return key, true
		}
	}
	fail(c, 404, "Business key not found")
	return entity.APIToken{}, false
}

func (s *Server) deleteKey(c *gin.Context) {
	key, ok := s.findKey(c)
	if !ok {
		return
	}
	if err := s.keys.DeleteAPIKey(c.Request.Context(), key.Token); err != nil {
		fail(c, 500, "Failed to delete business key")
		return
	}
	common.RespondSuccess(c, gin.H{"deleted": true}, "success")
}

func (s *Server) rotateBusinessKey(c *gin.Context) {
	old, ok := s.findKey(c)
	if !ok {
		return
	}
	ctx := c.Request.Context()
	key, err := s.keys.CreateAPIKey(ctx, &service.CreateAPIKeyRequest{})
	if err != nil {
		fail(c, 500, "Failed to create business key")
		return
	}
	if err := s.keys.DeleteAPIKey(ctx, old.Token); err != nil {
		if cleanupErr := s.keys.DeleteAPIKey(ctx, key.Token); cleanupErr != nil {
			common.Error("Failed to clean up replacement business key", cleanupErr)
		}
		fail(c, 500, "Failed to revoke old business key")
		return
	}
	c.Header("Cache-Control", "no-store")
	common.RespondSuccess(c, gin.H{"id": access.Digest(key.Token), "key": key}, "success")
}
