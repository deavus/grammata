---
name: grammata-bible-study
description: Use whenever building a Bible study, lesson, sermon prep, topical or doctrinal study, or modern-analogy study with the Grammata MCP server, so passages are discovered and checked through Grammata tools rather than the model's memory, with a companion audit.
---
# Grammata-First Bible Study

## Ground rule

- Quote Scripture, lexicon entries, counts, cross-references, confessions, dictionary articles, and commentary only from Grammata tool results returned in this session, never from memory. Name the translation and source on every quote.

- Label anything interpretive that does not come from tool data as your own synthesis. When memory suggests a passage or fact, verify it with a tool call before using it, or leave it out.

## Frame the question before searching

- State whether the user asks about a passage, a biblical topic, a doctrine, a modern analogy, or a comparison with an earlier study.

- Separate the work into three layers from the start. Keep the passage in its original context distinct from the larger biblical pattern, and keep both distinct from modern application.

- Name the analogies or theological categories that need testing before choosing passages. Treat those categories as hypotheses, not conclusions.

- Avoid beginning with remembered proof texts. Let remembered passages enter later only when the search, cross-references, or context work surfaces them or when the user supplies them.

- Record the choices that remain the agent's judgment. Include the choice of analogies, keywords, relevant results, commentaries, and applications.

- Write down the starting categories and questions before searching when the study is consequential or comparative. Log later changes so the evidence trail shows where the text confirmed, widened, or overturned the first framing.

- Disclose a self-referential conflict when the topic concerns AI, the agent, or the method itself. Name the risk of fluent self-legitimation and invite the user to challenge the framing, passage selection, and application.

## Passage-first mode

- When the user brings a set passage with supplied questions (for example a Bible Study Fellowship lesson), let the text set the agenda. Treat supplied questions as prompts to test, not an outline to fill in blindly.

- Default to KJV, BSB, and WEB together for passage studies. When translations diverge, check textual variants early, before building theology on one English wording.

- Flag interpretive translation choices in the audit: supplied words, capitalization decisions, sphere language rendered as control language, and status terms such as sons versus children.

- Keep personal and application questions in the user's voice. Prompt and sharpen; do not invent testimony, prayer requests, or experience for the user.

- Correct the user plainly when they are off track from the text's meaning, and label your own synthesis as synthesis. Do not try to please. Grammata supplies evidence; synthesis and application remain judgment.

- When the user's own language prompts a remembered parallel passage, fetch and verify it through Grammata before quoting, and record the discovery route in the audit: Grammata data, user language plus association, or agent synthesis.

- On disputed points, actually fetch two distinguishable commentary voices, or state in the audit why that was not done.

## Build keyword sets for each analogy

- Create several keyword sets for every analogy or category. Cover the central action, object, motive, result, and contrasting virtue or vice.

- Include concrete biblical vocabulary beside modern vocabulary. Pair a modern idea such as artificial intelligence with biblical terms such as image, likeness, skill, craftsmanship, trust, wisdom, deception, worship, and neighbor.

- Add phrases that capture relationships rather than isolated nouns. Prefer searches such as "become like them trust" and "knowledge puffs love builds" over single broad words when the analogy turns on a relationship.

- Try alternate translations and synonyms when a search returns nothing. Change the wording before concluding that Scripture has nothing relevant.

- Expand each keyword into a small semantic field before searching. Add English synonyms, near-synonyms, antonyms, related actions, objects, motives, and outcomes, then search the strongest terms separately and with `match` set to `any` when a combined sweep helps.

- Add role words to the semantic field when the analogy involves a function. Search terms such as teacher, guide, shepherd, steward, servant, master, judge, witness, and helper beside the central topic words.

- Use prefix searches and raw FTS5 proximity searches when word forms or word distance matter. Remember that `search_text` uses whole-word matching without stemming, so trust, trusted, and trusting need separate terms or a prefix such as `trust*`.

- Prefer relational and proximity searches over broad synonym sweeps when a combined `any` search returns hundreds of verses. Pair the expanded term with its object, motive, contrast, or outcome, and sample the relevance-ranked results before paging through the whole set.

- Treat a zero-result exact search as a wording signal, not as evidence that the theme is absent. Retry with synonyms, another translation, a prefix, or a proximity search before dropping the category.

- Search the same semantic field in more than one available translation when wording may hide a passage. Compare BSB, WEB, and KJV terms rather than treating one translation's vocabulary as the biblical vocabulary.

- Search Nave's topics as a second discovery route. Use topic headings to find passages and related categories that full-text wording may miss.

- Treat synonym expansion as a recall tool, not as proof that the words mean the same thing. Read the results in context and keep only the passages whose sense fits the analogy.

- Keep a compact evidence trail of the keyword sets, topic headings, and passages they surfaced. Show the user the important parts of that trail in the finished study.

## Discover passages through Grammata

- Read the Grammata tool schemas before the first call in a session (tools are added between versions). Follow their limits, paging (`next_cursor`), and attribution rules. Read `reference.md` in this folder for known quirks and an efficient call plan.

