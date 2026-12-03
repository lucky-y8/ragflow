package platform

import (
	"strings"
	"testing"
	"time"

	"ragflow/custom/platform/access"
	"ragflow/custom/platform/schema"
)

// Exercise migration from the previously deployed one-key table without replacing its credential.
// 从已部署的单 Key 表迁移，验证已有凭据不会被替换。
func TestPlatformKeyMigrationPreservesCredential(t *testing.T) {
	f := setup(t)
	if err := f.db.Migrator().DropTable(&schema.Key{}); err != nil {
		t.Fatal(err)
	}
	if err := f.db.Exec(`CREATE TABLE custom_platform_key (
		id integer PRIMARY KEY, digest text NOT NULL, hint text NOT NULL,
		enabled numeric NOT NULL, all_scopes numeric NOT NULL, scopes text NOT NULL,
		version integer NOT NULL, expires_at datetime, last_used_at datetime,
		updated_at datetime, updated_by text NOT NULL
	)`).Error; err != nil {
		t.Fatal(err)
	}
	token := "rf_platform_" + strings.Repeat("a", 43)
	expires := time.Now().UTC().Add(24 * time.Hour).Truncate(time.Second)
	if err := f.db.Exec(`INSERT INTO custom_platform_key
		(id, digest, hint, enabled, all_scopes, scopes, version, expires_at, updated_by)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, 1, access.Digest(token), "rf_platform_…aaaa", true, true, "[]", 7, expires, "admin").Error; err != nil {
		t.Fatal(err)
	}
	if err := schema.Migrate(f.db); err != nil {
		t.Fatal(err)
	}
	if err := schema.Migrate(f.db); err != nil {
		t.Fatal(err)
	}
	var old schema.Key
	if err := f.db.Where("id = ?", 1).Take(&old).Error; err != nil {
		t.Fatal(err)
	}
	if old.Digest != access.Digest(token) || old.Version != 7 || old.Name != "" || old.ExpiresAt == nil || !old.ExpiresAt.Equal(expires) {
		t.Fatal("migration changed an existing credential")
	}
	second := f.issue(t, Policy{Name: "New", Enabled: true, AllScopes: true})
	f.request(t, "GET", managementPrefix+"/users", token, nil, 200)
	f.request(t, "GET", managementPrefix+"/users", second, nil, 200)
	var count int64
	if err := f.db.Model(&schema.Key{}).Count(&count).Error; err != nil || count != 2 {
		t.Fatal("new key overwrote existing key", err)
	}
}
