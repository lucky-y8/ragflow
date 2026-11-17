# XLS regression fixture

`multisheet.xls` is the small BIFF workbook from
[go-excel-reader v0.3.0](https://github.com/jloor/go-excel-reader/tree/v0.3.0/testdata),
the XLS reader already pinned in the repository's go.mod. It verifies that sheet
iteration reads multiple actual .xls sheets rather than treating XLS as XLSX.
See LICENSE for its MIT license.
