// Package schema defines the custom platform credential tables.
// schema 包定义自定义平台凭据表。
package schema

import (
	"fmt"
	"time"

	"gorm.io/gorm"
)

// Key stores one independently managed credential; its plaintext is never persisted.
// Key 保存一条可独立管理的凭据，密钥原文不持久化。
type Key struct {
	ID         int64      `gorm:"primaryKey;autoIncrement" json:"id"`
	Name       string     `gorm:"size:80;not null;default:''" json:"name"`
	Digest     string     `gorm:"size:64;not null;uniqueIndex:idx_custom_platform_key_digest" json:"-"`
	Hint       string     `gorm:"size:32;not null" json:"hint"`
	Enabled    bool       `gorm:"not null" json:"enabled"`
	AllScopes  bool       `gorm:"not null" json:"all_scopes"`
	Scopes     string     `gorm:"type:text;not null" json:"-"`
	Version    int64      `gorm:"not null" json:"version"`
	ExpiresAt  *time.Time `json:"expires_at"`
	LastUsedAt *time.Time `json:"last_used_at"`
	UpdatedAt  time.Time  `json:"updated_at"`
	UpdatedBy  string     `gorm:"size:32;not null" json:"updated_by"`
}

func (Key) TableName() string { return "custom_platform_key" }

// Migrate converges the key table, including MySQL's existing primary-key identity attribute.
// Migrate 更新 Key 表结构，并补齐 MySQL 已有主键的自增属性。
func Migrate(db *gorm.DB) error {
	if err := db.AutoMigrate(&Key{}); err != nil {
		return err
	}
	if db.Dialector.Name() != "mysql" {
		return nil
	}
	columns, err := db.Migrator().ColumnTypes(&Key{})
	if err != nil {
		return err
	}
	for _, column := range columns {
		if column.Name() == "id" {
			if enabled, known := column.AutoIncrement(); known && enabled {
				return nil
			}
			// GORM skips primary-key attribute changes in AutoMigrate; keep every existing ID.
			// GORM 的 AutoMigrate 跳过主键属性变更，此处显式调整并保留全部已有 ID。
			return db.Migrator().AlterColumn(&Key{}, "ID")
		}
	}
	return fmt.Errorf("platform key primary key column missing")
}
