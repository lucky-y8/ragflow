package platform

import (
	"context"
	"encoding/json"
	"errors"
	"strings"

	"ragflow/custom/platform/schema"
	"ragflow/internal/common"
	"ragflow/internal/entity"
	"ragflow/internal/permission"
	"ragflow/internal/service"
	"ragflow/internal/service/dataset"
	"ragflow/internal/service/document"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type batchParserSnapshot struct {
	ParserID          string         `json:"parser_id"`
	PipelineID        *string        `json:"pipeline_id"`
	PipelineVersionID *string        `json:"pipeline_version_id"`
	ParserConfig      entity.JSONMap `json:"parser_config"`
	EmbeddingID       string         `json:"embedding_id"`
	TenantEmbeddingID *string        `json:"tenant_embedding_id"`
}

func snapshotBatchParser(kb entity.Knowledgebase) (string, error) {
	data, err := json.Marshal(batchParserSnapshot{kb.ParserID, kb.PipelineID, kb.PipelineVersionID, kb.ParserConfig, kb.EmbdID, kb.TenantEmbdID})
	return string(data), err
}

func (s *Server) executeBatchItem(ctx context.Context, job schema.Batch, item *schema.BatchItem, input batchInput) error {
	kind := item.Kind
	if kind == "document" {
		kind = "datasets"
	}
	identity, current, err := s.batchIdentity(ctx, batchTarget{UserID: item.UserID, TenantID: item.TenantID, DatasetID: item.DatasetID}, kind)
	if err != nil {
		return err
	}
	if current.UserID != item.UserID || current.TenantID != item.TenantID {
		return errors.New("target ownership changed; submit a new batch")
	}
	switch item.Kind {
	case "models":
		return s.distributeModels(identity, input.Models)
	case "datasets":
		return s.configureBatchDataset(identity, job, item, input.Dataset)
	case "document":
		return s.reparseBatchDocument(identity, item, input.Dataset)
	default:
		return errors.New("unknown batch target kind")
	}
}

// distributeModels merges missing models and preserves unrelated instances and defaults.
// distributeModels 补齐缺失模型，并保留无关实例及默认配置。
func (s *Server) distributeModels(ctx context.Context, config *modelDistribution) error {
	providers := service.NewModelProviderService()
	if _, err := providers.AddModelProvider(ctx, config.Provider); err != nil {
		return err
	}
	var provider entity.TenantModelProvider
	db := s.db.WithContext(ctx)
	if err := db.Where("user_id = ? AND tenant_id = ? AND provider_name = ?", permission.UserIDFromContext(ctx), permission.TenantIDFromContext(ctx), config.Provider).Take(&provider).Error; err != nil {
		return err
	}
	var instance entity.TenantModelInstance
	err := db.Where("provider_id = ? AND instance_name = ?", provider.ID, config.Instance).Take(&instance).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		if _, err = providers.CreateProviderInstance(ctx, provider.ID, config.Instance, config.APIKey, config.BaseURL, config.Region, config.Models); err != nil {
			return err
		}
	} else if err != nil {
		return err
	} else {
		existing := []entity.TenantModel{}
		if err := db.Where("instance_id = ?", instance.ID).Find(&existing).Error; err != nil {
			return err
		}
		merged := make([]service.CreateInstanceModelInfo, 0, len(existing)+len(config.Models))
		positions := map[string]int{}
		for _, model := range existing {
			extra := map[string]any{}
			if model.Extra != "" {
				if err := json.Unmarshal([]byte(model.Extra), &extra); err != nil {
					return errors.New("existing model configuration is invalid")
				}
			}
			tokens := 0
			if value, ok := extra["max_tokens"].(float64); ok {
				tokens = int(value)
			}
			positions[model.ModelName] = len(merged)
			merged = append(merged, service.CreateInstanceModelInfo{ModelName: model.ModelName, ModelTypes: entity.ModelType(model.ModelType).HumanReadable(), MaxTokens: tokens, Extra: extra})
		}
		changed := config.Overwrite
		for _, model := range config.Models {
			if index, ok := positions[model.ModelName]; ok {
				if config.Overwrite {
					merged[index] = model
				}
			} else {
				changed = true
				merged = append(merged, model)
			}
		}
		if changed {
			var apiKey json.RawMessage
			baseURL, region := config.BaseURL, config.Region
			if config.Overwrite {
				apiKey, _ = json.Marshal(config.APIKey)
			} else {
				var extra map[string]string
				if err := json.Unmarshal([]byte(instance.Extra), &extra); err != nil {
					return errors.New("existing instance configuration is invalid")
				}
				baseURL, region = extra["base_url"], extra["region"]
			}
			if _, err := providers.AlterProviderInstance(ctx, provider.ID, instance.ID, instance.InstanceName, apiKey, false, baseURL, region, merged); err != nil {
				return err
			}
		}
	}
	for modelType, name := range config.Defaults {
		if _, err := service.NewUserTenantService().SetModelSettings(ctx, &service.SetModelSettingsRequest{DefaultModel: &service.DefaultModelSelection{ModelProvider: config.Provider, ModelInstance: config.Instance, ModelName: name, ModelType: modelType}}); err != nil {
			return err
		}
	}
	return nil
}

