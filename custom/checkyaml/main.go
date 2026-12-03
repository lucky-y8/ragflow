package main

import (
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"gopkg.in/yaml.v3"
)

// checkDocuments validates every YAML document, including Kubernetes manifests.
// checkDocuments 验证所有 YAML 文档，包括包含多个资源的 Kubernetes 清单。
func checkDocuments(reader io.Reader) error {
	decoder := yaml.NewDecoder(reader)
	for number := 1; ; number++ {
		var document any
		err := decoder.Decode(&document)
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("document %d: %w", number, err)
		}
	}
}

// checkStaged validates the same working files that the formatting hooks update.
// checkStaged 验证格式化钩子处理的同一批工作区文件。
func checkStaged() error {
	output, err := exec.Command("git", "diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z").Output()
	if err != nil {
		return fmt.Errorf("list staged files: %w", err)
	}
	var failures []error
	for _, name := range strings.Split(string(output), "\x00") {
		if extension := filepath.Ext(name); extension != ".yaml" && extension != ".yml" {
			continue
		}
		file, err := os.Open(name)
		if err == nil {
			err = checkDocuments(file)
			err = errors.Join(err, file.Close())
		}
		if err != nil {
			failures = append(failures, fmt.Errorf("invalid yaml: %s: %w", name, err))
		}
	}
	return errors.Join(failures...)
}

func main() {
	if err := checkStaged(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
