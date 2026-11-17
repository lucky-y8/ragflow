package httpapi

import (
	"context"
	"errors"
	"net/url"
	"testing"

	"ragflow/custom/search"
	"ragflow/internal/entity"
	"ragflow/internal/permission"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func testDatabase(t *testing.T) *gorm.DB {
	t.Helper()
	db, err := gorm.Open(sqlite.Open("file:"+url.QueryEscape(t.Name())+"?mode=memory&cache=shared"), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent)})
	if err != nil {
		t.Fatal(err)
	}
	connection, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { connection.Close() })
	if err := db.AutoMigrate(&entity.Knowledgebase{}, &entity.UserTenant{}, &entity.Document{}); err != nil {
		t.Fatal(err)
	}
	valid, invalid := "1", "0"
	for _, kb := range []entity.Knowledgebase{
		{ID: "shared", TenantID: "owner", CreatedBy: "creator", Permission: "team", Status: &valid},
		{ID: "private", TenantID: "owner", CreatedBy: "creator", Permission: "me", Status: &valid},
		{ID: "foreign", TenantID: "foreign-owner", CreatedBy: "foreign", Permission: "team", Status: &valid},
	} {
		if err := db.Create(&kb).Error; err != nil {
			t.Fatal(err)
		}
	}
	for _, membership := range []entity.UserTenant{
		{ID: "member", UserID: "reader", TenantID: "owner", Role: "normal", Status: &valid},
		{ID: "owner", UserID: "creator", TenantID: "owner", Role: "owner", Status: &valid},
	} {
		if err := db.Create(&membership).Error; err != nil {
			t.Fatal(err)
		}
	}
	for _, doc := range []entity.Document{
		{ID: "active", KbID: "shared", Name: stringPointer("a.pdf"), Status: &valid},
		{ID: "deleted", KbID: "shared", Name: stringPointer("deleted.pdf"), Status: &invalid},
		{ID: "foreign", KbID: "foreign", Name: stringPointer("foreign.pdf"), Status: &valid},
	} {
		doc.ParserConfig = entity.JSONMap{}
		doc.CreatedBy = "creator"
		if err := db.Create(&doc).Error; err != nil {
			t.Fatal(err)
		}
	}
	return db
}
func stringPointer(s string) *string { return &s }
func TestScopeUsesAuthorizedOwnerIndex(t *testing.T) {
	db := testDatabase(t)
	ctx := permission.WithIdentity(t.Context(), "reader", "")
	docs, indices, err := loadScope(ctx, db, search.Request{DatasetIDs: []string{"shared"}})
	if err != nil {
		t.Fatal(err)
	}
	if len(docs) != 1 || docs["active"].DatasetID != "shared" || len(indices) != 1 || indices[0] != "ragflow_owner" {
		t.Fatalf("wrong shared scope %+v %+v", docs, indices)
	}
	for _, request := range []search.Request{
		{DatasetIDs: []string{"shared"}, DocumentIDs: []string{"deleted"}},
		{DatasetIDs: []string{"shared"}, DocumentIDs: []string{"foreign"}},
		{DatasetIDs: []string{"private"}}, {DatasetIDs: []string{"foreign"}}, {DatasetIDs: []string{"missing"}},
	} {
		if _, _, err := loadScope(ctx, db, request); err == nil {
			t.Fatalf("accepted unauthorized request %+v", request)
		}
	}
	if _, _, err := loadScope(context.Background(), db, search.Request{DatasetIDs: []string{"shared"}}); !errors.Is(err, permission.ErrUnauthenticated) {
		t.Fatalf("anonymous scope: %v", err)
	}
}
