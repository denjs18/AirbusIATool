/**
 * Écriture de la coversheet au format Word.
 *
 * Le fichier est monté dans le navigateur, sans bibliothèque. Les titres, les
 * tableaux et les puces utilisent les styles natifs de Word : le rédacteur peut
 * coller le contenu dans le gabarit officiel, qui impose alors sa mise en forme.
 */
import { draftNotice, splitGaps, type CoversheetDocument } from "./coversheet";
import { createZip, xml } from "./zip";

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

/** Largeur utile d'une page A4 aux marges de 2,2 cm, en vingtièmes de point. */
const PAGE_WIDTH = 9412;

function run(text: string, gap = false, bold = false): string {
  const properties = `${bold ? "<w:b/>" : ""}${gap ? '<w:highlight w:val="yellow"/>' : ""}`;
  return `<w:r>${properties ? `<w:rPr>${properties}</w:rPr>` : ""}<w:t xml:space="preserve">${xml(text)}</w:t></w:r>`;
}

const runs = (text: string, bold = false) =>
  splitGaps(text)
    .map((piece) => run(piece.text, piece.gap, bold))
    .join("");

function paragraph(text: string, style?: string): string {
  return `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${runs(text)}</w:p>`;
}

/** Puces rencontrées dans les rédactions : premier niveau, puis second. */
const RE_BULLET = /^(\s*)([•●▪*]|[-–−]|○|o(?=\s))\s+(.*)$/;

/**
 * Convertit une rédaction en paragraphes et en listes.
 * Un tiret sous une puce ronde, ou une ligne en retrait, passe au second niveau.
 */
function body(text: string): string {
  let sawRound = false;
  return text
    .split("\n")
    .map((line) => {
      if (!line.trim()) {
        sawRound = false;
        return "";
      }
      const bullet = RE_BULLET.exec(line);
      if (!bullet) return paragraph(line.trim());
      const round = /[•●▪*]/.test(bullet[2]);
      const nested = !round && (sawRound || bullet[1].length >= 2 || bullet[2] === "○");
      if (round) sawRound = true;
      return `<w:p><w:pPr><w:pStyle w:val="ListBullet"/><w:numPr><w:ilvl w:val="${nested ? 1 : 0}"/><w:numId w:val="1"/></w:numPr></w:pPr>${runs(bullet[3])}</w:p>`;
    })
    .join("");
}

function table(widths: number[], rows: string[][], headerRow: boolean): string {
  const grid = widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("");
  const line = (cells: string[], header: boolean) =>
    `<w:tr>${header ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${cells
      .map((value, i) => {
        const label = header || (!headerRow && i === 0);
        return `<w:tc><w:tcPr><w:tcW w:w="${widths[i]}" w:type="dxa"/>${
          label ? '<w:shd w:val="clear" w:color="auto" w:fill="E8EDF3"/>' : ""
        }</w:tcPr><w:p><w:pPr><w:pStyle w:val="TableText"/></w:pPr>${runs(value, label)}</w:p></w:tc>`;
      })
      .join("")}</w:tr>`;
  const border = (side: string) =>
    `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="A9B4C2"/>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${PAGE_WIDTH}" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(border).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rows
    .map((cells, i) => line(cells, headerRow && i === 0))
    .join("")}</w:tbl>`;
}

