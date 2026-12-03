package search

import (
	"context"
	"errors"
	"fmt"
	"html"
	"regexp"
	"sort"
	"strings"
	"time"
	"unicode/utf8"
)

type segmentMatches struct {
	spans          [][2]int
	stats, counted Counts
	ids            []string
	keywords       []string
	cross          int
}

func newKeywordCounts(keywords []string) map[string]int {
	counts := make(map[string]int, len(keywords))
	for _, keyword := range keywords {
		counts[keyword] = 0
	}
	return counts
}

func (c *Counts) add(other Counts) {
	c.Occurrences += other.Occurrences
	c.MatchedChars += other.MatchedChars
	for keyword, count := range other.KeywordCounts {
		c.KeywordCounts[keyword] += count
	}
}

func matchSegment(s segment, patterns []*regexp.Regexp, keywords []string, seen map[string]bool, check checkProgress) (*segmentMatches, error) {
	out := &segmentMatches{}
	touched := map[string]bool{}
	for termIndex, pattern := range patterns {
		before := out.stats.Occurrences
		countedBefore := out.counted.Occurrences
		for _, u := range s.units {
			if err := check(); err != nil {
				return nil, err
			}
			text := s.text[u.start:u.end]
			offset := 0
			for offset <= len(text) {
				match := pattern.FindStringIndex(text[offset:])
				if match == nil {
					break
				}
				left, right := u.start+offset+match[0], u.start+offset+match[1]
				offset += match[1]
				if len(out.spans) >= 250_000 {
					return nil, errors.New("A document exceeds the match count limit. No partial results were returned.")
				}
				out.spans = append(out.spans, [2]int{left, right})
				if len(out.spans)%1024 == 0 {
					if err := check(); err != nil {
						return nil, err
					}
				}
				ids := childIDs(s, left, right)
				for _, id := range ids {
					touched[id] = true
				}
				chars := utf8.RuneCountInString(s.text[left:right])
				out.stats.Occurrences++
				out.stats.MatchedChars += chars
				key := fmt.Sprintf("%d:%s:%d:%d", termIndex, u.key, left-u.start, right-u.start)
				if !seen[key] {
					if len(seen) >= 250_000 {
						return nil, errors.New("A document exceeds the match count limit. No partial results were returned.")
					}
					seen[key] = true
					out.counted.Occurrences++
					out.counted.MatchedChars += chars
					if len(ids) > 1 {
						out.cross++
					}
				}
			}
		}
		if out.stats.Occurrences > before {
			if out.stats.KeywordCounts == nil {
				out.stats.KeywordCounts = newKeywordCounts(keywords)
				out.counted.KeywordCounts = newKeywordCounts(keywords)
			}
			keyword := keywords[termIndex]
			out.keywords = append(out.keywords, keyword)
			out.stats.KeywordCounts[keyword] = out.stats.Occurrences - before
			out.counted.KeywordCounts[keyword] = out.counted.Occurrences - countedBefore
		}
	}
	if len(out.spans) == 0 {
		return nil, nil
	}
	// Counts remain per keyword; highlighting covers the union of overlapping spans.
	sort.Slice(out.spans, func(i, j int) bool {
		if out.spans[i][0] != out.spans[j][0] {
			return out.spans[i][0] < out.spans[j][0]
		}
		return out.spans[i][1] < out.spans[j][1]
	})
	merged := out.spans[:0]
	for _, span := range out.spans {
		if len(merged) > 0 && span[0] < merged[len(merged)-1][1] {
			merged[len(merged)-1][1] = max(merged[len(merged)-1][1], span[1])
		} else {
			merged = append(merged, span)
		}
	}
	out.spans = merged
	out.ids = sortedKeys(touched)
	return out, nil
}

func documentMatchesAll(segments []segment, patterns []*regexp.Regexp, check checkProgress) (bool, error) {
	for _, pattern := range patterns {
		found := false
		for _, s := range segments {
			for _, u := range s.units {
				if err := check(); err != nil {
					return false, err
				}
				if pattern.MatchString(s.text[u.start:u.end]) {
					found = true
					break
				}
			}
			if found {
				break
			}
		}
		if !found {
			return false, nil
		}
	}
	return true, nil
}
func highlight(text string, spans [][2]int) string {
	var b strings.Builder
	cursor := 0
	for _, span := range spans {
		b.WriteString(html.EscapeString(text[cursor:span[0]]))
		b.WriteString("<em>")
		b.WriteString(html.EscapeString(text[span[0]:span[1]]))
		b.WriteString("</em>")
		cursor = span[1]
	}
	b.WriteString(html.EscapeString(text[cursor:]))
	return b.String()
}

