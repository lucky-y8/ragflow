package platform

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"ragflow/custom/platform/schema"
	"ragflow/internal/common"
	"ragflow/internal/entity"
	"ragflow/internal/permission"
	"ragflow/internal/service"
)

func modelBatch(id string, users ...string) batchInput {
	input := batchInput{RequestID: id, Kind: "models", Models: &modelDistribution{Provider: "OpenAI", Instance: "distributed", APIKey: "batch-test-secret", BaseURL: "https://example.invalid/v1", Models: []service.CreateInstanceModelInfo{{ModelName: "unit-chat", ModelTypes: []string{"chat"}, MaxTokens: 8192}}}}
	for _, user := range users {
		input.Targets = append(input.Targets, batchTarget{UserID: user})
	}
	return input
}

func TestNewPlatformKeyDefaultsPermanentAndAllScopes(t *testing.T) {
	f := setup(t)
	f.request(t, "POST", "/api/v1/admin/platform-keys", f.adminToken, map[string]any{"name": "Default"}, 200)
	var key schema.Key
	if err := f.db.Take(&key).Error; err != nil {
		t.Fatal(err)
	}
	if !key.Enabled || !key.AllScopes || key.ExpiresAt != nil {
		t.Fatalf("unexpected defaults: %+v", key)
	}
}

func TestBatchPreviewEncryptionIdempotencyAndWorkspaceIsolation(t *testing.T) {
	f := setup(t)
	f.seedUser(t, "alice")
	f.seedUser(t, "bob")
	input := modelBatch("preview-encrypted-0001", "alice", "missing")
	base := managementPrefix + "/batches"
	preview := f.request(t, "POST", base+"/preview", f.adminToken, input, 200)
	if len(preview["data"].(map[string]any)["items"].([]any)) != 2 {
		t.Fatal("missing preview items")
	}
	var count int64
	f.db.Model(&entity.TenantModelProvider{}).Count(&count)
	if count != 0 {
		t.Fatal("preview mutated providers")
	}
	for range 2 {
		f.request(t, "POST", base, f.adminToken, input, 200)
	}
	f.db.Model(&schema.Batch{}).Count(&count)
	if count != 1 {
		t.Fatal("duplicate job")
	}
	var job schema.Batch
	if err := f.db.Where("id = ?", input.RequestID).Take(&job).Error; err != nil {
		t.Fatal(err)
	}
	if strings.Contains(job.Payload, input.Models.APIKey) {
		t.Fatal("plaintext queued credential")
	}
	decoded, err := openBatch(t.Context(), job)
	if err != nil || decoded.Models.APIKey != input.Models.APIKey {
		t.Fatal("failed to decrypt", err)
	}
	s := New(f.db, nil)
	for range 3 {
		if err := s.batchTick(t.Context()); err != nil {
			t.Fatal(err)
		}
	}
	var instances []entity.TenantModelInstance
	if err := f.db.Find(&instances).Error; err != nil || len(instances) != 1 {
		t.Fatal("expected alice instance", instances, err)
	}
	var provider entity.TenantModelProvider
	f.db.Where("id = ?", instances[0].ProviderID).Take(&provider)
	if provider.UserID != "alice" || provider.TenantID != "alice" {
		t.Fatal("wrong workspace")
	}
	response := f.request(t, "GET", base+"/"+input.RequestID, f.adminToken, nil, 200)
	encoded, _ := json.Marshal(response)
	if strings.Contains(string(encoded), input.Models.APIKey) || strings.Contains(string(encoded), job.Payload) {
		t.Fatal("secret in response")
	}
	if response["data"].(map[string]any)["job"].(map[string]any)["status"] != "completed_with_errors" {
		t.Fatal(response)
	}
	input.Models.BaseURL = "https://changed.invalid"
	f.request(t, "POST", base, f.adminToken, input, 409)
}

