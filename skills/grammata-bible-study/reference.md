# Grammata tool reference

The open-source server is Grammata (https://github.com/deavus/grammata). Public endpoint: https://grammata.deavus.workers.dev/mcp. This file is the tool reference for `SKILL.md`. Every tool on it is read-only. It holds only public-domain and openly licensed data:
- KJV, WEB and BSB
- the STEPBible TAGNT/TAHOT tagged texts
- Abbott-Smith (Greek)
- Strong's 1890 with a condensed BDB outline (Hebrew)
- OpenBible cross-references
- Nave's Topical Bible (1896)
- since v0.6.0, the Westminster Standards (WCF, WLC, WSC) and the SBLGNT with its apparatus
- since v0.6.1, Easton's Bible Dictionary (1897), ISBE (1915) and Thayer's lexicon (1889, opt-in)
- since v0.7.0, verbatim public-domain commentary: Jamieson-Fausset-Brown (jfb), Matthew Henry (mhc), Barnes (barnes, NT only), Clarke (clarke) and Scofield 1917 (scofield)

It has **no** ESV/NET, modern commentaries, LXX, syntax data or other confessions (Dort, 1689, New Hampshire). Don't promise those.

## 0. Before you start
- Check the tool list once per session, since tools are added between versions.
- Set a call budget up front. A full 8-week study fits in about 60–120 calls.

## 1. Which tool for which job
| Job | Tool | Tips |
|---|---|---|
| Quote verses | `get_passage` | Translation `bsb` primary, `kjv` where wording or Strong's alignment matters. It accepts **semicolon lists** and whole chapters, so batch them. Responses page at about 32 KB. Note `alt_numbering` (e.g. 2 Cor 13:14 = Greek 13:13). |
| Original words in a verse, morphology, TR vs NA | `tagged_text` | Use `compact` and `translation`. Marks TR-only and NA-only words word by word (STEPBible TAGNT). |
| Textual variants (NT only) | `textual_variants` | SBLGNT apparatus verbatim, comparing WH, Tregelles, NA28 and Robinson-Pierpont (Byzantine, close to the TR). Use a whole chapter with `only_variants:true, text:false` for one cheap call. Cite it as the SBLGNT apparatus, not the server's judgment. |
| Historic confession or catechism | `confession_lookup` | `wcf`/`wlc`/`wsc` by `section`, `search` (all words must match) or `verse` (sections whose proof texts cite the verse). WSC has no proof texts. Present it as Westminster's Reformed position, not as the study's own view. |
| Bible dictionary: background, customs, people, places, doctrines | `dictionary_lookup` | Easton's and ISBE by `term`, `search` or `verse`, with cursor paging for long ISBE articles. ISBE has transliterated Greek only and some OCR typos; the verse index skips continuation refs like "; 16:7". Cite as "Easton's (1897)" or "ISBE (1915), [author]". |
| Lexicon entry | `strongs_lookup` | Greek is Abbott-Smith (short), plus Thayer with `thayer:true` when a fuller entry is worth the extra size; Hebrew is Strong's plus a condensed BDB outline. Supports STEPBible sense letters (e.g. G4151G vs G4151H). |
| Concordance and counts | `strongs_occurrences` | Filters: `morph` and `morph_code`, `edition` all/tr/na, `words:true`, `translation`. **Filters by whole book only**, not chapter: pull the book once and count client-side. Report words vs verses separately. |
| English phrase search | `search_text` | FTS5 with no stemming: search `groan*` rather than `groan`. |
| Cross-references | `cross_references` | OpenBible community votes. Label them as such, and sort by votes or canonically. Votes aren't comparable across passages. Results include verse text. Use `per_verse` (e.g. 2–3) for a chapter or range so heavily voted verses don't crowd out the rest. |
| Commentary | `commentary`, `commentary_search`, `commentary_works` | Filter with `works` (allow-list, keeps your order) and `exclude` (tradition tags like `soteriology:arminian`, `eschatology:dispensational-premillennial`); exclude wins over works, and dropped works are listed in `excluded_works`. Check `works_without_entries`. Use `detail:"outline"` to triage cheaply; Henry returns whole sections (11–19K chars), so set `max_chars` and follow `next_cursor` (with a small `max_chars` a page may hold only one entry). Semicolon reference lists work but group by work. Scofield's cross-pointers ("See Scofield...") are prose only; his main notes sit at their anchor verse (e.g. Sabbath at Matt 12:1). JFB parallel-gospel stubs just say "See on Mt ...". Quote commentary verbatim with work name; present it as a witness, not a verdict. |
| Topical index | `topic_lookup` | Nave's 1896 by topic, search or verse. Check `source_flags`. Topic search has no plural or stem matching. "See" cross-topics may not resolve. Spot-check Nave's references with `get_passage`, especially ones that look odd; 22 misparsed continuation references (e.g. "Acts.24" for Acts 20:24) were repaired in v0.5.4. |

## 2. Efficient workflow
1. Outline the study first. List every passage you'll quote and every Strong's number you'll study.
2. Batch passages into a few `get_passage` calls per translation.
3. Make one `strongs_lookup` plus one `strongs_occurrences` call per key word. Add a morph or edition filter only when it answers a real question.
4. Run `cross_references` once per main passage. Run `textual_variants`, `confession_lookup` and `dictionary_lookup` (by verse) once per chapter, and look up only the dictionary terms the study uses. Don't repeat a lookup.
5. Assemble quotes and counts from tool output in code, never from memory.

## 3. Citing
- Name the translation on every quote (BSB, KJV, WEB).
- Say which lexicon each definition comes from: Abbott-Smith or Thayer for Greek, Strong's/BDB for Hebrew.
- Give counts as "N words in M verses" with the edition used (all, TR or NA).
- Label sources as follows:
  - cross-references: "OpenBible votes"
  - topics: "Nave's (1896)"
  - variants: "SBLGNT apparatus"
  - confessions: the document and section, e.g. "WCF 17.1", "WSC Q34"
- Anything interpretive that doesn't come from server data is your own synthesis. Label it that way.

## 4. Known quirks (as of v0.7.x)
- About 99 TR word-order variants sit next to the word they replace, not in TR position.
- Occasional lexicon citation typos (some now carry a `source_flag`, e.g. G4309's Rom 8:26 for 8:29; unflagged ones remain, e.g. the G2347 entry cites 1 Cor 7:23 for 7:28). Check the concordance before repeating a lexicon's verse citation.
- Glosses can differ between tools (e.g. G5427 "purpose" vs "mind"), and transliterations vary (G5206 "uhiothesia").
- Sense counts aren't filtered when a morph filter is applied. The Hebrew construct filter also includes suffixed forms.
- `textual_variants` marks disputed passages (Mark 16:9-20, John 7:53-8:11) with ⟦ ⟧ brackets, which aren't explained in its legend. Explain them yourself.
- WCF chapters 20, 23 and 31 are said to follow the 1788 American revision, but 23.3 may be served in 1647 wording. Check it before quoting it as American.
- `textual_variants` with `only_variants:true` reports `total_verses` as the count of verses with variants, not the range size.

