# Grammata

A neutral, **data-only** Bible study [MCP](https://modelcontextprotocol.io) server for pastors and teachers who
bring their own AI assistant. It returns Scripture text, Strong's tagging, lexicon entries and Nave's topics —
each with its source, license and credit — and **never interprets** or generates commentary.

- **Hosting**: Cloudflare Workers Paid ($5/month) + D1. The database is about 260 MiB.
- **Runs locally with no Cloudflare account**: either plain Node (better-sqlite3) or `wrangler dev` with a local D1.
  Both use the same handler code (`src/mcp.ts`, `src/tools.ts`) and the same SQL.
- **Open data only**: KJV, WEB, BSB (public domain); STEPBible TAHOT/TAGNT/TBESG/TVTMS and the TEGMC/TEHMC morphology expansions (CC BY 4.0); Open Scriptures HebrewLexicon (Strong's 1890 and condensed BDB, CC BY 4.0 over public-domain text); OpenBible.info cross-references (CC BY); Nave's (PD, CC BY digitization); the SBL Greek New Testament and its apparatus (CC BY 4.0); the Westminster Confession and Catechisms (PD; Unlicense transcription); Thayer's Greek-English Lexicon (PD; CC0 edition); Easton's Bible Dictionary (1897) and the International Standard Bible Encyclopedia (1915), from the public-domain CrossWire SWORD modules. Every source is pinned (commit or SHA-256) in `scripts/sources.lock`. See [LICENSES/ATTRIBUTION.md](LICENSES/ATTRIBUTION.md).

## Use Grammata with a skill

Grammata is a data source, not a Bible teacher. Connected on its own, an AI agent tends to answer from its training data and use the server only to fetch verses that support what it already "knows."

**Pair Grammata with skill guidance.** Start with the included [Bible study skill](skills/grammata-bible-study/SKILL.md) (see [Bible study skill](#bible-study-skill) below). It has the agent quote only from Grammata results, find passages by searching and read them in context, look for passages that cut against its first answer, and label its own synthesis.

You can adapt it or write your own skills, including optional school-of-thought lens skills (see [Lens skills](#lens-skills) below); the included study skill is the documented baseline. If results look like generic AI theology with a few verses attached, check that the skill is loaded.

## Public endpoint

Grammata is deployed on Cloudflare Workers with D1: **https://grammata.deavus.workers.dev/mcp** (MCP Streamable HTTP, stateless, JSON responses). `GET /` returns the server info.

Connect an MCP client that supports remote (HTTP) servers, for example in its MCP configuration:

```json
{
  "mcpServers": {
    "grammata": {
      "type": "http",
      "url": "https://grammata.deavus.workers.dev/mcp"
    }
  }
}
```

### Connect from an assistant

- **Meta Muse** (confirmed working by the owner): in a chat, ask Muse to "Build a custom connector to the MCP server at https://grammata.deavus.workers.dev/mcp using Streamable HTTP with no authentication, then list its tools."
- **Grok Bot**: ask your bot to add the MCP server at https://grammata.deavus.workers.dev/mcp. It's a remote server with no authentication, and all 13 tools appear.
- **ChatGPT**: on the web, add it as a custom MCP server in developer mode. For iPhone, see [ChatGPT (private plugin)](#chatgpt-private-plugin-including-iphone).

Clients that only launch local commands can use a remote-to-stdio bridge such as `mcp-remote`: command `npx`, args `["mcp-remote", "https://grammata.deavus.workers.dev/mcp"]`. A plain check:

```sh
curl -s https://grammata.deavus.workers.dev/mcp -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_passage","arguments":{"reference":"John 3:16"}}}'
```

### Troubleshooting

The hosted endpoint runs on workers.dev, where Cloudflare's Browser Integrity Check can reject requests that have no `User-Agent` header, returning an HTML 403 page instead of a JSON-RPC response. Custom clients and proxies should send a `User-Agent`, such as `Grammata-ChatGPT/1.0` in the ChatGPT setup below.

### ChatGPT (private plugin, including iPhone)

Verified on ChatGPT for iPhone (December 2026), with all 13 tools available. ChatGPT's mobile app uses plugins, not developer-mode servers. A private plugin hosted on a [ChatGPT Site](https://help.openai.com/en/articles/20001547-hosting-a-plugin-with-chatgpt-sites) can pass calls through to Grammata. This needs access to Sites.

1. Create a Site named **Grammata** from ChatGPT on the web or desktop, or ask your ChatGPT dot to create one, and give it this prompt:

   > Build a private ChatGPT plugin named Grammata that proxies `https://grammata.deavus.workers.dev/mcp`. Enable the Site's MCP capability and serve `POST /mcp`, handling `server/discover` locally (MCP `2026-07-28`, tools capability). Pass `tools/list` and `tools/call` through unchanged: same tool names, schemas, annotations, results, cursors and errors. Send only `Content-Type: application/json`, `Accept: application/json, text/event-stream` and `User-Agent: Grammata-ChatGPT/1.0` upstream, and never forward ChatGPT headers or conversation data. Publish to **Just me**.

2. Install and connect the plugin if prompted. It's under **Plugins → Personal → Created by you**.
3. In a regular ChatGPT chat on the web or iPhone (no dot needed), try: "@Grammata Read Romans 3:23 in KJV and WEB, look up Strong's G266, and retrieve three cross-references. Include source attribution for each."
4. Republish the Site whenever Grammata's tools change, then start a new chat. Existing chats may keep the old tool list.

The plugin is private, but the Grammata server still receives each call's tool name and arguments.

## Bible study skill

[`skills/grammata-bible-study/SKILL.md`](skills/grammata-bible-study/SKILL.md) is a Bible study method for agents that use Grammata, with a tool reference in [`reference.md`](skills/grammata-bible-study/reference.md). It is a standard `SKILL.md` with `name`/`description` frontmatter: agents that support skills can load it, and others can paste it in as instructions. It keeps studies grounded in tool results rather than the model's memory.

## Lens skills

[`skills/lenses/`](skills/lenses/) holds optional school-of-thought lens skills that are used alongside the baseline Bible study skill. The first is the dispensational lens pilot, in three parts:

- [`dispensational-hermeneutic`](skills/lenses/dispensational-hermeneutic/SKILL.md): the lens rules and dispensational distinctives, written as questions to test.
- [`dispensational-topical-study`](skills/lenses/dispensational-topical-study/SKILL.md): a dispensation-by-dispensation topical or doctrinal study.
- [`dispensational-word-study`](skills/lenses/dispensational-word-study/SKILL.md): a word study that tests the word's use across dispensations.

A lens is applied only after the neutral evidence pass of the baseline skill, and only when that reading is asked for or relevant. Lens questions are tested against the evidence, not assumed. A tradition's positions are quoted only from confessions or commentary on the server; otherwise the skill says the source isn't available on the server. Every audit claim is tagged by source.

## Support

Grammata is free and open source. The public endpoint runs on a small paid Cloudflare plan. If it helps your study, you can chip in toward hosting at [Ko-fi](https://ko-fi.com/grammata).

## Tools

All tools are annotated `readOnlyHint: true, idempotentHint: true, openWorldHint: false, destructiveHint: false`.

| Tool | What it returns |
|---|---|
| `get_passage(reference, translations?, versification?, original?, cursor?)` | Verses for refs like "2 Cor 13:14", "John 14:16-17,26; 15:26", "Psalm 23", "John 3:36-4:2" in kjv/web/bsb. Max 200 verses per call, and the **whole serialized response** (verses, notes, attribution, cursor) stays within 32,768 bytes; the page ends early with `next_cursor` and a note. The same whole-response budget applies to `strongs_occurrences`, `cross_references`, `search_text`, `topic_lookup` and `tagged_text`. `versification: "hebrew"|"greek"` reads the reference *in that numbering* (a verse that does not exist there, e.g. Greek 2 Cor 13:14, is `VERSE_OUT_OF_RANGE` with the English equivalent) and maps it to English ids. `original: "text"|"words"` adds STEPBible Hebrew/Greek with Strong's. |
| `search_text(query, translation?, match?, books?, testament?, order?, limit?, cursor?)` | FTS5 whole-word search; verse ids + text, total, cursor. `match`: all / any / phrase / fts5. |
| `strongs_lookup(id, thayer?, full_definition?)` | Lemma, transliteration, gloss (`gloss_source`: lexicon), the contextual per-word glosses STEPBible uses in tagged text (`word_glosses`), senses with counts, occurrence counts. **Greek**: `definition` (Abbott-Smith via TBESG, `definition_source`). **Hebrew/Aramaic**: `definitions` with two separate, source-labelled parts: `strongs` (Strong's 1890 dictionary: headword, transliteration, pronunciation, part of speech, derivation, definition, KJV usage) and `bdb` (Brown-Driver-Briggs condensed outline: headword, page, head text, nested `senses`), both from Open Scriptures HebrewLexicon; see "Hebrew definitions" below. Accepts G4151 / g4151 / G04151 / H7307 / H0122a / sense ids such as G4151H. **Greek, `thayer: true` (opt-in, default false)** adds `thayer` (Thayer's Greek-English Lexicon, 1889, keyed to Strong's numbers: `headword`, verbatim `definition`, `truncated`/`full_length`), a separate, labelled source beside Abbott-Smith; a sense id shows its base number's Thayer entry. Without it a short `thayer_hint` says the entry exists. The tool description tells the calling agent when to ask for it: a word study, a many-sensed or disputed word, or any request for lexical depth; Thayer entries run to several KB (G1909 has 30,000+ characters), so a quick gloss does not need them. `full_definition` lifts the ~1,500-character default for either language and for Thayer. |
| `strongs_occurrences(id, books?, testament?, edition?, morph?, morph_code?, words?, translation?, limit?, cursor?)` | Every verse containing the number, with totals (verses, words; Greek split TR/NA), paginated. A base id returns all senses with per-sense counts (`senses`); a sense id (G4151G) returns only that sense. **`morph`** (e.g. `{"case": "genitive"}`) or **`morph_code`** (`N-GSN`, `V-PA*`, `HVqp3ms`) keeps only words with that parsing, and the totals then count only those words; **`words: true`** adds, per verse, the matching words (surface, transliteration, morph code, sense id for a base id) and a `morph_legend` of STEPBible's expansions. Default responses are unchanged (no morph data) so they stay compact. |
| `tagged_text(reference, versification?, compact?, translation?, cursor?)` | The Hebrew/Aramaic (TAHOT) or Greek (TAGNT) text of a verse or passage, word by word: `word`, `translit`, STEPBible's contextual `gloss`, `strongs` (with sense letter), `morph` code and its expanded `parse` (e.g. `N-GSN` = "Noun Genitive Singular Neuter"). Merged Greek words and Hebrew words with prefixes list each part under `parts`. `versification` reads the reference in English (default), Hebrew or Greek numbering. `compact: true` sends each word as an array `[word, translit, gloss, strongs, morph, extra?]` plus one `morph_legend` for the page instead of an inline `parse` per word (Romans 8: 27 verses per page instead of 11). `translation` (kjv/web/bsb) adds that translation's text to each verse for parallel reading. Words of a TR-only epistle subscription are marked `subscription`. |
| `cross_references(reference, versification?, order?, min_votes?, books?, testament?, translation?, limit?, cursor?)` | OpenBible.info cross-references for a verse, range (up to 200 verses) or chapter: each target as a verse id or range (`Prov.8.22-30`) with its **vote count as data**. `order`: `votes` (default) or `canonical` (Genesis to Revelation). `min_votes` (default 0) filters; **net-negative entries are excluded by default** and included by passing a negative `min_votes`. `books`/`testament` limit the targets, `translation` adds target text (targets over 8 verses get `text: null`), `limit` (default 25, max 100) + cursor page. OpenBible's 3 John 1:15 (KJV has 14 verses) is remapped to 3 John 1:14 through STEPBible's versification table and marked `remapped_from`; any other reference that does not exist in KJV numbering would come back under `unmapped`, never silently dropped. The first page's attribution names the OpenBible snapshot (`version`: the date in the data file's own header) and the `sha256` of the file the build loaded. `reference` is English (KJV) numbering unless `versification` says `hebrew` or `greek`. |
| `textual_variants(reference, versification?, text?, only_variants?, cursor?)` | New Testament only. The SBL Greek New Testament text of each verse and its **apparatus entries, verbatim** (`"Ἰησοῦ WH Treg NA28 ] + μὴ κατὰ σάρκα ... RP"`: SBLGNT reading and agreeing editions, then the other readings), with a `sigla` legend for the editions cited (WH, Treg, NA28, RP, NIV, ...). KJV verse ids; `sblgnt_ref` gives the SBLGNT's own number where it differs (2 Cor 13:13 = KJV 13:14); verses the SBLGNT does not print (Matt 17:21) are listed in `not_in_sblgnt`, and their apparatus entry is on the verse before. `versification: "greek"` reads the reference in SBLGNT numbering. Up to 200 verses, 32 KB per page. |
| `confession_lookup(document?, section? \| search? \| verse?, proofs?, limit?, cursor?)` | Westminster Confession of Faith (`wcf`), Larger (`wlc`) and Shorter (`wsc`) Catechisms, verbatim. `section`: `"1"`, `"1-3"`, `"1.6"` (WCF) or `"21"`, `"21-25"` (catechisms), proof texts included by default (OSIS ids, plus the text with its `[n]` marks); `search`: all words, case-insensitive; `verse`: every section/question whose proof texts include the verse, with `matched_proofs`. `document` alone = table of contents. |
| `topic_lookup(topic \| search \| verse, limit?, cursor?)` | Exactly one of: `topic` = a heading's outline (nested `sub` levels, `refs` arrays, Nave's own `see` cross-references); `search` = `heading_matches` (exact > prefix > word in the heading; Nave's own See headings included) listed before `label_matches` (headings that only have the words in a sub-entry label), default 10, max 100, with `total_heading_matches` / `total_label_matches`; `verse` (with optional `versification`) = every heading whose references contain the verse, including inside ranges ("Acts.2.2-4") and bare chapters ("Acts.2"). More than one (or none) is `INVALID_ARGUMENT`. |
| `dictionary_lookup(term \| search \| verse, dictionary?, detail?, match?, order?, limit?, cursor?)` | Easton's Bible Dictionary (1897; `easton`, 3,963 articles) and the International Standard Bible Encyclopedia (1915; `isbe`, 9,349 articles, some book-length), verbatim, for background on people, places, customs, objects and terms. Exactly one of: `term` = a headword (case- and punctuation-insensitive; `"Amos (2)"` picks one of ISBE's numbered articles; a part of a combined headword such as "SWADDLE; SWADDLING-BAND" is found; a miss is `UNKNOWN_TERM` listing the nearest headwords) returns the article text, paged at 32,768 bytes per response with `next_cursor` continuing at a paragraph break (`text_range` shows the characters); `search` = words in headwords and article text (FTS5, whole words, `*` prefix; `match` all/any/phrase; `order` relevance (bm25, headword weighted 10x) or alphabetical); `verse` = the articles that cite the verse (or a range around it) by book name, `cites` listing which of a passage's verses each article cites. `detail`: `full` (default for term), `brief` (default for search/verse: headword, size and the first ~520 characters), `snippet` (search: matching passages marked «like this»). With no argument it lists the two works. Each result names its dictionary and carries its attribution; both are 19th/early-20th-century works whose statements are their authors' own, and the server does not interpret or endorse them. |
| `commentary(reference?, authors? \| works?, exclude?, detail?, versification?, cursor?)` | Verbatim commentary on a verse, range or chapter (up to 200 verses) from Jamieson-Fausset-Brown (`jfb`, 1871), Matthew Henry Complete (`mhc`, 1706-1721, by sections), Barnes' NT notes (`barnes`), Adam Clarke (`clarke`) and Scofield's own notes (`scofield`, 1917). Every entry whose verses overlap the request, labelled with work, author's name and date; book/chapter introductions at 1:1 / verse 1. `detail`: `full` (default, paged by paragraph within 32,768 bytes, `next_cursor`) or `outline`. `works`/`authors`: allow-list; `exclude`: `axis:value` tags to leave out (e.g. `soteriology:arminian`); excluded works are named in `excluded_works`. No reference lists the works. |
| `commentary_search(query, authors? \| works?, exclude?, match?, order?, detail?, books?, testament?, limit?, cursor?)` | Full-text search over the five commentaries (FTS5, whole words, `*` prefix, `all`/`any`/`phrase`), snippets with the matched words marked «», most relevant (bm25) or canonical order, book/testament filter by the passage commented on. |
| `commentary_works()` | The five works with author(s), dates, scope, entry counts, attribution, and factual tags on three axes (soteriology, eschatology, tradition), each with a source note and basis. |

Thirteen tools in all. Verse ids are OSIS-style in **English (KJV) versification** (`2Cor.13.14`). Hebrew (MT) and Greek (NA28)
numbering are mapped internally; `alt_numbering` shows the source numbering where it differs.
Every response carries an `attribution` array, listed once per response with a source `id` (first pages add `url`; continuation pages, i.e. requests with a cursor, keep id/source/license/credit). Errors are specific (`UNKNOWN_BOOK`, `VERSE_OUT_OF_RANGE`, `UNKNOWN_STRONGS`, `INVALID_TRANSLATION`, ...) with suggestions.

### Strong's sense suffixes

A letter after a Strong's number is STEPBible's *Disambiguated Strong's* (dStrong) sense, kept exactly as tagged upstream:
`G4151G` = pneuma "spirit", `G4151H` = pneuma "breath/wind" (TBESG labels H "a Meaning of" G); `G2264G/H/I` are three different Herods.
Per STEPBible's TBESG header, letters start at G unless Extended Strong's (OpenScriptures/BDB) already subdivides the number with A, B...;
a different letter means a different person/place sharing one number, or a significantly different sub-meaning. The base id (`G4151`)
covers every sense; a lettered id selects one. A sense that is not attested (`G3875H`) is an `UNKNOWN_SENSE` error listing the attested ones; it never falls back to the base entry.
These letters are **STEPBible's editorial judgments** about which sub-meaning a word carries, relayed unaltered; they are not neutral data and the server does not endorse them. The tool descriptions and every response that uses a sense letter say so, and the base id counts every sense.
Example: John 3:8's second *pneuma* is tagged `G4151H` upstream; it stays that way.

### Morphology and parsing codes

Every Hebrew/Aramaic (TAHOT) and Greek (TAGNT) word carries STEPBible's morphology code (`N-GSN`, `V-PAI-3S`, `HVqp3ms`, `HR/Ncfsa`). The expansion of each of the 1,878 codes in use comes from STEPBible's **TEGMC** (Greek) and **TEHMC** (Hebrew/Aramaic) tables (CC BY 4.0): the published parsing phrase, verbatim (`parse`), and its feature list, which drives the `morph` filter. Features, as STEPBible publishes them:
Greek `function, tense, voice, mood, person, case, number, gender, extra`; Hebrew/Aramaic `function, stem, form, tense, voice, mood, person, gender, number, state, action, extra`. Values are matched case-insensitively and exactly (Greek person is `1st/2nd/3rd`; `first/second/third` is accepted); a value no code has returns the list of valid values, and a feature a language does not have (Hebrew has no case) is an `INVALID_ARGUMENT` saying so.
STEPBible derives Hebrew verb tense, voice and mood from stem and form and calls them likely rather than definite; the server repeats that in responses. Hebrew prefixes appear as separate parts with STEPBible's `H90xx` morpheme numbers (`H9003` "in"), which are not Strong's numbers and are not indexed.
`get_passage` with `original: "words"` is unchanged (surface|translit|Strong's|gloss); morphology is in `tagged_text` and `strongs_occurrences`.

### Extended Greek numbers (G6000 and up)

STEPBible's tagging uses numbers above Strong's G5624 (G6000-G6090 from the NASB, G6091+ variants and Apostolic Bible/LXX forms, G10000+ Hebrew-equivalent names). `strongs_lookup` and `strongs_occurrences` accept them and add a `crosswalk` from TBESG's own relation column ("a Form of", "a Spelling of", "a Combination of", "the Greek of", "a Name of", ...; 571 relations, 74 from extended numbers) with the related id's own counts, and `referenced_by` in the other direction. **Counts are never merged**: `G6063` (οἶδα, "a Form of G1492H") has 264 verses of its own and says that G1492's are not included. Their definitions are Abbott-Smith's where he has one, otherwise Middle Liddell or STEPBible scholars (`definition_basis`).

### Known source errors and flags

A response that contains an item with a known defect in its source carries `source_flags` (`id, kind, where, note, see: "KNOWN-SOURCE-ERRORS.md"`) and the item carries `flags: [id]`. Example: Nave's HOLY SPIRIT > SIN AGAINST prints "Lu 2:10; 12:10"; the CCEL source has it, it is probably a misprint for Luke 12:10, and it is served as printed and flagged. The registry is `src/known-errors.ts`; a test keeps it in sync with [KNOWN-SOURCE-ERRORS.md](KNOWN-SOURCE-ERRORS.md).

### What the server repaired or marked in the data (v0.5.0)

- **Nave's nesting**: all-capitals sub-headings ("INSTANCES OF", "DRY") that the source prints flat are nested over the lines that follow (41 sub-headings, 457 lines, 31 topics). Other label-only lines are left as printed.
- **Verse markers** such as "[14] The" no longer start glosses (46 words); 5 alternative-location markers ("{14.26}", "[13.1]") are stripped as well (listed in the build report).
- **Epistle subscriptions** (14 books, Rom 16:27 ... Heb 13:25): marked `subscription` from STEPBible's own markings (extra text, no critical edition); never removed or judged. The closing ἀμήν before a subscription is verse text and stays outside the mark (v0.5.1 fix; see KNOWN-SOURCE-ERRORS.md).
- **Psalm titles**: the superscription verses are recorded; `get_passage` notes that English verse 1 is Hebrew 1-3 (Psalm 51:1 = Hebrew 51:1-3) and `alt_numbering` shows the range.
- **Source labels**: Nave's results carry `source: "naves"` and a note that headings and sub-entry labels are Nave's 1896 editorial classification; Greek definitions say remarks in brackets are Abbott-Smith's own, not the server's.

### Hebrew definitions

`strongs_lookup` for an H id returns two separate definitions from the Open Scriptures **HebrewLexicon** (the Open Scriptures Hebrew Bible Project; CC BY 4.0; the underlying Strong's 1890 and Brown-Driver-Briggs texts are public domain), each labelled with its source id:

- `definitions.strongs` (`oshb_strongs`): Strong's Hebrew Dictionary, one entry per number H1-H8674 (so every number can be looked up, including the 161 the tagged text never uses). Fields: headword, transliteration, pronunciation, part of speech, derivation (`from H7306;`, cross-reference numbers written as H-ids), definition, KJV usage, and `editor_notes` where OSHB recorded a correction.
- `definitions.bdb` (`oshb_bdb`): OSHB's *condensed* BDB: head text and a nested outline of senses (`n`, `text`, sub-`senses`), with `bdb_id`, BDB `page`, the index `headword`/`transliteration`/`index_gloss`, and OSHB's completeness `status` (base, ref, made, done, new). Most citations are omitted by OSHB; those present are OSIS ids in **BDB's Hebrew numbering** (`Joel.4.14` = English Joel 3:14; use `get_passage` with `versification: "hebrew"`). TWOT numbers in the index are not used.

How an id finds its BDB entry (the `match` field says which case applied):
1. `exact`: the id's own key. `H0122a` is read as STEPBible's `H122A`; STEPBible's eStrong table (TBESH key columns only; its definitions are never read) maps `H122A` to BDB key `122a`, and OSHB's AugIndex -> LexicalIndex -> BDB id gives the entry. A bare number with one entry (H7307 -> key `7307`) is exact too.
2. `base_number`: a lettered STEPBible sense that BDB does not split (`H7307G`/`H/I/J`, which STEPBible disambiguates by meaning) shows the BDB entry for its number and a note says so.
3. `none` with `variants`: a bare number that BDB divides (`H3588` -> `H3588A/B/C`) lists the splits instead of guessing; look one up.
Strong's 1890 has one entry per number, so a lettered id shows its number's entry (noted).

Size: the default is about 1,500 characters of BDB outline, in whole senses (a first sense longer than that is cut at a word boundary), with `truncated`, `senses_returned` and `senses_total`; `full_definition: true` returns the whole outline (the longest, H6, is about 5 KB). Not used: `StrongHebrewG.xml` from openscriptures/strongs (carries TWOT text, (c) Moody) and STEPBible TBESH's meanings (Online Bible's Abridged BDB; permission needed).

### Cross-references

OpenBible.info's ~345k references (CC BY; compiled mainly from the public-domain Treasury of Scripture Knowledge, votes seeded from OpenBible's own sources) use English numbering, so they map directly onto KJV verse ids. Every source and target verse is checked against the KJV verse table at build time. All 344,799 rows load: 344,794 map directly and the other five involve **3 John 1:15**, which KJV numbering does not have (KJV 3 John has 14 verses; the Greek and Hebrew traditions split KJV 1:14 into 14 and 15). STEPBible's versification table (TVTMS, read through our `versification` rows) equates Greek 3 John 1:15 with KJV 1:14, so those five rows are remapped to 3 John 1:14 (`2John.1.1-3John.1.15` becomes `2John.1.1-3John.1.14`; the one row whose *source* was 3 John 1:15 now hangs off 3John.1.14). Each remapped result carries `remapped_from` with OpenBible's original reference and the table used, and the response notes it; the originals are kept in the `xref_remapped` table. A reference that cannot be mapped at all would be kept in `xref_unmapped` and returned under `unmapped` (none at present). 1,172 rows have net negative votes (users voted them down) and 2,149 have zero; negatives are excluded unless `min_votes` is negative. `votes` is OpenBible's net vote count, nothing more.

### Notes on the data

- **KJV italics**: words the translators supplied are returned in `[square brackets]`. KJV and BSB print the divine name (YHWH) as LORD; WEB prints Yahweh, so counts differ by translation. For the Hebrew name itself use `strongs_occurrences` with `H3068`.
- **Two glosses**: `strongs_lookup` `gloss` is the lexicon gloss (TBESG for Greek, e.g. G3875 "counsellor"); `word_glosses` are the per-word glosses STEPBible attaches in TAGNT/TAHOT (G3875 "Helper"), which is what `get_passage` with `original: "words"` shows.
- **Translations**: translation arguments are plain strings validated by the server (not schema enums) so an unsupported name such as ESV or NET reaches the server and gets an `INVALID_TRANSLATION` explanation (not openly licensed). Available: kjv, web, bsb.
- **Counts changed in 0.3.0**: a merged Greek word (`κἀγώ` = G1473 + G2532; 255 words) used to be indexed only under its first Strong's number; it is now indexed under every part, each with its own morph. G2532 gains 87 words (9,498 -> 9,585), G1537 +3, G4057 4 -> 9; nothing else moved.
- **Known source errors** and the deterministic repairs applied to Nave's markup are listed in [KNOWN-SOURCE-ERRORS.md](KNOWN-SOURCE-ERRORS.md).

## Run locally

Requires Node 20+ (tested on Node 24), bash, curl, unzip, python3 (used only by the fetch script for URL encoding).

```bash
npm install
npm run fetch-data      # downloads sources into data/raw/ (not committed) and verifies every file against scripts/sources.lock; GitHub sources are pinned to commits, the unversioned OpenBible download to its SHA-256 (it fails with an explanation if OpenBible publishes a new export)
npm run build-db        # builds data/bible.db (~5 s) and data/build-report.json
npm test                # automated tests (in-process)
npm start               # MCP endpoint at http://127.0.0.1:8787/mcp
npm run smoke           # in another shell: acceptance checks over HTTP (also reload-test: a running process re-opens a rebuilt database)
npm run stdio-test      # acceptance checks over stdio (starts src/stdio.ts through a launcher script; pass its path as an argument)
npm run connector-check  # which stdio connector processes are running, and are they older than the last src/ edit (STALE) or current (OK)
```

### stdio transport (for MCP clients that launch a local command)

`src/stdio.ts` serves the same handler and the same local SQLite database over newline-delimited
JSON-RPC on stdin/stdout. Only protocol messages go to stdout; the one startup log line goes to stderr.
Configure the client with command `node`, args `["--import", "tsx", "<repo>/src/stdio.ts"]`, and the
working directory set to the repository (or set `DB_PATH` to the absolute path of `data/bible.db`).
A small launcher script can wrap this to resolve absolute paths from any working directory.

**When to restart the connector.** There is no build step: `tsx` compiles `src/` when the process starts, so a *new* process always runs the current code, and a running process keeps the code it started with. Restart it after any change under `src/` (this release changes tool schemas and adds tools, so restart after pulling it). The database is different: a rebuilt `data/bible.db` is renamed into place atomically and a running process re-opens it by itself, no restart needed. `npm run connector-check` lists the running processes and marks any that started before the last `src/` edit as STALE; a stale process also logs a warning to stderr after 30 s. On stdio the server declares `tools.listChanged` and announces `notifications/tools/list_changed` after the client's `initialized`, so a client that cached an older tool list can re-read it; a client that never re-reads tool lists needs the connector entry refreshed (removed and re-added) on its side.

### Same thing on the Workers runtime (local D1, no account)

```bash
npm run export-d1-sql   # data/d1/part-N.sql (each under the free plan's 100k rows-written/day)
for f in data/d1/part-*.sql; do npx wrangler d1 execute grammata --local --file "$f"; done
npx wrangler dev --local --port 8788
npm run smoke -- http://127.0.0.1:8788/mcp
```

### Connect a client

Any MCP client that supports Streamable HTTP: URL `http://127.0.0.1:8787/mcp`. The server is stateless
(no sessions, no SSE; JSON responses), which keeps Worker CPU per request in the low milliseconds.

## Deploy (later, needs the maintainer's Cloudflare account)

1. `npx wrangler d1 create grammata` and put the id in `wrangler.toml`.
2. Import `data/d1/part-1.sql` with `--remote`, then part 2 and part 3 on the next two UTC days (free plan: 100,000 rows written/day; estimated 64.6k + 61.2k + 62.8k = about 189k rows, indexes included; `npm run export-d1-sql` packs the parts to stay under 75k each and fails otherwise).
3. `npx wrangler d1 migrations apply grammata --remote` (adds the daily request counter), then `npx wrangler deploy`, then `SMOKE_MIN_INTERVAL_MS=550 npm run smoke -- https://<worker>/mcp`.

## Layout

```
src/books.ts        66 books, aliases, verse-id helpers
src/refs.ts         reference parser + validation (English/KJV versification)
src/tools.ts        the thirteen tools
skills/             grammata-bible-study: SKILL.md and reference.md
skills/lenses/      optional lens skills: dispensational-hermeneutic, dispensational-topical-study, dispensational-word-study
src/stdio.ts        stdio entry point (newline-delimited JSON-RPC)
src/mcp.ts          stateless JSON-RPC / Streamable HTTP handler
src/worker.ts       Cloudflare Worker entry (D1)
src/limits.ts       per-client rate limit and global daily cap (Worker only)
migrations/         D1 migrations for tables added after the data import
src/node-server.ts  local Node entry (better-sqlite3)
src/schema.ts       SQLite/D1 schema
src/sources.ts      dataset licenses + attribution emitted on every response
scripts/            fetch-data.sh + sources.lock (pins), build-db.ts (+ xml-lite.ts, sword-zld.ts for the SWORD dictionary modules), export-d1-sql.ts, verify-d1-sql.ts, smoke.ts, stdio-test.ts, connector-check.ts, bench.ts, bench-v3.ts (CPU probe for the heaviest v0.3/v0.4 calls), bench-v6.ts (v0.6.0 and v0.6.1 tools), call.ts, local-call.ts
test/               node:test suite + shared acceptance checks
```

## Limits

The deployed Worker has two limits (v0.7.2). The local Node and stdio servers have neither.

- **Per client**: 120 requests per 60 seconds per client IP (`CF-Connecting-IP`), using the Workers Rate Limiting binding (`CLIENT_LIMITER` in `wrangler.toml`). It is approximate and counted per Cloudflare location. **Known issue (2026-12-13):** on the deployed Worker this binding returned `success: true` for every call, even with one fixed key and over 150 calls in 8 seconds, so it is not enforcing yet. It does enforce in local `wrangler dev` (the 121st call gets 429). The daily cap below is enforced.
- **Global daily cap**: 100,000 requests per UTC day, set by the `DAILY_REQUEST_CAP` variable in `wrangler.toml`. It is counted in the D1 table `request_counts` (one row per UTC day, `migrations/0001_request_counts.sql`).
- Every request except CORS `OPTIONS` preflights counts, including `initialize`, `tools/list`, `GET /` and unknown paths. Each counted request adds one D1 row written.
- Over either limit, the server returns HTTP 429 with a `Retry-After` header and a JSON-RPC error (code -32029) whose `data.limit` is `per_client` or `daily` and whose message says when the limit resets. Once the daily cap is reached, each isolate refuses further requests until the next UTC day without querying D1.
- If a limit check itself fails, the request is allowed.
- Remote smoke tests: the suite sends about 830 requests, so pace it to stay under 120 per minute: `SMOKE_MIN_INTERVAL_MS=550 npm run smoke -- https://grammata.deavus.workers.dev/mcp`.

## Changes in v0.7.3

- **Skill guidance**: README section "Use Grammata with a skill" near the top; the `initialize` result's `instructions` (HTTP and stdio) now carries the sourcing ground rule and links the [Bible study skill](skills/grammata-bible-study/SKILL.md); the `get_passage`, `commentary` and `commentary_search` descriptions end with "Quote only from these results, never from memory."
- The Bible study skill was added to the repo in `skills/grammata-bible-study/` (commit dddb283).

## Changes in v0.7.2

- **Abuse and cost protection** on the deployed Worker: per-client limit of 120 requests per 60 s and a global cap of 100,000 requests per UTC day. See [Limits](#limits).
- README: hosting corrected to Workers Paid ($5/month); "Connect from an assistant" section added; references to a nonexistent `grammata-launch.sh` corrected.

## Changes in v0.7.1

- **`commentary` CPU**: on the deployed Worker, full-text `commentary` calls took 11-22 ms of CPU (free-tier budget 10 ms). Profiling showed the cause: the page-fitting step measured text size by `JSON.stringify` on prefixes of long entries, about 15 times per binary-search step (John 3:16 stringified about 370,000 characters per call). It now counts the JSON-escaped UTF-8 bytes directly, with identical results (checked on 4,805 slices). The response shape is unchanged. Full-text pages are now limited to about 5,000 bytes instead of 32,768 bytes, and `detail: "outline"` pages list at most 20 entries (previously up to 100, within 32,768 bytes); `next_cursor` continues as before, so a passage takes more calls to read in full.
- **`commentary` `max_chars`** (200-30000, optional): return at most that many characters of each entry. A longer entry is cut at a paragraph or word boundary and marked `truncated: true`, with `continue_cursor`; pass it as `cursor` to read the rest of that entry. Without `max_chars` nothing changes. This answers the test user's backlog item 3 (Henry's long sections).

## Changes in v0.7.0

- **New tools `commentary`, `commentary_search`, `commentary_works`**: five public-domain commentaries, verbatim, each entry labelled with work, author and date: Jamieson-Fausset-Brown (16,945 entries), Matthew Henry Complete (5,357 sections), Barnes' NT notes (7,457), Adam Clarke (22,077) and the Scofield Reference Bible notes (3,214; labelled as Scofield's own). Matthew Henry, JFB and Scofield come from the CrossWire SWORD modules, Barnes and Clarke from the HelloAO Free Use Bible API (PDM 1.0); every source file is pinned by SHA-256 in `scripts/sources.lock` and fetched at build time only. Each comment is its author's own view; the server neither endorses it nor interprets.
- **Source change from the approved plan (the maintainer to confirm)**: JFB and Matthew Henry come from CrossWire instead of HelloAO: the HelloAO copies have missing chapters, introductions attached to the wrong chapter and misnumbered entries (match with CrossWire: JFB 23%, Henry 5%; Barnes 99.8%, Clarke 95%). Details in `LICENSES/ATTRIBUTION.md`.
- **Tradition tags and filters (neutral, sourced)**: each work has tags on three separate axes, `soteriology`, `eschatology` and `tradition`, each with a source note and a basis (denomination, own-text, biographical, secondary). `unstated` where no clear source exists; multi-author works are `mixed` where contributors differ (JFB eschatology: Brown postmillennial, Fausset premillennial), with optional per-contributor entries. `commentary` and `commentary_search` take `works` (allow-list) and `exclude` (e.g. `["soteriology:arminian"]`); by default nothing is excluded, and every excluded work is named in `excluded_works`. Filters use the work-level tag; a mixed work is kept (with a note naming the contributor) when one of its values is excluded. Tags live in `src/commentary-meta.ts`.
- **`cross_references` `per_verse: n`** (opt-in, 1-50): keep each source verse's top n references by votes and list them source verse by source verse, so a few heavily voted verses do not fill every slot (the test user's Ephesians 6 note: 467 references by default, the first 25 from 9 verses; with `per_verse: 2` 48 references over all 24 verses). Default behavior unchanged.
- **Database**: 129.1 MiB -> 259.5 MiB (+130.4 MiB: commentary text 93.6 MiB, FTS5 index 35.9 MiB, chapter index 0.1 MiB). FTS is external-content with token positions (needed for snippets and phrase search).
- **D1 import**: 6 parts of 72,828-73,742 estimated rows each (budget 75,000, hard limit 100,000); `commentary` is cut into id ranges of about 4 MB of text, each loaded with its own FTS slice; the replay check (`npm run verify-d1-sql`) is lossless.
- **CPU** (`scripts/bench-v7.ts`, in-process, warm, includes SQLite time): passage lookups 1-3 ms, typical searches 2-15 ms; the worst are one-word searches that match most of the 55k entries ("the" with limit 100: about 57 ms, "God OR Lord" in canonical order: about 34 ms), all of it FTS/SQLite time rather than Worker JavaScript. On D1 that is query time, not Worker CPU, but each such call reads many rows against the 5 M rows/day free-tier read budget.
- Extraction: OSIS paragraphs, titles and list items become lines, other tags are dropped (Henry's footnotes kept in brackets), entities decoded (including 60 double-escaped ones in Henry); Scofield's 66 "Read first chapter of ..." navigation lines are dropped. A comment the module links to several verses is one entry covering that range. A chapter introduction covers verse 1 and any verses before the first comment.
- Not included: Robertson's Word Pictures (deferred), the Concise Matthew Henry, Barnes' Old Testament, Scofield's Bible text.

## Changes in v0.6.1

- **New tool `dictionary_lookup`**: Easton's Bible Dictionary (1897, 3,963 articles) and the International Standard Bible Encyclopedia (1915, 9,349 articles) from the CrossWire SWORD modules (both declare Public Domain; pinned by SHA-256, read by `scripts/sword-zld.ts`). Headword lookup (exact, case-insensitive, numbered and combined headwords, near-miss suggestions), full-text search, and "which articles cite this verse". Requested by the test user (item 6 of his wish list: ISBE and Easton's). They complement Nave's (verses by topic, no prose) and Strong's (word level): background on people, places, customs and terms for lesson preparation.
- **`strongs_lookup` Thayer is now opt-in** (`thayer: true`, default false): the Thayer entry is long and most lookups only need a gloss. A `thayer_hint` says it is available; the tool description tells the calling agent when to ask for it. The maintainer's decision.
- Westminster Standards: unchanged (labelled as Westminster Standards, not as a generic "confession").
- **Database**: 86.5 MiB -> 129.1 MiB (+42.6 MiB: article text 27.0 MiB, FTS5 index 14.3 MiB, verse index 1.0 MiB, headword index 0.2 MiB). ISBE is 90% of the text (22.8 M of 25.3 M characters), so roughly 38 of the 42.6 MiB; leaving ISBE out of the FTS index would save about 12.7 MiB but make most of the library unsearchable, and the database is far below D1's 500 MB cap, so it stays indexed. The D1 import is 4 parts of at most about 69,400 estimated rows each (the dictionary table and its FTS slices travel together in one part, about 69,000 rows).
- Extraction: the module's text is kept as is (tags removed, entities decoded, line wraps inside a paragraph folded to a space, paragraphs separated by a blank line). 31 ISBE entries have no text in the module and are skipped (listed in `data/build-report.json`). ISBE's module text lacks the printed book's Greek and Hebrew script (transliterations are in parentheses with the word missing) and has some OCR artifacts; both are served as they are. Easton has two duplicate headwords (Kadesh, Salmon) and both are kept.
- **Verse index limits**: the modules tag scripture references with OSIS ids, but tag continuation references ("; 16:7", ",12", "27-30") with a guessed book (often Genesis). Only citations whose printed text names the book and chapter that its tag says are indexed: Easton 18,286 of 24,092 and ISBE 74,348 of 93,162 tagged references. A whole-chapter citation ("Rom. 8") is listed only when the requested verses cover the whole chapter. So `verse` can miss an article that mentions the verse only as a continuation reference; the response says so.
- D1 export: `dictionary_fts` (external-content FTS5) is filled in 13 slices of about 2 MB of article text each instead of one `rebuild`; the replay check also compares an FTS query and its bm25 scores.

## Changes in v0.6.0

- **New tool `textual_variants`**: the SBL Greek New Testament and its critical apparatus (CC BY 4.0 since 2022), verbatim, with a sigla legend. 7,939 verses, 6,934 apparatus entries. Requested by the test user (NT variant apparatus).
- **New tool `confession_lookup`**: the Westminster Confession of Faith (172 sections), Larger Catechism (196) and Shorter Catechism (107), verbatim, with 4,486 proof-text references and a verse index (which sections cite Romans 8:28).
- **`strongs_lookup` adds Thayer** for Greek ids (5,521 entries, CC0 edition of the 1889 lexicon), labelled separately from Abbott-Smith.
- **Known source error**: TBESG/Abbott-Smith G4309 cites Rom 8:26 for προορίζω (it occurs only in 8:29-30); served as printed and flagged (`tbesg-g4309-rom-8-26`, `definition_flags` + `source_flags`). From the test user's Romans 8 report.
- **`cross_references`**: every reference now carries `from`, also for a single-verse request (it was only at the top level). From the test user's Romans 8 report.
- D1 export: a row with several long text columns now shares the first statement's budget between them (Thayer's longest entries sit beside packed verse lists); the replay check confirms the import is lossless.
- the test user's other Romans 8 notes are in `BACKLOG.md` (items 12-20). License review of the rest of his wish list is in `LICENSES/ATTRIBUTION.md` ("Not used").

## Changes in v0.5.4

- **Nave's references stored as the wrong chapter.** In 22 places the CCEL text prints a semicolon before a bare continuation number that the 1903 printing joins with a comma or hyphen, and CCEL's `osisRef` tags the bare number as a whole chapter. The build copied that tag, so AFFLICTIONS AND ADVERSITIES listed Acts 24 ("Comparatively light") and Rev 22 ("Impenitence is a cause of") instead of Acts 20:24 and Rev 2:22, and `topic_lookup {verse: "Acts 24:5"}` returned that topic. These 22 are now repaired from a fixed list checked against the 1903 printing (see `KNOWN-SOURCE-ERRORS.md`).
- **Untagged reference runs.** In a plain-text reference run recovered by the build, a bare number after a semicolon was read as a verse of the current chapter. It is now read as a chapter, so PAUL "Ac 25:13-27; 26" is Acts 25:13-27 and Acts 26 (it was Acts 25:26). One reference changed.
- In all, 23 of the 78,416 Nave's references changed, in 20 topics.
- Tests: the two AFFLICTIONS AND ADVERSITIES lines, the Acts 24:5 lookup, the PAUL line, and a whole-dataset round trip that compares every stored Nave's reference with an independent parse of the raw CCEL text.
- Low-impact items from the test user's report are listed in `BACKLOG.md` (items 6-11) and are not fixed.

## Changes in v0.5.3

- **TR variant readings were missing.** TAGNT records an alternative reading of a word in its "Meaning variants" column (for example Acts 2:47, where NA reads ἐπὶ τὸ αὐτό and TR reads τῇ ἐκκλησίᾳ). The build read only the main word of each line, so 3,984 variant words were never stored: 3,150 in TR, 25 in NA, 769 in other editions only, and 40 in both TR and NA. They are now stored right after the word they replace, with their edition mark, and counted in `strongs_occurrences` for the editions that have them.
- **Edition marks on NA words whose TR reading differs slightly.** TAGNT writes these as `N(k)O`. The bracketed `k` names the tradition whose reading differs; it does not mean the word is in TR. These words were treated as being in both editions. They are now marked NA, and the TR reading is the stored variant. Words marked NA-only before are unchanged.
- Low-impact items from the test user's reports are listed in `BACKLOG.md` and are not fixed.

## Changes in v0.5.2

- Psalm superscription notes (`get_passage`) appear only when the verse's own `alt_numbering` shows that the Hebrew numbering differs, and say the real offset (1 or 2). Psalms whose title is not numbered separately in Hebrew (e.g. Psalm 23:1) carry no note.
- `alt_numbering` is no longer lost when a `;`-separated reference list runs backwards (e.g. "Psalm 23; Psalm 3").
- Titus 3:15: STEPBible's TAGNT tags the last word of the TR subscription, Krētōn, as G3109 (Macedonia). It is kept as tagged and flagged (`tagnt-titus-3-15-kreton-mistagged`) in `source_flags`.
- `topic_lookup` search always returns both `heading_matches` and `label_matches`, as empty arrays when there are no matches.

## Changes in v0.5.1

- Closing ἀμήν is no longer marked as part of the TR subscription (our splitting bug; 7 endings).
- `topic_lookup` search totals agree with the listed heading and label matches.
- Psalm verses after verse 1 get a superscription-offset note when the Hebrew numbering differs.
- `source_flags[].see` is `KNOWN-SOURCE-ERRORS.md#<id>` (repo-relative path plus registry id).
- `topic_lookup` pages after the first keep their notes.
- The `strongs_occurrences` hint suggests a morph feature the id's own words have (Hebrew: stem, state or form).
- Compact `tagged_text`: the morph slot of a word with several parts holds the slash-joined codes of `extra.parts`. The default stays labeled.

## License

Code: MIT (see LICENSE). Data: see LICENSES/ATTRIBUTION.md — each dataset keeps its own license.
