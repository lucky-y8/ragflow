package platform

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"ragflow/custom/platform/schema"
	"ragflow/internal/common"
	"ragflow/internal/entity"

	"go.uber.org/zap"
	"gorm.io/gorm"
)

// RunBatches runs one configuration/submission at a time, independently of HTTP connections.
// RunBatches 每次执行一个配置或解析提交操作，与浏览器连接解耦。
func (s *Server) RunBatches(ctx context.Context) {
	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if !s.db.Migrator().HasTable(&schema.Batch{}) {
				continue
			}
			if err := s.batchTick(ctx); err != nil && ctx.Err() == nil {
				common.Warn("Platform batch worker failed", zap.Error(err))
			}
		}
	}
}

func (s *Server) batchTick(ctx context.Context) error {
	var job schema.Batch
	now := time.Now().UTC()
	db := s.db.WithContext(ctx)
	err := db.Where("status IN ? AND (lease = ? OR lease_until < ?)", []string{"pending", "running"}, "", now).Order("updated_at ASC").Take(&job).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	lease := common.GenerateToken()
	claim := db.Model(&schema.Batch{}).Where("id = ? AND (lease = ? OR lease_until < ?)", job.ID, "", now).Updates(map[string]any{"lease": lease, "lease_until": now.Add(3 * time.Minute), "status": "running"})
	if claim.Error != nil {
		return claim.Error
	}
	if claim.RowsAffected == 0 {
		return nil
	}
	job.Lease = lease
	workCtx, cancel := context.WithTimeout(ctx, 2*time.Minute)
	defer cancel()
	defer s.db.WithContext(context.WithoutCancel(ctx)).Model(&schema.Batch{}).Where("id = ? AND lease = ?", job.ID, lease).Updates(map[string]any{"lease": "", "lease_until": nil, "updated_at": time.Now().UTC()})
	if err := s.checkBatchActor(workCtx, job); err != nil {
		if err := db.Model(&schema.BatchItem{}).Where("batch_id = ? AND status IN ?", job.ID, []string{"pending", "running"}).Updates(map[string]any{"status": "failed", "error": "Batch authorization is no longer valid"}).Error; err != nil {
			return err
		}
		return db.Model(&schema.Batch{}).Where("id = ? AND lease = ?", job.ID, lease).Update("status", "failed").Error
	}
	input, err := openBatch(workCtx, job)
	if err != nil {
		if updateErr := db.Model(&schema.BatchItem{}).Where("batch_id = ? AND status IN ?", job.ID, []string{"pending", "running"}).Updates(map[string]any{"status": "failed", "error": err.Error()}).Error; updateErr != nil {
			return updateErr
		}
		return db.Model(&schema.Batch{}).Where("id = ? AND lease = ?", job.ID, lease).Update("status", "failed").Error
	}
	if err := s.refreshBatchRuns(workCtx, job.ID); err != nil {
		return err
	}
	var item schema.BatchItem
	err = db.Where("batch_id = ? AND status IN ?", job.ID, []string{"pending", "running"}).Order("id").Take(&item).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return s.finishBatch(workCtx, job)
	}
	if err != nil {
		return err
	}
	if item.StartedAt == nil {
		item.StartedAt = &now
	}
	if err := db.Model(&item).Updates(map[string]any{"status": "running", "started_at": item.StartedAt}).Error; err != nil {
		return err
	}
	status := "succeeded"
	workErr := s.executeBatchItem(workCtx, job, &item, input)
	if workErr != nil {
		status, item.Error = "failed", workErr.Error()
		// Service errors may include provider details; never let the distributed key reach results.
		// 服务错误可能含供应商信息，结果中必须移除分发的密钥。
		if input.Models != nil && input.Models.APIKey != "" {
			item.Error = strings.ReplaceAll(item.Error, input.Models.APIKey, "[redacted]")
		}
	} else if item.Status == "waiting" || item.Status == "skipped" {
		status = item.Status
	}
	return s.db.WithContext(context.WithoutCancel(ctx)).Model(&item).Updates(map[string]any{"status": status, "error": item.Error, "task_id": item.TaskID, "run_id": item.RunID, "progress": item.Progress}).Error
}

