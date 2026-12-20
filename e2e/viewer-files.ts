// The files an agent's messages name, and what the machine serves of each:
// the Q3 report's sheets, pages and code, a board pack, a proposal, a
// notebook and a recorded checkout. Each is small; a size shown is what the
// machine says of it.
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { writeXlsx } from 'hucre';
import { type Item, type Served, step } from './fake-machine';
import { CODEX, at, sample, type Sample } from './sample';

const REGIONS = ['North', 'South', 'West', 'East', 'Central'];
const MONTHS = ['Jul', 'Aug', 'Sep'];
const BY_MONTH: [string, string, number, number, number][] = [
  ['North', 'Jul', 1204, 482_000, 331_000], ['North', 'Aug', 1236, 494_000, 338_000], ['North', 'Sep', 1261, 504_000, 344_000],
  ['South', 'Jul', 871, 348_000, 247_000], ['South', 'Aug', 884, 353_000, 250_000], ['South', 'Sep', 898, 359_000, 254_000],
  ['West', 'Jul', 574, 229_000, 160_000], ['West', 'Aug', 579, 231_000, 161_000], ['West', 'Sep', 573, 230_000, 160_000],
  ['East', 'Jul', 402, 161_000, 117_000], ['East', 'Aug', 415, 166_000, 120_000], ['East', 'Sep', 421, 168_000, 121_000],
  ['Central', 'Jul', 655, 262_000, 184_000], ['Central', 'Aug', 662, 265_000, 186_000], ['Central', 'Sep', 670, 268_000, 188_000],
  ['North', 'Q3', 3701, 1_480_000, 1_013_000], ['South', 'Q3', 2653, 1_060_000, 751_000], ['West', 'Q3', 1726, 690_000, 481_000],
];
const margin = (revenue: number, cost: number) => `${(((revenue - cost) / revenue) * 100).toFixed(1)}%`;

/** The Q3 figures: By month as the card shows it, 248 rows of 7 columns; Summary and Raw after it. */
async function sheet(): Promise<Buffer> {
  const head = ['Region', 'Month', 'Units', 'Revenue', 'Cost', 'Margin', 'Channel'];
  const rows: (string | number)[][] = BY_MONTH.map(([r, m, u, rev, c]) => [r, m, u, rev, c, margin(rev, c), 'All']);
  // The rest of the sheet: each region's months by channel.
  for (let n = 0; rows.length < 247; n++) {
    const units = 120 + ((n * 37) % 90);
    rows.push([REGIONS[n % 5], MONTHS[Math.floor(n / 5) % 3], units, units * 400, units * 280, '30.0%', ['Web', 'Store', 'Partner'][n % 3]]);
  }
  const summary = [['Region', 'Revenue'], ...BY_MONTH.filter((r) => r[1] === 'Q3').map((r) => [r[0], r[3]])];
  return Buffer.from(await writeXlsx({ sheets: [{ name: 'By month', rows: [head, ...rows] }, { name: 'Summary', rows: summary }, { name: 'Raw', rows: [head] }] }));
}

const REPORT_MD = `# Q3 report

Revenue grew 14% on Q2, led by the north region. Costs held flat; the margin rose to 31%.

## Revenue by region

| Region | Q2 | Q3 | Change |
| --- | ---: | ---: | ---: |
| North | 1,240,000 | 1,480,000 | +19% |
| South | 980,000 | 1,060,000 | +8% |
| West | 610,000 | 690,000 | +13% |

## Open questions

The forecast uses last year's growth; the plan's would add 3 points.

Figures are in \`out/q3.xlsx\`, built by \`scripts/q3.py\`.
`;

