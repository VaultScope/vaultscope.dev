/**
 * The letters an address can contain, drawn on a 9-row grid: rows 0-1 are ascenders,
 * 2-6 the body, 7-8 descenders. Strokes are one cell here and doubled in width when
 * they are read, which keeps the shapes easy to edit and heavy enough to build with.
 */
const GLYPHS: Record<string, [firstRow: number, rows: string]> = {
  a: [2, ".###. ....# .#### #...# .####"],
  b: [0, "#.... #.... ####. #...# #...# #...# ####."],
  c: [2, ".#### #.... #.... #.... .####"],
  d: [0, "....# ....# .#### #...# #...# #...# .####"],
  e: [2, ".###. #...# ##### #.... .####"],
  f: [0, "..## .#.. #### .#.. .#.. .#.. .#.."],
  g: [2, ".#### #...# #...# #...# .#### ....# .###."],
  h: [0, "#.... #.... ####. #...# #...# #...# #...#"],
  i: [0, "# . # # # # #"],
  j: [0, "..# ... ..# ..# ..# ..# ..# ..# ##."],
  k: [0, "#.... #.... #..#. #.#.. ##... #.#.. #..#."],
  l: [0, "# # # # # # #"],
  m: [2, "######. #..#..# #..#..# #..#..# #..#..#"],
  n: [2, "####. #...# #...# #...# #...#"],
  o: [2, ".###. #...# #...# #...# .###."],
  p: [2, "####. #...# #...# #...# ####. #.... #...."],
  q: [2, ".#### #...# #...# #...# .#### ....# ....#"],
  r: [2, "#.## ##.. #... #... #..."],
  s: [2, ".#### #.... .###. ....# ####."],
  t: [0, ".#.. .#.. #### .#.. .#.. .#.. ..##"],
  u: [2, "#...# #...# #...# #...# .####"],
  v: [2, "#...# #...# #...# .#.#. ..#.."],
  w: [2, "#..#..# #..#..# #..#..# #..#..# .##.##."],
  x: [2, "#...# .#.#. ..#.. .#.#. #...#"],
  y: [2, "#...# #...# #...# #...# .#### ....# .###."],
  z: [2, "##### ...#. ..#.. .#... #####"],
  "0": [0, ".###. #...# #...# #...# #...# #...# .###."],
  "1": [0, ".#. ##. .#. .#. .#. .#. ###"],
  "2": [0, ".###. #...# ....# ...#. ..#.. .#... #####"],
  "3": [0, "####. ....# ....# .###. ....# ....# ####."],
  "4": [0, "...#. ..##. .#.#. #..#. ##### ...#. ...#."],
  "5": [0, "##### #.... ####. ....# ....# #...# .###."],
  "6": [0, ".###. #.... #.... ####. #...# #...# .###."],
  "7": [0, "##### ....# ...#. ..#.. .#... .#... .#..."],
  "8": [0, ".###. #...# #...# .###. #...# #...# .###."],
  "9": [0, ".###. #...# #...# .#### ....# ....# .###."],
  "-": [4, "####"],
  ".": [5, "# #"]
};

/** `y` counts upwards from the baseline, so descenders are negative. */
export type Cell = { x: number; y: number };

const BASELINE_ROW = 6;
const GAP = 1;

const shapes = new Map(
  Object.entries(GLYPHS).map(([letter, [firstRow, source]]) => {
    const rows = source.split(" ");
    const cells: Cell[] = [];
    rows.forEach((row, index) => {
      for (let x = 0; x <= row.length; x++) {
        if (row[x] === "#" || row[x - 1] === "#") cells.push({ x, y: BASELINE_ROW - firstRow - index });
      }
    });
    return [letter, { cells, width: rows[0].length + 1 }] as const;
  })
);

/** Sets one line of text. Letters the font doesn't know are skipped. */
export function setLine(text: string): { cells: Cell[]; width: number } {
  const cells: Cell[] = [];
  let pen = 0;
  for (const letter of text) {
    const shape = shapes.get(letter);
    if (!shape) continue;
    for (const cell of shape.cells) cells.push({ x: pen + cell.x, y: cell.y });
    pen += shape.width + GAP;
  }
  return { cells, width: Math.max(0, pen - GAP) };
}