- Use `search_text` for keyword discovery in one available translation. Start with BSB unless the user asks for KJV or WEB or the wording under study requires another available translation.

- Use `topic_lookup` for Nave's headings and their references. Treat Nave's labels and groupings as editorial classification from 1896, not as Scripture or neutral proof.

- Search each analogy with more than one query. Keep unexpected results that challenge or widen the original framing.

- Read candidate passages with `get_passage` in enough surrounding context to identify the speaker, audience, genre, argument, and immediate outcome.

- Reject or demote a candidate when its context does not support the proposed analogy. Keep rejected proof texts visible when their rejection teaches the user something important.

- Prefer a small set of passages that carry the argument well over a long chain of loosely related verses.

- Run a disconfirmation pass before synthesis. Search for opposite virtues and vices, passages that resist the analogy, commands that limit the claim, and texts that give a more positive or more negative account than the emerging conclusion.

## Check original context and larger context

- Read the verses before and after every chosen passage. Expand to the whole section or chapter when the argument, narrative, psalm, or letter section requires it.

- Use `cross_references` for the chosen verses and read the strongest relevant targets in context. Treat OpenBible vote counts as popularity data, not exegetical authority.

- Follow cross-references in both directions when they clarify a pattern. Look for earlier biblical background, later canonical reuse, contrasts, and passages that limit the claim.

- Use `dictionary_lookup` when a place, practice, institution, object, or historical term affects interpretation.

- Use `confession_lookup` only when the user asks for a confessional treatment or when a Westminster Standards connection is directly relevant. Name that tradition rather than presenting it as the whole church's view.

- Distinguish direct quotation, allusion, shared vocabulary, common theme, and modern analogy. Give each connection only the strength its evidence supports.

- Name the genre, speaker, audience, covenant setting, and historical situation when they affect the claim. Do not treat narrative description, poetry, prophecy, law, gospel, and epistle instruction as interchangeable evidence.

- Place the passage in the larger canonical story when the topic warrants it. Trace creation, fall, redemption, and consummation without forcing every passage into a Christological claim the text does not make.

## Use original language with restraint

- Use `get_passage` with original words or `tagged_text` to identify the Hebrew or Greek terms that carry the argument.

- Use `strongs_lookup` for the selected terms and compare the contextual gloss with the lexicon senses. Report the Strong's number when it helps the user verify the word.

- Check whether a word has a broad semantic range before building a claim on it. Do not let one English gloss settle a theological question by itself.

- Note when the same original word links two passages or when different original words hide behind one English word. Explain why the link matters in context.

- Build an original-language semantic field from the passages already found. Collect parallel terms in the same verse or section, terms named in lexicon definitions, related forms from derivation notes, and contrasting terms, then use `strongs_occurrences` to search each promising Strong's number across Scripture.

- Check occurrence counts before treating an original word as a precise search key. Very common terms can return hundreds of verses with many unrelated senses, so narrow them by book, testament, morphology, nearby English terms, or the passages already found.

- Check Greek entries for an explicit synonym note when the full Abbott-Smith definition includes one. Treat named near-synonyms as related terms with distinguishable senses, and verify each term in its own occurrences before using it.

- Do not expect a dedicated Hebrew synonym field from Grammata. For Hebrew terms, derive related vocabulary from BDB senses, Strong's KJV usage, derivation and root-family notes, parallel terms in context, Nave's topics, and dictionary articles, then verify the candidates by occurrence and context.

- Use `topic_lookup` by verse and `dictionary_lookup` by verse or search term to widen the semantic field. Let those editorial sources suggest vocabulary and categories, then return to Scripture text for the evidence.

- Treat STEPBible sense letters and contextual glosses as editorial tagging. Say so when a conclusion depends on a disputed sense choice.

- Avoid etymology arguments that ignore usage. Let the sentence, paragraph, genre, and canonical usage control the meaning.

## Use commentary as a witness, not a verdict

- Use `commentary_works` when the available works or their traditions are unclear. Choose commentaries deliberately and name their authors and dates.

- Use `commentary` on the chosen passages after reading the text and cross-references. Let commentary test the reading rather than replace the reading.

- Prefer at least two distinguishable voices when a passage is disputed or the application is consequential. Note where they agree, where they differ, and where one makes a claim the text does not settle.

- Watch for dated historical speculation, denominational assumptions, and confident claims that outrun the passage. Keep those claims attributed to the commentator.

- Use commentary to find contextual details, alternative readings, and warnings against popular proof texts. Do not quote commentary at length when a short attributed summary serves the user better.

- State plainly when Grammata commentary is old or narrow for the question. Offer a wider source check when modern scholarship or another tradition would materially change the study.

- Ask about the user's church tradition or preferred interpretive frame when it would materially change the study, unless it is already known from memory, a companion skill, or the conversation. Do not silently present one tradition's reading as the neutral reading.

## Set the historical context

- Open every study, lesson, or sermon on a book or passage with a short historical setting: who wrote it and to whom, the believed date and place of writing, the recipients' situation, and the occasion or purpose. For a topical study, give that setting for each anchor text.

