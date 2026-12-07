package platform

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"strings"

	"ragflow/custom/platform/schema"
	"ragflow/internal/dao"
	"ragflow/internal/engine/kvrocks"
	"ragflow/internal/entity"
	"ragflow/internal/permission"
	"ragflow/internal/server"
	"ragflow/internal/service"
)

type batchTarget struct {
	UserID    string `json:"user_id"`
	TenantID  string `json:"tenant_id"`
	DatasetID string `json:"dataset_id"`
}

type modelReference struct {
	Provider string `json:"provider"`
	Instance string `json:"instance"`
	Name     string `json:"name"`
}

type modelDistribution struct {
	Provider  string                            `json:"provider"`
	Instance  string                            `json:"instance"`
	APIKey    string                            `json:"api_key"`
	BaseURL   string                            `json:"base_url"`
	Region    string                            `json:"region"`
	Models    []service.CreateInstanceModelInfo `json:"models"`
	Overwrite bool                              `json:"overwrite"`
	Defaults  map[string]string                 `json:"defaults"`
}

type datasetDistribution struct {
	Embedding     *modelReference `json:"embedding,omitempty"`
	PDFMethod     string          `json:"pdf_method,omitempty"`
	OCR           *modelReference `json:"ocr,omitempty"`
	ChunkSize     *int            `json:"chunk_size,omitempty"`
	Overlap       *int            `json:"overlap,omitempty"`
	ParserID      *string         `json:"parser_id,omitempty"`
	ParserConfig  map[string]any  `json:"parser_config,omitempty"`
	SyncDocuments bool            `json:"sync_documents"`
	Reparse       bool            `json:"reparse"`
}

type batchInput struct {
	RequestID string               `json:"request_id"`
	Kind      string               `json:"kind"`
	Targets   []batchTarget        `json:"targets"`
	Models    *modelDistribution   `json:"models,omitempty"`
	Dataset   *datasetDistribution `json:"dataset,omitempty"`
}

type batchPreview struct {
	Items     []schema.BatchItem `json:"items"`
	Documents int64              `json:"documents"`
}

// validateBatchInput bounds work and rejects ambiguous or empty configuration updates.
// validateBatchInput 限制任务规模，并拒绝含糊或空的配置变更。
func validateBatchInput(input batchInput) error {
	if len(input.Targets) == 0 || len(input.Targets) > 1000 {
		return errors.New("select between 1 and 1000 targets")
	}
	switch input.Kind {
	case "models":
		m := input.Models
		if m == nil || input.Dataset != nil || strings.TrimSpace(m.Provider) == "" || len(m.Models) == 0 {
			return errors.New("provider and models are required")
		}
		if err := service.ValidateProviderInstanceName(m.Instance); err != nil {
			return err
		}
		if dao.GetModelProviderManager().FindProvider(m.Provider) == nil {
			return errors.New("unknown model provider")
		}
		if m.BaseURL != "" {
			u, err := url.Parse(m.BaseURL)
			if err != nil || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") || u.User != nil {
				return errors.New("base URL must be an HTTP or HTTPS URL without credentials")
			}
		}
		seen := map[string]bool{}
		for _, model := range m.Models {
			if strings.TrimSpace(model.ModelName) == "" || len(model.ModelTypes) == 0 || seen[model.ModelName] {
				return errors.New("model names must be nonempty and unique, with at least one model type")
			}
			seen[model.ModelName] = true
			if len(m.Models) > 100 || model.MaxTokens < 0 {
				return errors.New("select at most 100 models with nonnegative max_tokens")
			}
			for _, kind := range model.ModelTypes {
				if entity.ModelTypeFromString(kind) == 0 {
					return errors.New("unsupported model type")
				}
			}
		}
		for kind, name := range m.Defaults {
			found := false
			for _, model := range m.Models {
				for _, typ := range model.ModelTypes {
					if model.ModelName == name && typ == kind {
						found = true
					}
				}
			}
			if !found {
				return errors.New("default models must match a supplied model and type")
			}
		}
	case "datasets":
		d := input.Dataset
		if d == nil || input.Models != nil {
			return errors.New("dataset configuration is required")
		}
		if d.Embedding == nil && d.ParserID == nil && len(d.ParserConfig) == 0 && d.PDFMethod == "" && d.OCR == nil && d.ChunkSize == nil && d.Overlap == nil && !d.Reparse && !d.SyncDocuments {
			return errors.New("no changes selected")
		}
		if d.ChunkSize != nil && (*d.ChunkSize < 1 || *d.ChunkSize > 8192) {
			return errors.New("chunk_size must be between 1 and 8192")
		}
		if d.Overlap != nil && (*d.Overlap < 0 || *d.Overlap > 90) {
			return errors.New("overlap must be between 0 and 90")
		}
		if d.PDFMethod != "" && d.PDFMethod != "DeepDOC" && d.PDFMethod != "Plain Text" {
			return errors.New("unsupported PDF method; use an OCR model for external parsers")
		}
		if d.Embedding != nil && (d.Embedding.Provider == "" || d.Embedding.Instance == "" || d.Embedding.Name == "") {
			return errors.New("embedding provider, instance and model are required")
		}
		if d.ParserID != nil && strings.TrimSpace(*d.ParserID) == "" {
			return errors.New("parser ID must not be empty")
		}
		if d.OCR != nil && (d.OCR.Provider == "" || d.OCR.Instance == "" || d.OCR.Name == "" || d.PDFMethod != "") {
			return errors.New("OCR requires provider, instance and name and cannot be combined with pdf_method")
		}
	default:
		return errors.New("invalid batch kind")
	}
	for _, target := range input.Targets {
		if len(target.UserID) > 32 || len(target.TenantID) > 32 || len(target.DatasetID) > 32 || (input.Kind == "models" && target.UserID == "") || (input.Kind == "datasets" && target.DatasetID == "") {
			return errors.New("a valid target user_id or dataset_id is required")
		}
	}
	return nil
}

