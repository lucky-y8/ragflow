package apidoc

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"
)

// TestInputDocumentation checks the published artifact, including nested fields and examples.
// TestInputDocumentation 检查实际发布的文档产物，包括嵌套字段及请求示例。
func TestInputDocumentation(t *testing.T) {
	var spec map[string]any
	if err := json.Unmarshal(buildSpec(nil), &spec); err != nil {
		t.Fatal(err)
	}
	schemas := spec["components"].(map[string]any)["schemas"].(map[string]any)
	resolve := func(schema map[string]any) map[string]any {
		if ref, ok := schema["$ref"].(string); ok {
			return schemas[strings.TrimPrefix(ref, "#/components/schemas/")].(map[string]any)
		}
		return schema
	}
	var checkFields func(map[string]any, string)
	checkFields = func(schema map[string]any, path string) {
		schema = resolve(schema)
		properties, _ := schema["properties"].(map[string]any)
		for name, value := range properties {
			field := resolve(value.(map[string]any))
			description, _ := field["description"].(string)
			if strings.TrimSpace(description) == "" {
				t.Errorf("%s.%s has no description", path, name)
			}
			if _, ok := field["example"]; !ok {
				t.Errorf("%s.%s has no example", path, name)
			}
			checkFields(field, path+"."+name)
		}
		if items, ok := schema["items"].(map[string]any); ok {
			checkFields(items, path+"[]")
		}
	}
	count := 0
	for path, methods := range spec["paths"].(map[string]any) {
		for method, value := range methods.(map[string]any) {
			operation := value.(map[string]any)
			if operation["x-route-only"] == true {
				continue
			}
			count++
			t.Run(method+" "+path, func(t *testing.T) {
				parameters, _ := operation["parameters"].([]any)
				for _, value := range parameters {
					parameter := value.(map[string]any)
					if description, _ := parameter["description"].(string); strings.TrimSpace(description) == "" {
						t.Errorf("parameter %s has no description", parameter["name"])
					}
					if _, ok := parameter["example"]; !ok {
						t.Errorf("parameter %s has no example", parameter["name"])
					}
				}
				body, ok := operation["requestBody"].(map[string]any)
				if !ok {
					return
				}
				for mime, value := range body["content"].(map[string]any) {
					media := value.(map[string]any)
					schema := media["schema"].(map[string]any)
					checkFields(schema, path)
					if mime != "application/json" {
						continue
					}
					examples := []any{}
					if value, ok := media["example"]; ok {
						examples = append(examples, value)
					}
					if named, ok := media["examples"].(map[string]any); ok {
						for _, entry := range named {
							examples = append(examples, entry.(map[string]any)["value"])
						}
					}
					if len(examples) == 0 {
						t.Fatal("request has no complete example")
					}
					for _, example := range examples {
						if err := checkRequiredExample(schema, example, resolve); err != nil {
							t.Error(err)
						}
					}
				}
			})
		}
	}
	if count < 75 {
		t.Fatalf("reviewed operations disappeared: %d", count)
	}
}

// checkRequiredExample catches missing fields and mixed query alternatives in executable examples.
// checkRequiredExample 检查可执行示例是否缺少必填字段或混入互斥查询模式。
func checkRequiredExample(schema map[string]any, value any, resolve func(map[string]any) map[string]any) error {
	schema = resolve(schema)
	if object, ok := value.(map[string]any); ok {
		required, _ := schema["required"].([]any)
		for _, name := range required {
			if _, exists := object[name.(string)]; !exists {
				return fmt.Errorf("example misses required field %s", name)
			}
		}
		if alternatives, ok := schema["oneOf"].([]any); ok {
			matches := 0
			for _, item := range alternatives {
				alternative := item.(map[string]any)
				if _, conditional := alternative["required"]; !conditional {
					continue
				}
				if checkRequiredExample(alternative, object, resolve) == nil {
					matches++
				}
			}
			if matches != 1 {
				return fmt.Errorf("example must select exactly one request mode, got %d", matches)
			}
		}
		properties, _ := schema["properties"].(map[string]any)
		for name, child := range object {
			if property, ok := properties[name].(map[string]any); ok {
				if err := checkRequiredExample(property, child, resolve); err != nil {
					return fmt.Errorf("%s: %w", name, err)
				}
			}
		}
	}
	if values, ok := value.([]any); ok {
		if items, ok := schema["items"].(map[string]any); ok {
			for _, child := range values {
				if err := checkRequiredExample(items, child, resolve); err != nil {
					return err
				}
			}
		}
	}
	return nil
}
