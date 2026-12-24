# How much speech identifies a Bible passage?

Trilorah already has the Bible text. The decision worth training is whether the latest speech points to a specific passage, supports several readings or supplies no useful evidence yet.

The desktop matcher checks ordered words and shared sources before suggesting a verse. The model weights are unchanged. All experiments use local text and models.

## English quotation matching · December 22, 2026

The live loader keeps the packaged KJV and BSB entries and reads NKJV, NLT, ASV, WEB and BBE from the local database when available. The test computer provided 217,631 wordings for 31,102 verse addresses after discarding empty rows and a heading. The matcher handles known numbering differences in Psalm 76, Romans 14 and 16, and 3 John. Multiple wordings of the same verse count as a single source. An exact parallel at two different addresses can make a previously unique match ambiguous. When that happens, Trilorah waits for more words before trying a broader search.

The same 66 references were sampled in each of the seven editions. Each test used 12 words from the same relative position in each verse. The second pass omitted one interior word. Possible outcomes are the expected reference, another verse or silence.

| Search | Correct | Wrong | Silent | Triggers on 111 non-quotations |
| --- | ---: | ---: | ---: | ---: |
| Previous KJV and BSB | 306 | 19 | 137 | 7 |
| Seven editions with evidence checks | 454 | 0 | 8 | 0 |
| Previous KJV and BSB, one word omitted | 282 | 21 | 159 | 7 |
| Seven editions with evidence checks, one word omitted | 449 | 0 | 13 | 0 |

These are development checks against text in the index, including examples used to tune the evidence rules. On a second sample drawn after tuning (seed `20261223`), the matcher returned 456 correct references and six silences. With one word omitted it returned 452 correct references and ten silences. Neither pass produced a wrong reference. These checks cannot predict the rate of suggestions in a service. A separate test uses [recorded Nigerian sermons](../sermon-replay/README.md).

The larger index adds startup work. Loading it took 8.75 seconds in that second run and about 115 seconds in a run under severe contention on the same 8 GB Mac. After loading, the second sample's clean excerpts took a median 0.64 ms and a 95th percentile of 5.02 ms to match. These times exclude speech recognition and the desktop preview.

Run from the repository root with Node 22.13 or later. A different integer seed selects a different sample. The optional `--base` switch tests today's matcher with just the two packaged editions. Reproducing the historical baseline also requires the earlier matching code.

```sh
node --import tsx evals/reference-precision/translations.ts
node --import tsx evals/reference-precision/translations.ts 20261223
```

The review-pair generator below deliberately uses the original KJV and BSB wordings for a stable comparison. Its counts and the earlier context experiment describe the December 21 snapshot. The live semantic check now asks for more support when a remembered name changes a close result. It also checks known contradictions before making an automatic suggestion.

## Quote evidence

A six-word window that occurs in several verses gives us a test with a known ambiguity. The following words sometimes distinguish one source. We scanned all 31,102 canonical references across the indexed KJV and BSB wordings, including 31,085 BSB verses. Of 1,080,338 distinct six-word sequences, 58,040 occurred at multiple references. A given reference can have multiple wordings and still counts once. Punctuation, case and normalization follow the quote index.

| Exact words | Distinct references |
| --- | ---: |
| Jesus answered and said | 34 |
| Jesus answered and said unto him | 9 |
| Except a man be born again | 1 |
| And the Lord spake unto Moses saying | 72 |
| For God so loved | 1 |

For intuition, if an exact phrase occurs in k of N verses, log₂(N/k) measures how far that clue narrows a uniform search. Going from 34 possibilities to nine adds about 1.92 bits. This is a way to explain ambiguity. It does not measure the probability a preacher intended a particular verse. Phrases that sound ordinary in conversation still need a reason to be treated as scripture.

The matcher starts with the rarest word in a phrase and checks the actual word order around each occurrence. It stops after finding two different references. If there is exactly one, the existing evidence checks still apply. With no exact source, the approximate matcher can still handle speech recognition errors. The rolling window spans up to 28 words. The quote test covers complete phrases within individual verses.

### December 21, 2026 text replay

| Measure | Before | After |
| --- | ---: | ---: |
| Guesses before the distinguishing words, across 14,652 pairs | 27 | 0 |
| Distinct shared openings that triggered guesses, out of 8,610 | 21 | 0 |
| Correct reference after continuation | 14,624 | 14,629 |
| Wrong reference after continuation | 1 | 0 |
| No suggestion after continuation | 27 | 23 |
| Median time to match the completed text | 6.90 ms | 0.50 ms |
| 95th percentile | 17.28 ms | 3.75 ms |

