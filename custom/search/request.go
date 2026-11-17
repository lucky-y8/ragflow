package search

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"slices"
	"strings"
	"unicode/utf8"
)

// ParseRequest validates the complete request before accessing the index.
func ParseRequest(data []byte, structured bool) (Request, error) {
	r := Request{Page: 1, PageSize: 10, CaseSensitive: true, DocumentIDs: []string{}, Filters: []Filter{}}
	var body map[string]json.RawMessage
	if err := json.Unmarshal(data, &body); err != nil || body == nil {
		return r, errors.New("Request must be a JSON object.")
	}
	allowed := []string{"dataset_ids", "document_ids", "page", "page_size", "case_sensitive", "field_keyword", "field_keywords", "filters"}
	if structured {
		for k := range body {
			if !slices.Contains(allowed, k) {
				return r, errors.New("Unsupported structured search request fields.")
			}
		}
	}
	decode := func(key string, target any) error {
		raw, ok := body[key]
		if !ok {
			return nil
		}
		if bytes.Equal(bytes.TrimSpace(raw), []byte("null")) {
			return fmt.Errorf("%s must not be null.", key)
		}
		if err := json.Unmarshal(raw, target); err != nil {
			return fmt.Errorf("Invalid %s.", key)
		}
		return nil
	}
	for key, target := range map[string]any{"dataset_ids": &r.DatasetIDs, "document_ids": &r.DocumentIDs, "page": &r.Page, "page_size": &r.PageSize, "case_sensitive": &r.CaseSensitive} {
		if err := decode(key, target); err != nil {
			return r, err
		}
	}
	if len(r.DatasetIDs) == 0 || !validIDs(r.DatasetIDs) {
		return r, errors.New("dataset_ids must be a non-empty array of non-empty strings.")
	}
	if !validIDs(r.DocumentIDs) {
		return r, errors.New("document_ids must be an array of non-empty strings.")
	}
	// Bound arithmetic, not the size of the searchable index.
	if r.Page < 1 || r.PageSize < 1 || r.PageSize > 100 || r.Page > math.MaxInt/r.PageSize {
		return r, errors.New("page must be a positive integer and page_size must be an integer from 1 to 100.")
	}
	r.DatasetIDs = unique(r.DatasetIDs)
	r.DocumentIDs = unique(r.DocumentIDs)
	if !structured {
		_, hasQuestion := body["question"]
		_, hasKeywords := body["keywords"]
		if hasQuestion == hasKeywords {
			return r, errors.New("Provide either question or keywords, but not both.")
		}
		if hasQuestion {
			if err := decode("question", &r.Question); err != nil {
				return r, err
			}
			if strings.TrimSpace(r.Question) == "" || utf8.RuneCountInString(r.Question) > 256 {
				return r, errors.New("question must contain 1 to 256 characters.")
			}
			r.Question = strings.TrimSpace(r.Question)
		} else {
			if err := decode("keywords", &r.Keywords); err != nil {
				return r, err
			}
			var err error
			r.Keywords, err = normalizeKeywords(r.Keywords, 256, r.CaseSensitive)
			if err != nil {
				return r, err
			}
		}
		r.MatchMode = "any"
		if err := decode("match_mode", &r.MatchMode); err != nil {
			return r, err
		}
		if r.MatchMode != "any" && r.MatchMode != "all" {
			return r, errors.New("match_mode must be any or all.")
		}
		for _, key := range []string{"meta_data_filter", "metadata_condition"} {
			if raw, ok := body[key]; ok && string(raw) != "null" && string(raw) != "{}" && string(raw) != "[]" && string(raw) != "false" {
				return r, errors.New("Keyword search does not support metadata filters. Use document_ids to limit the scope.")
			}
		}
		return r, nil
	}
	_, hasKeyword := body["field_keyword"]
	_, hasKeywords := body["field_keywords"]
	_, hasFilters := body["filters"]
	choices := 0
	for _, present := range []bool{hasKeyword, hasKeywords, hasFilters} {
		if present {
			choices++
		}
	}
	if choices != 1 {
		return r, errors.New("Provide exactly one of field_keyword, field_keywords, or filters.")
	}
	if hasKeyword {
		var keyword string
		if err := decode("field_keyword", &keyword); err != nil {
			return r, err
		}
		keyword = strings.TrimSpace(keyword)
		if n := utf8.RuneCountInString(keyword); n < 1 || n > 128 {
			return r, errors.New("field_keyword must contain 1 to 128 characters.")
		}
		r.FieldKeyword = &keyword
	} else if hasKeywords {
		if err := decode("field_keywords", &r.FieldKeywords); err != nil {
			return r, err
		}
		var err error
		r.FieldKeywords, err = normalizeKeywords(r.FieldKeywords, 128, r.CaseSensitive)
		if err != nil {
			return r, err
		}
	} else {
		var filters []map[string]json.RawMessage
		if err := decode("filters", &filters); err != nil {
			return r, err
		}
		if len(filters) < 1 || len(filters) > 20 {
			return r, errors.New("filters must contain 1 to 20 field conditions.")
		}
		for _, raw := range filters {
			f := Filter{ValueType: "string"}
			if len(raw) < 3 || len(raw) > 4 {
				return r, errors.New("Each filter must contain field, operator, value, and optionally value_type.")
			}
			for key := range raw {
				if !slices.Contains([]string{"field", "operator", "value", "value_type"}, key) {
					return r, errors.New("Unsupported filter field.")
				}
			}
			for key, target := range map[string]*string{"field": &f.Field, "operator": &f.Operator, "value_type": &f.ValueType} {
				value, ok := raw[key]
				if !ok && key == "value_type" {
					continue
				}
				if !ok || string(value) == "null" || json.Unmarshal(value, target) != nil {
					return r, fmt.Errorf("Invalid filter %s.", key)
				}
			}
			f.Field = strings.TrimSpace(f.Field)
			if n := utf8.RuneCountInString(f.Field); n < 1 || n > 128 {
				return r, errors.New("field must contain 1 to 128 characters.")
			}
			if !slices.Contains([]string{"string", "number", "date"}, f.ValueType) {
				return r, errors.New("value_type must be string, number, or date.")
			}
			if !slices.Contains([]string{"eq", "contains", "gt", "gte", "lt", "lte"}, f.Operator) {
				return r, errors.New("Invalid filter operator.")
			}
			if (f.Operator == "contains" && f.ValueType != "string") || (f.Operator != "eq" && f.Operator != "contains" && f.ValueType == "string") {
				return r, errors.New("The operator does not support this value_type.")
			}
			value, ok := raw["value"]
			if !ok || string(value) == "null" {
				return r, errors.New("Invalid filter value.")
			}
			if err := json.Unmarshal(value, &f.Value); err != nil {
				var number json.Number
				if f.ValueType != "number" || json.Unmarshal(value, &number) != nil {
					return r, errors.New("Numeric JSON values require value_type number.")
				}
				f.Value = number.String()
			}
			f.Value = strings.TrimSpace(f.Value)
			if n := utf8.RuneCountInString(f.Value); n < 1 || n > 2048 {
				return r, errors.New("value must contain 1 to 2048 characters.")
			}
			if _, err := parseValue(f.Value, f.ValueType); err != nil {
				return r, errors.New("A filter value is invalid for its value_type. Use a plain decimal or a valid supported calendar date.")
			}
			r.Filters = append(r.Filters, f)
		}
	}
	return r, nil
}

