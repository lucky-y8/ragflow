package search

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"regexp"
	"slices"
	"sort"
	"strings"
)

var tablePattern = regexp.MustCompile(`(?i)<table\b`)

type unit struct {
	start, end         int
	key                string
	sheet, row, column int
	located            bool
}
type childSpan struct {
	start, end int
	id         string
}
type segment struct {
	hit      Hit
	text     string
	units    []unit
	children []childSpan
	kind     string
}

func sortedKeys[V any](m map[string]V) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}
func digest(text string, n int) string {
	sum := sha256.Sum256([]byte(text))
	return hex.EncodeToString(sum[:])[:n]
}
func positions(source Source) [][]int {
	if source.Positions == nil {
		return [][]int{}
	}
	return source.Positions
}
func isExcel(doc Document) bool {
	name := strings.ToLower(doc.Name)
	return strings.HasSuffix(name, ".xlsx") || strings.HasSuffix(name, ".xls")
}
func excelSegment(hit Hit, doc Document) *segment {
	p := hit.Source.Positions
	if !isExcel(doc) || len(p) != 1 || len(p[0]) != 5 {
		return nil
	}
	sheet, first, last, left, right := p[0][0], p[0][1], p[0][2], p[0][3], p[0][4]
	if sheet < 1 || first < 2 || last < first || left != 1 || right < 1 {
		return nil
	}
	parsed := parseTables(hit.Source.Content, true)
	if !parsed.valid || len(parsed.items) != 1 || len(parsed.items[0].rows) != last-first+2 {
		return nil
	}
	s := &segment{hit: hit, kind: "excel_cells"}
	var text strings.Builder
	for r, row := range parsed.items[0].rows {
		tag := "td"
		sourceRow := first + r - 1
		if r == 0 {
			tag = "th"
			sourceRow = 1
		}
		if len(row) == 0 || len(row) > right {
			return nil
		}
		for col, value := range row {
			if parsed.items[0].tags[r][col] != tag {
				return nil
			}
			start := text.Len()
			text.WriteString(value)
			s.units = append(s.units, unit{start: start, end: text.Len(), key: fmt.Sprintf("excel:%d:%d:%d", sheet, sourceRow, col+1), sheet: sheet, row: sourceRow, column: col + 1, located: true})
			if col == len(row)-1 {
				text.WriteByte('\n')
			} else {
				text.WriteByte('\t')
			}
		}
	}
	s.text = text.String()
	s.children = []childSpan{{0, len(s.text), hit.ID}}
	return s
}
func parentKey(hit Hit) (string, string) {
	text := hit.Source.ParentText
	if text == "" {
		text = hit.Source.Parent
	}
	if text == "" || hit.Source.ParentID == "" || len(hit.Source.Positions) == 0 || tablePattern.MatchString(text) {
		return "", ""
	}
	for _, p := range hit.Source.Positions {
		if len(p) != 5 {
			return "", ""
		}
	}
	raw, _ := json.Marshal([]any{hit.Source.ParentID, text, hit.Source.Positions})
	return string(raw), text
}
func parentSegment(key, text string, hits []Hit) *segment {
	children := []childSpan{}
	for _, hit := range hits {
		content := hit.Source.Content
		start := strings.Index(text, content)
		if content == "" || start < 0 || strings.Contains(text[start+1:], content) {
			return nil
		}
		children = append(children, childSpan{start, start + len(content), hit.ID})
	}
	sort.Slice(children, func(i, j int) bool { return children[i].start < children[j].start })
	cursor := 0
	for _, child := range children {
		if child.start != cursor {
			return nil
		}
		cursor = child.end
	}
	if cursor != len(text) {
		return nil
	}
	return &segment{hit: hits[0], text: text, units: []unit{{start: 0, end: len(text), key: "parent:" + digest(key, 64)}}, children: children, kind: "parent_text"}
}
func chunkSegment(hit Hit) segment {
	return segment{hit: hit, text: hit.Source.Content, units: []unit{{start: 0, end: len(hit.Source.Content), key: "chunk:" + hit.ID}}, children: []childSpan{{0, len(hit.Source.Content), hit.ID}}, kind: "chunk_text"}
}
func prepareDocument(hits []Hit, doc Document, check checkProgress) ([]segment, map[string]bool, error) {
	segments := []segment{}
	pending := []Hit{}
	limits := map[string]bool{}
	cells := map[string]string{}
	conflicts := map[string]bool{}
	for _, hit := range hits {
		if err := check(); err != nil {
			return nil, nil, err
		}
		s := excelSegment(hit, doc)
		if s == nil {
			pending = append(pending, hit)
			continue
		}
		segments = append(segments, *s)
		for _, u := range s.units {
			value := s.text[u.start:u.end]
			if old, ok := cells[u.key]; ok && old != value {
				conflicts[u.key] = true
			}
			cells[u.key] = value
		}
	}
	if len(conflicts) > 0 {
		limits["conflicting_cell_values"] = true
		for i := range segments {
			for j := range segments[i].units {
				u := &segments[i].units[j]
				if conflicts[u.key] {
					u.key = "unlocated:" + segments[i].hit.ID + ":" + u.key
					u.located = false
				}
			}
		}
	}
	parents := map[string][]Hit{}
	parentTexts := map[string]string{}
	parentOrder := []string{}
	for _, hit := range pending {
		key, text := parentKey(hit)
		if key == "" {
			segments = append(segments, chunkSegment(hit))
			limits["missing_source_boundaries"] = true
		} else {
			if _, ok := parents[key]; !ok {
				parentOrder = append(parentOrder, key)
			}
			parents[key] = append(parents[key], hit)
			parentTexts[key] = text
		}
	}
	for _, key := range parentOrder {
		if err := check(); err != nil {
			return nil, nil, err
		}
		s := parentSegment(key, parentTexts[key], parents[key])
		if s == nil {
			for _, hit := range parents[key] {
				segments = append(segments, chunkSegment(hit))
			}
			limits["incomplete_parent_coverage"] = true
		} else {
			segments = append(segments, *s)
			limits["between_parent_boundaries"] = true
		}
	}
	slices.SortStableFunc(segments, func(a, b segment) int { return strings.Compare(a.hit.ID, b.hit.ID) })
	return segments, limits, nil
}
func segmentID(s segment) string {
	if s.kind != "parent_text" {
		return s.hit.ID
	}
	return "parent:" + digest(s.hit.Source.DocumentID+":"+s.units[0].key, 24)
}
func childIDs(s segment, start, end int) []string {
	ids := map[string]bool{}
	first := sort.Search(len(s.children), func(i int) bool { return s.children[i].end > start })
	for _, c := range s.children[first:] {
		if c.start >= end {
			break
		}
		if c.start < end && c.end > start {
			ids[c.id] = true
		}
	}
	return sortedKeys(ids)
}
