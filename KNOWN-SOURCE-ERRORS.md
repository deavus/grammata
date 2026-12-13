# Known source errors and deliberate source repairs

The server never alters the text or tagging of a source to "improve" it. Where a defect is in the source itself it is served
as the source has it and listed here. Defects in the *markup* of a source that make references unreadable are repaired
deterministically in `scripts/build-db.ts` and also listed here (second section). `test/server.test.ts` fails if the build finds an
out-of-range Nave's reference that is not listed below.

## How known errors reach the client

Every entry below that the server can recognise is in the code registry `src/known-errors.ts` (the single source of truth; a test fails if an id is missing from this file). A response that contains an affected item carries `source_flags` (`[{id, kind, source, where, ref|verse, note, see}]`), and the item itself (an outline line, a topic match, a tagged verse) carries `flags: [id]`. Kinds: `probable_source_error` (the source is probably wrong; the note says what it probably meant), `reference_outside_scripture` (the cited verse does not exist) and `source_data_defect` (a structural defect in the tagging). The data is never altered. Registered ids:

| id | kind | where |
|---|---|---|
| `naves-holy-spirit-sin-against-luke-2-10` | probable_source_error | Nave's HOLY SPIRIT > SIN AGAINST, Luke.2.10 |
| `naves-miracles-design-of-exod-3-29` | reference_outside_scripture | Nave's MIRACLES > DESIGN OF, Exod.3.29 |
| `naves-miracles-mark-18-42`, `naves-miracles-mark-18-43` | reference_outside_scripture | Nave's MIRACLES, Mark.18.42-43 |
| `naves-music-1-chr-22-27`, `naves-music-1-chr-22-30` | reference_outside_scripture | Nave's MUSIC, 1Chr.22.27 and 22.30 |
| `tahot-1-chr-27-12-misaligned-morph` | source_data_defect | TAHOT 1 Chr 27:12 (served in tagged_text) |
| `tahot-neh-2-13-misaligned-morph` | source_data_defect | TAHOT Neh 2:13 (served in tagged_text) |
| `tagnt-titus-3-15-kreton-mistagged` | probable_source_error | TAGNT Titus 3:15, last word of the TR subscription (served in tagged_text, get_passage with original, strongs_occurrences G3109) |
| `tbesg-g4309-rom-8-26` | probable_source_error | TBESG (Abbott-Smith) definition of G4309, "with dupl. accusative, Rom.8:26" (served in strongs_lookup; `definition_flags`) |

To add one: append it to the registry, add a row to the tables here, and rebuild nothing (no data change).

## Source errors, kept as printed

### Nave's Topical Bible (CCEL ThML via neuu-org/bible-topics-dataset)

