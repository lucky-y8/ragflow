package related

import (
	"bytes"
	"context"
	"os"
	"reflect"
	"testing"

	"github.com/xuri/excelize/v2"
)

func TestReadAllNonemptySheets(t *testing.T) {
	book := excelize.NewFile()
	defer book.Close()
	for _, name := range []string{"空表", "只有表头", "第二张表", "隐藏表"} {
		if _, err := book.NewSheet(name); err != nil {
			t.Fatal(err)
		}
	}
	rows := [][]any{{"合同编号", "金额", "金额", ""}, {"00123", "12.50", "7", "原始文本"}, {"", "", "", ""}, {"00234", 0, false, ""}}
	for i, row := range rows {
		cell, _ := excelize.CoordinatesToCellName(1, i+1)
		if err := book.SetSheetRow("Sheet1", cell, &row); err != nil {
			t.Fatal(err)
		}
	}
	book.SetCellValue("只有表头", "A1", "编号")
	book.SetCellValue("第二张表", "A1", "供应商")
	book.SetCellValue("第二张表", "A2", "甲公司")
	book.SetCellValue("隐藏表", "A1", "备注")
	book.SetCellValue("隐藏表", "A2", "也要返回")
	book.SetSheetVisible("隐藏表", false)
	buffer, err := book.WriteToBuffer()
	if err != nil {
		t.Fatal(err)
	}
	sheets, err := Read(t.Context(), "50000309266600000100_清单.XLSX", buffer.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	if len(sheets) != 3 || len(sheets[0].Rows) != 2 {
		t.Fatalf("unexpected sheets %+v", sheets)
	}
	want := map[string]string{"合同编号": "00123", "金额": "12.50", "金额__2": "7", "列4": "原始文本"}
	if !reflect.DeepEqual(sheets[0].Rows[0], want) {
		t.Fatalf("got %+v want %+v", sheets[0].Rows[0], want)
	}
	if sheets[1].Name != "第二张表" || sheets[2].Name != "隐藏表" {
		t.Fatalf("missing sheet %+v", sheets)
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if _, err := Read(ctx, "x.xlsx", buffer.Bytes()); err == nil {
		t.Fatal("cancelled read accepted")
	}
}
func TestReadBIFFWorkbook(t *testing.T) {
	data, err := os.ReadFile("../test/fixtures/multisheet.xls")
	if err != nil {
		t.Fatal(err)
	}
	sheets, err := Read(t.Context(), "multiple.xls", data)
	if err != nil {
		t.Fatal(err)
	}
	if len(sheets) < 2 {
		t.Fatalf("lost XLS sheets: %+v", sheets)
	}
	for _, sheet := range sheets {
		if len(sheet.Rows) == 0 {
			t.Fatal("empty sheet returned")
		}
	}
}
func TestMalformedAndOversizedWorkbooks(t *testing.T) {
	for _, name := range []string{"x.xlsx", "x.xls", "x.csv"} {
		if _, err := Read(t.Context(), name, []byte("not an Excel workbook")); err == nil {
			t.Fatalf("accepted %s", name)
		}
	}
	if _, err := Read(t.Context(), "x.xlsx", bytes.Repeat([]byte("x"), MaxFileBytes+1)); err == nil {
		t.Fatal("size limit missing")
	}
	capacity := budget{cells: maxCells}
	if capacity.add([]string{"x"}) == nil {
		t.Fatal("cell limit missing")
	}
}
