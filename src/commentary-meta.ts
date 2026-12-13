// Factual, sourced metadata for each commentary work (v0.7.0). Tags are descriptive labels taken from the author's own denominational record, his own
// text, or a named reference; they say what the author held or belonged to, never whether it is right. Where no clear source exists the value is "unstated".
// Three independent axes. A multi-author series is tagged "mixed" on an axis where its contributors differ, and each Tag may carry optional per-contributor
// entries (`contributors`) that record who held which value; filters use the work-level value only (a "mixed" work is not removed by excluding one of its values,
// and the response says so).
export const AXES = {
  soteriology: ["calvinist", "arminian", "lutheran", "other", "mixed", "unstated"],
  eschatology: ["dispensational-premillennial", "historic-premillennial", "amillennial", "postmillennial", "mixed", "unstated"],
  tradition: ["presbyterian", "anglican", "methodist", "baptist", "brethren", "congregationalist", "lutheran", "reformed", "other"], // open: any lower-case word is accepted as a filter
} as const;
export type Axis = keyof typeof AXES;
/** basis: where the source note comes from: "denomination" (the author's recorded church membership or ordination), "own-text" (the author's own words in
 * the work), "secondary" (a later writer's characterization; lower confidence), "biographical" (a standard biography or reference work). */
export type Basis = "denomination" | "own-text" | "secondary" | "biographical";
export type Tag = { value: string | string[]; source: string; basis: Basis; contributors?: { name: string; value: string | string[]; source: string }[] };
export type WorkTags = Record<Axis, Tag>;

export const TAGS: Record<string, WorkTags> = {
  mhc: {
    soteriology: { value: "calvinist", basis: "denomination", source: "Presbyterian nonconformist minister of the Reformed (Westminster) tradition: ordained 9 May 1687 by six Nonconformist ministers, then minister of the Presbyterian congregation at Chester (Wikipedia, \"Matthew Henry\")." },
    eschatology: { value: "postmillennial", basis: "secondary", source: "Commonly described as a historicist postmillennialist, like most Puritans (secondary: Puritan Board thread \"What was Matthew Henry's Eschatological beliefs?\"; his own Revelation 20 comments are in this server: commentary reference \"Revelation 20\", authors mhc). Lower confidence than the other tags; Romans to Revelation were completed by other ministers from his notes." },
    tradition: { value: ["presbyterian"], basis: "denomination", source: "Presbyterian (English Nonconformist) minister at Chester from 1687 (Wikipedia, \"Matthew Henry\")." },
  },
  jfb: {
    soteriology: { value: "calvinist", basis: "denomination", source: "Presbyterian authors from the Church of Scotland and Free Church of Scotland (Westminster standards) with an evangelical Anglican co-author (Fausset); named as a Reformed-evangelical commentary in standard descriptions (Wikipedia, \"Jamieson-Fausset-Brown Bible Commentary\"). Denominational inference; no per-author soteriology source was read." },
    eschatology: { value: "mixed", basis: "own-text", source: "Contributors differ: David Brown argued against premillennialism (his book Christ's Second Coming: Will It Be Premillennial?, 1846) while A. R. Fausset held a premillennial view of Christ's return (Wikipedia, \"Andrew Robert Fausset\"). Jamieson not classified.",
      contributors: [
        { name: "David Brown", value: "postmillennial", source: "Christ's Second Coming: Will It Be Premillennial? (1846), arguing the kingdom of Christ is already the millennial kingdom and against a premillennial advent." },
        { name: "A. R. Fausset", value: "historic-premillennial", source: "\"held a premillennial view of Christ's return\" (Wikipedia, \"Andrew Robert Fausset\"); the premillennial subtype is not stated in the source, so this value is the nearest label and is lower confidence." },
      ] },
    tradition: { value: ["presbyterian", "anglican"], basis: "denomination", source: "Robert Jamieson and David Brown were Scottish Presbyterian ministers (Brown: Free Church of Scotland, Moderator of its General Assembly 1885-86); A. R. Fausset was an Irish-born Anglican clergyman, ordained deacon 1847 and priest 1848 (Wikipedia, \"David Brown (Free Church of Scotland)\", \"Andrew Robert Fausset\").",
      contributors: [
        { name: "David Brown", value: ["presbyterian"], source: "Free Church of Scotland minister (Wikipedia)." },
        { name: "A. R. Fausset", value: ["anglican"], source: "Anglican priest, ordained 1848 by the Bishop of Durham (Wikipedia)." },
      ] },
  },
  barnes: {
    soteriology: { value: "calvinist", basis: "denomination", source: "Ordained Presbyterian minister (Elizabethtown presbytery, 1825); adhered to the New School branch of the Presbyterian Church at the 1837 division, the party that held a more moderate Calvinism than the Old School (Wikipedia, \"Albert Barnes (theologian)\")." },
    eschatology: { value: "postmillennial", basis: "own-text", source: "His notes on Revelation 20:4-6 call the millennium \"the long period when the principles of true religion will have the ascendency on the earth\" (Barnes' Notes on the New Testament, Revelation 20; commentary reference \"Revelation 20:4-6\", authors barnes)." },
    tradition: { value: ["presbyterian"], basis: "denomination", source: "New School Presbyterian; Moderator of the New School General Assembly in 1851 (Wikipedia, \"Albert Barnes (theologian)\")." },
  },
  clarke: {
    soteriology: { value: "arminian", basis: "biographical", source: "Followed John Wesley in opposing a Calvinistic scheme of salvation, holding the Wesleyan-Arminian positions on predestination, prevenient grace and the offer of justification to all (Wikipedia, \"Adam Clarke\"); tagged \"arminian\" (Wesleyan)." },
    eschatology: { value: "unstated", basis: "own-text", source: "Not classified: his Revelation 20 notes question a literal reading of the thousand years and caution against date-setting rather than stating a premillennial, amillennial or postmillennial scheme (Adam Clarke, notes on Revelation 20; read them with commentary authors clarke)." },
    tradition: { value: ["methodist"], basis: "denomination", source: "Wesleyan Methodist; three times President of the Wesleyan Methodist Conference (1806-07, 1814-15, 1822-23) (Wikipedia, \"Adam Clarke\")." },
  },
  scofield: {
    soteriology: { value: "unstated", basis: "biographical", source: "No source consulted states the editor's position on this axis; left \"unstated\" rather than inferred from his denomination." },
    eschatology: { value: "dispensational-premillennial", basis: "own-text", source: "He wrote Rightly Dividing the Word of Truth (1888), defending dispensational premillennialism, and the dispensational divisions are built into the Scofield Reference Bible notes (BiblicalTraining.org library biography, \"C. I. Scofield\")." },
    tradition: { value: ["congregationalist"], basis: "denomination", source: "Ordained a Congregational minister in October 1883 by the North Texas Congregational Association; pastor of First Congregational Church, Dallas, until 1909 (BiblicalTraining.org library biography). Presbyterian ties were not source-checked." },
  },
};
export const tagValues = (t: Tag): string[] => (Array.isArray(t.value) ? t.value : [t.value]);