const REPORT_HTML = `<!doctype html>
<html><head><meta charset="utf-8"><style>
body{margin:0;background:#fff;color:#1d2433;font-family:Georgia,serif}
.ban{background:#14365c;color:#fff;padding:30px 40px}.ban h1{margin:0;font-size:28px}
.ban p{margin:6px 0 0;font-size:14px;opacity:.8;font-family:Helvetica,Arial,sans-serif}
.ct{padding:24px 40px;display:flex;flex-direction:column;gap:16px;font-size:16px;line-height:24px}
.bars{display:flex;flex-direction:column;gap:10px;font-family:Helvetica,Arial,sans-serif;font-size:13px}
.bar{display:flex;align-items:center;gap:10px;white-space:nowrap}.bar span{width:60px;flex:none}.bar i{display:block;height:18px;background:#2f7dd1;border-radius:2px}
</style></head><body>
<div class="ban"><h1>Q3 at a glance</h1><p>For the team · prepared 22 Nov</p></div>
<div class="ct">
<div>Revenue grew 14% on Q2. North led, with the south close behind.</div>
<div class="bars">
<div class="bar"><span>North</span><i style="width:min(420px,50%)"></i>1.48 M</div>
<div class="bar"><span>South</span><i style="width:min(300px,36%)"></i>1.06 M</div>
<div class="bar"><span>West</span><i style="width:min(196px,23%)"></i>0.69 M</div>
</div>
<div>The forecast below uses last year's growth of 9%.</div>
</div></body></html>
`;

const Q3_PY = `"""Build out/q3.xlsx from the orders export."""
import pandas as pd

REGIONS = ["North", "South", "West", "East", "Central"]

def margin(revenue, cost):
    return 0 if revenue == 0 else (revenue - cost) / revenue

def main():
    orders = pd.read_csv("out/orders-2026.csv", parse_dates=["day"])
    q3 = orders[orders.day.dt.quarter == 3]
    by_month = q3.groupby(["region", q3.day.dt.month]).sum()
    by_month["margin"] = by_month.apply(lambda r: margin(r.revenue, r.cost), axis=1)
    # One sheet per view; the summary is what the report quotes.
    with pd.ExcelWriter("out/q3.xlsx") as xl:
        by_month.to_excel(xl, sheet_name="By month")
        by_month.groupby("region").sum().to_excel(xl, sheet_name="Summary")
        q3.to_excel(xl, sheet_name="Raw", index=False)

if __name__ == "__main__":
    main()
`;

/** The bars the notebook's chart draws, as an SVG output. */
const CHART = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="150"><g fill="#2f7dd1">${[118, 85, 55, 40, 63]
  .map((h, i) => `<rect x="${20 + i * 58}" y="${140 - h}" width="40" height="${h}"/>`)
  .join('')}</g><line x1="10" y1="140" x2="310" y2="140" stroke="#888"/></svg>`;

const NOTEBOOK = JSON.stringify({
  nbformat: 4, nbformat_minor: 5,
  metadata: { kernelspec: { name: 'python3', language: 'python', display_name: 'Python 3' } },
  cells: [
    { cell_type: 'markdown', metadata: {}, source: ['## Revenue by region\n', '\n', 'Q3 against Q2, from `out/q3.xlsx`.'] },
    {
      cell_type: 'code', execution_count: 3, metadata: {},
      source: ['import pandas as pd\n', 'df = pd.read_excel("out/q3.xlsx", sheet_name="By month")\n', 'df.groupby("Region")["Revenue"].sum().plot.bar()  # in thousands'],
      outputs: [
        { output_type: 'execute_result', execution_count: 3, metadata: {}, data: { 'text/plain': "<Axes: xlabel='Region'>" } },
        { output_type: 'display_data', metadata: {}, data: { 'image/svg+xml': CHART } },
      ],
    },
    { cell_type: 'code', execution_count: 4, metadata: {}, source: ['df["Margin"].mean()'], outputs: [{ output_type: 'execute_result', execution_count: 4, metadata: {}, data: { 'text/plain': '0.2994' } }] },
  ],
});

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const para = (text: string, style?: string) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
const cell = (text: string, bold = false) => `<w:tc><w:p><w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t>${xml(text)}</w:t></w:r></w:p></w:tc>`;
const tableRow = (cells: string[], bold = false) => `<w:tr>${cells.map((c) => cell(c, bold)).join('')}</w:tr>`;

/** The proposal, as a Word document: a title, two headings, a table of the accounts that move. */
async function proposal(): Promise<Buffer> {
  const body = [
    para('North region: Q4 proposal', 'Title'),
    para("We propose moving two of the south team's accounts to the north, where the pipeline grew 19% this quarter."),
    para('What changes', 'Heading1'),
    `<w:tbl><w:tblPr><w:tblStyle w:val="Grid"/><w:tblW w:w="5000" w:type="pct"/></w:tblPr>${tableRow(['Account', 'From', 'To', 'Q3 revenue'], true)}${tableRow(['Harbor Foods', 'South', 'North', '212,000'])}${tableRow(['Kestrel Labs', 'South', 'North', '148,000'])}</w:tbl>`,
    para('Risks', 'Heading1'),
    para("Both accounts renew in January. A handover before then needs the south lead's notes by 10 December."),
  ].join('');
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const border = '<w:top w:val="single" w:sz="4" w:color="BBBBBB"/><w:left w:val="single" w:sz="4" w:color="BBBBBB"/><w:bottom w:val="single" w:sz="4" w:color="BBBBBB"/><w:right w:val="single" w:sz="4" w:color="BBBBBB"/><w:insideH w:val="single" w:sz="4" w:color="BBBBBB"/><w:insideV w:val="single" w:sz="4" w:color="BBBBBB"/>';
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:sz w:val="44"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:spacing w:before="240"/></w:pPr><w:rPr><w:b/><w:color w:val="14365C"/><w:sz w:val="30"/></w:rPr></w:style>
<w:style w:type="table" w:styleId="Grid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders>${border}</w:tblBorders><w:tblCellMar><w:left w:w="108" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
</w:styles>`;
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
  zip.file('word/styles.xml', styles);
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