func normalizeKeywords(values []string, maxLength int, sensitive bool) ([]string, error) {
	if len(values) < 1 || len(values) > 20 {
		return nil, errors.New("Keywords must contain 1 to 20 strings.")
	}
	result := []string{}
	for _, value := range values {
		value = strings.TrimSpace(value)
		if n := utf8.RuneCountInString(value); n < 1 || n > maxLength {
			return nil, fmt.Errorf("Each keyword must contain 1 to %d characters.", maxLength)
		}
		duplicate := slices.ContainsFunc(result, func(existing string) bool {
			return existing == value || (!sensitive && strings.EqualFold(existing, value))
		})
		if !duplicate {
			result = append(result, value)
		}
	}
	return result, nil
}

func (r Request) keywordTerms() []string {
	if len(r.Keywords) > 0 {
		return r.Keywords
	}
	return []string{r.Question}
}

func (r Request) fieldTerms() []string {
	if len(r.FieldKeywords) > 0 {
		return r.FieldKeywords
	}
	if r.FieldKeyword != nil {
		return []string{*r.FieldKeyword}
	}
	return nil
}
func validIDs(ids []string) bool {
	for _, id := range ids {
		if strings.TrimSpace(id) == "" {
			return false
		}
	}
	return true
}
func unique(values []string) []string {
	out := []string{}
	seen := map[string]bool{}
	for _, v := range values {
		if !seen[v] {
			seen[v] = true
			out = append(out, v)
		}
	}
	return out
}
