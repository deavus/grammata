# Backlog

Low-impact items reported by the test user that are **not** fixed yet. Each says what was observed and what kind of decision it needs.
Nothing here changes the data or the responses until it is picked up.

| # | Area | Item | Kind | Status |
|---|---|---|---|---|
| 1 | `strongs_occurrences` | When a morph filter is applied, the per-sense counts (`senses`) still cover every form of the id, not only the forms that match the filter. Either compute the sense counts over the filtered words or say in the response that they are unfiltered. | Behaviour / response shape | Open |
| 2 | `strongs_occurrences` | The H7307 construct-state filter also catches words that carry a pronoun suffix (e.g. Joel 2:28, "My Spirit"). This is not documented. Document which forms the filter includes, or narrow it; narrowing would change counts. | Documentation or behaviour | Open |
| 3 | `strongs_lookup` G3875 | TBESG glosses G3875 as "counsellor", while the BSB has "Advocate" and STEPBible's own TAGNT word gloss is "Helper". This is source data. The server already labels each gloss with its source (R13); at most, add a note that the sources gloss the word differently. Do not change the gloss. | Source data, document only | Open |
| 4 | Nave's HOLY SPIRIT outline | The second "INSTANCES OF" may belong under "withdrawn from incorrigible sinners". Low confidence: the nesting repair follows the source's printed levels, and the source may simply repeat the label. Check against a page scan before changing anything. | Source structure, low confidence | Open |
| 5 | `cross_references` | Always return `unmapped: []`, even when nothing is unmapped, so the key is never missing. Today the key is omitted when empty, and existing tests assert that. | Product call for the maintainer | Open, awaiting the maintainer |
| 6 | Nave's "See" cross-references | "See" targets do not resolve to a heading. TRIBULATION points to "AFFLICTION", and PROVIDENCE points to "GOD, PROVIDENCE OF", which is a sub-entry under GOD rather than a heading of its own. Resolve "See" targets to the heading (and sub-entry) they name, or report them as unresolved. | Behaviour | Open |
| 7 | `topic_lookup` search | Plurals and stems are not handled: searching "affliction" misses AFFLICTIONS AND ADVERSITIES. Decide whether to match simple plural/stem variants, and whether that changes ranking. | Behaviour, product call for the maintainer | Open |
| 8 | Nave's SATAN outline | "Satan", "The serpent" and "The Tempter" are nested under "The prince". Check against the source levels and a page scan before changing the nesting. | Structure, check source | Open |
| 9 | `strongs_lookup` G2347 | The TBESG entry cites 1 Cor 7:23 (should be 7:28) and Acts 20:28 (should be 20:23). This is source data. Candidate for the known-errors registry, kept as printed and flagged. | KNOWN-SOURCE-ERRORS candidate | Open |
| 10 | TAHOT tagging, Jer 6:29 | Jer 6:29 is tagged H8535 ("blameless"), which looks like a STEPBible tagging error. This is source data. Candidate for the known-errors registry, kept as tagged and flagged. | KNOWN-SOURCE-ERRORS candidate | Open |
| 11 | Host tool annotations | The host labels every tool as a write, which capped the test user's run at about 100 calls in one batch. The server already declares its tools read-only (`readOnlyHint`), so this is on the host side and not ours to fix. | Host-side, not ours | Noted |
| 12 | `strongs_occurrences` | Cannot filter to a chapter or verse range: `books: ["Romans 8"]` is UNKNOWN_BOOK and suggests Joshua / Song of Solomon. Add a reference-range filter (or accept chapters in `books`) and fix the misleading suggestion. (the test user, Romans 8) | Behaviour | Open |
| 13 | `strongs_lookup` G4309 | Abbott-Smith (TBESG) cites Rom 8:26 for the double accusative; προορίζω occurs only in Rom 8:29-30, and Thayer cites 8:29 for the same construction. (the test user, Romans 8) | KNOWN-SOURCE-ERRORS | Fixed in v0.6.0: flagged (`tbesg-g4309-rom-8-26`), text served as printed |
| 14 | `search_text` | No stemming: "groan" misses "groaning"/"groans". The description already mentions `groan*`; make the hint more visible in responses with few hits, or add a stem option. (the test user, Romans 8) | Documentation or behaviour | Open |
| 15 | `cross_references` | A single-verse request ("Romans 8:3") put `from` only at the top level, not on each reference as a range request does. (the test user, Romans 8) | Response shape | Fixed in v0.6.0: every reference carries `from` |
| 16 | Transliteration | G5206 is "uhiothesia" in `strongs_lookup` (TBESG) but "huiothesias" in `tagged_text` (TAGNT). Two STEPBible files, two transliteration styles; at most add a note. (the test user, Romans 8) | Source data, document only | Open |
| 17 | `strongs_lookup` G5427 | TBESG glosses φρόνημα as "purpose"; in Rom 8:6-7 it reads as mind/mindset. Source data; the contextual `word_glosses` already differ. Do not change the gloss. (the test user, Romans 8) | Source data, document only | Open |
| 18 | `cross_references` | OpenBible vote counts cannot be compared across passages (popular chapters collect more votes). Add a note, or a per-source-verse rank/percentile. (the test user, Romans 8) | Documentation or behaviour | Open |
| 19 | `topic_lookup` verse | A verse lookup in Romans 8 returns the heading "ROME"; "ROMANS, EPISTLE TO THE" would be the better hit. Ranking/selection of headings for a verse. (the test user, Romans 8) | Behaviour | Open |
| 20 | `get_passage` | Document how `;`-separated reference lists behave, and consider a per-verse "editions differ" flag (now partly served by `textual_variants`, v0.6.0). (the test user, Romans 8) | Documentation or behaviour | Open |