func (s *Server) validateDatasetDistribution(ctx context.Context, item schema.BatchItem, config *datasetDistribution) error {
	var kb entity.Knowledgebase
	if err := s.db.WithContext(ctx).Where("id = ?", item.DatasetID).Take(&kb).Error; err != nil {
		return err
	}
	if config.Embedding != nil {
		if _, err := s.resolveBatchModel(ctx, *config.Embedding, entity.ModelTypeEmbedding); err != nil {
			return err
		}
	}
	if config.OCR != nil {
		if _, err := s.resolveBatchModel(ctx, *config.OCR, entity.ModelTypeOCR); err != nil {
			return err
		}
	}
	if config.ParserID != nil {
		if _, err := service.ResolveComponentParamsDefaults(ctx, *config.ParserID, nil, nil); err != nil {
			return err
		}
	}
	var active int64
	if err := s.db.WithContext(ctx).Model(&entity.IngestionTask{}).Where("dataset_id = ? AND status IN ?", kb.ID, []string{common.RUNNING, common.SCHEDULED, common.CREATED, common.STOPPING}).Count(&active).Error; err != nil {
		return err
	}
	if active > 0 {
		return errors.New("dataset has active parsing tasks; retry after they finish")
	}
	return permission.NewDatabaseChecker(s.db).CheckResource(ctx, permission.ResourceRef{Kind: permission.ResourceKindDataset, ID: kb.ID}, permission.OperationUpdate)
}

func (s *Server) configureBatchDataset(ctx context.Context, job schema.Batch, item *schema.BatchItem, config *datasetDistribution) error {
	if err := s.validateDatasetDistribution(ctx, *item, config); err != nil {
		return err
	}
	var kb entity.Knowledgebase
	if err := s.db.WithContext(ctx).Where("id = ?", item.DatasetID).Take(&kb).Error; err != nil {
		return err
	}
	request := service.UpdateDatasetRequest{}
	if config.Embedding != nil {
		model, err := s.resolveBatchModel(ctx, *config.Embedding, entity.ModelTypeEmbedding)
		if err != nil {
			return err
		}
		if kb.EmbdID != model.ID && (kb.TenantEmbdID == nil || *kb.TenantEmbdID != model.ID) {
			// Compatibility is checked against stored vectors, not just the dimension.
			// 与已保存的向量做兼容检查，不能仅比较维度。
			if kb.ChunkNum > 0 {
				check, _, err := dataset.NewDatasetService().CheckEmbedding(ctx, kb.ID, &service.CheckEmbeddingRequest{EmbeddingID: model.ID})
				if err != nil {
					return err
				}
				if check == nil || check.Summary.Sampled == 0 {
					return errors.New("existing vectors could not be checked; embedding change requires a separate full rebuild")
				}
			}
			request.EmbeddingModel = &model.ID
		}
	}
	parserConfig := map[string]any(kb.ParserConfig)
	if config.ParserID != nil {
		mode := int(service.ParseModeBuiltIn)
		request.ParseType, request.ParserID = &mode, config.ParserID
		defaults, err := service.ResolveComponentParamsDefaults(ctx, *config.ParserID, nil, nil)
		if err != nil {
			return err
		}
		parserConfig = defaults
	}
	parserConfig = common.DeepMergeMaps(parserConfig, config.ParserConfig)
	method := config.PDFMethod
	if config.OCR != nil {
		model, err := s.resolveBatchModel(ctx, *config.OCR, entity.ModelTypeOCR)
		if err != nil {
			return err
		}
		method = model.ID
	}
	parserFound, chunkerFound := false, false
	for id, raw := range parserConfig {
		params, ok := raw.(map[string]any)
		if !ok {
			if value, ok := raw.(entity.JSONMap); ok {
				params = map[string]any(value)
			} else {
				continue
			}
		}
		if strings.HasPrefix(id, "Parser:") && method != "" {
			pdf, ok := params["pdf"].(map[string]any)
			if ok {
				pdf["parse_method"] = method
				parserFound = true
			}
		}
		if strings.HasPrefix(id, "GeneralChunker:") {
			if config.ChunkSize != nil {
				params["chunk_token_size"] = *config.ChunkSize
			}
			if config.Overlap != nil {
				params["overlapped_percent"] = *config.Overlap
			}
			chunkerFound = true
		}
	}
	if method != "" && !parserFound {
		return errors.New("selected parser has no PDF component")
	}
	if (config.ChunkSize != nil || config.Overlap != nil) && !chunkerFound {
		return errors.New("selected parser has no general chunker")
	}
	if config.ParserID != nil || config.ParserConfig != nil || method != "" || config.ChunkSize != nil || config.Overlap != nil {
		request.ParserConfig, request.ParserConfigProvided = parserConfig, true
	}
	if request.EmbeddingModel != nil || request.ParserID != nil || request.ParserConfigProvided {
		if _, _, err := dataset.NewDatasetService().UpdateDataset(ctx, kb.ID, request); err != nil {
			return err
		}
	}
	if !config.SyncDocuments && !config.Reparse {
		return nil
	}
	if err := s.db.WithContext(ctx).Where("id = ?", kb.ID).Take(&kb).Error; err != nil {
		return err
	}
	snapshot, err := snapshotBatchParser(kb)
	if err != nil {
		return err
	}
	if err := s.db.WithContext(ctx).Model(item).Update("config", snapshot).Error; err != nil {
		return err
	}
	// Snapshot document IDs in bounded pages; retries cannot create duplicate child items.
	// 分页固化本次文档清单；重试时不会创建重复子任务。
	lastID := ""
	for {
		docs := []entity.Document{}
		if err := s.db.WithContext(ctx).Select("id", "name").Where("kb_id = ? AND status = ? AND id > ?", kb.ID, "1", lastID).Order("id").Limit(200).Find(&docs).Error; err != nil {
			return err
		}
		if len(docs) == 0 {
			break
		}
		children := make([]schema.BatchItem, 0, len(docs))
		for _, doc := range docs {
			name := doc.ID
			if doc.Name != nil {
				name = *doc.Name
			}
			children = append(children, schema.BatchItem{BatchID: job.ID, Kind: "document", TargetID: doc.ID, DatasetID: kb.ID, UserID: item.UserID, TenantID: item.TenantID, Name: name, Status: "pending"})
		}
		if err := s.db.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).CreateInBatches(children, 100).Error; err != nil {
			return err
		}
		lastID = docs[len(docs)-1].ID
	}
	return nil
}

