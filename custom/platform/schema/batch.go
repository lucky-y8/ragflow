package schema

import "time"

// Batch stores a durable operation; credentials only occur in its encrypted payload.
// Batch 保存持久化批量任务；凭据仅存在于加密的请求内容中。
type Batch struct {
	ID          string     `gorm:"primaryKey;size:64" json:"id"`
	Kind        string     `gorm:"size:16;not null" json:"kind"`
	ActorID     string     `gorm:"size:32;not null" json:"-"`
	KeyID       int64      `json:"-"`
	Payload     string     `gorm:"size:2097152;not null" json:"-"`
	Fingerprint string     `gorm:"size:64;not null" json:"-"`
	Status      string     `gorm:"size:24;not null;index" json:"status"`
	Lease       string     `gorm:"size:32" json:"-"`
	LeaseUntil  *time.Time `json:"-"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

func (Batch) TableName() string { return "custom_platform_batch" }

// BatchItem records configuration changes and individual document ingestion runs.
// BatchItem 分别记录配置变更和每份文档的解析任务。
type BatchItem struct {
	ID        int64      `gorm:"primaryKey;autoIncrement" json:"id"`
	BatchID   string     `gorm:"size:64;not null;uniqueIndex:idx_custom_batch_target,priority:1;index" json:"batch_id"`
	Kind      string     `gorm:"size:16;not null;uniqueIndex:idx_custom_batch_target,priority:2" json:"kind"`
	TargetID  string     `gorm:"size:65;not null;uniqueIndex:idx_custom_batch_target,priority:3" json:"target_id"`
	UserID    string     `gorm:"size:32" json:"user_id"`
	TenantID  string     `gorm:"size:32" json:"tenant_id"`
	DatasetID string     `gorm:"size:32" json:"dataset_id"`
	Name      string     `gorm:"size:512" json:"name"`
	Status    string     `gorm:"size:24;not null;index" json:"status"`
	Error     string     `gorm:"type:text" json:"error"`
	Config    string     `gorm:"type:text" json:"-"`
	TaskID    string     `gorm:"size:32" json:"task_id,omitempty"`
	RunID     string     `gorm:"size:32" json:"run_id,omitempty"`
	StartedAt *time.Time `json:"started_at,omitempty"`
	Progress  float64    `json:"progress"`
	CreatedAt time.Time  `json:"created_at"`
	UpdatedAt time.Time  `json:"updated_at"`
}

func (BatchItem) TableName() string { return "custom_platform_batch_item" }
