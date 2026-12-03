# 自定义查询接口

两个接口位于既有鉴权中间件之后，沿用现有登录令牌 / API Key。每个知识库均校验使用权限，文件范围来自数据库中的有效文档，共享知识库使用其所属租户的索引。

## 文件编号

关键词结果的 `chunks[]`、`doc_aggs[]`，结构化结果的 `records.documents[]`、`coverage.documents[]`，以及关联 Excel 和关联错误对象均返回字符串字段 `initial_reg_cert_no`。

- 去掉扩展名后，读取以下划线分隔的首段或末段纯数字编号，保留前导零及全部位数，不转换为数值。
- `01476218000178728497_老版_初始登记_质押.pdf` 返回 `"01476218000178728497"`；`老版_初始登记_质押_01476218000178728491.pdf` 返回 `"01476218000178728491"`。
- 文件名不符合规则，或首尾同时出现不同编号时，返回空字符串 `""`。中间的数字段不作为编号。
- 关联 Excel 使用与所属 PDF 相同的编号；关联错误对象的编号来自其 `pdf_document_id` 对应的 PDF。

## 关键词查询

`POST /api/v1/datasets/keyword_search`

```json
{
  "dataset_ids": ["dataset_demo"],
  "keywords": ["供应商名称", "财产描述"],
  "match_mode": "any",
  "document_ids": ["pdf_demo"],
  "page": 1,
  "page_size": 10,
  "case_sensitive": true
}
```

`document_ids` 可省略，表示查询所选知识库中的全部有效文件。`keywords` 支持 1–20 个完整关键词，每个最长 256 个 Unicode 字符；首尾空白会去除，重复词只计算一次，不区分大小写时大小写变体也会去重。单关键词也可使用 `question`，与 `keywords` 互斥。API 不拆分空格、逗号或其他标点。

`match_mode` 默认为 `any`（任一匹配）；`all` 要求**同一文件**的可用索引文本中出现所有关键词，允许分布在不同片段，不能跨文件凑齐。每个词仍须连续完整命中，不能跨 Excel 单元格拼接。未解析或已停用的内容不参与判断。页面每行输入一个词，支持选择匹配方式。

每页 1–100 条。不调用向量模型和 LLM，不使用分词结果。返回 `total`、`chunks`、`doc_aggs`、`keyword_stats`；先判断文件是否符合匹配方式，再统计及分页。仅返回含词的片段，同一片段不会因命中多个词重复返回。`keywords` 请求的片段包含 `matched_keywords`，汇总包含 `keywords` 和 `match_mode`。计数按不同关键词及来源位置累计；两个词在同一位置重叠命中时分别计数，高亮范围合并。

仅在已保存位置足够可靠时，按 Excel 单元格去重或重建完整父段；不跨不同单元格拼接，不补入停用/缺失子切片。字符计数按 Unicode 码点。来源不明确会标明 limitations，扫描完整不等于原文件解析完整。

### 每个关键词出现多少次

`keyword_counts` 的键是本次查询去重后的关键词，值是出现次数。比如同时查“转让”和“质押”，某文件的 `keyword_counts` 为 `{"转让": 3, "质押": 2}`，则该文件的 `occurrences` 为 5。单词查询和多词查询格式相同，未命中的词也返回 0。

| 响应中的位置（相对于 `data`） | 统计范围 |
|---|---|
| `keyword_stats.keyword_counts` | 全部符合匹配模式的文件，覆盖所有页 |
| `doc_aggs[].keyword_counts` | 该文件的所有命中片段，覆盖所有页 |
| `chunks[].keyword_stats.keyword_counts` | 当前返回片段中能看到的逐词次数 |
| `chunks[].counted_keyword_stats.keyword_counts` | 该片段按来源去重后实际计入文件和全局汇总的逐词次数 |

## 结构化查询

`POST /api/v1/datasets/structured_search`

