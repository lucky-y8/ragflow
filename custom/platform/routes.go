package platform

import (
	"ragflow/custom/platform/access"
	"ragflow/internal/admin"
	"ragflow/internal/handler"
	"ragflow/internal/service"
	"ragflow/internal/service/dataset"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type route struct {
	access.Endpoint
	handle gin.HandlerFunc
	user   bool
	tenant bool
}

type Server struct {
	db       *gorm.DB
	accounts *admin.Service
	keys     *service.SystemService
	routes   []route
}

// New reuses the ordinary account, model and business-key services.
// New 复用现有账号、模型及业务 Key 服务。
func New(db *gorm.DB, accounts *admin.Service) *Server {
	s := &Server{db: db, accounts: accounts, keys: service.NewSystemService()}
	providers := handler.NewProviderHandler(service.NewUserService(), service.NewModelProviderService(), service.NewModelCallService())
	tenants := handler.NewTenantHandler(service.NewTenantService(), service.NewUserTenantService(), dataset.NewDatasetService())
	add := func(method, path, group string, handle gin.HandlerFunc, user, tenant bool) {
		path = managementPrefix + path
		s.routes = append(s.routes, route{Endpoint: access.Endpoint{ID: method + " " + path, Group: group, Method: method, Path: path}, handle: handle, user: user, tenant: tenant})
	}
	add("GET", "/users", "users", s.listUsers, false, false)
	add("POST", "/users", "users", s.createUser, false, false)
	add("GET", "/users/:user_id", "users", s.getUser, true, false)
	add("PATCH", "/users/:user_id", "users", s.updateUser, true, false)
	add("DELETE", "/users/:user_id", "users", s.deleteUser, true, false)
	add("PUT", "/users/:user_id/password", "users", s.changePassword, true, false)
	add("PUT", "/users/:user_id/activate", "users", s.activateUser, true, false)
	const workspace = "/users/:user_id/workspaces"
	add("GET", workspace, "workspaces", s.listWorkspaces, true, false)
	add("POST", workspace, "workspaces", s.createWorkspace, true, false)
	add("GET", workspace+"/:tenant_id", "workspaces", s.getWorkspace, true, true)
	add("PATCH", workspace+"/:tenant_id", "workspaces", s.updateWorkspace, true, true)
	add("DELETE", workspace+"/:tenant_id", "workspaces", s.deleteWorkspace, true, true)
	const tenant = workspace + "/:tenant_id"
	add("GET", tenant+"/keys", "keys", s.listKeys, true, true)
	add("POST", tenant+"/keys", "keys", s.createKey, true, true)
	add("DELETE", tenant+"/keys/:key_id", "keys", s.deleteKey, true, true)
	add("POST", tenant+"/keys/:key_id/rotate", "keys", s.rotateBusinessKey, true, true)
	add("GET", tenant+"/models", "models", providers.ListModelsForUserInTenant, true, true)
	add("GET", tenant+"/models/default", "models", tenants.GetDefaultModels, true, true)
	add("PATCH", tenant+"/models/default", "models", tenants.SetDefaultModels, true, true)
	const provider = tenant + "/providers"
	add("GET", provider, "models", providers.ListProviders, true, true)
	add("PUT", provider, "models", providers.AddProvider, true, true)
	add("GET", provider+"/:provider_id_or_name", "models", providers.ShowProvider, true, true)
	add("DELETE", provider+"/:provider_id_or_name", "models", providers.DeleteProvider, true, true)
	const instance = provider + "/:provider_id_or_name/instances"
	add("POST", instance, "models", providers.CreateProviderInstance, true, true)
	add("GET", instance, "models", providers.ListProviderInstances, true, true)
	add("DELETE", instance, "models", providers.DropProviderInstance, true, true)
	add("GET", instance+"/:instance_id_or_name", "models", providers.ShowProviderInstance, true, true)
	add("PUT", instance+"/:instance_id_or_name", "models", providers.AlterProviderInstance, true, true)
	const models = instance + "/:instance_id_or_name/models"
	add("GET", models, "models", providers.ListInstanceModels, true, true)
	add("POST", models, "models", providers.AddModel, true, true)
	add("PATCH", models+"/*model_name", "models", providers.AlterModel, true, true)
	add("DELETE", models, "models", providers.DropInstanceModels, true, true)
	add("GET", "/datasets", "datasets", s.listDatasets, false, false)
	add("GET", "/dataset-workspaces", "datasets", s.listDatasetWorkspaces, false, false)
	add("GET", "/dataset-filter-options", "datasets", s.listDatasetFilterOptions, false, false)
	add("GET", "/batches/providers", "batches", providers.ListAvailableProviders, false, false)
	add("POST", "/batches/dataset-models", "batches", s.listDatasetModels, false, false)
	add("POST", "/batches/providers/:provider_name/models", "batches", s.listBatchModels, false, false)
	add("POST", "/batches/providers/:provider_name/connection/verify", "batches", s.verifyBatchModel, false, false)
	add("POST", "/batches/preview", "batches", s.previewBatchRequest, false, false)
	add("POST", "/batches", "batches", s.createBatch, false, false)
	add("GET", "/batches", "batches", s.listBatches, false, false)
	add("GET", "/batches/:job_id", "batches", s.getBatch, false, false)
	add("POST", "/batches/:job_id/retry", "batches", s.retryBatch, false, false)
	return s
}

func (s *Server) catalog() []access.Endpoint {
	endpoints := make([]access.Endpoint, len(s.routes))
	for i, route := range s.routes {
		endpoints[i] = route.Endpoint
	}
	return append(endpoints, access.KnowledgeCatalog()...)
}

// Register keeps admin-session key management separate from platform-key provisioning.
// Register 将管理员会话的 Key 管理与平台 Key 的资源配置入口分开。
func (s *Server) Register(engine *gin.Engine, adminAuth gin.HandlerFunc) {
	settings := engine.Group("/api/v1/admin/platform-keys", adminAuth)
	settings.GET("", s.listPlatformKeys)
	settings.POST("", s.createPlatformKey)
	settings.PUT("/:key_id", s.savePlatformKey)
	settings.POST("/:key_id/rotate", s.rotatePlatformKey)
	settings.DELETE("/:key_id", s.deletePlatformKey)
	for _, route := range s.routes {
		handlers := []gin.HandlerFunc{s.authorize}
		if route.Group == "datasets" || route.Group == "batches" {
			handlers = []gin.HandlerFunc{func(c *gin.Context) {
				if access.IsCredential(c.GetHeader("Authorization")) {
					s.authorize(c)
					return
				}
				adminAuth(c)
			}}
		}
		if route.user {
			handlers = append(handlers, s.targetUser)
		}
		if route.tenant {
			handlers = append(handlers, s.targetWorkspace)
		}
		handlers = append(handlers, route.handle)
		engine.Handle(route.Method, route.Path, handlers...)
	}
}