func (s *Server) checkBatchActor(ctx context.Context, job schema.Batch) error {
	if job.KeyID != 0 {
		var key schema.Key
		if err := s.db.WithContext(ctx).Where("id = ? AND enabled = ?", job.KeyID, true).Take(&key).Error; err != nil {
			return err
		}
		if key.ExpiresAt != nil && !key.ExpiresAt.After(time.Now()) {
			return errors.New("platform key expired")
		}
		var scopes []string
		if err := json.Unmarshal([]byte(key.Scopes), &scopes); err != nil {
			return err
		}
		if key.AllScopes {
			return nil
		}
		for _, scope := range scopes {
			if scope == "POST /api/v1/admin/platform/batches" {
				return nil
			}
		}
		return errors.New("platform scope denied")
	}
	var user entity.User
	if err := s.db.WithContext(ctx).Where("id = ? AND is_active = ? AND status = ?", job.ActorID, "1", "1").Take(&user).Error; err != nil {
		return err
	}
	if user.IsSuperuser == nil || !*user.IsSuperuser {
		return errors.New("administrator access revoked")
	}
	return nil
}

func (s *Server) finishBatch(ctx context.Context, job schema.Batch) error {
	var waiting, failed int64
	db := s.db.WithContext(ctx)
	if err := db.Model(&schema.BatchItem{}).Where("batch_id = ? AND status = ?", job.ID, "waiting").Count(&waiting).Error; err != nil {
		return err
	}
	if waiting > 0 {
		return nil
	}
	if err := db.Model(&schema.BatchItem{}).Where("batch_id = ? AND status = ?", job.ID, "failed").Count(&failed).Error; err != nil {
		return err
	}
	status := "completed"
	if failed > 0 {
		status = "completed_with_errors"
	}
	return db.Model(&schema.Batch{}).Where("id = ? AND lease = ?", job.ID, job.Lease).Update("status", status).Error
}

func (s *Server) refreshBatchRuns(ctx context.Context, batchID string) error {
	items := []schema.BatchItem{}
	// Rotate bounded pages so large jobs do not scan every queued document on every tick.
	// 轮转检查有界分页，避免大任务每次都扫描所有排队文档。
	if err := s.db.WithContext(ctx).Where("batch_id = ? AND status = ?", batchID, "waiting").Order("updated_at, id").Limit(100).Find(&items).Error; err != nil {
		return err
	}
	for _, item := range items {
		var task entity.IngestionTask
		err := s.db.WithContext(ctx).Where("id = ?", item.TaskID).Take(&task).Error
		status, message := "waiting", ""
		progress := item.Progress
		if errors.Is(err, gorm.ErrRecordNotFound) {
			status, message = "failed", "Ingestion task was removed or replaced"
		} else if err != nil {
			return err
		} else {
			if task.PipelineLogID != nil && item.RunID != "" && *task.PipelineLogID != item.RunID {
				status, message = "failed", "Ingestion run was replaced"
			} else {
				switch task.Status {
				case common.COMPLETED:
					status, progress = "succeeded", 1
				case common.FAILED:
					status, message = "failed", "Parsing failed; inspect document ingestion logs"
				default:
					if !common.IsActiveTaskStatus(task.Status) {
						status, message = "failed", "Parsing stopped before completion"
					}
				}
				var doc entity.Document
				if err := s.db.WithContext(ctx).Select("progress").Where("id = ?", item.TargetID).Take(&doc).Error; err == nil && status == "waiting" {
					progress = doc.Progress
				}
			}
		}
		if err := s.db.WithContext(ctx).Model(&item).Updates(map[string]any{"status": status, "error": message, "progress": progress}).Error; err != nil {
			return err
		}
	}
	return nil
}