func TestBatchMergePreservesCredentialsModelsAndDefaultUnlessRequested(t *testing.T) {
	f := setup(t)
	f.seedUser(t, "alice")
	s := New(f.db, nil)
	ctx := permission.WithIdentity(t.Context(), "alice", "alice")
	input := modelBatch("merge-models-unit-01", "alice")
	if err := s.distributeModels(ctx, input.Models); err != nil {
		t.Fatal(err)
	}
	input.Models.APIKey = "replacement-secret"
	input.Models.BaseURL = "https://replacement.invalid"
	input.Models.Models = []service.CreateInstanceModelInfo{{ModelName: "second-chat", ModelTypes: []string{"chat"}, MaxTokens: 4000}}
	for range 2 {
		if err := s.distributeModels(ctx, input.Models); err != nil {
			t.Fatal(err)
		}
	}
	var instance entity.TenantModelInstance
	f.db.Take(&instance)
	encoded, _ := json.Marshal(instance)
	if strings.Contains(string(encoded), "replacement-secret") || strings.Contains(instance.Extra, "replacement.invalid") {
		t.Fatal("fill missing overwrote instance")
	}
	var count int64
	f.db.Model(&entity.TenantModel{}).Count(&count)
	if count != 2 {
		t.Fatalf("unexpected model count %d", count)
	}
	input.Models.Overwrite = true
	if err := s.distributeModels(ctx, input.Models); err != nil {
		t.Fatal(err)
	}
	f.db.Take(&instance)
	if !strings.Contains(instance.Extra, "replacement.invalid") {
		t.Fatal("explicit overwrite ignored")
	}
	f.db.Model(&entity.TenantModel{}).Count(&count)
	if count != 2 {
		t.Fatal("unrelated model removed")
	}
}

func TestBatchKeyIsolationAndRevocation(t *testing.T) {
	f := setup(t)
	f.seedUser(t, "alice")
	input := modelBatch("key-isolation-unit-01", "alice")
	base := managementPrefix + "/batches"
	key := f.issue(t, Policy{Enabled: true, AllScopes: true})
	other := f.issue(t, Policy{Enabled: true, AllScopes: true})
	readOnly := f.issue(t, Policy{Enabled: true, Scopes: []string{"GET " + base}})
	f.request(t, "POST", base, readOnly, input, 403)
	f.request(t, "POST", base, key, input, 200)
	f.request(t, "GET", base+"/"+input.RequestID, other, nil, 404)
	if err := f.db.Model(&schema.Key{}).Where("id = ?", 1).Update("enabled", false).Error; err != nil {
		t.Fatal(err)
	}
	if err := New(f.db, nil).batchTick(t.Context()); err != nil {
		t.Fatal(err)
	}
	var count int64
	f.db.Model(&entity.TenantModelProvider{}).Count(&count)
	if count != 0 {
		t.Fatal("revoked key still wrote models")
	}
	var job schema.Batch
	f.db.Where("id = ?", input.RequestID).Take(&job)
	if job.Status != "failed" {
		t.Fatal(job.Status)
	}
}

func TestBatchRejectsOverlappingJobsAndRetriesOnlyFailures(t *testing.T) {
	f := setup(t)
	f.seedUser(t, "alice")
	base := managementPrefix + "/batches"
	first := modelBatch("first-active-batch-01", "alice", "missing")
	f.request(t, "POST", base, f.adminToken, first, 200)
	f.request(t, "POST", base, f.adminToken, modelBatch("second-active-batch-01", "alice"), 409)
	s := New(f.db, nil)
	for range 3 {
		if err := s.batchTick(t.Context()); err != nil {
			t.Fatal(err)
		}
	}
	f.request(t, "POST", base+"/"+first.RequestID+"/retry", f.adminToken, nil, 200)
	var items []schema.BatchItem
	f.db.Where("batch_id = ?", first.RequestID).Order("id").Find(&items)
	if items[0].Status != "succeeded" || items[1].Status != "pending" {
		t.Fatal(items)
	}
}

func TestBatchProgressDistinguishesCompletionFailureAndReplacedRuns(t *testing.T) {
	f := setup(t)
	job := schema.Batch{ID: "progress-batch-unit", Status: "running"}
	if err := f.db.Create(&job).Error; err != nil {
		t.Fatal(err)
	}
	for index, status := range []string{common.COMPLETED, common.FAILED, common.RUNNING} {
		id := []string{"complete", "failure", "replaced"}[index]
		run := "new-run"
		task := entity.IngestionTask{ID: id, DocumentID: id, Status: status, PipelineLogID: &run}
		if err := f.db.Create(&task).Error; err != nil {
			t.Fatal(err)
		}
		item := schema.BatchItem{BatchID: job.ID, Kind: "document", TargetID: id, TaskID: id, RunID: run, Status: "waiting"}
		if index == 2 {
			item.RunID = "old-run"
		}
		if err := f.db.Create(&item).Error; err != nil {
			t.Fatal(err)
		}
	}
	if err := New(f.db, nil).refreshBatchRuns(t.Context(), job.ID); err != nil {
		t.Fatal(err)
	}
	var items []schema.BatchItem
	f.db.Order("id").Find(&items)
	if items[0].Status != "succeeded" || items[0].Progress != 1 || items[1].Status != "failed" || items[2].Status != "failed" {
		t.Fatal(items)
	}
}