// Keyword counts every literal occurrence before selecting the requested result page.
func Keyword(ctx context.Context, hits Walk, documents Documents, r Request) (KeywordResult, error) {
	started := time.Now()
	ctx, cancel := context.WithTimeout(ctx, 240*time.Second)
	defer cancel()
	check := checkContext(ctx)
	result := KeywordResult{Page: r.Page, PageSize: r.PageSize, Chunks: []KeywordChunk{}, Documents: []DocumentCounts{}}
	keywords, err := normalizeKeywords(r.keywordTerms(), 256, r.CaseSensitive)
	if err != nil {
		return result, err
	}
	patterns := make([]*regexp.Regexp, 0, len(keywords))
	for _, keyword := range keywords {
		patternText := regexp.QuoteMeta(keyword)
		if !r.CaseSensitive {
			patternText = "(?i)" + patternText
		}
		patterns = append(patterns, regexp.MustCompile(patternText))
	}
	begin := (r.Page - 1) * r.PageSize
	end := begin + r.PageSize
	allLimits := map[string]bool{}
	stats := &result.Stats
	stats.KeywordCounts = newKeywordCounts(keywords)
	stats.Keyword = r.Question
	if len(r.Keywords) > 0 {
		stats.Keywords = keywords
		stats.MatchMode = "any"
		if r.MatchMode == "all" {
			stats.MatchMode = "all"
		}
	}
	stats.Scope = "all_filtered_indexed_chunks"
	stats.CountingUnit = "source_position_or_chunk"
	err = visitDocuments(hits, documents, check, func(id string, hits []Hit) error {
		doc := documents[id]
		stats.ScannedChunks += len(hits)
		segments, limits, err := prepareDocument(hits, doc, check)
		if err != nil {
			return err
		}
		if len(limits) > 0 {
			stats.LimitedDocuments++
		}
		for k := range limits {
			allLimits[k] = true
		}
		if r.MatchMode == "all" {
			matched, err := documentMatchesAll(segments, patterns, check)
			if err != nil || !matched {
				return err
			}
		}
		aggregate := DocumentCounts{DocumentID: id, DocumentName: doc.Name, DatasetID: doc.DatasetID, Limitations: sortedKeys(limits)}
		aggregate.KeywordCounts = newKeywordCounts(keywords)
		aggregate.InitialRegCertNo = InitialRegCertNo(doc.Name)
		seen := map[string]bool{}
		matchedIDs := map[string]bool{}
		for _, s := range segments {
			matched, err := matchSegment(s, patterns, keywords, seen, check)
			if err != nil {
				return err
			}
			if matched == nil {
				continue
			}
			result.Total++
			stats.DeduplicatedOccurrences += matched.stats.Occurrences - matched.counted.Occurrences
			stats.CrossChunkOccurrences += matched.cross
			for _, id := range matched.ids {
				matchedIDs[id] = true
			}
			aggregate.add(matched.counted)
			if begin < result.Total && result.Total <= end {
				keywords := s.hit.Source.ImportantKeywords
				if keywords == nil {
					keywords = []string{}
				}
				chunk := KeywordChunk{ID: segmentID(s), DocumentID: id, DocumentName: doc.Name, DatasetID: doc.DatasetID, Content: s.text, Highlight: highlight(s.text, matched.spans), Positions: positions(s.hit.Source), ImportantKeywords: keywords, ImageID: s.hit.Source.ImageID, Stats: matched.stats, CountedStats: matched.counted, SourceChunkIDs: matched.ids, MatchType: s.kind, CrossChunkOccurrences: matched.cross}
				chunk.InitialRegCertNo = aggregate.InitialRegCertNo
				if len(r.Keywords) > 0 {
					chunk.MatchedKeywords = matched.keywords
				}
				result.Chunks = append(result.Chunks, chunk)
			}
		}
		aggregate.Count = len(matchedIDs)
		stats.MatchedChunks += aggregate.Count
		stats.add(aggregate.Counts)
		if aggregate.Count > 0 {
			result.Documents = append(result.Documents, aggregate)
		}
		return nil
	})
	if err != nil {
		return KeywordResult{}, err
	}
	sort.Slice(result.Documents, func(i, j int) bool {
		a, b := result.Documents[i], result.Documents[j]
		if a.Occurrences != b.Occurrences {
			return a.Occurrences > b.Occurrences
		}
		if a.DocumentName != b.DocumentName {
			return a.DocumentName < b.DocumentName
		}
		return a.DocumentID < b.DocumentID
	})
	stats.MatchedDocuments = len(result.Documents)
	stats.Limitations = sortedKeys(allLimits)
	stats.OverlapDeduplicated = len(allLimits) == 0
	stats.Complete = true
	stats.ElapsedMS = time.Since(started).Milliseconds()
	return result, nil
}