func (s *Server) reparseBatchDocument(ctx context.Context, item *schema.BatchItem, config *datasetDistribution) error {
	var kb entity.Knowledgebase
	if err := s.db.WithContext(ctx).Where("id = ?", item.DatasetID).Take(&kb).Error; err != nil {
		return err
	}
	var parent schema.BatchItem
	if err := s.db.WithContext(ctx).Where("batch_id = ? AND kind = ? AND target_id = ?", item.BatchID, "datasets", item.DatasetID).Take(&parent).Error; err != nil {
		return err
	}
	snapshot, err := snapshotBatchParser(kb)
	if err != nil || snapshot != parent.Config {
		return errors.New("dataset configuration changed after submission; submit a new batch")
	}
	// A moved or deleted document must never be reparsed using the old workspace identity.
	// 文档被移动或删除后，不得继续使用旧工作空间身份执行解析。
	var count int64
	if err := s.db.WithContext(ctx).Model(&entity.Document{}).Where("id = ? AND kb_id = ? AND status = ?", item.TargetID, kb.ID, "1").Count(&count).Error; err != nil {
		return err
	}
	if count != 1 {
		return errors.New("document was deleted or moved")
	}
	var task entity.IngestionTask
	err = s.db.WithContext(ctx).Where("document_id = ?", item.TargetID).Take(&task).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return err
	}
	if err == nil && task.CreateTime != nil && item.StartedAt != nil && *task.CreateTime >= item.StartedAt.UnixMilli() && config.Reparse {
		item.TaskID, item.Status = task.ID, "waiting"
		if task.PipelineLogID != nil {
			item.RunID = *task.PipelineLogID
		}
		return nil
	}
	if err == nil && common.IsActiveTaskStatus(task.Status) {
		item.Status, item.Error = "skipped", "Document already has an active parsing task"
		return nil
	}
	documents := document.NewDocumentService()
	if config.SyncDocuments {
		mode := int(service.ParseModeBuiltIn)
		request := document.UpdateDatasetDocumentRequest{ParseType: &mode, ParserID: &kb.ParserID, ParserConfig: map[string]any(kb.ParserConfig)}
		present := map[string]bool{"parse_type": true, "parser_id": true, "parser_config": true}
		if kb.PipelineID != nil && *kb.PipelineID != "" {
			mode = int(service.ParseModePipeline)
			request.ParserID = nil
			request.PipelineID, request.PipelineVersionID = kb.PipelineID, kb.PipelineVersionID
			present["pipeline_id"], present["pipeline_version_id"] = true, true
			delete(present, "parser_id")
		}
		if _, _, err := documents.UpdateDatasetDocument(ctx, kb.ID, item.TargetID, &request, present); err != nil {
			return err
		}
	}
	if !config.Reparse {
		return nil
	}
	if _, err := documents.Ingest(ctx, &document.IngestDocumentRequest{DocIDs: []string{item.TargetID}, Run: string(entity.TaskStatusRunning), Delete: true, ApplyKB: false}); err != nil {
		return err
	}
	if err := s.db.WithContext(ctx).Where("document_id = ?", item.TargetID).Take(&task).Error; err != nil {
		return err
	}
	item.TaskID, item.Status = task.ID, "waiting"
	if task.PipelineLogID != nil {
		item.RunID = *task.PipelineLogID
	}
	return nil
}
