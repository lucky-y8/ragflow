/*
 *  Copyright 2026 The InfiniFlow Authors. All Rights Reserved.
 *
 *  Licensed under the Apache License, Version 2.0 (the "License");
 *  you may not use this file except in compliance with the License.
 *  You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 */

// Models are edited separately from provider connection fields.
// 模型由独立弹窗编辑，不在供应商连接表单中重复注册。
export const LIST_MODEL_FIELD_NAMES = new Set([
  "model_name",
  "model_type",
  "max_tokens",
  "is_tools",
  "vision",
]);

// Catalog hints are placeholders, never saved endpoint values.
// 目录中的示例地址仅作为提示，不自动保存为实际连接地址。
export const URL_HINT_FIELD_NAMES = new Set(["base_url", "mineru_apiserver", "paddleocr_api_url"]);
