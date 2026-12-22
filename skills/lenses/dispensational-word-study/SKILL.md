---
name: dispensational-word-study
description: Optional dispensational lens for Hebrew or Greek word studies, Strong's lookups or concordance searches with the Grammata MCP server, so the word's meaning is set by usage in context and its distribution across dispensations is tested. Used after the neutral evidence pass of the grammata-bible-study skill.
---
# Dispensational word study (lens)

This is an optional school-of-thought lens, used together with two other skills:
- [`grammata-bible-study`](../../grammata-bible-study/SKILL.md), the baseline method. Do its neutral evidence pass first, including the original-language checks.
- [`dispensational-hermeneutic`](../dispensational-hermeneutic/SKILL.md), the lens rules and distinctives. Follow its lens rules throughout.

Use this lens only when a dispensational reading is asked for or relevant.

1. **Identify the word.** From the verse, get the original-language word with `tagged_text` (lemma, Strong's number, parsing).

2. **Lexical range.** Look up the Strong's entry with `strongs_lookup`. Give the root, the range of meanings and the source of the definition. Treat a dictionary gloss as a starting point, not the answer.

3. **Usage survey.** Pull occurrences with `strongs_occurrences`. Group them by book and by dispensation (e.g., Law, Gospels, Acts, Epistles, Revelation) and by referent (e.g., wind / breath / human spirit / Holy Spirit for ruach or pneuma).

4. **Decide by context.** For the verse in question, pick the meaning the immediate context, grammar and author's usage support. Say why, and avoid importing every possible meaning into one occurrence (illegitimate totality transfer) or reading meaning from etymology alone (root fallacy).

5. **Translation comparison.** Show the verse in the translations Grammata serves (KJV, WEB, BSB) and note how each rendered the word.

6. **Dispensational significance.** Ask whether the word's use shifts between dispensations (e.g., the Spirit coming *upon* someone in the Law age vs. *indwelling* believers in the Church age) and whether the text addresses Israel or the Church. Where a proposed shift falls in Acts, say where it falls under the Acts 2, mid-Acts (including Acts 7) and Acts 28 readings, tested evenly. Report what the usage supports and what it leaves open, rather than assuming a shift.

7. **Report and audit.** Give the word, Strong's number, range, contextual meaning, and key occurrences quoted with the translation named. Tag every audit claim by source, for example `[text: KJV]`, `[lexicon: Strong's H7307]`, `[commentary: Scofield 1917]`, `[lens question]` or `[agent synthesis]`. Quote a tradition's position only from a confession or commentary on the server; otherwise say the source isn't available on the server.
