#!/usr/bin/env bash
# Reproducibly download every source dataset into data/raw/ and verify each file against scripts/sources.lock (SHA-256).
# Re-running skips files that already exist (delete data/raw to refresh) but still verifies them.
#   RAW_DIR=/tmp/x bash scripts/fetch-data.sh   download somewhere else (used to prove the pins reproduce)
#   UPDATE_LOCK=1 bash scripts/fetch-data.sh    rewrite sources.lock from what was downloaded (a deliberate act: review the diff)
set -euo pipefail
cd "$(dirname "$0")/.."
RAW="${RAW_DIR:-data/raw}"
LOCK=scripts/sources.lock
mkdir -p "$RAW"

# Everything from GitHub is pinned to a commit, so a rebuild next year gets the same bytes.
STEPBIBLE_COMMIT=5de0a47f35f0fc13dfe1430d104e5db8a4285f9c      # STEPBible/STEPBible-Data master of 2026-11-02 ("Licence summary clarified")
OSHL_COMMIT=21c9add13bc727d3a951361778e97e3ff7afd1ce           # openscriptures/HebrewLexicon master of 2019-09-02; CC BY 4.0 since a5f2155 (2014-07-16)
NEUU_COMMIT=eeb9b7418be4d02c497d142da3b9890fad356252            # neuu-org/bible-topics-dataset (repo license CC BY 4.0)
STEP=https://raw.githubusercontent.com/STEPBible/STEPBible-Data/$STEPBIBLE_COMMIT
OSHL=https://raw.githubusercontent.com/openscriptures/HebrewLexicon/$OSHL_COMMIT