/** The board pack: six Letter pages of text, padded to `size` bytes, as large as the machine says it is. */
function boardPack(size: number): Buffer {
  const pages = ['Board pack · Q3 2026', 'Revenue and margin', 'Regions', 'Forecast', 'Risks', 'Asks of the board'];
  const lines = ['Revenue grew 14% on Q2, led by the north region.', 'Costs held flat; the margin rose to 31%.', 'The forecast uses last year’s growth of 9%.', 'Two south accounts move north in Q4.'];
  const objects: string[] = [];
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  pages.forEach((title, i) => {
    const text = [`BT /F1 26 Tf 72 700 Td (${title}) Tj ET`, ...lines.map((l, k) => `BT /F1 13 Tf 72 ${650 - k * 24} Td (${l.replace(/’/g, "'")}) Tj ET`), `0.85 g 72 ${420 - (i % 2) * 40} 468 140 re f`].join('\n');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`);
    objects.push(`<< /Length ${text.length} >>\nstream\n${text}\nendstream`);
  });
  const build = (pad: number) => {
    const all = [...objects, `<< /Length ${pad} >>\nstream\n${' '.repeat(pad)}\nendstream`];
    let out = '%PDF-1.4\n';
    const at: number[] = [];
    all.forEach((o, i) => {
      at.push(out.length);
      out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    });
    const xref = out.length;
    out += `xref\n0 ${all.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`;
    out += `trailer\n<< /Size ${all.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return out;
  };
  // The padding's own length changes the file's by its digits: measure once, then fill to the size.
  const bare = build(0).length;
  let pdf = build(size - bare);
  pdf = build(size - bare - (pdf.length - size));
  return Buffer.from(pdf, 'latin1');
}

/** A recorded checkout, 1:04 long. WebM: the test browser has no H.264. */
const checkout = () => readFileSync(new URL('./fixtures/checkout-flow.webm', import.meta.url));

export interface Named { path: string; kind: string; size: number; modified: number }
const named = (path: string, kind: string, size: number, modified: number): Named => ({ path, kind, size, modified });
export const Q2 = named('~/Downloads/q2-final.xlsx', 'sheet', 41_000, at(17, 40, 1));
export const REPORT = named('out/report.md', 'markdown', 4_600, at(9, 20));
export const Q3 = named('out/q3.xlsx', 'sheet', 38_000, at(9, 12));
export const SCRIPT = named('scripts/q3.py', 'text', 2_100, at(9, 18));
export const HTML_PAGE = named('out/report.html', 'html', 61_000, at(9, 21));
export const BOARD = named('/tmp/codex-board/board-pack.pdf', 'pdf', 1_200_000, at(9, 30));
export const ORDERS = named('out/orders-2026.csv', 'csv', 184_000_000, at(9, 40));
export const VIDEO = named('out/e2e/checkout-flow.mp4', 'video', 8_300_000, at(9, 42));
export const DECK = named('out/deck.pptx', 'other', 3_400_000, at(9, 44));
export const PROPOSAL = named('out/proposal.docx', 'document', 88_000, at(9, 50));
export const NOTEBOOK_FILE = named('notebooks/q3-analysis.ipynb', 'notebook', 212_000, at(9, 55));
const CHARTS = ['north', 'south', 'west', 'east', 'central', 'total', 'margin', 'costs', 'forecast'].map((n, i) => named(`out/charts/${n}.png`, 'image', (70 + i) * 1000, at(9, 21)));

const says = (id: string, when: number, text: string, refs: Named[]): Item => ({ id, kind: 'agent', at: when, text, refs });
/** codex on the Q3 report, whose messages name the files. */
export function reporting(): Sample {
  const s = sample();
  s.conversations[CODEX] = [
    says('0.0', at(9, 12), 'The Q3 numbers are in, checked against `~/Downloads/q2-final.xlsx`. I built them with `scripts/q3.py`, wrote the summary to `out/report.md` and the figures to `out/q3.xlsx`.', [Q2, REPORT, Q3, SCRIPT]),
    { id: '1.0', kind: 'person', at: at(9, 15), text: 'Add a chart of revenue by region, and a page I can send to the team' },
    ...step('2.0', 'Bash', 'python3 scripts/chart.py', at(9, 16), false),
    ...step('3.0', 'Write', 'out/report.html', at(9, 19), false),
    says('8.0', at(9, 21), 'Chart added. Please review `out/report.html`; the charts are in `out/charts`.', [HTML_PAGE, ...CHARTS]),
    says('9.0', at(9, 44), 'The board pack, the orders export and the deck are ready.', [BOARD, ORDERS, DECK]),
    says('10.0', at(9, 55), 'The checkout recording, the proposal and the notebook are ready.', [VIDEO, PROPOSAL, NOTEBOOK_FILE]),
  ];
  return s;
}

/** What the machine serves of each file. */
export async function served(): Promise<Record<string, Served>> {
  const office = (kind: string) => `application/vnd.openxmlformats-officedocument.${kind}`;
  const file = (n: Named, type: string, bytes: Buffer, held?: number): [string, Served] => [n.path, { ...n, type, bytes, ...(held === undefined ? {} : { held }) }];
  const book = await sheet();
  return Object.fromEntries([
    file(Q2, office('spreadsheetml.sheet'), book),
    file(Q3, office('spreadsheetml.sheet'), book),
    file(REPORT, 'text/markdown', Buffer.from(REPORT_MD)),
    file(SCRIPT, 'text/x-python', Buffer.from(Q3_PY)),
    file(HTML_PAGE, 'text/html', Buffer.from(REPORT_HTML)),
    file(BOARD, 'application/pdf', boardPack(BOARD.size)),
    // A large export: 61 MB of it sent, the rest still coming.
    file(ORDERS, 'text/csv', Buffer.alloc(0), 61_000_000),
    file(VIDEO, 'video/webm', checkout()),
    file(DECK, office('presentationml.presentation'), Buffer.from('PK')),
    file(PROPOSAL, office('wordprocessingml.document'), await proposal()),
    file(NOTEBOOK_FILE, 'application/x-ipynb+json', Buffer.from(NOTEBOOK)),
  ]);
}
