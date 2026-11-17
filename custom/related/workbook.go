// Package related reads complete nonempty sheets from original Excel workbooks.
package related

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"path/filepath"
	"strings"
	"time"

	excel "github.com/jloor/go-excel-reader"
	"github.com/xuri/excelize/v2"
)

const MaxFileBytes = 32 << 20
const maxCells = 1_000_000
const maxTextBytes = 16 << 20

type Sheet struct {
	Name string              `json:"sheet_name"`
	Rows []map[string]string `json:"rows"`
}
type File struct {
	PDFDocumentID    string  `json:"pdf_document_id"`
	DocumentID       string  `json:"document_id"`
	DocumentName     string  `json:"document_name"`
	InitialRegCertNo string  `json:"initial_reg_cert_no"`
	Sheets           []Sheet `json:"sheets"`
}
type FileError struct {
	PDFDocumentID    string `json:"pdf_document_id"`
	InitialRegCertNo string `json:"initial_reg_cert_no"`
	DocumentID       string `json:"document_id,omitempty"`
	DocumentName     string `json:"document_name,omitempty"`
	Code             string `json:"code"`
	Message          string `json:"message"`
}
type budget struct{ cells, bytes int }

func (b *budget) add(row []string) error {
	b.cells += len(row)
	for _, value := range row {
		b.bytes += len(value)
	}
	if len(row) > 256 || b.cells > maxCells || b.bytes > maxTextBytes {
		return errors.New("Workbook exceeds the row, column or text capacity. No partial workbook was returned.")
	}
	return nil
}
func hasData(row []string) bool {
	for _, value := range row {
		if strings.TrimSpace(value) != "" {
			return true
		}
	}
	return false
}
func makeSheet(name string, rows [][]string) Sheet {
	out := Sheet{Name: name, Rows: []map[string]string{}}
	if len(rows) < 2 {
		return out
	}
	width := 0
	for _, row := range rows {
		width = max(width, len(row))
	}
	headers := make([]string, width)
	used := map[string]bool{}
	for col := range width {
		base := ""
		if col < len(rows[0]) {
			base = strings.TrimSpace(rows[0][col])
		}
		if base == "" {
			base = fmt.Sprintf("列%d", col+1)
		}
		key := base
		for suffix := 2; used[key]; suffix++ {
			key = fmt.Sprintf("%s__%d", base, suffix)
		}
		headers[col] = key
		used[key] = true
	}
	for _, row := range rows[1:] {
		fields := make(map[string]string, width)
		for col, key := range headers {
			value := ""
			if col < len(row) {
				value = row[col]
			}
			fields[key] = value
		}
		out.Rows = append(out.Rows, fields)
	}
	return out
}

// Read returns all nonempty sheets, using the first nonempty row as headers.
// Values stay strings; formulas use their stored values and are never executed.
func Read(ctx context.Context, name string, data []byte) (sheets []Sheet, err error) {
	defer func() {
		if recovered := recover(); recovered != nil {
			sheets = nil
			err = errors.New("Unable to read malformed workbook.")
		}
	}()
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if len(data) == 0 {
		return nil, errors.New("Workbook is empty or missing.")
	}
	if len(data) > MaxFileBytes {
		return nil, errors.New("Workbook exceeds the file size limit.")
	}
	sheets = []Sheet{}
	capacity := budget{}
	switch strings.ToLower(filepath.Ext(name)) {
	case ".xlsx":
		book, err := excelize.OpenReader(bytes.NewReader(data), excelize.Options{UnzipSizeLimit: 128 << 20, UnzipXMLSizeLimit: 16 << 20})
		if err != nil {
			return nil, errors.New("Unable to open XLSX workbook.")
		}
		defer book.Close()
		for _, name := range book.GetSheetList() {
			if err := ctx.Err(); err != nil {
				return nil, err
			}
			iterator, err := book.Rows(name)
			if err != nil {
				return nil, errors.New("Unable to read XLSX sheet.")
			}
			rows := [][]string{}
			for iterator.Next() {
				if err := ctx.Err(); err != nil {
					iterator.Close()
					return nil, err
				}
				row, err := iterator.Columns()
				if err != nil {
					iterator.Close()
					return nil, errors.New("Unable to read XLSX row.")
				}
				if err := capacity.add(row); err != nil {
					iterator.Close()
					return nil, err
				}
				if hasData(row) {
					rows = append(rows, row)
				}
			}
			readErr := iterator.Error()
			closeErr := iterator.Close()
			if readErr != nil || closeErr != nil {
				return nil, errors.New("Unable to finish reading XLSX sheet.")
			}
			sheet := makeSheet(name, rows)
			if len(sheet.Rows) > 0 {
				sheets = append(sheets, sheet)
			}
		}
	case ".xls":
		book, err := excel.OpenXLS(bytes.NewReader(data), excel.WithErrorValues(true))
		if err != nil {
			return nil, errors.New("Unable to open XLS workbook.")
		}
		defer book.Close()
		for book.NextSheet() {
			if err := ctx.Err(); err != nil {
				return nil, err
			}
			rows := [][]string{}
			for book.Read() {
				if err := ctx.Err(); err != nil {
					return nil, err
				}
				if book.FieldCount() > 256 {
					return nil, errors.New("Workbook exceeds the column capacity.")
				}
				row := make([]string, book.FieldCount())
				for col := range row {
					switch value := book.GetValue(col).(type) {
					case nil:
						row[col] = ""
					case time.Time:
						row[col] = value.Format(time.RFC3339)
					default:
						row[col] = fmt.Sprint(value)
					}
				}
				if err := capacity.add(row); err != nil {
					return nil, err
				}
				if hasData(row) {
					rows = append(rows, row)
				}
			}
			if err := book.Err(); err != nil {
				return nil, errors.New("Unable to finish reading XLS sheet.")
			}
			sheet := makeSheet(book.SheetName(), rows)
			if len(sheet.Rows) > 0 {
				sheets = append(sheets, sheet)
			}
		}
		if err := book.Err(); err != nil {
			return nil, errors.New("Unable to finish reading XLS workbook.")
		}
	default:
		return nil, errors.New("Unsupported workbook type.")
	}
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	return sheets, nil
}