- Source the setting to `dictionary_lookup` (Easton's 1897, ISBE 1915) where possible. Label debated authorship and dates as debated or as scholarly consensus, and name the competing views briefly.

- Tie the setting to the argument only where the text supports it, and label any such link as inference.

## Synthesize and apply

- Build the study from the evidence trail. Move from keyword discovery to passage, context, cross-reference, original language, commentary check, theological pattern, and only then to application.

- Give every major claim a visible basis. Cite the passage for textual claims, the lexicon for word claims, the cross-reference for canonical links, and the commentator for commentary claims.

- Keep a claim ledger for every study. Map each major claim to its passage, context check, lexical evidence, commentary witness, confidence level, and application boundary, even when the teaching presentation stays smooth.

- Produce two companion deliverables by default: the study for reading or instruction, and a separate audit for process review and result confirmation. Skip the audit only when the user explicitly asks for the study alone or for a quick answer that is not a study.

- Scale the audit to the study. Use a compact audit for a brief study and a full audit for a teaching, shared, comparative, contested, or self-referential study.

- Label modern analogies as analogies. State where the resemblance holds, where it breaks, and what the passage does not say.

- Include passages that complicate the preferred conclusion. Do not hide a weak proof text, a contrary emphasis, or a search result that changes the framing.

- Turn application into concrete questions or practices that follow from the passages. Avoid generic moral advice that could attach to any topic.

- End with a conclusion that the evidence can carry. Do not make the final line stronger than the passages and checks behind it.

## Present the study and audit

- Match the presentation to the user's purpose. When the user wants to instruct people, lead with the teaching and biblical foundations, keep research tools and method in the background, and mention Hebrew or Greek only where it clarifies the passage.

- Deliver the study first and the audit second as a separate companion. Keep method detail, search trails, rejected passages, and process criticism in the audit so the study can instruct without carrying the research machinery.

- Name saved files as a pair when files are requested or useful. Use the study title for the study file and the same title with an audit suffix for the audit file.

- Structure the audit so the user can improve the process and confirm the results. Include the question and starting frame, keyword and semantic-field sets, discovery route, passages kept and rejected, context checks, cross-references, original-language checks, commentary witnesses, disconfirmation pass, claim ledger, confidence levels, gaps and biases, and recommended process changes.

- Record what the evidence changed. Name categories that were confirmed, widened, demoted, removed, or left uncertain, and identify claims that remain analogy or application rather than direct textual teaching.

- End the audit with concrete next checks. Name any tradition review, modern scholarship check, human review, or follow-up search that would materially strengthen or challenge the study.

- Open with the method in a few sentences when the user wants a research report. Show the keyword sets or a compact keyword map when the user wants to see how passages were found.

- Present each section with the discovered passage, its context, the cross-reference or lexical check that mattered, and the bounded application.

- Keep quotations accurate to the translation returned by Grammata. Preserve the attribution information the connector requires.

- Name the sources behind the work in plain language. Include the translation, Nave's Topics, OpenBible cross-references, STEPBible tagging or lexicons, and named commentaries when they were used.

- Explain the limits of the method. Keyword choice, search ranking, topic labels, cross-reference votes, commentary selection, and application remain matters of judgment.

- When comparing with an earlier study, separate what stayed the same, what improved, what was removed or demoted, and what remains uncertain.

- Ask whether the user wants a different tradition or commentary set, a church-group version, or media only after delivering the study and audit. Do not create media when the user asked for text alone.

## Data source

- This skill depends on Grammata, a neutral, data-only, read-only Bible-study MCP server: https://github.com/deavus/grammata, public endpoint `https://grammata.deavus.workers.dev/mcp` (no authentication). Connect your agent's MCP client to it and call its tools by name.

- Grammata provides KJV, WEB and BSB text; STEPBible tagged Hebrew and Greek; Strong's, BDB, Abbott-Smith and Thayer; OpenBible cross-references; SBLGNT textual variants; Nave's topics; Easton's and ISBE dictionaries; the Westminster Standards; and verbatim public-domain commentary (JFB, Matthew Henry, Barnes, Clarke, Scofield 1917) with tradition tags and `works`/`exclude` filters.

- It does not offer ESV, NIV, NET or other copyrighted translations. Do not promise them.

- If the server is unreachable, say so and fall back to other sources rather than quoting Scripture or commentary from memory.

## Alternatives for better results

- Run a second keyword pass with the vocabulary found in the first passages. New biblical terms often surface better passages than the modern terms used at the start.

- Search for the opposite virtue, vice, or outcome beside the main analogy. Contrast passages often prevent a one-sided study.

- Compare two translations available through Grammata when wording drives the interpretation. Explain the difference rather than choosing the translation that favors the conclusion.

- Add a tradition check when the topic is contested. Compare how the selected commentaries frame the passage before presenting a settled answer.

- Keep a rejected-passages note during research. A passage that fails in context can become the clearest guardrail in the finished study.