// batchIdentity resolves each target independently instead of copying another tenant's IDs.
// batchIdentity 独立解析每个目标身份，不复制其他工作空间的内部 ID。
func (s *Server) batchIdentity(ctx context.Context, target batchTarget, kind string) (context.Context, schema.BatchItem, error) {
	item := schema.BatchItem{Kind: kind, UserID: target.UserID, TenantID: target.TenantID, DatasetID: target.DatasetID, Status: "pending"}
	db := s.db.WithContext(ctx)
	if kind == "datasets" {
		var kb entity.Knowledgebase
		if err := db.Where("id = ? AND status = ?", target.DatasetID, "1").Take(&kb).Error; err != nil {
			return ctx, item, errors.New("dataset not found")
		}
		var owner entity.UserTenant
		if err := db.Where("tenant_id = ? AND role = ? AND status = ?", kb.TenantID, "owner", "1").Order("user_id").Take(&owner).Error; err != nil {
			return ctx, item, errors.New("workspace owner not found")
		}
		item.UserID, item.TenantID, item.TargetID, item.Name = owner.UserID, kb.TenantID, kb.ID, kb.Name
	} else {
		if item.TenantID == "" {
			item.TenantID = item.UserID
		}
		item.TargetID = item.UserID + ":" + item.TenantID
	}
	var user entity.User
	if err := db.Where("id = ? AND is_active = ? AND status = ?", item.UserID, "1", "1").Take(&user).Error; err != nil {
		return ctx, item, errors.New("target user is inactive or missing")
	}
	if user.IsSuperuser != nil && *user.IsSuperuser {
		return ctx, item, errors.New("select an ordinary user")
	}
	var tenant entity.Tenant
	if err := db.Where("id = ? AND status = ?", item.TenantID, "1").Take(&tenant).Error; err != nil {
		return ctx, item, errors.New("workspace is unavailable")
	}
	var membership entity.UserTenant
	if err := db.Where("user_id = ? AND tenant_id = ? AND role = ? AND status = ?", item.UserID, item.TenantID, "owner", "1").Take(&membership).Error; err != nil {
		return ctx, item, errors.New("user does not own the workspace")
	}
	if item.Name == "" {
		item.Name = user.Email
	}
	return permission.WithIdentity(ctx, item.UserID, item.TenantID), item, nil
}