func TestBatchDocumentRejectsConfigurationDriftAndMovedDocument(t *testing.T) {
	f := setup(t)
	f.seedUser(t, "alice")
	status := "1"
	kb := entity.Knowledgebase{ID: "dataset", TenantID: "alice", CreatedBy: "alice", Name: "Dataset", Status: &status, ParserID: "naive", ParserConfig: entity.JSONMap{"chunk_size": 512}}
	if err := f.db.Create(&kb).Error; err != nil {
		t.Fatal(err)
	}
	snapshot, err := snapshotBatchParser(kb)
	if err != nil {
		t.Fatal(err)
	}
	parent := schema.BatchItem{BatchID: "test-drift-batch-01", Kind: "datasets", TargetID: kb.ID, DatasetID: kb.ID, Config: snapshot, Status: "succeeded"}
	if err := f.db.Create(&parent).Error; err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	item := schema.BatchItem{BatchID: parent.BatchID, Kind: "document", TargetID: "document", DatasetID: kb.ID, StartedAt: &now}
	s := New(f.db, nil)
	ctx := permission.WithIdentity(t.Context(), "alice", "alice")
	err = s.reparseBatchDocument(ctx, &item, &datasetDistribution{Reparse: true})
	if err == nil || !strings.Contains(err.Error(), "deleted or moved") {
		t.Fatal(err)
	}
	f.db.Model(&kb).Update("parser_config", entity.JSONMap{"chunk_size": 1024})
	err = s.reparseBatchDocument(ctx, &item, &datasetDistribution{Reparse: true})
	if err == nil || !strings.Contains(err.Error(), "configuration changed") {
		t.Fatal(err)
	}
}

func TestBatchDatasetUpdatesParserAndSynchronizesDocument(t *testing.T) {
	f := setup(t)
	if err := f.db.AutoMigrate(&entity.Connector{}, &entity.Connector2Kb{}, &entity.SyncLogs{}, &entity.UserCanvas{}, &entity.UserCanvasVersion{}); err != nil {
		t.Fatal(err)
	}
	f.seedUser(t, "alice")
	ctx := permission.WithIdentity(t.Context(), "alice", "alice")
	defaults, err := service.ResolveComponentParamsDefaults(ctx, "naive", nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	status, name := "1", "document.txt"
	kb := entity.Knowledgebase{ID: "dataset", TenantID: "alice", CreatedBy: "alice", Name: "Dataset", Status: &status, ParserID: "naive", ParserConfig: entity.JSONMap(defaults)}
	if err := f.db.Create(&kb).Error; err != nil {
		t.Fatal(err)
	}
	doc := entity.Document{ID: "document", KbID: kb.ID, CreatedBy: "alice", Name: &name, Status: &status, ParserID: "naive", ParserConfig: entity.JSONMap(defaults)}
	if err := f.db.Create(&doc).Error; err != nil {
		t.Fatal(err)
	}
	input := batchInput{RequestID: "dataset-sync-unit-01", Kind: "datasets", Targets: []batchTarget{{DatasetID: kb.ID}}, Dataset: &datasetDistribution{PDFMethod: "Plain Text", SyncDocuments: true}}
	f.request(t, "POST", managementPrefix+"/batches", f.adminToken, input, 200)
	s := New(f.db, nil)
	for range 4 {
		if err := s.batchTick(t.Context()); err != nil {
			t.Fatal(err)
		}
	}
	var items []schema.BatchItem
	f.db.Where("batch_id = ?", input.RequestID).Order("id").Find(&items)
	if len(items) != 2 || items[0].Status != "succeeded" || items[1].Status != "succeeded" {
		t.Fatalf("expected config and doc success: %+v", items)
	}
	f.db.Where("id = ?", doc.ID).Take(&doc)
	encoded, _ := json.Marshal(doc.ParserConfig)
	if !strings.Contains(string(encoded), "Plain Text") {
		t.Fatal("document did not inherit PDF parser", string(encoded))
	}
}
