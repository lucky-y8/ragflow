package platform

import (
	"errors"
	"regexp"
	"sort"

	"ragflow/custom/platform/schema"
	"ragflow/internal/common"
	"ragflow/internal/entity"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

var batchIDPattern = regexp.MustCompile(`^[a-zA-Z0-9-]{16,64}$`)

func (s *Server) previewBatchRequest(c *gin.Context) {
	var input batchInput
	if !bind(c, &input) {
		return
	}
	result, err := s.previewBatch(c.Request.Context(), input)
	if err != nil {
		fail(c, 400, err.Error())
		return
	}
	common.RespondSuccess(c, result, "success")
}

func batchActor(c *gin.Context) (string, int64) {
	if credential, ok := c.Get("platform_credential"); ok {
		return "", credential.(schema.Key).ID
	}
	return c.GetString("user_id"), 0
}

func (s *Server) createBatch(c *gin.Context) {
	var input batchInput
	if !bind(c, &input) {
		return
	}
	if !batchIDPattern.MatchString(input.RequestID) {
		fail(c, 400, "request_id must contain 16 to 64 letters, digits or hyphens")
		return
	}
	if err := validateBatchInput(input); err != nil {
		fail(c, 400, err.Error())
		return
	}
	payload, fingerprint, err := sealBatch(c.Request.Context(), input)
	if err != nil {
		fail(c, 500, err.Error())
		return
	}
	actor, keyID := batchActor(c)
	var previous schema.Batch
	err = s.db.WithContext(c.Request.Context()).Where("id = ?", input.RequestID).Take(&previous).Error
	if err == nil {
		if previous.ActorID != actor || previous.KeyID != keyID || previous.Fingerprint != fingerprint {
			fail(c, 409, "request_id was already used for another operation")
			return
		}
		common.RespondSuccess(c, previous, "success")
		return
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		fail(c, 500, "Failed to read batch")
		return
	}
	preview, err := s.previewBatch(c.Request.Context(), input)
	if err != nil {
		fail(c, 400, err.Error())
		return
	}
	job := schema.Batch{ID: input.RequestID, Kind: input.Kind, ActorID: actor, KeyID: keyID, Payload: payload, Fingerprint: fingerprint, Status: "pending"}
	err = s.db.WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		if err := lockBatchTargets(tx, preview.Items, job.ID); err != nil {
			return err
		}
		if err := tx.Create(&job).Error; err != nil {
			return err
		}
		for i := range preview.Items {
			preview.Items[i].BatchID = job.ID
		}
		return tx.CreateInBatches(preview.Items, 100).Error
	})
	if err != nil {
		fail(c, 409, "Batch conflicts with another active operation; refresh and retry")
		return
	}
	common.RespondSuccess(c, job, "success")
}

func (s *Server) readBatch(c *gin.Context) (schema.Batch, bool) {
	var job schema.Batch
	query := s.db.WithContext(c.Request.Context()).Where("id = ?", c.Param("job_id"))
	_, keyID := batchActor(c)
	if keyID != 0 {
		query = query.Where("key_id = ?", keyID)
	}
	if err := query.Take(&job).Error; err != nil {
		fail(c, 404, "Batch not found")
		return job, false
	}
	return job, true
}

func (s *Server) listBatches(c *gin.Context) {
	query := s.db.WithContext(c.Request.Context()).Model(&schema.Batch{})
	_, keyID := batchActor(c)
	if keyID != 0 {
		query = query.Where("key_id = ?", keyID)
	}
	jobs := []schema.Batch{}
	if err := query.Order("created_at DESC").Limit(30).Find(&jobs).Error; err != nil {
		fail(c, 500, "Failed to list batches")
		return
	}
	common.RespondSuccess(c, gin.H{"jobs": jobs}, "success")
}

func (s *Server) getBatch(c *gin.Context) {
	job, ok := s.readBatch(c)
	if !ok {
		return
	}
	page, size, ok := datasetPage(c)
	if !ok {
		return
	}
	query := s.db.WithContext(c.Request.Context()).Model(&schema.BatchItem{}).Where("batch_id = ?", job.ID)
	type statusCount struct {
		Status string `json:"status"`
		Count  int64  `json:"count"`
	}
	counts := []statusCount{}
	if err := query.Select("status, COUNT(*) AS count").Group("status").Scan(&counts).Error; err != nil {
		fail(c, 500, "Failed to count batch results")
		return
	}
	items := []schema.BatchItem{}
	if err := s.db.WithContext(c.Request.Context()).Where("batch_id = ?", job.ID).Order("id").Limit(size).Offset((page - 1) * size).Find(&items).Error; err != nil {
		fail(c, 500, "Failed to read batch results")
		return
	}
	common.RespondSuccess(c, gin.H{"job": job, "items": items, "counts": counts, "page": page, "page_size": size}, "success")
}

func (s *Server) retryBatch(c *gin.Context) {
	job, ok := s.readBatch(c)
	if !ok {
		return
	}
	err := s.db.WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		var locked schema.Batch
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("id = ?", job.ID).Take(&locked).Error; err != nil {
			return err
		}
		if locked.Status == "running" || locked.Status == "pending" {
			return errors.New("batch is still running")
		}
		var targets []schema.BatchItem
		if err := tx.Where("batch_id = ? AND kind IN ?", job.ID, []string{"models", "datasets"}).Find(&targets).Error; err != nil {
			return err
		}
		if err := lockBatchTargets(tx, targets, job.ID); err != nil {
			return err
		}
		// Only failed targets are retried; successful configuration and runs remain untouched.
		// 仅重试失败项，已成功的配置和解析不会重复执行。
		if err := tx.Model(&schema.BatchItem{}).Where("batch_id = ? AND status = ?", job.ID, "failed").Updates(map[string]any{"status": "pending", "error": "", "started_at": nil, "task_id": "", "run_id": ""}).Error; err != nil {
			return err
		}
		return tx.Model(&locked).Updates(map[string]any{"status": "pending", "lease": "", "lease_until": nil}).Error
	})
	if err != nil {
		fail(c, 409, err.Error())
		return
	}
	common.RespondSuccess(c, gin.H{"id": job.ID}, "success")
}

// lockBatchTargets serializes submissions in a workspace and excludes overlapping active jobs.
// lockBatchTargets 串行化同一空间的提交，拒绝同时修改相同目标的活动任务。
func lockBatchTargets(tx *gorm.DB, items []schema.BatchItem, jobID string) error {
	tenants, targets := []string{}, []string{}
	for _, item := range items {
		if item.TenantID != "" {
			tenants = append(tenants, item.TenantID)
		}
		targets = append(targets, item.TargetID)
	}
	sort.Strings(tenants)
	var locked []entity.Tenant
	if len(tenants) > 0 {
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("id IN ?", tenants).Order("id").Find(&locked).Error; err != nil {
			return err
		}
	}
	var count int64
	err := tx.Model(&schema.BatchItem{}).Joins("JOIN custom_platform_batch b ON b.id = custom_platform_batch_item.batch_id").
		Where("b.id <> ? AND b.status IN ? AND custom_platform_batch_item.target_id IN ?", jobID, []string{"pending", "running"}, targets).Count(&count).Error
	if err != nil {
		return err
	}
	if count > 0 {
		return errors.New("target already belongs to an active batch")
	}
	return nil
}
