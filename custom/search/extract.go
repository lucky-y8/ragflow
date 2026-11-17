package search

import (
	"errors"
	"fmt"
	"regexp"
	"slices"
	"sort"
	"strings"
	"unicode/utf8"
)

var pairPattern = regexp.MustCompile(`^([^:：\r\n]{1,128})[:：]\s*(.*)$`)
var markupPattern = regexp.MustCompile(`</?[a-zA-Z][^>]*>`)
var blockPattern = regexp.MustCompile("\\r?\\n[ \\t]*\\r?\\n")
var inlineFormPattern = regexp.MustCompile(`^[ \t]*[^\s:：]{1,128}(?:[ \t]*[:：][ \t]*|[ \t]+)\S[^\r\n]*$`)

func intPointer(value int) *int { return &value }
func nonempty(values []string) bool {
	for _, v := range values {
		if strings.TrimSpace(v) != "" {
			return true
		}
	}
	return false
}
func recordFields(headers, values []string, limits map[string]bool, table bool) (map[string]string, []string) {
	fields := map[string]string{}
	order := []string{}
	if len(headers) == 0 || len(headers) > 256 || len(headers) != len(values) {
		if table {
			limits["ambiguous_table"] = true
		}
		return nil, nil
	}
	counts := map[string]int{}
	for _, h := range headers {
		counts[strings.TrimSpace(h)]++
	}
	for i, h := range headers {
		h = strings.TrimSpace(h)
		n := utf8.RuneCountInString(h)
		if n < 1 || n > 128 || counts[h] > 1 {
			if table {
				limits["ambiguous_table"] = true
				continue
			}
			return nil, nil
		}
		fields[h] = strings.TrimSpace(values[i])
		order = append(order, h)
	}
	if len(fields) == 0 {
		return nil, nil
	}
	return fields, order
}
func appendRecord(records *[]Record, record Record) error {
	if len(*records) >= 100_000 {
		return errors.New("A document exceeds the structured record limit. No partial results were returned.")
	}
	*records = append(*records, record)
	return nil
}
func baseRecord(s segment, identity, kind string) Record {
	return Record{identity: identity, SourceType: kind, SourceChunkIDs: childIDs(s, 0, len(s.text)), Positions: positions(s.hit.Source)}
}
func excelRecords(segments []segment, limits map[string]bool, check checkProgress) ([]Record, error) {
	type rowKey struct{ sheet, row int }
	rows := map[rowKey]map[int]string{}
	chunks := map[rowKey]map[string]bool{}
	for _, s := range segments {
		if s.kind != "excel_cells" {
			continue
		}
		if err := check(); err != nil {
			return nil, err
		}
		for _, u := range s.units {
			if !u.located {
				limits["conflicting_cell_values"] = true
				return []Record{}, nil
			}
			key := rowKey{u.sheet, u.row}
			if rows[key] == nil {
				rows[key] = map[int]string{}
				chunks[key] = map[string]bool{}
			}
			rows[key][u.column] = s.text[u.start:u.end]
			chunks[key][s.hit.ID] = true
		}
	}
	keys := []rowKey{}
	for key := range rows {
		if key.row != 1 {
			keys = append(keys, key)
		}
	}
	sort.Slice(keys, func(i, j int) bool {
		if keys[i].sheet != keys[j].sheet {
			return keys[i].sheet < keys[j].sheet
		}
		return keys[i].row < keys[j].row
	})
	records := []Record{}
	for _, key := range keys {
		if err := check(); err != nil {
			return nil, err
		}
		header := rows[rowKey{key.sheet, 1}]
		cells := rows[key]
		headers, values := []string{}, []string{}
		valid := len(header) == len(cells) && len(header) > 0
		for i := 1; i <= len(header); i++ {
			h, ok1 := header[i]
			v, ok2 := cells[i]
			valid = valid && ok1 && ok2
			headers = append(headers, h)
			values = append(values, v)
		}
		if !valid {
			limits["ambiguous_table"] = true
			continue
		}
		fields, order := recordFields(headers, values, limits, true)
		if fields == nil {
			limits["ambiguous_table"] = true
			continue
		}
		if !nonemptyMap(fields) {
			continue
		}
		r := Record{identity: fmt.Sprintf("excel:%d:%d", key.sheet, key.row), Fields: fields, fieldOrder: order, SourceType: "excel_row", SourceChunkIDs: sortedKeys(chunks[key]), Positions: [][]int{{key.sheet, key.row, key.row, 1, len(header)}}, SheetIndex: intPointer(key.sheet), RowNumber: intPointer(key.row)}
		if err := appendRecord(&records, r); err != nil {
			return nil, err
		}
	}
	return records, nil
}
func nonemptyMap(fields map[string]string) bool {
	for _, value := range fields {
		if value != "" {
			return true
		}
	}
	return false
}
func textRecords(s segment, limits map[string]bool, check checkProgress) ([]Record, error) {
	records := []Record{}
	cursor := 0
	for index, block := range blockPattern.Split(s.text, -1) {
		if err := check(); err != nil {
			return nil, err
		}
		start := strings.Index(s.text[cursor:], block) + cursor
		cursor = start + len(block)
		if strings.TrimSpace(block) == "" {
			continue
		}
		headers, values := []string{}, []string{}
		valid := true
		for _, line := range strings.Split(strings.ReplaceAll(block, "\r\n", "\n"), "\n") {
			line = strings.TrimSpace(line)
			if line == "" {
				continue
			}
			pair := pairPattern.FindStringSubmatch(line)
			if pair == nil {
				valid = false
				break
			}
			headers = append(headers, pair[1])
			values = append(values, pair[2])
		}
		if !valid || len(headers) == 0 {
			limits["unrecognized_text"] = true
			continue
		}
		fields, order := recordFields(headers, values, limits, false)
		if fields == nil {
			limits["ambiguous_key_value_block"] = true
			continue
		}
		r := baseRecord(s, fmt.Sprintf("%s:block:%d", segmentID(s), index+1), "key_value_block")
		r.Fields = fields
		r.fieldOrder = order
		r.BlockIndex = intPointer(index + 1)
		if ids := childIDs(s, start, cursor); len(ids) > 0 {
			r.SourceChunkIDs = ids
		}
		if err := appendRecord(&records, r); err != nil {
			return nil, err
		}
	}
	return records, nil
}
func isRowForm(t table) bool {
	if len(t.rows) == 0 || len(t.rows[0]) == 0 || t.widths[0] < 2 || !t.safe[0] || strings.TrimSpace(t.rows[0][0]) == "" || nonempty(t.rows[0][1:]) {
		return false
	}
	labels := 0
	for i, row := range t.rows[1:] {
		if !t.safe[i+1] || len(row) < 2 || t.widths[i+1] != t.widths[0] {
			continue
		}
		n := utf8.RuneCountInString(strings.TrimSpace(row[0]))
		if n >= 1 && n <= 128 && nonempty(row[1:]) {
			labels++
			if labels >= 2 {
				return true
			}
		}
	}
	return false
}
func isInlineForm(t table) bool {
	if len(t.rows) == 0 {
		return false
	}
	for _, row := range t.rows {
		if len(row) != 1 {
			return false
		}
	}
	return inlineFormPattern.MatchString(t.rows[0][0])
}
func rowFormRecords(t table, keywords []string, sensitive bool, s segment, tableIndex int, limits map[string]bool, check checkProgress) ([]Record, error) {
	records := []Record{}
	width := t.widths[0]
	for index, row := range t.rows {
		if err := check(); err != nil {
			return nil, err
		}
		if !t.safe[index] || t.widths[index] != width {
			limits["ambiguous_table"] = true
			continue
		}
		if len(row) < 2 || !nonempty(row[1:]) {
			continue
		}
		field := strings.TrimSpace(strings.TrimRight(strings.TrimSpace(row[0]), ":："))
		if !slices.ContainsFunc(keywords, func(keyword string) bool { return fold(field, sensitive) == fold(keyword, sensitive) }) {
			continue
		}
		columns := map[int]int{}
		parts := []string{}
		ambiguous := false
		column := 0
		for cell, value := range row {
			end := column + t.colspans[index][cell]
			if cell > 0 && strings.TrimSpace(value) != "" {
				columns[column] = end
				parts = append(parts, strings.TrimSpace(value))
			}
			column = end
		}
		if len(columns) == 0 {
			continue
		}
		for _, end := range columns {
			if _, adjacent := columns[end]; adjacent {
				ambiguous = true
			}
		}
		if ambiguous {
			limits["ambiguous_table"] = true
			continue
		}
		for next := index + 1; next < len(t.rows); next++ {
			if err := check(); err != nil {
				return nil, err
			}
			continuation := t.rows[next]
			if len(continuation) == 0 || strings.TrimSpace(continuation[0]) != "" || !nonempty(continuation) {
				break
			}
			if !t.safe[next] || t.widths[next] != width {
				ambiguous = true
			}
			column := 0
			for cell, value := range continuation {
				end := column + t.colspans[next][cell]
				if strings.TrimSpace(value) != "" {
					if columns[column] != end {
						ambiguous = true
					}
					parts = append(parts, strings.TrimSpace(value))
				}
				column = end
			}
			if ambiguous {
				limits["ambiguous_table"] = true
				break
			}
		}
		if ambiguous {
			continue
		}
		r := baseRecord(s, fmt.Sprintf("%s:table:%d:row:%d:field:%s", segmentID(s), tableIndex, index+1, field), "key_value_block")
		r.Fields = map[string]string{field: strings.Join(parts, "\n")}
		r.fieldOrder = []string{field}
		r.TableIndex = intPointer(tableIndex)
		r.RowNumber = intPointer(index + 1)
		if err := appendRecord(&records, r); err != nil {
			return nil, err
		}
	}
	return records, nil
}
func inlineRecords(t table, pattern *regexp.Regexp, s segment, tableIndex int, check checkProgress) ([]Record, error) {
	records := []Record{}
	for index, row := range t.rows {
		if err := check(); err != nil {
			return nil, err
		}
		if !t.safe[index] {
			continue
		}
		match := pattern.FindStringSubmatch(row[0])
		if match == nil {
			continue
		}
		field, value := match[1], strings.TrimSpace(match[2])
		r := baseRecord(s, fmt.Sprintf("%s:table:%d:row:%d:field:%s", segmentID(s), tableIndex, index+1, field), "key_value_block")
		r.Fields = map[string]string{field: value}
		r.fieldOrder = []string{field}
		r.TableIndex = intPointer(tableIndex)
		r.RowNumber = intPointer(index + 1)
		if err := appendRecord(&records, r); err != nil {
			return nil, err
		}
	}
	return records, nil
}
func extractRecords(hits []Hit, doc Document, check checkProgress, keywords []string, sensitive bool) ([]Record, []string, error) {
	segments, limits, err := prepareDocument(hits, doc, check)
	if err != nil {
		return nil, nil, err
	}
	records, err := excelRecords(segments, limits, check)
	if err != nil {
		return nil, nil, err
	}
	var inline *regexp.Regexp
	if len(keywords) > 0 {
		terms := slices.Clone(keywords)
		// Prefer the full longer field label when one label prefixes another.
		sort.SliceStable(terms, func(i, j int) bool { return len(terms[i]) > len(terms[j]) })
		for i, term := range terms {
			terms[i] = regexp.QuoteMeta(term)
		}
		pattern := `^[ \t]*(` + strings.Join(terms, "|") + `)(?:[ \t]*[:：][ \t]*|[ \t]+)(\S[^\r\n]*)[ \t]*$`
		if !sensitive {
			pattern = "(?i)" + pattern
		}
		inline = regexp.MustCompile(pattern)
	}
	for _, s := range segments {
		if err := check(); err != nil {
			return nil, nil, err
		}
		if s.kind == "excel_cells" {
			continue
		}
		if isExcel(doc) {
			limits["missing_excel_coordinates"] = true
			continue
		}
		if tablePattern.MatchString(s.text) {
			parsed := parseTables(s.text, false)
			if !parsed.valid || len(parsed.items) == 0 {
				limits["ambiguous_table"] = true
			}
			if !parsed.wellFormed || len(parsed.items) == 0 {
				continue
			}
			if parsed.outsideText {
				limits["unrecognized_text"] = true
			}
			for index, t := range parsed.items {
				var rows []Record
				switch {
				case isRowForm(t):
					if len(keywords) == 0 {
						limits["unrecognized_text"] = true
					} else {
						rows, err = rowFormRecords(t, keywords, sensitive, s, index+1, limits, check)
					}
				case !t.explicitHeader && isInlineForm(t):
					if t.hasColspan {
						limits["ambiguous_table"] = true
						continue
					}
					if inline == nil {
						limits["unrecognized_text"] = true
					} else {
						rows, err = inlineRecords(t, inline, s, index+1, check)
					}
				default:
					if !parsed.valid || t.hasColspan {
						limits["ambiguous_table"] = true
						continue
					}
					if len(t.rows) < 2 {
						limits["ambiguous_table"] = true
						continue
					}
					for rowIndex, values := range t.rows[1:] {
						if err := check(); err != nil {
							return nil, nil, err
						}
						fields, order := recordFields(t.rows[0], values, limits, true)
						if fields == nil {
							limits["ambiguous_table"] = true
							continue
						}
						if !nonemptyMap(fields) {
							continue
						}
						r := baseRecord(s, fmt.Sprintf("%s:table:%d:row:%d", segmentID(s), index+1, rowIndex+2), "table_row")
						r.Fields = fields
						r.fieldOrder = order
						r.TableIndex = intPointer(index + 1)
						r.RowNumber = intPointer(rowIndex + 2)
						if err := appendRecord(&records, r); err != nil {
							return nil, nil, err
						}
					}
				}
				if err != nil {
					return nil, nil, err
				}
				for _, r := range rows {
					if err := appendRecord(&records, r); err != nil {
						return nil, nil, err
					}
				}
			}
		} else if markupPattern.MatchString(s.text) {
			limits["unsupported_markup"] = true
		} else {
			rows, err := textRecords(s, limits, check)
			if err != nil {
				return nil, nil, err
			}
			for _, r := range rows {
				if err := appendRecord(&records, r); err != nil {
					return nil, nil, err
				}
			}
		}
	}
	return records, sortedKeys(limits), nil
}

// fieldOrder is retained separately because JSON maps do not preserve source column order.
func matchingFields(record Record, keywords []string, sensitive bool) []string {
	fields := []string{}
	for _, field := range record.fieldOrder {
		if slices.ContainsFunc(keywords, func(keyword string) bool { return strings.Contains(fold(field, sensitive), fold(keyword, sensitive)) }) {
			fields = append(fields, field)
		}
	}
	return slices.Clip(fields)
}
