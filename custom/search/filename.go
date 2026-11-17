package search

import (
	"path/filepath"
	"strings"
)

// InitialRegCertNo extracts an underscore-delimited numeric filename prefix or suffix.
// Missing or conflicting numbers return an empty string; leading zeros are preserved.
func InitialRegCertNo(name string) string {
	stem := strings.TrimSuffix(name, filepath.Ext(name))
	first, rest, ok := strings.Cut(stem, "_")
	if !ok || first == "" || rest == "" {
		return ""
	}
	last := stem[strings.LastIndexByte(stem, '_')+1:]
	digits := func(value string) string {
		for _, char := range value {
			if char < '0' || char > '9' {
				return ""
			}
		}
		return value
	}
	first, last = digits(first), digits(last)
	if first != "" && last != "" && first != last {
		return ""
	}
	if first != "" {
		return first
	}
	return last
}
