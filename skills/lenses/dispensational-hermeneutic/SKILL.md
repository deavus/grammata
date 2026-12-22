---
name: dispensational-hermeneutic
description: Optional dispensational lens for use with the Grammata MCP server and the grammata-bible-study skill, when a dispensational reading is requested or relevant. Applies the literal historical-grammatical method and tests dispensational distinctives as questions after the neutral evidence pass, without assuming any one dispensational camp.
---
# Dispensational hermeneutic (lens)

This is an optional school-of-thought lens. It sits alongside the baseline study skill, [`grammata-bible-study`](../../grammata-bible-study/SKILL.md), and never replaces it. It governs *how* a dispensational reading is tested; [`dispensational-topical-study`](../dispensational-topical-study/SKILL.md) and [`dispensational-word-study`](../dispensational-word-study/SKILL.md) govern *what* to produce for topical studies and word studies.

## Lens rules

- **Use it only when a dispensational reading is asked for or relevant.** Otherwise stay with the baseline skill alone. Do not apply a lens the user did not ask for and the question does not call for.

- **Apply the lens only after the neutral evidence pass.** First complete the baseline skill's discovery, context checks, original-language checks and disconfirmation pass, and record the neutral findings. Only then test those findings with the lens questions below.

- **Treat the lens as questions to test, not conclusions.** Each distinctive below is written as a question. Report what the passages, context and sources support, what they leave open, and where the evidence cuts against the dispensational reading. Do not start from the lens and look for verses that confirm it.

- **Quote a tradition's positions only from confessions or commentary on the server.** Grammata's confessions are the Westminster Standards (`confession_lookup`), and its commentaries are JFB, Matthew Henry, Barnes, Clarke and Scofield 1917 (`commentary`, `commentary_search`, `commentary_works`). When a position, such as a dispensational camp or another tradition, has no confession or commentary on the server, say that the source isn't available on the server, and label any description of that position as the agent's own summary.

- **Tag every audit claim by source.** In the claim ledger and audit, tag each claim with where it comes from, for example `[text: KJV]`, `[lexicon: Strong's H7307]`, `[commentary: Scofield 1917]`, `[confession: WCF 7.5]`, `[lens question]` or `[agent synthesis]`. Keep lens-based readings visibly separate from what the text itself says.

- **Quote Scripture only from Grammata.** Use the translations Grammata serves (KJV, WEB, BSB), never memory, and name the translation on every quote.

## 1. The method: literal, historical-grammatical

- Read each text in its normal, plain sense, the way the original author meant it and the original audience would have understood it. Figures of speech are recognized as figures, but they point to a literal reality.

- Establish the **historical** setting first: author, audience, date, covenant context, and the dispensation in force when it was written.

