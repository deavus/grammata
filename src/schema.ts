// D1/SQLite schema. Shared by the build script and the test harness.
// Row-count-conscious: per-chapter original-language rows, per-topic Nave rows and per-Strong's
// packed occurrence lists keep the import well within D1 free-tier write limits.
export const SCHEMA = `
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE text_kjv (vid INTEGER PRIMARY KEY, text TEXT NOT NULL);
CREATE TABLE text_web (vid INTEGER PRIMARY KEY, text TEXT NOT NULL);
CREATE TABLE text_bsb (vid INTEGER PRIMARY KEY, text TEXT NOT NULL);
CREATE VIRTUAL TABLE fts_kjv USING fts5(text, content='text_kjv', content_rowid='vid', columnsize=0, tokenize='unicode61 remove_diacritics 2');
CREATE VIRTUAL TABLE fts_web USING fts5(text, content='text_web', content_rowid='vid', columnsize=0, tokenize='unicode61 remove_diacritics 2');
CREATE VIRTUAL TABLE fts_bsb USING fts5(text, content='text_bsb', content_rowid='vid', columnsize=0, tokenize='unicode61 remove_diacritics 2');
CREATE TABLE orig_words (chapter INTEGER NOT NULL, part INTEGER NOT NULL, words TEXT NOT NULL, PRIMARY KEY (chapter, part));
CREATE TABLE versification (scheme TEXT NOT NULL, src INTEGER NOT NULL, kjv INTEGER NOT NULL, PRIMARY KEY (scheme, src));
CREATE INDEX versification_kjv ON versification (kjv);
CREATE TABLE strongs (
  id TEXT PRIMARY KEY, base TEXT NOT NULL, lang TEXT NOT NULL,
  lemma TEXT, translit TEXT, morph TEXT, gloss TEXT, definition TEXT, def_source TEXT, senses TEXT,
  occ_words INTEGER NOT NULL, occ_words_tr INTEGER, occ_words_na INTEGER, occ_verses INTEGER NOT NULL, verses TEXT NOT NULL, word_glosses TEXT, word_morph TEXT, hdef TEXT, bdb TEXT, thayer TEXT
);
CREATE TABLE strongs_xwalk (from_id TEXT NOT NULL, relation TEXT NOT NULL, to_id TEXT NOT NULL, to_base TEXT NOT NULL, raw TEXT NOT NULL, PRIMARY KEY (from_id, relation, to_id));
CREATE INDEX strongs_xwalk_to ON strongs_xwalk (to_base);
CREATE TABLE topics (id INTEGER PRIMARY KEY, name TEXT NOT NULL, entries TEXT NOT NULL, ref_count INTEGER NOT NULL, see TEXT);
CREATE TABLE topic_verse (chapter INTEGER NOT NULL, part INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (chapter, part));
CREATE TABLE morph_codes (n INTEGER PRIMARY KEY, code TEXT NOT NULL, lang TEXT NOT NULL, parse TEXT, feat TEXT NOT NULL);
CREATE UNIQUE INDEX morph_codes_code ON morph_codes (code);
CREATE TABLE xref (chapter INTEGER NOT NULL, part INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (chapter, part));
CREATE TABLE xref_unmapped (from_vid INTEGER NOT NULL, from_ref TEXT NOT NULL, to_ref TEXT NOT NULL, votes INTEGER NOT NULL, reason TEXT NOT NULL);
CREATE INDEX xref_unmapped_from ON xref_unmapped (from_vid);
CREATE TABLE xref_remapped (from_vid INTEGER NOT NULL, to_vid INTEGER NOT NULL, to_end INTEGER NOT NULL, votes INTEGER NOT NULL, from_orig TEXT, to_orig TEXT, scheme TEXT NOT NULL);
CREATE INDEX xref_remapped_from ON xref_remapped (from_vid);
CREATE INDEX topics_name ON topics (name COLLATE NOCASE);
CREATE TABLE sblgnt (vid INTEGER NOT NULL, ref TEXT NOT NULL, text TEXT NOT NULL, app TEXT, PRIMARY KEY (vid, ref));
CREATE TABLE confession (id INTEGER PRIMARY KEY, doc TEXT NOT NULL, num TEXT NOT NULL, chapter INTEGER NOT NULL, title TEXT, text TEXT NOT NULL, text_proofs TEXT, proofs TEXT);
CREATE UNIQUE INDEX confession_doc_num ON confession (doc, num);
CREATE TABLE confession_verse (chapter INTEGER NOT NULL, vstart INTEGER NOT NULL, vend INTEGER NOT NULL, sec INTEGER NOT NULL, proof TEXT NOT NULL);
CREATE INDEX confession_verse_ch ON confession_verse (chapter);
CREATE TABLE dictionary (id INTEGER PRIMARY KEY, dict TEXT NOT NULL, head TEXT NOT NULL, norm TEXT NOT NULL, num INTEGER, text TEXT NOT NULL, chars INTEGER NOT NULL, links TEXT);
CREATE INDEX dictionary_norm ON dictionary (norm);
CREATE TABLE dictionary_verse (chapter INTEGER NOT NULL, part INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (chapter, part));
CREATE VIRTUAL TABLE dictionary_fts USING fts5(head, text, content='dictionary', content_rowid='id', tokenize='unicode61 remove_diacritics 2');
CREATE TABLE commentary_work (work TEXT PRIMARY KEY, ord INTEGER NOT NULL, entries INTEGER NOT NULL, chars INTEGER NOT NULL, books TEXT NOT NULL);
CREATE TABLE commentary (id INTEGER PRIMARY KEY, work TEXT NOT NULL, kind TEXT NOT NULL, vstart INTEGER NOT NULL, vend INTEGER NOT NULL, text TEXT NOT NULL, chars INTEGER NOT NULL);
CREATE TABLE commentary_index (chapter INTEGER PRIMARY KEY, data TEXT NOT NULL);
CREATE VIRTUAL TABLE commentary_fts USING fts5(text, content='commentary', content_rowid='id', tokenize='unicode61 remove_diacritics 2');
CREATE VIRTUAL TABLE topics_fts USING fts5(name, labels, tokenize='unicode61 remove_diacritics 2');
`;
