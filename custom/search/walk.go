package search

import (
	"errors"
	"unicode/utf8"
)

// visitDocuments bounds buffering to a single document and rechecks dataset/document pairs.
func visitDocuments(hits Walk, documents Documents, check checkProgress, visit func(string, []Hit) error) error {
	current := ""
	batch := []Hit{}
	characters := 0
	finished := map[string]bool{}
	for hit, err := range hits {
		if err != nil {
			return err
		}
		if err := check(); err != nil {
			return err
		}
		source := hit.Source
		doc, ok := documents[source.DocumentID]
		if !ok || source.DatasetID != doc.DatasetID || source.Available != nil && *source.Available < 1 || source.KnowledgeGraph != "" || source.Compile != "" {
			continue
		}
		if current != "" && current != source.DocumentID {
			if err := visit(current, batch); err != nil {
				return err
			}
			finished[current] = true
			batch = []Hit{}
			characters = 0
		}
		if finished[source.DocumentID] {
			return errors.New("Index results are not grouped by document. Complete counts cannot be produced.")
		}
		current = source.DocumentID
		characters += utf8.RuneCountInString(source.Content) + utf8.RuneCountInString(source.ParentText) + utf8.RuneCountInString(source.Parent)
		if characters > 8_000_000 || len(batch) >= 100_000 {
			return errors.New("A document exceeds the indexed text limit. No partial results were returned.")
		}
		batch = append(batch, hit)
	}
	if current != "" {
		if err := visit(current, batch); err != nil {
			return err
		}
	}
	return check()
}