## From the test user's v0.6.1 retest (Dec 12, 2026)
- textual_variants: with only_variants:true, total_verses counts only verses that have variants.
- textual_variants: no legend for ⟦⟧; John 7:53-8:11 shows verses_with_variants 0 with no disputed-passage note.
- ISBE has no Greek/Hebrew script (lost in the CrossWire module; a known limit).
- G5206 still transliterated "uhiothesia" in strongs_lookup (same as item 16).
- dictionary_lookup description could also mention definitions of biblical terms and doctrines, not just background.
- Responses don't report the server version.

## From the test user's Ephesians 6 study on v0.6.1 (Dec 12, 2026)
- cross_references on a whole chapter ranks by votes across all verses (Eph 6: top 100 of 467 came only from 6:1-4 and 6:10-19). Add a per-verse rank/limit option. (Planned for the next release.)
- ISBE articles are long (e.g. about 13.7 KB for armor). Verse lookup could point to the section/paragraph citing the verse.
- tagged_text marks ὃ and ἂν at Eph 6:8 as edition "other" rather than naming the editions.

## From the test user's v0.7.0 Sabbath-test retest (Dec 13, 2026)
1. `commentary`: JFB parallel-gospel stubs such as "See on Mt 12:1-8" are filed under the range Mark.2.12, so `commentary("Mark 2:23-3:6", works: ["jfb"])` shows only the chapter 3 introduction. Consider exposing the stub as a `see_also` pointer.
2. `commentary`: Scofield's cross-pointers (`See Scofield "..."`) are prose only. Consider a parsed `see_also`.
3. `commentary`: Matthew Henry's sections arrive whole (Matthew 12:1-8 is about 19.5K characters). Add a `max_chars`/excerpt option.
4. `confession_lookup`: section "21.7-8" gives INVALID_ARGUMENT. Support section ranges.
5. `dictionary_lookup`: "Hebrews, Epistle to the" gives UNKNOWN_TERM with no suggestion. Normalize a trailing "the" and suggest matches.
6. `dictionary_lookup`: ISBE SABBATH page 2 returned `complete: false` with no `next_cursor` although the text was complete. **Fixed** (the last page of a split article now reports `complete: true`), with a test. Still open: composite-article sub-authors (e.g. Prescott) appear only inline in the text.
7. `commentary_works`: Barnes' soteriology tag is a flat "calvinist"; the source note says New School/moderate. Consider reflecting that in the tag or its note more visibly.
8. `commentary_works`: Henry's eschatology tag is sourced to a Puritan Board thread. Find a stronger source or downgrade to "unstated" (awaiting the maintainer's call).
9. `commentary_works`: JFB's tradition tag is multi-valued (presbyterian, anglican). Document and test the `exclude` semantics on multi-valued tags.
10. Naming: `commentary` accepts both `authors` and `works`; the precedence of `exclude` over `works` is undocumented; `get_passage` uses `translations[]` where other tools use `translation`.
11. `commentary`: semicolon-separated reference lists work but are undocumented, and results are grouped by work, not by reference.

- commentary: with a small max_chars, a page can return only 1 of several matching entries even though more would fit under the byte cap (seen live on Romans 8:29, max_chars 600: 1 of 3). Fill the page up to the cap with excerpted entries.

## Usage logging (start after Dec 19)
- Lightweight per-call daily rollup in D1 of the client app name (MCP `initialize` `clientInfo` and/or `User-Agent`), the tool name, and the coarse country (`CF-IPCountry`). Never store IPs, arguments, or user text.
- Purpose: tell whether anyone beyond the owner's own clients uses the live server. `request_counts` only has daily totals (1,570 on Dec 13).

## Lens skills (optional, school-of-thought)
- Optional skills (e.g. dispensational, Calvinist/Reformed, Lutheran, Arminian) alongside the grammata-bible-study baseline; users can adapt them or write their own.
- Apply a lens only after the neutral evidence pass; write each lens as questions to test, not conclusions; quote a tradition's positions only from confessions or commentary on the server, otherwise say the source isn't available; tag every audit claim by source.
- Needs more confessions: 1689 London Baptist, Canons of Dort, Augsburg, Remonstrance, New Hampshire (check licensing/PD text sources). Pilot: dispensational lens.
- Pilot added: the dispensational lens is now in `skills/lenses/` as three skills (`dispensational-hermeneutic`, `dispensational-topical-study`, `dispensational-word-study`), written as questions to test and covering the Acts 2, mid-Acts (including Acts 7) and Acts 28 readings of when the Church began evenly. Still open: more confessions, and other lenses.

## Stemming (covers items 7 and 14)
- Use FTS5's built-in Porter tokenizer (`tokenize='porter unicode61 remove_diacritics 2'`); no Node library or extra service. Confirm `porter` is available on D1 first.
- Keep the current unstemmed indexes for exact/phrase search; add stemmed indexes alongside and a `stem: true` option on `search_text` (and `topic_lookup`). Roughly doubles FTS index size; well under the 500 MB cap.
- KJV archaic endings (-eth, -est: "groaneth", "loveth") aren't handled by Porter; normalize them in a small pre-step at index and query time.
- Rebuild reindexes ~93k verse rows plus dictionary/commentary; fits the paid plan's included D1 writes.