The previous matcher chose 1 Samuel 3:11 from a short approximate fragment of 1 Samuel 24:4. The longer exact wording now keeps the correct source. Each replay resets the session, sends an ambiguous partial, then a cumulative final. These cases are intentionally chosen from the search index and were used for development. They cannot estimate accuracy on natural sermons, other languages, or noisy audio. Timing excludes speech recognition, renderer, startup and projection. System load varied between runs. All 41 existing text regression cases also passed, including three published sermon excerpts.

## Context experiment

The automatic semantic path uses a local 384-dimensional sentence embedding and 14,811 BSB passage windows. Each window has up to three verses. It ranks by vector similarity plus half the weighted overlap of distinctive words. A small model reads the top passage with the sentence to check relevance. When a pronoun could refer to a previously mentioned person, Trilorah also tries the search with that name.

The experiment compares four options. The current approach uses the stronger approved result with or without the remembered name. When memory changes the winner and its retrieval score leads the next distinct section by less than 0.10, the two experimental rules either fall back to the no-name answer or wait for more speech. The margin is a trial value chosen after examining the older examples.

Each cell shows correct chapter / wrong chapter / silent. Silence is desirable on everyday speech. The tests isolate the automatic semantic matcher. The live app also has gates for prayer, the currently live passage and explicit references.

| Typed examples | No memory | Current | Fallback | Wait |
| --- | --- | --- | --- | --- |
| 28 retellings after a name | 15/0/13 | 22/0/6 | 22/0/6 | 20/0/8 |
| Same 28 with unrelated names | 15/0/13 | 15/0/13 | 15/0/13 | 15/0/13 |
| 24 everyday stories × 8 names | 0/0/192 | 0/2/190 | 0/0/192 | 0/0/192 |
| 16 new retellings | 8/1/7 | 13/0/3 | 11/1/4 | 11/0/5 |
| 16 corresponding modern anecdotes | 0/0/16 | 0/0/16 | 0/0/16 | 0/0/16 |

Fallback picked the rule about approaching the king in Esther 4 when the story described Esther entering the court in Esther 5. Waiting avoided the error but lost four correct matches across the two positive sets. Neither rule was enabled. These are synthetic comparisons with reused examples and overlapping topics. An acceptable chapter can contain many different verses.

## Reproduce from the repository root

Use a fresh output path for each run. The scripts refuse to replace an existing export.

```sh
node --import tsx evals/reference-precision/build-seeds.ts --save seeds.jsonl
node --import tsx evals/reference-precision/replay.ts seeds.jsonl
node --import tsx evals/reference-precision/prepare-review.ts seeds.jsonl review
node --import tsx evals/reference-precision/compare.ts --details
node --import tsx evals/recognition-replay.ts --strict --repeat 3
```

The comparison needs the two local models in data/models and the BSB vectors. On a development machine missing those models, npm run passages:model fetches them. See [the corpus notes](../../electron/data/passages/README.md) for data provenance.

## How to train the decision

1. Give the [review prompt](teacher-prompt.md) one input line per fresh conversation. Use inputs.jsonl alone. Candidate order and IDs are randomized. Each opening and its completed wording are separate requests. Keep the key and any later speech away from the reviewer.
2. Join replies to answer-key.jsonl by ID. A null exactCandidateId means both candidates contain the opening. A letter identifies the only exact source of the extended wording in the scanned corpus. Inspect both entries and the broader passage before accepting a training label. Normalized words are for matching only. A genuine parallel account must not become a false negative.
3. Add human-reviewed paraphrases, practical announcements, missing candidates, reversals of who did what, accent-related transcription errors and examples in each service language. A two-choice exact-word task alone rewards copying. Include cases where no candidate is right and where either parallel is defensible.
4. Train a small reranker on the sentence, its context, a correct passage and close alternatives. Include a separate decision to wait or ignore. Preserve the direct reference parser for books, chapters, verse numbers and ranges. Retrieve display text from the selected Bible by validated ID.
5. Keep related verses, parallel accounts, editions, shared openings and examples from the same service together when splitting data. Reserve entirely separate preachers and services for evaluation. Compare against the current model on labeled recordings. Measure wrong suggestions per hour, correctly caught references, misses, and time from the last necessary word to the operator preview. Tune only on the development split.

The approach follows [retrieve and rerank](https://www.sbert.net/examples/sentence_transformer/applications/retrieve_rerank/README.html), [hard negative mining](https://www.sbert.net/docs/package_reference/util/hard_negatives.html), [research on conversational retrieval shortcuts](https://aclanthology.org/2022.emnlp-main.701/) and [selective prediction](https://arxiv.org/abs/1705.08500). The local measurements above come from Trilorah.
