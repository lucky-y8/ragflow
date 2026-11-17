package search

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"reflect"
	"strings"
	"testing"
)

func hitsOf(hits []Hit) Walk {
	return func(yield func(Hit, error) bool) {
		for _, hit := range hits {
			if !yield(hit, nil) {
				return
			}
		}
	}
}
func normalizeResult(value any) {
	switch v := value.(type) {
	case map[string]any:
		delete(v, "elapsed_ms")
		// Display identifiers are derived from Go's source identity encoding.
		if _, ok := v["source_type"]; ok {
			delete(v, "id")
		}
		if kind, ok := v["match_type"]; ok && kind == "parent_text" {
			delete(v, "id")
		}
		for _, child := range v {
			normalizeResult(child)
		}
	case []any:
		for _, child := range v {
			normalizeResult(child)
		}
	}
}
func firstDifference(path string, a, b any) string {
	if reflect.DeepEqual(a, b) {
		return ""
	}
	switch a := a.(type) {
	case map[string]any:
		other, ok := b.(map[string]any)
		if !ok {
			break
		}
		for _, key := range sortedKeys(a) {
			if diff := firstDifference(path+"."+key, a[key], other[key]); diff != "" {
				return diff
			}
		}
	case []any:
		other, ok := b.([]any)
		if !ok || len(a) != len(other) {
			break
		}
		for i := range a {
			if diff := firstDifference(fmt.Sprintf("%s[%d]", path, i), a[i], other[i]); diff != "" {
				return diff
			}
		}
	}
	return fmt.Sprintf("%s: got %v; want %v", path, a, b)
}
func TestSearchRegression(t *testing.T) {
	data, err := os.ReadFile("../test/fixtures/search.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Name, Kind string
		Hits       []Hit
		Documents  Documents
		Request    Request
		Expected   any
	}
	if err := json.Unmarshal(data, &cases); err != nil {
		t.Fatal(err)
	}
	for _, test := range cases {
		t.Run(test.Kind+"/"+test.Name, func(t *testing.T) {
			var result any
			var err error
			if test.Kind == "keyword" {
				result, err = Keyword(t.Context(), hitsOf(test.Hits), test.Documents, test.Request)
			} else {
				result, err = Structured(t.Context(), hitsOf(test.Hits), test.Documents, test.Request)
			}
			if err != nil {
				t.Fatal(err)
			}
			encoded, _ := json.Marshal(result)
			var got any
			if err := json.Unmarshal(encoded, &got); err != nil {
				t.Fatal(err)
			}
			normalizeResult(got)
			normalizeResult(test.Expected)
			if diff := firstDifference("result", got, test.Expected); diff != "" {
				t.Fatal(diff)
			}
		})
	}
}
func TestRequestValidation(t *testing.T) {
	for _, payload := range []string{
		`null`, `[]`, `{"dataset_ids":[],"question":"x"}`,
		`{"dataset_ids":["kb"],"question":"x","page":true}`,
		`{"dataset_ids":["kb"],"question":"x","page":9223372036854775807}`,
		`{"dataset_ids":["kb"],"question":"x","case_sensitive":null}`,
		`{"dataset_ids":["kb"],"question":"x","metadata_condition":{"x":1}}`,
	} {
		if _, err := ParseRequest([]byte(payload), false); err == nil {
			t.Errorf("accepted invalid keyword request %s", payload)
		}
	}
	for _, payload := range []string{
		`{"dataset_ids":["kb"],"field_keyword":"x","filters":[]}`,
		`{"dataset_ids":["kb"],"field_keyword":null}`,
		`{"dataset_ids":["kb"],"field_keyword":"x","extra":1}`,
		`{"dataset_ids":["kb"],"filters":[{"field":"x","operator":"gt","value":"1"}]}`,
		`{"dataset_ids":["kb"],"filters":[{"field":"x","operator":"eq","value":"2025-02-30","value_type":"date"}]}`,
		`{"dataset_ids":["kb"],"filters":[{"field":"x","operator":"eq","value":true,"value_type":"number"}]}`,
	} {
		if _, err := ParseRequest([]byte(payload), true); err == nil {
			t.Errorf("accepted invalid structured request %s", payload)
		}
	}
	request, err := ParseRequest([]byte(`{"dataset_ids":["kb","kb"],"filters":[{"field":"金额","operator":"gte","value":9007199254740993,"value_type":"number"}]}`), true)
	if err != nil || len(request.DatasetIDs) != 1 || request.Filters[0].Value != "9007199254740993" {
		t.Fatalf("lost exact numeric request: %+v %v", request, err)
	}
}
func TestCompleteScanAndCancellation(t *testing.T) {
	docs := Documents{}
	hits := []Hit{}
	for i := 0; i < 15003; i++ {
		id := fmt.Sprintf("d%05d", i/3)
		docs[id] = Document{DatasetID: "kb", Name: id}
		hits = append(hits, Hit{ID: fmt.Sprint(i), Source: Source{DocumentID: id, DatasetID: "kb", Content: "命中"}})
	}
	r := Request{Question: "命中", Page: 1501, PageSize: 10, CaseSensitive: true}
	result, err := Keyword(t.Context(), hitsOf(hits), docs, r)
	if err != nil || result.Total != 15003 || len(result.Chunks) != 3 || result.Stats.MatchedDocuments != 5001 {
		t.Fatalf("incomplete scan: total %d docs %d err %v", result.Total, result.Stats.MatchedDocuments, err)
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if result, err := Keyword(ctx, hitsOf(hits), docs, r); err == nil || result.Stats.Complete {
		t.Fatal("cancelled request returned complete data")
	}
	unsorted := []Hit{hits[0], hits[3], hits[1]}
	if _, err := Keyword(t.Context(), hitsOf(unsorted), docs, r); err == nil {
		t.Fatal("ungrouped source accepted")
	}
	over := hits[:1]
	over[0].Source.Content = strings.Repeat("x", 8_000_001)
	if _, err := Keyword(t.Context(), hitsOf(over), docs, r); err == nil {
		t.Fatal("capacity overflow accepted")
	}
}