func (s *Server) previewBatch(ctx context.Context, input batchInput) (batchPreview, error) {
	result := batchPreview{Items: []schema.BatchItem{}}
	if err := validateBatchInput(input); err != nil {
		return result, err
	}
	seen := map[string]bool{}
	for _, target := range input.Targets {
		identity, item, err := s.batchIdentity(ctx, target, input.Kind)
		if item.TargetID == "" {
			item.TargetID = target.DatasetID
			if input.Kind == "models" {
				item.TargetID = target.UserID + ":" + target.TenantID
			}
		}
		if item.TargetID == "" || seen[item.TargetID] {
			return result, errors.New("target IDs must be nonempty and unique")
		}
		seen[item.TargetID] = true
		if err == nil && input.Kind == "datasets" {
			err = s.validateDatasetDistribution(identity, item, input.Dataset)
			var count int64
			if countErr := s.db.WithContext(ctx).Model(&entity.Document{}).Where("kb_id = ? AND status = ?", item.DatasetID, "1").Count(&count).Error; countErr != nil {
				return result, countErr
			}
			result.Documents += count
		}
		if err != nil {
			item.Status, item.Error = "failed", err.Error()
		}
		result.Items = append(result.Items, item)
	}
	return result, nil
}

// batchCipher uses the deployment secret; queued keys are never returned or logged.
// batchCipher 使用部署密钥加密排队请求，凭据不会返回给页面或写入日志。
func batchCipher(ctx context.Context) (cipher.AEAD, error) {
	secret, err := server.GetSecretKey(ctx, kvrocks.Get())
	if err != nil {
		return nil, errors.New("failed to load the deployment secret for batch encryption")
	}
	key := sha256.Sum256([]byte("ragflow-platform-batch:" + secret))
	block, err := aes.NewCipher(key[:])
	if err != nil {
		return nil, err
	}
	return cipher.NewGCM(block)
}

func sealBatch(ctx context.Context, input batchInput) (string, string, error) {
	data, err := json.Marshal(input)
	if err != nil {
		return "", "", err
	}
	aead, err := batchCipher(ctx)
	if err != nil {
		return "", "", err
	}
	nonce := make([]byte, aead.NonceSize())
	if _, err = rand.Read(nonce); err != nil {
		return "", "", err
	}
	digest := sha256.Sum256(data)
	return base64.StdEncoding.EncodeToString(aead.Seal(nonce, nonce, data, []byte(input.RequestID))), fmt.Sprintf("%x", digest), nil
}

func openBatch(ctx context.Context, job schema.Batch) (batchInput, error) {
	var input batchInput
	aead, err := batchCipher(ctx)
	if err != nil {
		return input, err
	}
	data, err := base64.StdEncoding.DecodeString(job.Payload)
	if err != nil || len(data) < aead.NonceSize() {
		return input, errors.New("invalid encrypted batch payload")
	}
	plain, err := aead.Open(nil, data[:aead.NonceSize()], data[aead.NonceSize():], []byte(job.ID))
	if err != nil {
		return input, errors.New("batch credentials cannot be decrypted; check the deployment secret")
	}
	err = json.Unmarshal(plain, &input)
	return input, err
}

func (s *Server) resolveBatchModel(ctx context.Context, ref modelReference, modelType entity.ModelType) (entity.TenantModel, error) {
	var model entity.TenantModel
	err := s.db.WithContext(ctx).Model(&entity.TenantModel{}).Select("tenant_model.*").
		Joins("JOIN tenant_model_instance i ON i.id = tenant_model.instance_id").
		Joins("JOIN tenant_model_provider p ON p.id = i.provider_id").
		Where("p.user_id = ? AND p.tenant_id = ? AND p.provider_name = ? AND i.instance_name = ? AND i.status = ? AND tenant_model.model_name = ? AND tenant_model.status = ?", permission.UserIDFromContext(ctx), permission.TenantIDFromContext(ctx), ref.Provider, ref.Instance, "active", ref.Name, "active").Take(&model).Error
	if err != nil {
		return model, errors.New("model is not configured for the target user and workspace")
	}
	if entity.ModelType(model.ModelType)&modelType == 0 {
		return model, errors.New("model type is incompatible")
	}
	_, err = service.NewModelFactory().ResolveInfo(ctx, modelType, model.ID)
	return model, err
}
