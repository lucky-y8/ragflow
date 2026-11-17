// Package index scans Elasticsearch source text without retrieval candidate limits.
package index

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"

	"ragflow/custom/search"
)

type Client struct {
	URL      string
	Username string
	Password string
	HTTP     *http.Client
}
type page struct {
	Cursor   string `json:"_scroll_id"`
	TimedOut bool   `json:"timed_out"`
	Shards   struct {
		Failed int `json:"failed"`
	} `json:"_shards"`
	Hits *struct {
		Hits []search.Hit `json:"hits"`
	} `json:"hits"`
}

func scopeQuery(documents search.Documents) map[string]any {
	grouped := map[string][]string{}
	for id, doc := range documents {
		grouped[doc.DatasetID] = append(grouped[doc.DatasetID], id)
	}
	datasets := []string{}
	for id := range grouped {
		datasets = append(datasets, id)
	}
	sort.Strings(datasets)
	scopes := []any{}
	for _, dataset := range datasets {
		ids := grouped[dataset]
		sort.Strings(ids)
		for start := 0; start < len(ids); start += 10000 {
			scopes = append(scopes, map[string]any{"bool": map[string]any{"filter": []any{map[string]any{"term": map[string]any{"kb_id": dataset}}, map[string]any{"terms": map[string]any{"doc_id": ids[start:min(start+10000, len(ids))]}}}}})
		}
	}
	return map[string]any{"bool": map[string]any{
		"filter":   []any{map[string]any{"bool": map[string]any{"should": scopes, "minimum_should_match": 1}}},
		"must_not": []any{map[string]any{"range": map[string]any{"available_int": map[string]any{"lt": 1}}}, map[string]any{"exists": map[string]any{"field": "knowledge_graph_kwd"}}, map[string]any{"exists": map[string]any{"field": "compile_kwd"}}},
	}}
}
func (c *Client) request(ctx context.Context, method, path string, body any, result any) error {
	data, err := json.Marshal(body)
	if err != nil {
		return err
	}
	requestCtx, cancel := context.WithTimeout(ctx, 120*time.Second)
	defer cancel()
	request, err := http.NewRequestWithContext(requestCtx, method, strings.TrimRight(c.URL, "/")+path, bytes.NewReader(data))
	if err != nil {
		return errors.New("Invalid Elasticsearch connection configuration.")
	}
	request.Header.Set("Content-Type", "application/json")
	if c.Username != "" || c.Password != "" {
		request.SetBasicAuth(c.Username, c.Password)
	}
	client := c.HTTP
	if client == nil {
		client = http.DefaultClient
	}
	response, err := client.Do(request)
	if err != nil {
		if ctx.Err() != nil {
			return ctx.Err()
		}
		return errors.New("Unable to read Elasticsearch. No partial results were returned.")
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return fmt.Errorf("Elasticsearch returned HTTP %d. No partial results were returned.", response.StatusCode)
	}
	if result == nil {
		_, err = io.Copy(io.Discard, io.LimitReader(response.Body, 1<<20))
		return err
	}
	decoder := json.NewDecoder(io.LimitReader(response.Body, (64<<20)+1))
	if err := decoder.Decode(result); err != nil {
		return errors.New("Invalid or oversized Elasticsearch response. No partial results were returned.")
	}
	var trailing any
	if err := decoder.Decode(&trailing); err != io.EOF {
		return errors.New("Invalid Elasticsearch response. No partial results were returned.")
	}
	return nil
}

// Scan releases its scroll even if iteration stops early or the request is cancelled.
func (c *Client) Scan(ctx context.Context, indices []string, documents search.Documents) search.Walk {
	return func(yield func(search.Hit, error) bool) {
		if len(documents) == 0 {
			return
		}
		if len(indices) == 0 {
			yield(search.Hit{}, errors.New("Missing authorized index scope."))
			return
		}
		cursor := ""
		defer func() {
			if cursor != "" {
				cleanup, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
				defer cancel()
				_ = c.request(cleanup, http.MethodDelete, "/_search/scroll", map[string]any{"scroll_id": []string{cursor}}, nil)
			}
		}()
		body := map[string]any{"size": 500, "query": scopeQuery(documents), "sort": []any{map[string]any{"doc_id": "asc"}, map[string]any{"id": map[string]any{"order": "asc", "unmapped_type": "keyword"}}, "_doc"},
			"_source": []string{"doc_id", "kb_id", "content_with_weight", "available_int", "position_int", "important_kwd", "img_id", "mom_id", "mom_with_weight", "mom", "knowledge_graph_kwd", "compile_kwd"}}
		path := "/" + url.PathEscape(strings.Join(indices, ",")) + "/_search?scroll=2m&allow_partial_search_results=false"
		for {
			response := page{}
			err := c.request(ctx, http.MethodPost, path, body, &response)
			if response.Cursor != "" {
				cursor = response.Cursor
			}
			if err != nil {
				yield(search.Hit{}, err)
				return
			}
			if response.TimedOut || response.Shards.Failed > 0 {
				yield(search.Hit{}, errors.New("The index query timed out or some shards are unavailable. Complete counts cannot be produced."))
				return
			}
			if response.Hits == nil || response.Hits.Hits == nil {
				yield(search.Hit{}, errors.New("Missing Elasticsearch hits. Complete counts cannot be produced."))
				return
			}
			if len(response.Hits.Hits) == 0 {
				return
			}
			if cursor == "" {
				yield(search.Hit{}, errors.New("The index did not return a scroll cursor for complete traversal."))
				return
			}
			for _, hit := range response.Hits.Hits {
				if !yield(hit, nil) {
					return
				}
			}
			path = "/_search/scroll"
			body = map[string]any{"scroll_id": cursor, "scroll": "2m"}
		}
	}
}