get() { # get <url> <dest>
  local url="$1" dest="$RAW/$2"
  if [ -s "$dest" ]; then echo "have  $2"; return; fi
  echo "fetch $2  <-  $url"
  curl -fsSL --retry 3 -o "$dest.part" "$url"
  mv "$dest.part" "$dest"
}
enc() { python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$1"; }

# --- STEPBible (Tyndale House Cambridge), CC BY 4.0 ---
for f in \
  "Translators Amalgamated OT+NT/TAHOT Gen-Deu - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt|TAHOT_Gen-Deu.txt" \
  "Translators Amalgamated OT+NT/TAHOT Jos-Est - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt|TAHOT_Jos-Est.txt" \
  "Translators Amalgamated OT+NT/TAHOT Job-Sng - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt|TAHOT_Job-Sng.txt" \
  "Translators Amalgamated OT+NT/TAHOT Isa-Mal - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt|TAHOT_Isa-Mal.txt" \
  "Translators Amalgamated OT+NT/TAGNT Mat-Jhn - Translators Amalgamated Greek NT - STEPBible.org CC-BY.txt|TAGNT_Mat-Jhn.txt" \
  "Translators Amalgamated OT+NT/TAGNT Act-Rev - Translators Amalgamated Greek NT - STEPBible.org CC-BY.txt|TAGNT_Act-Rev.txt" \
  "Lexicons/TBESG - Translators Brief lexicon of Extended Strongs for Greek - STEPBible.org CC BY.txt|TBESG.txt" \
  "Lexicons/TBESH - Translators Brief lexicon of Extended Strongs for Hebrew - STEPBible.org CC BY.txt|TBESH.txt" \
  "Versification/TVTMS - Translators Versification Traditions with Methodology for Standardisation for Eng+Heb+Lat+Grk+Others - STEPBible.org CC BY.txt|TVTMS.txt" \
  "Morphology codes/TEGMC - Translators Expansion of Greek Morphhology Codes - STEPBible.org CC BY.txt|TEGMC.txt" \
  "Morphology codes/TEHMC - Translators Expansion of Hebrew Morphology Codes - STEPBible.org CC BY.txt|TEHMC.txt" \
  ; do
  path="${f%%|*}"; name="${f##*|}"
  get "$STEP/$(enc "$path" | sed 's/%2F/\//g')" "$name"
done
# NOTE on TBESH.txt: the build reads ONLY its key columns (eStrong# <-> dStrong), to line our STEPBible Strong's ids up with the BDB splits.
# Its Meaning column derives from Online Bible's Abridged BDB and carries a "permission should be gained" notice, so it is never parsed or shipped.

# --- Hebrew definitions: Open Scriptures Hebrew Bible Project, HebrewLexicon (CC BY 4.0; Strong's 1890 and BDB texts are public domain) ---
# Deliberately NOT used: StrongHebrewG.xml in openscriptures/strongs (carries TWOT text, (c) Moody Bible Institute).
get "$OSHL/HebrewStrong.xml"        OSHL_HebrewStrong.xml
get "$OSHL/BrownDriverBriggs.xml"   OSHL_BrownDriverBriggs.xml
get "$OSHL/LexicalIndex.xml"        OSHL_LexicalIndex.xml
get "$OSHL/AugIndex.xml"            OSHL_AugIndex.xml
get "$OSHL/readme.md"               OSHL_readme.md    # the license statement, kept with the data

# --- Bible texts (public domain), eBible.org verse-per-line (VPL) ---
get https://ebible.org/Scriptures/eng-kjv_vpl.zip eng-kjv_vpl.zip
get https://ebible.org/Scriptures/eng-web_vpl.zip eng-web_vpl.zip
get https://ebible.org/Scriptures/engbsb_vpl.zip engbsb_vpl.zip

# --- Nave's Topical Bible (1896, PD): CCEL ThML XML as mirrored (unmodified) in neuu-org/bible-topics-dataset.
# We parse the raw CCEL XML ourselves: the repo's parsed JSON layers truncate labels and mis-assign books.
get "https://raw.githubusercontent.com/neuu-org/bible-topics-dataset/$NEUU_COMMIT/data/00_raw/xml/nave_bible.xml" nave_bible.xml

# --- Cross references (OpenBible.info, CC BY): ~345k rows "From Verse<TAB>To Verse<TAB>Votes", OSIS ids, English numbering.
# The site footer states "Unless otherwise indicated, all content is licensed under a Creative Commons Attribution License"
# (https://creativecommons.org/licenses/by/4.0/) and the data file's own header line reads "CC-BY <date>".
# This download is UNVERSIONED (it is always the current export), so the only pin possible is its SHA-256 in sources.lock below.
get https://a.openbible.info/data/cross-references.zip cross-references.zip
[ -s "$RAW/openbible-xrefs/cross_references.txt" ] || { mkdir -p "$RAW/openbible-xrefs"; unzip -q -o "$RAW/cross-references.zip" -d "$RAW/openbible-xrefs"; }


# --- v0.6.0 sources ---
# SBL Greek New Testament and its apparatus (Faithlife/SBLGNT; LICENSE = CC BY 4.0 since v1.1, 2022-12-19). Text and apparatus, one file per book.
SBLGNT_COMMIT=1c804c41b98a92f4d3be04260d2e03e4cf7654fc        # Faithlife/SBLGNT master of 2026-12-04
SBLGNT_BOOKS="Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev"
mkdir -p "$RAW/sblgnt/text" "$RAW/sblgnt/app"
for b in $SBLGNT_BOOKS; do
  get "https://raw.githubusercontent.com/Faithlife/SBLGNT/$SBLGNT_COMMIT/data/sblgnt/text/$b.txt"    "sblgnt/text/$b.txt"
  get "https://raw.githubusercontent.com/Faithlife/SBLGNT/$SBLGNT_COMMIT/data/sblgntapp/text/$b.txt" "sblgnt/app/$b.txt"
done
get "https://raw.githubusercontent.com/Faithlife/SBLGNT/$SBLGNT_COMMIT/LICENSE"   sblgnt/LICENSE     # kept with the data
get "https://raw.githubusercontent.com/Faithlife/SBLGNT/$SBLGNT_COMMIT/README.md" sblgnt/README.md   # license statement and version history

# Westminster Standards (public domain texts) from NonlinearFruit/Creeds.json; repo license: Unlicense except the listed copyrighted
# documents (none of the three used here). Only these three files are read.
CREEDS_COMMIT=2ae21a4c5387ecc91f474c9d3d67c826d2a6b9d5        # NonlinearFruit/Creeds.json master of 2026-08-26
mkdir -p "$RAW/creeds"
for c in westminster_confession_of_faith westminster_larger_catechism westminster_shorter_catechism; do
  get "https://raw.githubusercontent.com/NonlinearFruit/Creeds.json/$CREEDS_COMMIT/creeds/$c.json" "creeds/$c.json"
done
get "https://raw.githubusercontent.com/NonlinearFruit/Creeds.json/$CREEDS_COMMIT/README.md" creeds/README.md   # the license statement

# Thayer's Greek-English Lexicon (1889, public domain) keyed to Strong's numbers; EveryPromiseBible/Every-Promise-Thayers, CC0 1.0.
THAYER_COMMIT=a31ff38c40a681ef1029dcc51eb7e7ee3f2ea409        # EveryPromiseBible/Every-Promise-Thayers main of 2026-08-04
THAYER_FILES="01-G1-G224 02-G225-G499 03-G500-G745 04-G746-G986 05-G987-G1188 06-G1189-G1383 07-G1384-G1514 08-G1515-G1706 09-G1707-G1908 10-G1909-G2097 11-G2098-G2288 12-G2289-G2482 13-G2483-G2670 14-G2671-G2918 15-G2919-G3096 16-G3097-G3367 17-G3368-G3597 18-G3598-G3766 19-G3767-G3937 20-G3938-G4121 21-G4122-G4313 22-G4314-G4533 23-G4534-G4782 24-G4783-G5045 25-G5046-G5277 26-G5278-G5524 27-G5525-G5624"
mkdir -p "$RAW/thayer/book"
for t in $THAYER_FILES; do get "https://raw.githubusercontent.com/EveryPromiseBible/Every-Promise-Thayers/$THAYER_COMMIT/book/$t.md" "thayer/book/$t.md"; done
get "https://raw.githubusercontent.com/EveryPromiseBible/Every-Promise-Thayers/$THAYER_COMMIT/LICENSE" thayer/LICENSE
get "https://raw.githubusercontent.com/EveryPromiseBible/Every-Promise-Thayers/$THAYER_COMMIT/NOTICE"  thayer/NOTICE

# --- v0.6.1: Easton's Bible Dictionary (1897) and ISBE (1915): CrossWire SWORD modules (zLD, TEI), both "Distribution License: Public Domain" ---
# The rawzip URLs are unversioned (always the current module), so the pin is the SHA-256 of each zip and of the files the build reads.
# Module versions: Easton 2.0.1 (2022-08-03 config fix; data 2008-11-29), ISBE 2.2 (2009-09-07). Their .conf files (license statement) are kept with the data.
SWORD=https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip
mkdir -p "$RAW/sword"
get "$SWORD/Easton.zip" sword/Easton.zip
get "$SWORD/ISBE.zip"   sword/ISBE.zip
# v0.7.0 commentaries (all three declare DistributionLicense=Public Domain): Scofield Reference Notes 1917 (zCom, OSIS; module 2.1, 2023-01-18),
# Jamieson-Fausset-Brown (zCom, OSIS; 3.0, 2021-02-15, from CCEL) and Matthew Henry's Complete Commentary (zCom4, OSIS; 2.2, 2022-08-29, from CCEL).
# JFB and Matthew Henry come from CrossWire rather than HelloAO because the HelloAO copies have chapters whose comments are missing or carry another
# chapter's introduction (HelloAO matches the CrossWire text on 23% of JFB and 5% of Matthew Henry entries; see LICENSES/ATTRIBUTION.md).
# The CrossWire MHC module covers all 66 books, Song of Solomon included.
get "$SWORD/Scofield.zip" sword/Scofield.zip
get "$SWORD/JFB.zip" sword/JFB.zip
get "$SWORD/MHC.zip" sword/MHC.zip
for m in Easton ISBE Scofield JFB MHC; do [ -d "$RAW/sword/$m" ] || { mkdir -p "$RAW/sword/$m"; unzip -q -o "$RAW/sword/$m.zip" -d "$RAW/sword/$m"; }; done
SWORD_FILES=(sword/Easton.zip sword/ISBE.zip
  sword/Easton/mods.d/easton.conf sword/Easton/modules/lexdict/zld/easton/easton.dat sword/Easton/modules/lexdict/zld/easton/easton.zdx sword/Easton/modules/lexdict/zld/easton/easton.zdt
  sword/ISBE/mods.d/isbe.conf sword/ISBE/modules/lexdict/zld/isbe/isbe.dat sword/ISBE/modules/lexdict/zld/isbe/isbe.zdx sword/ISBE/modules/lexdict/zld/isbe/isbe.zdt
  sword/Scofield.zip sword/Scofield/mods.d/scofield.conf)
SWORD_FILES+=(sword/JFB.zip sword/JFB/mods.d/jfb.conf sword/MHC.zip sword/MHC/mods.d/mhc.conf)
for x in ot nt; do for e in bzs bzv bzz; do SWORD_FILES+=("sword/Scofield/modules/comments/zcom/scofield/$x.$e" "sword/JFB/modules/comments/zcom/jfb/$x.$e" "sword/MHC/modules/comments/zcom4/mhc/$x.$e"); done; done

# --- v0.7.0: commentaries from the HelloAO Free Use Bible API (bible.helloao.org), public domain (PDM 1.0) ---
# Barnes (NT) and Adam Clarke (JFB and Matthew Henry: CrossWire, above). The API serves one JSON file per chapter; the file list IS the
# helloao/ section of sources.lock (one pinned SHA-256 per file: <id>/books.json and <id>/<BOOK>/<chapter>.json, following the API's own
# nextChapterApiLink chain, so chapters the API does not have are simply absent). Downloaded at build time only; the server never calls the API.
HELLOAO=https://bible.helloao.org/api/c
export RAW HELLOAO
awk '$2 ~ /^helloao\// {print $2}' "$LOCK" | while read -r p; do [ -s "$RAW/$p" ] || echo "$p"; done |
  xargs -r -P 8 -I{} bash -c 'p="$1"; mkdir -p "$(dirname "$RAW/$p")"; curl -fsSL --retry 3 -o "$RAW/$p.part" "$HELLOAO/${p#helloao/}" && mv "$RAW/$p.part" "$RAW/$p" && echo "fetch $p"' _ {}

for z in "$RAW"/*_vpl.zip; do
  d="${z%.zip}"; [ -d "$d" ] || { mkdir -p "$d"; unzip -q -o "$z" -d "$d"; }
done

# --- verify against sources.lock ---
FILES=(TAHOT_Gen-Deu.txt TAHOT_Jos-Est.txt TAHOT_Job-Sng.txt TAHOT_Isa-Mal.txt TAGNT_Mat-Jhn.txt TAGNT_Act-Rev.txt TBESG.txt TBESH.txt TVTMS.txt TEGMC.txt TEHMC.txt
       OSHL_HebrewStrong.xml OSHL_BrownDriverBriggs.xml OSHL_LexicalIndex.xml OSHL_AugIndex.xml OSHL_readme.md
       eng-kjv_vpl.zip eng-web_vpl.zip engbsb_vpl.zip nave_bible.xml cross-references.zip openbible-xrefs/cross_references.txt)
for b in $SBLGNT_BOOKS; do FILES+=("sblgnt/text/$b.txt" "sblgnt/app/$b.txt"); done
FILES+=(sblgnt/LICENSE sblgnt/README.md creeds/westminster_confession_of_faith.json creeds/westminster_larger_catechism.json creeds/westminster_shorter_catechism.json creeds/README.md)
for t in $THAYER_FILES; do FILES+=("thayer/book/$t.md"); done
FILES+=(thayer/LICENSE thayer/NOTICE "${SWORD_FILES[@]}")
HELLOAO_FILES=($(awk '$2 ~ /^helloao\// {print $2}' "$LOCK"))
[ "${#HELLOAO_FILES[@]}" -gt 1400 ] || { echo "ERROR: sources.lock lists only ${#HELLOAO_FILES[@]} helloao/ files" >&2; exit 1; }
if [ "${UPDATE_LOCK:-}" = 1 ]; then
  (cd "$RAW" && sha256sum "${FILES[@]}" "${HELLOAO_FILES[@]}") > "$LOCK.new" && mv "$LOCK.new" "$LOCK"
  echo "rewrote $LOCK (review the diff before committing)"
else
  bad=0
  for f in "${FILES[@]}"; do
    want="$(awk -v f="$f" '$2==f {print $1}' "$LOCK")"
    got="$(sha256sum "$RAW/$f" | awk '{print $1}')"
    if [ -z "$want" ]; then echo "ERROR: $f is not listed in $LOCK" >&2; bad=1
    elif [ "$want" != "$got" ]; then
      bad=1
      case "$f" in
        cross-references.zip|openbible-xrefs/*)
          echo "ERROR: the OpenBible.info cross-reference download changed (it is unversioned, so this means OpenBible published a new export)." >&2
          echo "       expected sha256 $want" >&2; echo "       got      sha256 $got" >&2
          echo "       The build refuses to continue so results do not change silently. If the new export is wanted: check the data file's header/license line," >&2
          echo "       then run  UPDATE_LOCK=1 bash scripts/fetch-data.sh  (after deleting data/raw/cross-references.zip and data/raw/openbible-xrefs) and commit the new sources.lock." >&2;;
        *) echo "ERROR: $f does not match its pinned sha256 (expected $want, got $got). The pinned commit URL should be immutable: delete the file and re-fetch, or investigate." >&2;;
      esac
    fi
  done
  # the ~3,800 HelloAO chapter files are checked in one pass
  if ! awk '$2 ~ /^helloao\// {print}' "$LOCK" | (cd "$RAW" && sha256sum -c --quiet -) >&2; then
    echo "ERROR: HelloAO commentary files differ from sources.lock (the API is unversioned: a changed file means HelloAO updated that chapter). Investigate before running UPDATE_LOCK=1." >&2; bad=1
  fi
  [ "$bad" = 0 ] || exit 1
  echo "all ${#FILES[@]} source files and ${#HELLOAO_FILES[@]} HelloAO commentary files match $LOCK"
fi
(cd "$RAW" && sha256sum *.txt *.zip *.xml *.md > SHA256SUMS)
echo "done. checksums in $RAW/SHA256SUMS"