| Where | Reference as served | Observation |
|---|---|---|
| HOLY SPIRIT > SIN AGAINST | `Luke.2.10` | **Verified in the CCEL source** (v0.5.0): the ThML line reads "Lu 2:10; 12:10", and the earlier Brady Stephenson CSV carries it too, so it is not a parsing error. Luke 2:10 (the angel's "fear not") has nothing to do with the topic, so it is a probable misprint for Luke 12:10 alone; not checked against a page scan. Served as printed, never changed, and flagged in every response that contains it (id `naves-holy-spirit-sin-against-luke-2-10`, kind `probable_source_error`). |
| HOLY SPIRIT > General scriptures concerning | `John.1.9` | Source reads "Joh 1:9,32,33"; both digitizations agree. Served as printed. |
| MIRACLES > DESIGN OF | `Exod.3.29` | Source reads "Ex 3:19,29"; Exodus 3 has 22 verses. Both digitizations agree. The reference is stored but matches no real verse. |
| MIRACLES | `Mark.18.42`, `Mark.18.43` | Source reads "Mr 18:42, 43"; Mark has 16 chapters. Present in the CCEL text only (the earlier CSV did not carry it). Stored, matches no real verse. |
| MUSIC | `1Chr.22.27`, `1Chr.22.30` | Source reads "1Ch 22:27, 30"; 1 Chronicles 22 has 19 verses. Present in the CCEL text only. Stored, matches no real verse. |
| FEAR OF GOD, first line | (no label) | The source line is a bare list of references (Gen 35:5; Exod 18:21 ...); it has no label. It is the only Nave's entry without one. |
| HOLY SPIRIT, lines 2-3 | `see: INSPIRATION | WORD OF GOD, INSPIRATION OF` | Nave's prints these two "See" lines at the same outline level as "General scriptures concerning", directly before "INSPIRATION OF". They are served as one sibling entry; no attachment to a neighbour is inferred. |

### OpenBible.info cross-references

| Where | Observation |
|---|---|
| `3John.1.15` (5 rows) | OpenBible uses a numbering with a 3 John 1:15 (as the ESV/NRSV do); KJV numbering ends at 3 John 1:14. STEPBible's TVTMS equates 3 John 1:15 with KJV 1:14, and **the remap is applied** (since v0.4): the 5 rows are loaded under KJV numbering and marked `remapped_from` in `cross_references`; nothing is dropped. |

### STEPBible TAGNT / TAHOT / TBESG / TEGMC / TEHMC

| Where | Observation |
|---|---|
| John 3:8 (second "pneuma") | Tagged `G4151H` (STEPBible sense "breath/wind") in the upstream data. Kept; see the sense-suffix documentation in README.md. |
| 1 Chr 27:12 (the Q(K) entry לַ/בֵּן ... יְמִינִי) and Neh 2:13 | Two merged Ketiv/Qere words whose Strong's segments (`H9005/{H1121G}\\H9015/ /{H3227B}`) and morphology segments (`HRd/Ncmsa//Ngmsa`) do not pair one-to-one. Served with the raw morph string and no per-part pairing; their Strong's tags are still indexed. Listed in `morph_hebrew_words_misaligned` in data/build-report.json. |
| TEGMC PRT-N | The parsing phrase STEPBible publishes for `PRT-N` reads "Negative Particle Negative Negative" (served verbatim). |
| Titus 3:15, TR subscription, last word Κρητῶν (Krētōn) | STEPBible's TAGNT tags it `G3109=N-GSF-L`, dictionary form Μακεδονία (Macedonia), gloss "of Macedonia." (raw line `Tit.3.15#31=K`); the earlier Κρητῶν in the same subscription (`Tit.3.15#22=K`) is tagged `G2912` (Κρής, Cretan). The mistag is in STEPBible's data, not introduced by this server. **Kept as tagged** and flagged (id `tagnt-titus-3-15-kreton-mistagged`, kind `probable_source_error`) in tagged_text and in get_passage when the original words are included, and in strongs_occurrences for G3109, which counts this word. |
| TBESG G4309 (προορίζω) | The Abbott-Smith definition as edited in TBESG reads "with dupl. accusative, Rom.8:26". προορίζω does not occur in Rom 8:26: its six occurrences (TAGNT) are Acts 4:28, Rom 8:29, Rom 8:30, 1 Cor 2:7, Eph 1:5 and 1:11, and Thayer (1889) cites Rom 8:29 for the same construction. Probably Rom 8:29; not checked against a scan of Abbott-Smith (1922). **Kept as printed** and flagged (id `tbesg-g4309-rom-8-26`, kind `probable_source_error`) in strongs_lookup G4309 and its sense ids. Reported by the test user (Romans 8 study, v0.5.3). |
| Word glosses | TAGNT/TAHOT per-word glosses are served exactly as supplied, including trailing punctuation such as "Helper," or "Spirit.". |
| OSHB HebrewLexicon: BDB keys with no Strong's id | 33 of the 9,299 AugIndex keys have no id in STEPBible's tagging: 8 are single-letter keys for Hebrew letters (`b`, `c`, `d`, `i`, `k`, `l`, `m`, `s`) and 25 are number+letter splits STEPBible never uses (`176b`, `193b`, `576a`, `859b`, ..., `8453b`). A split is still listed (key only, no id) under `variants` when its bare number has no BDB entry of its own; otherwise it is unreachable. Counted in data/build-report.json as `hebrew_lexicon.bdb_keys_without_any_id`. |
| OSHB HebrewLexicon: condensed BDB | The outline is OSHB's work in progress (its readme: "It remains a work in progress. Entries can be filled out over time, especially in the area of completing the scripture references, and Hebrew words"; the per-entry status mark is served as `status`: `base` = basic definitions only). Most citations are omitted. Served as transcribed. BDB's own scripture references use Hebrew-Bible numbering, which differs from the KJV ids elsewhere in this server (Joel.4.14 = English Joel 3:14). |
| OSHB HebrewStrong.xml | OSHB corrected many transcription errors in Strong's 1890 and records them as notes (for example "xlit ʼĂbîyshûwac corrected to ʼĂbîyshûwaʻ"); the notes are served as `editor_notes` and the corrected values as the entry. 239 entries have no `meaning` element and 6 have no `source`; those fields are simply absent. |

## Source defects repaired by the build (deterministic, counted in data/build-report.json)

| Defect in the CCEL ThML | Repair |
|---|---|
| A personal name glued to a numbered book and tagged as a reference ("Zechariah 2</scripRef>Ch 24:20" = Zechariah, 2 Chr 24:20) | The name is kept as label text and the reference is read as 2 Chr 24:20 (53 lines; before this fix the label was empty). Also covers Co, Th, Pe, Jo. |
| "Titus 2" followed by a tag reading "Co 8:22" with osisRef `Col.8.22` (Colossians) | Read as "Titus" + 2 Cor 8:22 (4 lines; the wrong `Col.8.x` references are gone). |
| Reference parts left outside `<scripRef>` ("Jude 1</scripRef>:19,20"; "; with 22:6-19") | Recovered into the reference list. |
| The names "Azariah" and "Wisdom" tagged as books (Prayer of Azariah, Wisdom of Solomon) | Kept as words unless followed by a split numbered book. |
| 12 plain-text reference runs not wrapped in tags (e.g. PAUL "Ac 25:13-27; 26") | Moved from the label into the reference list. |
| Semicolon printed where the 1903 printing has a comma or hyphen before a bare continuation number, which CCEL then tags as a whole chapter ("Ac 20:23; 24" tagged `Bible:Acts.24`; "Re 2:21; 22" tagged `Bible:Rev.22`). The semicolon is ambiguous by Nave's own notation, so the bare number cannot be read from the CCEL text alone. | Checked one by one against the 1903 printing (archive.org `navestopicalbibl00nave`). 22 references repaired by a fixed list keyed by CCEL scripRef id (`nave_ccel_semicolon_defects_repaired` in the build report): 16 read as a verse of the previous chapter (AFFLICTIONS AND ADVERSITIES "Comparatively light" Acts 20:23, 24 and "Impenitence is a cause of" Rev 2:21, 22; AMRAM Exod 6:18, 20; HAMMOLEKETH 1 Chr 7:17, 18; HELL 1 Kgs 2:6, 9; JESUS, THE CHRIST Mark 1:14, 15, Luke 4:14, 15 and Luke 7:21, 22; MOON Josh 10:12, 13; PARENTS Ezek 16:44, 45; SHIELD 1 Kgs 10:16, 17; SORCERY Acts 8:9, 11; ULAM 1 Chr 7:16, 17; WOMEN Exod 15:20, 21; DEED Jer 32:12, 14, 44; DUST Gen 3:19, 23) and 6 as a range ending at that verse (CANAAN Num 21:21-35; CAPERNAUM Matt 17:24-27; OFFERINGS Num 15:1-16; SHEBA 1 Kgs 10:1-13; SHIMEI 2 Sam 19:16-23; VISION Rev 6:12-14). The other bare continuations after a semicolon were checked the same way and are chapters, as CCEL tags them, and are left unchanged. One is uncertain: ASHDOD "Am 1:8; 9", where the 1903 OCR reads "Amos 1:8; 3" and a later digitization reads "; 9"; it stays as CCEL tags it (Amos 9, a chapter). |
| The block after FEAR is tagged REVERENCE but is FEAR OF GOD, with a stray leading "REVERENCE" and an untagged first reference (Gen 35:5) | Renamed to FEAR OF GOD, stray word removed, Gen 35:5 restored. |
| The heading SIN appears twice (the sin entry and the desert/city of Sin) | Merged into one heading. |
| Consecutive "See ..." lines at one outline level | Merged into one `see` entry listing every target. |
| Nave's prints its all-capitals sub-headings ("INSTANCES OF", "DRY", "LINEAR") at the same indentation level as the lines that belong under them | An all-capitals, label-only line followed by same-level lines moves that run one level down, until the next same-level all-capitals line or a shallower line; a trailing "See ..." line stays put. 41 sub-headings, 457 lines, 31 topics changed (`nave_subheadings_nested` in the build report). Ambiguous label-only lines that are not all capitals (993) are deliberately left as printed. |
| TAGNT glosses that begin with the printed verse number ("[14] The", "{3} In") | The marker is stripped; the rest of the gloss is untouched (46 words; `verse_markers_stripped_from_glosses`). |
| Psalm superscriptions are separate verses in Hebrew numbering and merged into verse 1 in English | 90 identity rows in the versification table so a title verse reports its full Hebrew span (Psalm 51:1 = Hebrew 51:1-3); 116 superscription verses are recorded (`psalm_superscriptions`). |

## Source markings relayed unaltered

| Where | What the server does |
|---|---|
| TR-only epistle subscriptions (Rom 16:27 ... Heb 13:25, 14 books) | TAGNT marks the closing note as extra text ("^"), TR only, with a note on its last word that quotes the extra text and says it is only in traditional manuscripts. The subscription begins with the "πρὸς ..." heading ("to the Corinthians ...") and contains "ἐγράφη" ("was written ..."). Words of that line are marked `subscription` (get_passage text shows `{subscription: ...}`; tagged_text rows carry the mark) with a note giving the source's own markings. The server does not say whether it is Scripture; it reports the source's markings. Nothing is removed. |
| Closing "ἀμήν" before a subscription (2 Cor 13:14, Eph 6:24, Col 4:18, 2 Thess 3:18, 1 Tim 6:21, 2 Tim 4:22, Titus 3:15) | **Our splitting bug, fixed in v0.5.1.** The closing amen of these verses carries the same "^" extra-text mark as the subscription (it is absent from NA), and v0.5.0 swept it into the subscription. STEPBible's other markings separate it: its word type is KO (KJV-style text) in six of the seven, while every subscription word is type K; in Eph 6:24 it is type K, but the translation line marks it "_Amen" where the subscription words carry the double mark. The amen is now served as verse text (with its TR edition mark, e.g. `{TR: ἀμήν}`) and the subscription starts at "πρὸς". In the other endings (Rom 16:27, Gal 6:18, and those where the amen is also in Tyndale) it was already outside. |
| STEPBible sense letters (G4151G, G4151H ...) | STEPBible's editorial judgments about the sub-meaning of a word, relayed unaltered. The base id counts every sense. Stated in the tool descriptions and in every response that uses a sense letter. John 3:8's second "pneuma" ("born of the Spirit") is tagged G4151H. |
| TBESG extended Greek numbers (G6000 and up) | STEPBible's own numbers, outside Strong's G1-G5624. The TBESG header says definitions are Abbott-Smith's where he has one, otherwise Middle Liddell or STEPBible scholars. A relation column ("a Form of", "a Spelling of", ...) is served as `crosswalk` (571 relations, 74 from extended numbers); counts are never merged. Some Middle Liddell entries carry text artefacts from the source and are served as is. |
