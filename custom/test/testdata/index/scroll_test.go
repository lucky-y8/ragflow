package index

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"ragflow/custom/search"
)

func TestScanReleasesLatestCursor(t *testing.T) {
	var requests, clears atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		user, password, ok := r.BasicAuth()
		if !ok || user != "test-user" || password != "test-password" {
			t.Error("index credentials not forwarded")
		}
		var body map[string]any
		json.NewDecoder(r.Body).Decode(&body)
		if r.Method == http.MethodDelete {
			clears.Add(1)
			if body["scroll_id"].([]any)[0] != "second" {
				t.Error("did not release latest cursor")
			}
			fmt.Fprint(w, `{"succeeded":true}`)
			return
		}
		count := requests.Add(1)
		if count == 1 {
			if r.URL.Query().Get("allow_partial_search_results") != "false" {
				t.Error("partial index responses allowed")
			}
			scope, _ := json.Marshal(body["query"])
			if !strings.Contains(string(scope), "available_int") || !strings.Contains(string(scope), "compile_kwd") {
				t.Error("source filter missing")
			}
			fmt.Fprint(w, `{"_scroll_id":"first","_shards":{"failed":0},"hits":{"hits":[{"_id":"c","_source":{"doc_id":"d","kb_id":"kb","content_with_weight":"text"}}]}}`)
		} else {
			fmt.Fprint(w, `{"_scroll_id":"second","hits":{"hits":[]}}`)
		}
	}))
	defer server.Close()
	client := Client{URL: server.URL, Username: "test-user", Password: "test-password", HTTP: server.Client()}
	count := 0
	for _, err := range client.Scan(t.Context(), []string{"ragflow_tenant"}, search.Documents{"d": {DatasetID: "kb"}}) {
		if err != nil {
			t.Fatal(err)
		}
		count++
	}
	if count != 1 || requests.Load() != 2 || clears.Load() != 1 {
		t.Fatalf("scan %d requests %d clears %d", count, requests.Load(), clears.Load())
	}
}
func TestScanRejectsIncompletePages(t *testing.T) {
	for _, response := range []string{
		`{"_scroll_id":"x","timed_out":true,"hits":{"hits":[]}}`,
		`{"_scroll_id":"x","_shards":{"failed":1},"hits":{"hits":[]}}`,
		`{"hits":{"hits":[{"_id":"x"}]}}`, `{}`, `{"hits":{}}`, `{"hits":{"hits":[]}} junk`,
	} {
		t.Run(response, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.Method == http.MethodDelete {
					fmt.Fprint(w, `{}`)
				} else {
					fmt.Fprint(w, response)
				}
			}))
			defer server.Close()
			client := Client{URL: server.URL}
			failed := false
			for _, err := range client.Scan(t.Context(), []string{"index"}, search.Documents{"d": {DatasetID: "kb"}}) {
				if err != nil {
					failed = true
				}
			}
			if !failed {
				t.Fatal("accepted incomplete scan")
			}
		})
	}
}
func TestScanClearsOnConsumerCancellation(t *testing.T) {
	var cleared atomic.Bool
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodDelete {
			cleared.Store(true)
			fmt.Fprint(w, `{}`)
			return
		}
		fmt.Fprint(w, `{"_scroll_id":"cursor","hits":{"hits":[{"_id":"x"}]}}`)
	}))
	defer server.Close()
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	client := Client{URL: server.URL}
	for _, err := range client.Scan(ctx, []string{"index"}, search.Documents{"d": {DatasetID: "kb"}}) {
		if err != nil {
			t.Fatal(err)
		}
		cancel()
		break
	}
	if !cleared.Load() {
		t.Fatal("cursor leaked after cancellation")
	}
	for _, err := range client.Scan(ctx, []string{"index"}, search.Documents{"d": {DatasetID: "kb"}}) {
		if !errors.Is(err, context.Canceled) {
			t.Fatalf("wrong cancellation error %v", err)
		}
	}
}
func TestScopeKeepsDatasetDocumentPairs(t *testing.T) {
	docs := search.Documents{}
	for i := 0; i < 10001; i++ {
		docs[fmt.Sprint(i)] = search.Document{DatasetID: "a"}
	}
	docs["foreign"] = search.Document{DatasetID: "b"}
	query := scopeQuery(docs)
	scopes := query["bool"].(map[string]any)["filter"].([]any)[0].(map[string]any)["bool"].(map[string]any)["should"].([]any)
	if len(scopes) != 3 {
		t.Fatalf("terms not batched: %d", len(scopes))
	}
	for _, scope := range scopes {
		filter := scope.(map[string]any)["bool"].(map[string]any)["filter"].([]any)
		kb := filter[0].(map[string]any)["term"].(map[string]any)["kb_id"].(string)
		ids := filter[1].(map[string]any)["terms"].(map[string]any)["doc_id"].([]string)
		for _, id := range ids {
			if docs[id].DatasetID != kb {
				t.Fatal("scope pair crossed dataset")
			}
		}
	}
}

func TestLateScanFailureReturnsNoPartialCounts(t *testing.T) {
	var pages, cleared atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodDelete {
			cleared.Add(1)
			fmt.Fprint(w, `{}`)
			return
		}
		if pages.Add(1) == 1 {
			fmt.Fprint(w, `{"_scroll_id":"first","hits":{"hits":[{"_id":"x","_source":{"doc_id":"d","kb_id":"kb","content_with_weight":"word"}}]}}`)
		} else {
			fmt.Fprint(w, `{"_scroll_id":"second","_shards":{"failed":1},"hits":{"hits":[]}}`)
		}
	}))
	defer server.Close()
	client := Client{URL: server.URL}
	docs := search.Documents{"d": {DatasetID: "kb"}}
	result, err := search.Keyword(t.Context(), client.Scan(t.Context(), []string{"index"}, docs), docs, search.Request{Question: "word", Page: 1, PageSize: 10, CaseSensitive: true})
	if err == nil || result.Stats.Complete || result.Total != 0 || cleared.Load() != 1 {
		t.Fatalf("partial counts leaked: %+v err=%v cleared=%d", result, err, cleared.Load())
	}
}

func TestMalformedSourceStillReleasesReturnedCursor(t *testing.T) {
	var cleared atomic.Bool
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodDelete {
			cleared.Store(true)
			fmt.Fprint(w, `{}`)
			return
		}
		fmt.Fprint(w, `{"_scroll_id":"cursor","hits":{"hits":[{"_source":{"available_int":"invalid"}}]}}`)
	}))
	defer server.Close()
	client := Client{URL: server.URL}
	for _, err := range client.Scan(t.Context(), []string{"index"}, search.Documents{"d": {DatasetID: "kb"}}) {
		if err == nil {
			t.Fatal("malformed source accepted")
		}
	}
	if !cleared.Load() {
		t.Fatal("cursor leaked after source decoding failed")
	}
}