```json
{
  "dataset_ids": ["dataset_demo"],
  "document_ids": ["pdf_demo"],
  "field_keywords": ["供应商名称", "财产描述", "登记日期"],
  "page": 1,
  "page_size": 10,
  "case_sensitive": true
}
```

`field_keywords` 支持 1–20 个字段关键词，每个最长 128 个字符；返回命中任一关键词的字段值。同一记录的多个命中字段放在同一个 `fields` 中，记录不会重复，不把不同记录合成一条。单字段也可使用 `field_keyword`。表格字段按名称包含匹配；横向键值表单和单列表单要求完整字段名称，避免把正文中的词误认为字段。页面每行输入一个字段关键词。

字段查询支持 MinerU 等解析器生成的横向表单：按 `colspan` 计算实际列宽，跳过全宽分区标题，返回字段对应单元格的完整内容且不重复填充。续行必须占用相同列范围；同一行存在相邻的多个非空值、跨行合并导致归属不明、列宽不一致或非法跨度时不推断字段值，限制记录在 `coverage` 中。单行最多 256 列。此规则用于字段查询，不把整张登记表合并成一条筛选记录。

也可以用 `filters` 按字段值筛选，`field_keyword`、`field_keywords`、`filters` 必须且只能选择一种。条件在同一条记录内执行 AND：

```json
{
  "dataset_ids": ["dataset_demo"],
  "filters": [
    {"field": "金额", "operator": "gte", "value": "1,000.50", "value_type": "number"},
    {"field": "登记日期", "operator": "gte", "value": "2026-01-01", "value_type": "date"}
  ]
}
```

支持 1–20 项条件。字符串支持 eq / contains，数字和日期支持 eq / gt / gte / lt / lte。数字按精确十进制比较，不猜测单位；日期支持年月日、中文日期和无时区 ISO 时间戳。

## 带 Excel 关联的完整响应

结构化查询结果位于 `data.records.documents[]`，每个条目直接包含文件信息、`fields` 和来源信息。同一 PDF 命中多条记录时保留多个条目，不覆盖同名字段；按文档 ID 关联 Excel，在该 PDF 的第一个条目中返回 `related_excel_files`，没有有效数据时省略该字段，不输出空数组或 null。没有记录也没有附件时返回 `records: {"documents": []}`。

`total`、`page`、`page_size` 仍描述整个查询的记录分页。Excel 关联覆盖全部命中 PDF，不受记录分页影响：若 PDF 的记录不在当前页、但有有效附件，则在 `records.documents` 末尾追加文件信息和附件，省略 `id`、`fields` 等记录属性。这类对象不计入 `total`，因此 `documents.length` 可能大于 `page_size`。`coverage.documents` 只保留扫描统计和限制信息。

以下是格式示例，内容为示例数据：

```json
{
  "code": 0,
  "data": {
    "total": 1,
    "page": 1,
    "page_size": 10,
    "records": {
      "documents": [
        {
          "id": "example_record_id",
          "document_id": "pdf_demo",
          "document_name": "50000309266600000100_初始登记.pdf",
          "dataset_id": "dataset_demo",
          "fields": {
            "供应商名称": "示例公司"
          },
          "matched_fields": [
            "供应商名称"
          ],
          "source_type": "key_value_block",
          "source_chunk_ids": [
            "chunk_demo"
          ],
          "positions": [],
          "sheet_index": null,
          "row_number": null,
          "table_index": null,
          "block_index": 1,
          "initial_reg_cert_no": "50000309266600000100",
          "related_excel_files": [
            {
              "pdf_document_id": "pdf_demo",
              "document_id": "excel_demo",
              "document_name": "50000309266600000100_应收账款清单.xlsx",
              "sheets": [
                {
                  "sheet_name": "应收账款",
                  "rows": [
                    {
                      "合同编号": "00123",
                      "付款方": "示例付款方",
                      "金额": "1000.50"
                    },
                    {
                      "合同编号": "00124",
                      "付款方": "示例付款方",
                      "金额": "2000.00"
                    }
                  ]
                },
                {
                  "sheet_name": "备注",
                  "rows": [
                    {
                      "事项": "补充说明",
                      "内容": "示例备注"
                    }
                  ]
                }
              ],
              "initial_reg_cert_no": "50000309266600000100"
            }
          ]
        }
      ]
    },
    "coverage": {
      "scope": "enabled_indexed_text",
      "scan_complete": true,
      "extraction_complete": false,
      "scanned_chunks": 1,
      "extracted_records": 1,
      "matched_documents": 1,
      "limited_documents": 1,
      "documents": [
        {
          "document_id": "pdf_demo",
          "document_name": "50000309266600000100_初始登记.pdf",
          "dataset_id": "dataset_demo",
          "scanned_chunks": 1,
          "extracted_records": 1,
          "matched_records": 1,
          "invalid_value_records": 0,
          "invalid_value_fields": [],
          "limitations": [
            "missing_source_boundaries"
          ],
          "initial_reg_cert_no": "50000309266600000100"
        }
      ],
      "elapsed_ms": 12
    },
    "related_excel_errors": []
  }
}
```