function style(id: string, name: string, paragraphProps: string, runProps: string, based = "Normal") {
  return `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/>${
    id === "Normal" ? "" : `<w:basedOn w:val="${based}"/>`
  }<w:qFormat/><w:pPr>${paragraphProps}</w:pPr><w:rPr>${runProps}</w:rPr></w:style>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:sz w:val="20"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault></w:docDefaults>${[
  style("Normal", "Normal", '<w:spacing w:after="120" w:line="264" w:lineRule="auto"/>', "").replace(
    'w:type="paragraph"',
    'w:type="paragraph" w:default="1"',
  ),
  style("Title", "Title", '<w:spacing w:after="160"/>', '<w:b/><w:color w:val="10233C"/><w:sz w:val="32"/>'),
  style("Heading1", "heading 1", '<w:keepNext/><w:spacing w:before="320" w:after="120"/><w:outlineLvl w:val="0"/>', '<w:b/><w:color w:val="10233C"/><w:sz w:val="26"/>'),
  style("Heading2", "heading 2", '<w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/>', '<w:b/><w:sz w:val="21"/>'),
  style("ListBullet", "List Bullet", '<w:spacing w:after="60"/>', ""),
  style("TableText", "Table Text", '<w:spacing w:before="50" w:after="50" w:line="240" w:lineRule="auto"/>', '<w:sz w:val="18"/>'),
  style("Draft", "Draft Notice", '<w:spacing w:after="160"/>', '<w:b/><w:color w:val="9A5B00"/>'),
  style("Footer", "footer", '<w:jc w:val="right"/>', '<w:color w:val="5B6B7D"/><w:sz w:val="16"/>'),
].join("")}</w:styles>`;

const level = (index: number, mark: string, left: number) =>
  `<w:lvl w:ilvl="${index}"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="${mark}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${left}" w:hanging="284"/></w:pPr></w:lvl>`;

const NUMBERING = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${level(0, "•", 426)}${level(1, "–", 852)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;

const field = (code: string) => `<w:fldSimple w:instr="${code}"><w:r><w:t>1</w:t></w:r></w:fldSimple>`;

export function renderDocx(document: CoversheetDocument): Uint8Array<ArrayBuffer> {
  const notice = draftNotice(document);
  const reference = document.fields[0].value;
  const third = Math.round(PAGE_WIDTH / 3);

  const content = [
    paragraph(document.title, "Title"),
    notice ? paragraph(notice, "Draft") : "",
    table([third, PAGE_WIDTH - third], document.fields.map((f) => [f.label, f.value]), false),
    paragraph(`Enclosed document${document.enclosed.length > 1 ? "s" : ""}`, "Heading1"),
    table(
      [700, 2700, 900, PAGE_WIDTH - 4300],
      [
        ["Ref.", "Reference", "Issue", "Title"],
        ...document.enclosed.map((d) => [`[${d.rank}]`, d.ref, d.issue, d.title]),
      ],
      true,
    ),
    paragraph("Compliance Statement", "Heading1"),
    body(document.introduction),
    ...document.blocks.flatMap((block) => [
      paragraph(block.heading, "Heading2"),
      block.moc ? paragraph(`MoC ${block.moc}`) : "",
      body(block.text),
    ]),
    document.conclusion ? body(document.conclusion) : "",
  ].join("");

  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const relation = (id: string, type: string, target: string) =>
    `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`;
  const relations = (items: string) =>
    `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items}</Relationships>`;
  const part = (name: string, type: string) =>
    `<Override PartName="/word/${name}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${type}+xml"/>`;

  return createZip([
    {
      name: "[Content_Types].xml",
      content: `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part("document", "document.main")}${part("styles", "styles")}${part("numbering", "numbering")}${part("footer1", "footer")}</Types>`,
    },
    { name: "_rels/.rels", content: relations(relation("rId1", "officeDocument", "word/document.xml")) },
    {
      name: "word/_rels/document.xml.rels",
      content: relations(
        relation("rId1", "styles", "styles.xml") +
          relation("rId2", "numbering", "numbering.xml") +
          relation("rId3", "footer", "footer1.xml"),
      ),
    },
    { name: "word/styles.xml", content: STYLES },
    { name: "word/numbering.xml", content: NUMBERING },
    {
      name: "word/footer1.xml",
      content: `${head}<w:ftr ${W}><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr>${run(`${reference}${notice ? " – DRAFT" : ""} – page `)}${field("PAGE")}${run(" / ")}${field("NUMPAGES")}</w:p></w:ftr>`,
    },
    {
      name: "word/document.xml",
      content: `${head}<w:document ${W} xmlns:r="${REL}"><w:body>${content}<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1247" w:right="1247" w:bottom="1247" w:left="1247" w:header="624" w:footer="624" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    },
  ]);
}
