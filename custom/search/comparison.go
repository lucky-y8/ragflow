package search

import (
	"errors"
	"math/big"
	"regexp"
	"strconv"
	"strings"
	"time"

	"golang.org/x/text/cases"
)

var numberPattern = regexp.MustCompile(`^[+-]?(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.[0-9]+)?$`)
var datePattern = regexp.MustCompile(`^([0-9]{4})[-/]([0-9]{1,2})[-/]([0-9]{1,2})$`)
var chineseDatePattern = regexp.MustCompile(`^([0-9]{4})年([0-9]{1,2})月([0-9]{1,2})日$`)
var timestampPattern = regexp.MustCompile(`^[0-9]{4}-[0-9]{2}-[0-9]{2}[ T][0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,6})?$`)

type comparableValue struct {
	text   string
	number *big.Rat
	date   time.Time
}

func parseValue(value, kind string) (comparableValue, error) {
	value = strings.TrimSpace(value)
	out := comparableValue{text: value}
	switch kind {
	case "string":
		return out, nil
	case "number":
		if len(value) > 128 || !numberPattern.MatchString(value) {
			return out, errors.New("Invalid decimal value.")
		}
		number, ok := new(big.Rat).SetString(strings.ReplaceAll(value, ",", ""))
		if !ok {
			return out, errors.New("Invalid decimal value.")
		}
		out.number = number
		return out, nil
	case "date":
		parts := datePattern.FindStringSubmatch(value)
		if parts == nil {
			parts = chineseDatePattern.FindStringSubmatch(value)
		}
		if parts != nil {
			year, _ := strconv.Atoi(parts[1])
			month, _ := strconv.Atoi(parts[2])
			day, _ := strconv.Atoi(parts[3])
			date := time.Date(year, time.Month(month), day, 0, 0, 0, 0, time.UTC)
			if year >= 1 && date.Year() == year && int(date.Month()) == month && date.Day() == day {
				out.date = date
				return out, nil
			}
		} else if timestampPattern.MatchString(value) {
			date, err := time.Parse("2006-01-02 15:04:05.999999", strings.ReplaceAll(value, "T", " "))
			if err == nil && date.Year() >= 1 {
				out.date = time.Date(date.Year(), date.Month(), date.Day(), 0, 0, 0, 0, time.UTC)
				return out, nil
			}
		}
	}
	return out, errors.New("Invalid typed value.")
}
func fold(text string, sensitive bool) string {
	if sensitive {
		return text
	}
	return cases.Fold().String(text)
}
func matchRecord(record Record, filters []Filter, sensitive bool) (bool, []string) {
	matched := true
	invalid := map[string]bool{}
	for _, filter := range filters {
		value, ok := record.Fields[filter.Field]
		if !ok {
			matched = false
			continue
		}
		actual, err := parseValue(value, filter.ValueType)
		if err != nil {
			invalid[filter.Field] = true
			matched = false
			continue
		}
		expected, err := parseValue(filter.Value, filter.ValueType)
		if err != nil {
			matched = false
			continue
		}
		if filter.ValueType == "string" {
			a, b := fold(actual.text, sensitive), fold(expected.text, sensitive)
			if filter.Operator == "eq" {
				matched = (a == b) && matched
			} else {
				matched = strings.Contains(a, b) && matched
			}
			continue
		}
		order := 0
		if filter.ValueType == "number" {
			order = actual.number.Cmp(expected.number)
		} else {
			order = actual.date.Compare(expected.date)
		}
		result := map[string]bool{"eq": order == 0, "gt": order > 0, "gte": order >= 0, "lt": order < 0, "lte": order <= 0}[filter.Operator]
		matched = result && matched
	}
	return matched, sortedKeys(invalid)
}