## Excel 关联规则

- PDF 和 Excel 文件名支持 `数字编号_名称` 或 `名称_数字编号`，按 `initial_reg_cert_no` 完整相等关联；限定同一知识库，Excel 扩展名为 .xlsx / .xls，扩展名不区分大小写。编号字符串逐字比较，前导零不会被忽略。
- 关联数据位于 `data.records.documents[].related_excel_files`，仅在对应命中 PDF 有关联数据时返回。根层不返回 `related_excel_files`。Excel 文件对象保留 `pdf_document_id`、`document_id`、`document_name`、`initial_reg_cert_no` 和全部有效 `sheets`。
- 根据本次查询**全部命中**的 PDF 关联，独立于 records 分页。同一 PDF 命中多条记录只关联一次。不同 PDF 的相同编号保留各自关联，读取工作簿时复用结果。
- `document_ids` 只约束结构化索引查询；关联会查找这些 PDF 所在知识库内的同编号 Excel，并额外检查文档读取权限。不要求 Excel 自身已经解析或索引命中。
- 数据直接来自官方文档存储地址定位和对象存储，包含隐藏 Sheet。每个 Sheet 的第一个非空行作为表头，之后全部非空行作为数据。
- 所有值返回字符串，保留文本编号的前导零。公式使用保存的结果，不运行公式、不调用大模型，不推断合并单元格的缺失值。
- 空表头用“列N”；重复表头追加 `__2` 等后缀。数据行比表头宽时补充列名，不覆盖同名列、不丢弃列。
- 全空行、没有数据行的 Sheet、没有任何有效 Sheet 的工作簿不返回。没有关联数据时省略 `related_excel_files` 字段，页面不显示关联区域。
- 损坏、加密、不支持或读取失败的文件进入根层 `data.related_excel_errors`，用 `pdf_document_id` 对应来源 PDF。错误不包含对象存储地址、凭据或无权读取的文件标识。
- `total` 和 `coverage` 仍只描述结构化索引查询；Excel 不计入记录总数，也不参与字段条件过滤。coverage.elapsed_ms 不包含附件读取时间。

## 完整性与容量

索引扫描使用 scroll，拒绝超时、部分分片、缺少游标和顺序异常的结果；退出或取消时清理游标。整个请求最长 240 秒。每份索引文档最多 800 万 Unicode 字符（含父段副本）、10 万切片；每份文档最多 25 万关键词命中或 10 万结构化记录。

关联 Excel 每个原文件最多 32 MiB，XLSX 解压最多 128 MiB，每行最多 256 列、每工作簿最多 100 万个读取单元格和 16 MiB 文本；整次返回的关联工作簿 JSON 合计最多 32 MiB。超过限制的工作簿整体报错，不截取前几行伪装成完整结果。

结构化记录与合并父段的 id 为展示标识，客户端应按每次响应使用，不将它作为可编辑索引切片 id。原切片通过 source_chunk_ids 追溯。
