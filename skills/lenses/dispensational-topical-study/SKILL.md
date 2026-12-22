---
name: dispensational-topical-study
description: Optional dispensational lens for topical or doctrinal studies, sermon series or small-group lessons (e.g., the Holy Spirit, the covenants, the Kingdom) with the Grammata MCP server. Builds a dispensation-by-dispensation survey grounded in Grammata lookups, after the neutral evidence pass of the grammata-bible-study skill, testing dispensational readings as questions.
---
# Dispensational topical study (lens)

This is an optional school-of-thought lens, used together with two other skills:
- [`grammata-bible-study`](../../grammata-bible-study/SKILL.md), the baseline method. Do its neutral evidence pass first: discovery by search, context checks, original-language checks and the disconfirmation pass.
- [`dispensational-hermeneutic`](../dispensational-hermeneutic/SKILL.md), the lens rules and distinctives. Follow its lens rules throughout, including section 2a on when the Church began (Acts 2, mid-Acts including Acts 7, and Acts 28, tested evenly).

Use this lens only when a dispensational reading is asked for or relevant.

## Steps

1. **Define the scope.** State the doctrine and the specific question (e.g., "the work of the Holy Spirit within the Trinity"), the audience (personal study, sermon, small group, class) and length if given.

2. **Run the neutral evidence pass.** Follow `grammata-bible-study` to discover and read the passages before applying the lens. Record the neutral findings so the lens can be tested against them.

3. **Set the historical context.** For a study of a book or passage, open with the "Historical setting" section the hermeneutic lens describes: author, recipients, believed date and place, the recipients' situation, and the occasion. Source it to `dictionary_lookup` (Easton's or ISBE) where available, and label debated points. For a topical study, give each anchor text's setting briefly where it is exegeted (step 6).

4. **Gather the texts.** Build a candidate list of key passages from both Testaments. Use `cross_references` to widen it, and `strongs_occurrences` or `topic_lookup` on the key word(s) (e.g., Hebrew ruach H7307, Greek pneuma G4151) to find occurrences. Treat cross-reference lists as discovery leads only; read each text in context before using it.

5. **Arrange by dispensation and covenant.** Place each passage in its dispensation (Innocence, Conscience, Human Government, Promise, Law, Grace/Church age, Tribulation, Kingdom) and note who it is addressed to (humanity, Israel, the Church, the nations). Mark transitional passages (Gospels before the cross, Acts). For passages in Acts, ask where they fall under each reading of when the Church began: Acts 2 (Pentecost), mid-Acts including Acts 7 (Stephen), and Acts 28. Show the differences without ranking one reading as primary.

6. **Exegete the anchor texts.** For the 5-10 most important passages:
   - quote them from Grammata (KJV, WEB or BSB) and name the translation;
   - give the historical setting;
   - do a word study on the key term(s) with `strongs_lookup` and `tagged_text`, following `dispensational-word-study` where useful;
   - state the plain meaning for the original audience.

7. **Trace continuity and change.** Ask what stays the same across ages (God's character, salvation by grace through faith, the Spirit's deity) and what changes (e.g., the mode and permanence of a ministry), with the texts that mark each change. When a proposed change point is in Acts, say where it falls under the Acts 2, mid-Acts and Acts 28 readings.

8. **Test prophetic and future aspects.** Ask what the topic looks like in the Tribulation and Millennial Kingdom under a dispensational reading, and whether promises to Israel are kept with Israel.

9. **Flag debated points.** Test the dispensational distinctives from the hermeneutic lens as questions, and add short, labeled notes for intra-dispensational and non-dispensational views where they matter. When the topic touches the Church's beginning, Pentecost, Spirit baptism, or the Israel-to-Church transition, present the Acts 2, mid-Acts (including Acts 7) and Acts 28 readings evenly. Quote any tradition's position only from a confession or commentary on the server; otherwise say the source isn't available on the server.

10. **Package for use.** End with:
    - a one-paragraph summary that the evidence can carry;
    - a lesson or sermon-series outline, giving each session a title, main text, big idea and discussion questions;
    - application for believers in the Church age, labeled as application.

11. **Cite and audit.** Name the translation and source for every quote. Deliver the study with the separate audit that `grammata-bible-study` calls for, and tag every audit claim by source, for example `[text: KJV]`, `[lexicon: Strong's H7307]`, `[commentary: Scofield 1917]`, `[confession: WCF 7.5]`, `[lens question]` or `[agent synthesis]`.
