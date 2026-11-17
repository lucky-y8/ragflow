// Package httpapi connects custom search to RAGFlow authentication and dataset permissions.
package httpapi

import (
	"context"
	"errors"
	"io"
	"net/http"
	"sort"
	"strings"
	"time"

	"ragflow/custom/index"
	"ragflow/custom/search"
	"ragflow/internal/common"
	"ragflow/internal/dao"
	"ragflow/internal/entity"
	"ragflow/internal/permission"
	permissionresponse "ragflow/internal/permission/response"
	"ragflow/internal/server"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// Register must receive the existing authenticated /api/v1 router group.
func Register(group *gin.RouterGroup, locate storageAddress) {
	group.POST("/datasets/keyword_search", handle(false, locate))
	group.POST("/datasets/structured_search", handle(true, locate))
}
func failure(c *gin.Context, code common.ErrorCode, message string) {
	c.JSON(http.StatusOK, gin.H{"code": code, "message": message, "data": nil})
}
func loadScope(ctx context.Context, db *gorm.DB, r search.Request) (search.Documents, []string, error) {
	if permission.UserIDFromContext(ctx) == "" {
		return nil, nil, permission.ErrUnauthenticated
	}
	checker := permission.NewDatabaseChecker(db)
	tenants := map[string]bool{}
	for _, id := range r.DatasetIDs {
		if err := checker.CheckResource(ctx, permission.ResourceRef{Kind: permission.ResourceKindDataset, ID: id}, permission.OperationUse); err != nil {
			return nil, nil, err
		}
		var dataset entity.Knowledgebase
		if err := db.WithContext(ctx).Select("id", "tenant_id").Where("id = ? AND status = ?", id, "1").Take(&dataset).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return nil, nil, permission.ErrResourceNotFound
			}
			return nil, nil, err
		}
		if dataset.TenantID == "" {
			return nil, nil, errors.New("Dataset index owner is missing.")
		}
		tenants[dataset.TenantID] = true
	}
	var rows []entity.Document
	query := db.WithContext(ctx).Select("id", "kb_id", "name").Where("kb_id IN ? AND status = ?", r.DatasetIDs, "1")
	if len(r.DocumentIDs) > 0 {
		query = query.Where("id IN ?", r.DocumentIDs)
	}
	if err := query.Find(&rows).Error; err != nil {
		return nil, nil, err
	}
	documents := search.Documents{}
	for _, row := range rows {
		name := ""
		if row.Name != nil {
			name = *row.Name
		}
		documents[row.ID] = search.Document{DatasetID: row.KbID, Name: name}
	}
	for _, id := range r.DocumentIDs {
		if _, ok := documents[id]; !ok {
			return nil, nil, permission.ErrResourceNotFound
		}
	}
	indices := []string{}
	for tenant := range tenants {
		indices = append(indices, "ragflow_"+tenant)
	}
	sort.Strings(indices)
	return documents, indices, nil
}
func handle(structured bool, locate storageAddress) gin.HandlerFunc {
	return func(c *gin.Context) {
		data, err := io.ReadAll(http.MaxBytesReader(c.Writer, c.Request.Body, 1<<20))
		if err != nil {
			failure(c, common.CodeArgumentError, "Request body is too large or unreadable.")
			return
		}
		request, err := search.ParseRequest(data, structured)
		if err != nil {
			failure(c, common.CodeArgumentError, err.Error())
			return
		}
		ctx, cancel := context.WithTimeout(c.Request.Context(), 240*time.Second)
		defer cancel()
		if dao.DB == nil {
			failure(c, common.CodeServerError, "Database is not initialized.")
			return
		}
		documents, indices, err := loadScope(ctx, dao.DB, request)
		if err != nil {
			if permissionresponse.IsPermissionError(err) {
				code, normalized := permissionresponse.NormalizeHidden(err)
				failure(c, code, normalized.Error())
			} else {
				failure(c, common.CodeServerError, "Unable to resolve the authorized document scope.")
			}
			return
		}
		cfg := server.GetConfig()
		if cfg == nil || strings.ToLower(cfg.DocEngineType()) != "elasticsearch" {
			failure(c, common.CodeArgumentError, "Custom search currently requires Elasticsearch.")
			return
		}
		es := cfg.GetElasticsearchConfig()
		client := index.Client{URL: es.Hosts, Username: es.Username, Password: es.Password}
		hits := client.Scan(ctx, indices, documents)
		var result any
		if structured {
			var structuredResult search.StructuredResult
			structuredResult, err = search.Structured(ctx, hits, documents, request)
			if err == nil {
				result = attachRelated(ctx, dao.DB, structuredResult, locate)
			}
		} else {
			result, err = search.Keyword(ctx, hits, documents, request)
		}
		if err != nil {
			message := err.Error()
			if errors.Is(err, context.DeadlineExceeded) {
				message = "Search timed out. Reduce the document scope and try again. No partial results were returned."
			}
			if errors.Is(err, context.Canceled) {
				message = "Search was cancelled. No partial results were returned."
			}
			failure(c, common.CodeServerError, message)
			return
		}
		c.JSON(http.StatusOK, gin.H{"code": common.CodeSuccess, "data": result})
	}
}
