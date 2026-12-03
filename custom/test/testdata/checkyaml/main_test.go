package main

import (
	"strings"
	"testing"
)

func TestCheckDocuments(t *testing.T) {
	for _, tc := range []struct {
		name  string
		text  string
		valid bool
	}{
		{"empty", "", true},
		{"single", "apiVersion: v1\nkind: Service\n", true},
		{"multiple", "kind: Service\n---\nkind: StatefulSet\n", true},
		{"aliases", "first: &value {port: 4222}\nsecond: *value\n", true},
		{"invalid first", "value: [\n", false},
		{"invalid later", "kind: Service\n---\nvalue: [\n", false},
		{"duplicate key", "name: first\nname: second\n", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if err := checkDocuments(strings.NewReader(tc.text)); (err == nil) != tc.valid {
				t.Fatalf("valid=%t, error=%v", tc.valid, err)
			}
		})
	}
}
