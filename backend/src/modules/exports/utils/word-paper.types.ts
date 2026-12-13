export interface WordTextRun {
  text: string;
  icon?: string;
  iconLabel?: string | null;
  font: string;
  size: number;
  color?: string | null;
  background?: string | null;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  vertical?: string;
  href?: string | null;
}

export interface WordListInfo {
  id: number;
  ordered: boolean;
  circle: boolean;
  start: number;
  marker: boolean;
  indent: number;
}

export interface WordBlock {
  runs: WordTextRun[];
  header: boolean;
  title: boolean;
  heading: boolean;
  before: number;
  lineHeight: number;
  rule?: string | null;
  shortRule?: boolean;
  centered: boolean;
  fill?: string | null;
  stripe?: string | null;
  firstLine: number;
  leader?: string | null;
  date?: boolean;
  list?: WordListInfo | null;
}

export interface WordPortraitInfo {
  left: boolean;
  width: number;
  height: number;
  gap: number;
}

export interface WordPaperDocument {
  blocks: WordBlock[];
  font: string;
  size: number;
  margins: number[];
  portrait: WordPortraitInfo | null;
}