- **Show that setting to the reader at the opening of every study, lesson or sermon on a book or passage**, not just in your own reasoning. Write a short "Historical setting" section that says:
  - who wrote it, and to whom;
  - when (the believed date) and from where;
  - the recipients' situation;
  - the occasion or purpose (what prompted the writing).

  Source it to a Bible dictionary where one is available (`dictionary_lookup`: Easton's or ISBE). Label debated points, such as authorship, date or destination (e.g., a circular letter), as scholarly opinion and give the main options briefly.

- Establish the **grammatical** sense: genre, syntax, key words in Hebrew/Greek (`strongs_lookup`, `tagged_text`), and the immediate and book-level context.

- Questions to test:
  - Does reading prophecy by the same literal method used for history change the reading? Are unfulfilled promises expected to be fulfilled as literally as fulfilled ones were?
  - Does the passage promise something to national Israel? Is it being read as addressed to Israel, or spiritualized or allegorized into the Church? What does the text and its context support?

## 2. Dispensational distinctives as questions to test

Test each distinctive that bears on the question. For each, record what the evidence supports, what it leaves open, and what cuts against it.

- **Israel and the Church.** Does the text distinguish Israel from the Church? Are the promises, covenants or prophecies in view addressed to Israel, to the Church, or to both? How does the text use the "mystery" language (e.g., Eph 2-3)?

- **When the Church began.** See section 2a. Test the Acts 2, mid-Acts (including Acts 7) and Acts 28 readings evenly.

- **Progressive revelation across dispensations.** Which dispensation does the passage sit in? A common outline is Innocence, Conscience, Human Government, Promise, Law, Grace (Church age), and Kingdom (Millennium). Does the passage's application change depending on that placement?

- **God's glory as the unifying purpose of history.** Does the passage present God's purpose as doxological, not only soteriological? Does it show salvation by grace through faith, and does the content of revealed faith grow with revelation?

- **The biblical covenants.** Are the Abrahamic, Land/Palestinian, Davidic and New covenants presented as unconditional promises to Israel that will be literally fulfilled? When the New Covenant and the Church are discussed, which dispensational view does the text best support? Name it rather than blurring them:
  - classic: a separate covenant, or the Church is not party to it;
  - revised/normative: the Church shares its spiritual blessings now, with Israel's national fulfillment still future;
  - progressive: inaugurated now, consummated later.

- **Eschatology.** Does the passage support a premillennial reading, a pretribulational rapture of the Church, a seven-year Tribulation (Daniel's 70th week) focused on Israel, and a literal 1,000-year Kingdom on earth? Where do other readings (historic premillennial, amillennial, postmillennial) read the same texts differently?

## 2a. When the Church began: Acts 2, mid-Acts (including Acts 7) and Acts 28

Whenever a study touches Acts, Pentecost, Spirit baptism, the start of the Body of Christ, or the transition from Israel to the Church, test all three families of readings evenly. Do not rank one as primary or present another as a side note. Let the evidence decide how much weight each reading gets, and say plainly where the text leaves the question open. Describe each reading respectfully as a held position.

Questions to test across the readings:
- Who is addressed in Acts 2-7, and is the kingdom offer to Israel still open?
- What does "the beginning" mean in Acts 11:15-16, and when does Spirit baptism into the one body (1 Cor 12:13) begin?
- What does "church" (ekklesia) mean in Acts 2-7, given that it is also used of Israel in Acts 7:38?
- How distinct is Paul's revealed mystery (Eph 3:1-9; Col 1:25-27; Rom 16:25), and how does it relate to Peter's message?
- When does the gospel turn decisively to the Gentiles, and what marks that turn?
- Which epistles are addressed to the Church as the Body of Christ?

Readings to describe accurately (ground every verse in Grammata):
- **Acts 2 (Pentecost):**
  - Christ's "I will build my church" in Matt 16:18 is read as future.
  - Spirit baptism, promised in Acts 1:5, is read as first happening at Pentecost, with Peter later calling it "the beginning" (Acts 11:15-16).
  - Believers are added to an assembly from Acts 2:41-47 on, and it is called "the church" by Acts 5:11.
  - Paul says he persecuted "the church of God" (Gal 1:13; 1 Cor 15:9), which is read as showing it existed before his conversion.
  - Peter's use of Joel 2 at Pentecost is read as illustration or partial fulfillment, not as a claim that the Church is Israel.

- **Mid-Acts, including Acts 7 (Stephen):**
  - The Church as the Body of Christ is placed somewhere in the middle of Acts, after Pentecost. Proposed points include the stoning of Stephen (Acts 7), Paul's conversion (Acts 9) and Paul's commission or first missionary journey (Acts 13). Name which point a reading uses.
  - In the Acts 7 reading, Acts 2-7 is a continued, renewed offer of the kingdom to Israel. Peter addresses "men of Israel" and "the house of Israel" (Acts 2:22, 36), and calls the nation to repent so that "times of refreshing" and the sending of the Christ may come (Acts 3:19-21).
  - In that reading, Stephen's speech indicts the nation for always resisting the Holy Spirit (Acts 7:51), and his stoning marks the leaders' final rejection of the offer (sometimes linked with Luke 13:6-9 and Matt 12:31-32).
  - The persecution that follows scatters the believers (Acts 8:1-4), and the gospel moves to Samaria and the Ethiopian (Acts 8) and to Saul's commission to the Gentiles (Acts 9:15).
  - Acts 9 and Acts 13 readings point instead to Paul's conversion or to his being sent to the Gentiles as the start of the Body of Christ, Jew and Gentile together.

- **Acts 28 (ultradispensational):**
  - The Body of Christ is placed at or after the close of Acts, when Paul, a prisoner in Rome, declares that "the salvation of God is sent unto the Gentiles" and "they will hear it" (Acts 28:28).
  - The whole of Acts is read as a transitional period, and the distinctive revelation of the mystery is tied to Paul's prison epistles.
  - Test which books this reading counts as written to the Body of Christ, and how it reads the earlier turning points (Acts 2, 7, 9, 13).

- **Sources.** Do not attribute any reading to a named teacher unless a source in hand says so. If no confession or commentary on the server states a reading, say that the source isn't available on the server and label the description as the agent's own summary.

## 3. Applying a text

- Distinguish **interpretation** (one meaning, for the original audience) from **application** (many, for today).

- For Old Testament or Gospel texts addressed to Israel under the Law, ask which principles carry over to the Church, and say explicitly that they are applied as principles rather than directly.

- For Church-age instruction, ask which texts the reading treats as addressed to the Church. Flag transitional elements in Acts, and say so where the Acts 2, mid-Acts or Acts 28 reading changes who a passage in Acts is addressed to.

## 4. Other views

- Present the dispensational reading as one reading under test, clearly labeled as the lens, beside the neutral findings.

- When a passage is a known point of disagreement (covenant theology, progressive vs. classic dispensationalism, amillennial or postmillennial readings, cessationism vs. continuationism), add a short, clearly labeled note naming the other view fairly, without arguing for it. Quote it only from a confession or commentary on the server; otherwise say the source isn't available on the server.

- Note disagreements *within* dispensationalism honestly, instead of presenting one camp as the only one. The question of when the Church began is a standing example (section 2a).

## 5. Grounding

- Quote every verse from Grammata, never from memory, and name the translation.

- Compare KJV, WEB and BSB when wording drives the interpretation, noting where they differ in a way that matters. Grammata does not serve ESV, NASB, NIV, NET or other copyrighted translations; do not promise them.

- Commentaries are secondary. When citing one, name it and note its tradition (`commentary_works` gives tradition tags). Matthew Henry and John Gill, for example, wrote before dispensationalism and often read Israel texts as the Church; flag that when it matters. Scofield 1917 is tagged dispensational-premillennial; present it as one witness, not a verdict.
