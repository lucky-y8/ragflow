package platform

import (
	"context"
	"encoding/json"
	"net/url"
	"strings"
	"time"

	"ragflow/internal/common"
	"ragflow/internal/dao"
	"ragflow/internal/entity"
	"ragflow/internal/handler"
	"ragflow/internal/service"

	"github.com/gin-gonic/gin"
)

// batchModelConnection only accepts draft credentials, never a saved user instance.
// batchModelConnection 仅接收表单凭据，不接受用户已保存的实例标识。
type batchModelConnection struct {
	APIKey  json.RawMessage `json:"api_key"`
	BaseURL string          `json:"base_url"`
	Region  string          `json:"region"`
}

type batchModelVerification struct {
	batchModelConnection
	Models []service.CheckConnectionModelInfo `json:"model_info"`
}

func validateBatchConnection(c *gin.Context, input batchModelConnection) bool {
	provider := c.Param("provider_name")
	if dao.GetModelProviderManager().FindProvider(provider) == nil || provider == "MinerU.Net" {
		fail(c, 400, "Unsupported model provider")
		return false
	}
	if input.BaseURL != "" {
		address, err := url.Parse(input.BaseURL)
		if err != nil || address.Host == "" || address.User != nil || (address.Scheme != "http" && address.Scheme != "https") {
			fail(c, 400, "Base URL must be an HTTP or HTTPS URL without credentials")
			return false
		}
	}
	return true
}

// listBatchModels reuses the catalog and live discovery used by personal model settings.
// listBatchModels 复用个人模型设置的内置目录与远端模型发现，不写入配置。
func (s *Server) listBatchModels(c *gin.Context) {
	var input batchModelConnection
	if !bind(c, &input) || !validateBatchConnection(c, input) {
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 60*time.Second)
	defer cancel()
	models, err := handler.FetchProviderModels(ctx, c.Param("provider_name"), service.NormalizeAPIKey(input.APIKey), input.BaseURL, input.Region)
	if err != nil {
		fail(c, 400, err.Error())
		return
	}
	common.RespondSuccessList(c, models, "success")
}

// verifyBatchModel uses the normal driver with submitted settings and no persistence.
// verifyBatchModel 使用原有模型驱动及表单设置进行测试，不保存实例或测试结果。
func (s *Server) verifyBatchModel(c *gin.Context) {
	var input batchModelVerification
	if !bind(c, &input) || !validateBatchConnection(c, input.batchModelConnection) {
		return
	}
	if len(input.Models) != 1 || strings.TrimSpace(input.Models[0].ModelName) == "" || len(input.Models[0].ModelTypes) == 0 || input.Models[0].MaxTokens < 0 {
		fail(c, 400, "Select one model with a name, model types and nonnegative max_tokens")
		return
	}
	for _, kind := range input.Models[0].ModelTypes {
		if entity.ModelTypeFromString(kind) == 0 {
			fail(c, 400, "Unsupported model type")
			return
		}
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 120*time.Second)
	defer cancel()
	code, err := service.NewModelProviderService().CheckConnection(ctx, c.Param("provider_name"), service.CheckConnectionRequest{
		APIKey: input.APIKey, BaseURL: input.BaseURL, Region: input.Region, ModelInfo: input.Models,
	})
	if err != nil {
		common.RespondError(c, code, err.Error())
		return
	}
	common.RespondSuccess(c, nil, "success")
}
