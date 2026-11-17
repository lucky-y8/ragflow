package search

import (
	"io"
	"slices"
	"strconv"
	"strings"

	"golang.org/x/net/html"
)

type table struct {
	rows           [][]string
	tags           [][]string
	colspans       [][]int
	widths         []int
	safe           []bool
	explicitHeader bool
	hasColspan     bool
}
type tables struct {
	items             []table
	valid, wellFormed bool
	outsideText       bool
}

// Tokenize rather than build a DOM: HTML repair would hide ambiguous source structure.
func parseTables(text string, excel bool) tables {
	out := tables{items: []table{}, valid: true, wellFormed: true}
	stack := []string{}
	current := table{}
	cell := ""
	colspan := 1
	rowspan := 0
	tokenizer := html.NewTokenizer(strings.NewReader(text))
	fail := func() { out.valid = false; out.wellFormed = false }
	start := func(token html.Token) {
		tag := token.Data
		parent := ""
		if len(stack) > 0 {
			parent = stack[len(stack)-1]
		}
		inside := slices.Contains(stack, "td") || slices.Contains(stack, "th")
		if !excel && inside && tag == "br" {
			cell += "\n"
			return
		}
		allowed := map[string][]string{"": {"table"}, "table": {"caption", "tr"}, "tr": {"th", "td"}}
		if !excel {
			allowed["table"] = []string{"caption", "thead", "tbody", "tfoot", "tr"}
			for _, v := range []string{"thead", "tbody", "tfoot"} {
				allowed[v] = []string{"tr"}
			}
		}
		inline := !excel && inside && slices.Contains([]string{"b", "strong", "i", "em", "span", "u", "a"}, tag)
		if !inline && !slices.Contains(allowed[parent], tag) {
			fail()
		}
		if excel && len(token.Attr) > 0 {
			fail()
		}
		if tag == "td" || tag == "th" {
			colspan = 1
		}
		for _, attr := range token.Attr {
			if attr.Key != "rowspan" && attr.Key != "colspan" {
				continue
			}
			span, err := strconv.Atoi(attr.Val)
			if (tag != "td" && tag != "th") || err != nil || len(attr.Val) > 6 || span < 1 || span > 100000 || strings.Trim(attr.Val, "0123456789") != "" {
				fail()
				continue
			}
			if attr.Key == "colspan" {
				if span > 256 {
					fail()
					continue
				}
				colspan = span
				current.hasColspan = current.hasColspan || span > 1
				continue
			}
			if span > 1 {
				out.valid = false
				if len(current.safe) > 0 {
					current.safe[len(current.safe)-1] = false
				}
				rowspan = max(rowspan, span-1)
			}
		}
		stack = append(stack, tag)
		switch tag {
		case "table":
			current = table{}
			rowspan = 0
		case "tr":
			current.rows = append(current.rows, []string{})
			current.tags = append(current.tags, []string{})
			current.colspans = append(current.colspans, []int{})
			current.widths = append(current.widths, 0)
			current.safe = append(current.safe, rowspan == 0)
			rowspan = max(0, rowspan-1)
		case "td", "th":
			cell = ""
			if tag == "th" && len(current.rows) == 1 {
				current.explicitHeader = true
			}
		}
	}
	end := func(tag string) {
		if len(stack) == 0 || stack[len(stack)-1] != tag {
			fail()
			return
		}
		if (tag == "td" || tag == "th") && len(current.rows) > 0 {
			i := len(current.rows) - 1
			current.rows[i] = append(current.rows[i], cell)
			current.tags[i] = append(current.tags[i], tag)
			// Preserve one value per source cell; do not expand large spans into copies.
			current.colspans[i] = append(current.colspans[i], colspan)
			current.widths[i] += colspan
			if current.widths[i] > 256 {
				fail()
			}
		}
		if tag == "table" {
			out.items = append(out.items, current)
		}
		stack = stack[:len(stack)-1]
	}
	for {
		kind := tokenizer.Next()
		if kind == html.ErrorToken {
			if tokenizer.Err() != io.EOF {
				fail()
			}
			break
		}
		token := tokenizer.Token()
		switch kind {
		case html.StartTagToken:
			start(token)
		case html.SelfClosingTagToken:
			start(token)
			if token.Data != "br" || excel {
				end(token.Data)
			}
		case html.EndTagToken:
			end(token.Data)
		case html.TextToken:
			inside := slices.Contains(stack, "td") || slices.Contains(stack, "th")
			if inside {
				cell += token.Data
			} else if strings.TrimSpace(token.Data) != "" && !slices.Contains(stack, "caption") {
				if len(stack) > 0 || excel {
					fail()
				} else {
					out.outsideText = true
				}
			}
		case html.CommentToken, html.DoctypeToken:
			if excel {
				fail()
			}
		}
	}
	if len(stack) > 0 {
		fail()
	}
	return out
}
