package platform

import (
	"errors"
	"strconv"
	"strings"
	"unicode/utf8"

	"ragflow/internal/common"
	"ragflow/internal/entity"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type userView struct {
	ID       string `json:"id"`
	Email    string `json:"email"`
	Nickname string `json:"nickname"`
	IsActive string `json:"is_active"`
}

func viewUser(user *entity.User) userView {
	return userView{ID: user.ID, Email: user.Email, Nickname: user.Nickname, IsActive: user.IsActive}
}

// targetUser prevents platform callers from administering superusers or inventing identities.
// targetUser 阻止平台调用者管理超管账号或伪造业务身份。
func (s *Server) targetUser(c *gin.Context) {
	var user entity.User
	err := s.db.WithContext(c.Request.Context()).Where("id = ?", c.Param("user_id")).Take(&user).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		fail(c, 404, "User not found")
		return
	}
	if err != nil {
		fail(c, 500, "Failed to read user")
		return
	}
	if user.IsSuperuser != nil && *user.IsSuperuser {
		fail(c, 403, "Platform APIs cannot manage administrators")
		return
	}
	c.Set("platform_target_user", &user)
	c.Next()
}

func target(c *gin.Context) *entity.User { return c.MustGet("platform_target_user").(*entity.User) }

func (s *Server) listUsers(c *gin.Context) {
	page, e1 := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, e2 := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	if e1 != nil || e2 != nil || page < 1 || page > 1000000 || size < 1 || size > 100 {
		fail(c, 400, "Invalid pagination")
		return
	}
	query := s.db.WithContext(c.Request.Context()).Model(&entity.User{}).Where("(is_superuser = ? OR is_superuser IS NULL)", false)
	if email := strings.TrimSpace(c.Query("email")); email != "" {
		query = query.Where("email = ?", email)
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		fail(c, 500, "Failed to list users")
		return
	}
	users := []userView{}
	if err := query.Select("id", "email", "nickname", "is_active").Order("id").Limit(size).Offset((page - 1) * size).Scan(&users).Error; err != nil {
		fail(c, 500, "Failed to list users")
		return
	}
	common.RespondSuccess(c, gin.H{"users": users, "total": total, "page": page, "page_size": size}, "success")
}

func (s *Server) getUser(c *gin.Context) { common.RespondSuccess(c, viewUser(target(c)), "success") }

func (s *Server) createUser(c *gin.Context) {
	var req struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if !bind(c, &req) {
		return
	}
	if req.Username == "" || req.Password == "" {
		fail(c, 400, "Username and encrypted password are required")
		return
	}
	// The role is fixed internally; platform credentials cannot create an administrator.
	// 角色在服务端固定，平台凭据不能创建管理员。
	user, err := s.accounts.CreateUser(c.Request.Context(), req.Username, req.Password, "user")
	if err != nil {
		fail(c, 400, err.Error())
		return
	}
	common.RespondSuccess(c, user, "success")
}

func (s *Server) updateUser(c *gin.Context) {
	var req struct {
		Nickname string `json:"nickname"`
	}
	if !bind(c, &req) {
		return
	}
	if utf8.RuneCountInString(req.Nickname) > 100 {
		fail(c, 400, "Nickname is too long")
		return
	}
	if err := s.db.WithContext(c.Request.Context()).Model(&entity.User{}).Where("id = ?", target(c).ID).Update("nickname", req.Nickname).Error; err != nil {
		fail(c, 500, "Failed to update user")
		return
	}
	user := *target(c)
	user.Nickname = req.Nickname
	common.RespondSuccess(c, viewUser(&user), "success")
}

func (s *Server) activateUser(c *gin.Context) {
	var req struct {
		Active *bool `json:"active"`
	}
	if !bind(c, &req) {
		return
	}
	if req.Active == nil {
		fail(c, 400, "Active is required")
		return
	}
	if err := s.accounts.UpdateUserActivateStatus(c.Request.Context(), target(c).Email, *req.Active); err != nil {
		fail(c, 400, err.Error())
		return
	}
	common.RespondSuccess(c, gin.H{"active": *req.Active}, "success")
}

func (s *Server) changePassword(c *gin.Context) {
	var req struct {
		Password string `json:"password"`
	}
	if !bind(c, &req) {
		return
	}
	if req.Password == "" {
		fail(c, 400, "Encrypted password is required")
		return
	}
	if err := s.accounts.ChangePassword(c.Request.Context(), target(c).Email, req.Password); err != nil {
		fail(c, 400, err.Error())
		return
	}
	common.RespondSuccess(c, gin.H{"updated": true}, "success")
}

func (s *Server) deleteUser(c *gin.Context) {
	var count int64
	if err := s.db.WithContext(c.Request.Context()).Model(&entity.UserTenant{}).Where("user_id = ? AND role = ?", target(c).ID, "owner").Count(&count).Error; err != nil {
		fail(c, 500, "Failed to inspect workspaces")
		return
	}
	if count > 1 {
		fail(c, 409, "Delete additional workspaces before deleting the user")
		return
	}
	result, err := s.accounts.DeleteUser(c.Request.Context(), target(c).Email)
	if err != nil {
		fail(c, 409, err.Error())
		return
	}
	common.RespondSuccess(c, result, "success")
}
