export type SupportedFileType = "docx" | "pdf" | "xlsx";

export type FindingSeverity = "fatal" | "warning" | "info";

export type FindingCategory =
  | "metadata"
  | "amount"
  | "leakage"
  | "starClause"
  | "similarity"
  | "date";

export interface DocumentMetadata {
  author?: string;
  lastModifiedBy?: string;
  company?: string;
  manager?: string;
  title?: string;
  subject?: string;
  keywords?: string;
  application?: string;
  appVersion?: string;
  creator?: string;
  producer?: string;
  created?: string;
  modified?: string;
  revision?: string;
  totalTimeMinutes?: string;
  customProperties: Array<{ name: string; value: string }>;
  hasXmpMetadata?: boolean;
}

export interface DocumentParagraph {
  index: number;
  page?: number;
  source: "body" | "header" | "footer" | "textbox" | "table" | "footnote";
  locationLabel: string;
  text: string;
}

export interface DocumentTable {
  index: number;
  locationLabel: string;
  unitHint?: "yuan" | "wanyuan";
  rows: string[][];
}

export interface DocumentRevision {
  type: "insert" | "delete";
  author: string;
  date: string;
  text: string;
  locationLabel: string;
}

export interface DocumentComment {
  id: string;
  author: string;
  date: string;
  text: string;
}

export interface HiddenTextItem {
  text: string;
  locationLabel: string;
}

export interface ImageExifItem {
  imageName: string;
  tags: Record<string, string>;
}

export interface ParsedDocument {
  fileName: string;
  fileSize: number;
  fileType: SupportedFileType;
  rawBytes: Uint8Array;
  pageCount: number;
  charCount: number;
  isScannedPdf?: boolean;
  blankPages?: number[];
  pageSizeAlerts?: string[];
  externalLinks?: string[];
  metadata: DocumentMetadata;
  paragraphs: DocumentParagraph[];
  tables: DocumentTable[];
  revisions: DocumentRevision[];
  comments: DocumentComment[];
  hiddenTexts: HiddenTextItem[];
  imageExifs: ImageExifItem[];
}

export interface AuditConfig {
  projectName: string;
  projectCode: string;
  purchaserName: string;
  bidDate: string; // YYYY-MM-DD
  isBlindBid: boolean;
  companyNames: string; // comma-separated
  forbiddenOldWords: string; // comma-separated
}

export interface AuditFinding {
  id: string;
  category: FindingCategory;
  severity: FindingSeverity;
  title: string;
  location: string;
  evidence: string;
  detail: string;
  suggestion: string;
  autoCleanable?: boolean;
}

export interface StarClauseMatch {
  index: number;
  clauseTag: string; // e.g. "★" / "▲" / "否决条款"
  sourceLocation: string;
  clauseText: string;
  keywords: string[];
  status: "matched" | "partial" | "negative_deviation" | "missing";
  matchedLocation?: string;
  matchedExcerpt?: string;
  note: string;
}

export interface SimilarityPair {
  primaryLocation: string;
  referenceLocation: string;
  similarity: number; // 0..1
  primaryText: string;
  referenceText: string;
}

export interface SimilaritySummary {
  referenceFileName: string;
  overallRate: number; // 0..100
  highRiskParagraphCount: number;
  metadataCollisionReasons: string[];
  topPairs: SimilarityPair[];
}

export interface CleanSummary {
  canClean: boolean;
  metadataFieldsCount: number;
  customPropsCount: number;
  revisionsCount: number;
  commentsCount: number;
  hiddenTextsCount: number;
  imageExifsCount: number;
  hasXmpMetadata: boolean;
  itemsSummary: string[];
}

export interface CategoryStat {
  category: FindingCategory;
  label: string;
  fatal: number;
  warning: number;
  info: number;
  checked: boolean;
}

export interface AuditReport {
  id: string;
  generatedAt: string;
  fileName: string;
  fileType: SupportedFileType;
  fileSize: number;
  pageCount: number;
  charCount: number;
  score: number;
  riskLevel: "high" | "medium" | "safe";
  counts: {
    fatal: number;
    warning: number;
    info: number;
    total: number;
    autoCleanable: number;
  };
  categoryStats: CategoryStat[];
  findings: AuditFinding[];
  starClauses: StarClauseMatch[];
  similaritySummary?: SimilaritySummary;
  cleanSummary: CleanSummary;
}

export interface CleanResult {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
  removedItems: string[];
}
