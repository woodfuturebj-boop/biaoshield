import type {
  AuditConfig,
  AuditFinding,
  ParsedDocument,
  SimilarityPair,
  SimilaritySummary,
} from "@/types/audit";

const LEGAL_BOILERPLATE_REGEX =
  /(中华人民共和国政府采购法|中华人民共和国招标投标法|法定代表人授权委托书|开标一览表|无重大违法记录声明|中小企业声明函|廉洁自律承诺书|资格审查资料)/;

function cleanForShingle(text: string): string {
  return text
    .replace(/[\s\p{P}\p{S}]+/gu, "")
    .toLowerCase();
}

function buildNgrams(normalized: string, n = 4): Set<string> {
  const set = new Set<string>();
  if (normalized.length < n) {
    if (normalized.length > 0) set.add(normalized);
    return set;
  }
  for (let i = 0; i <= normalized.length - n; i++) {
    set.add(normalized.slice(i, i + n));
  }
  return set;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  small.forEach((gram) => {
    if (large.has(gram)) inter++;
  });
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

export function runSimilarityCheck(
  primaryDoc: ParsedDocument,
  referenceDoc?: ParsedDocument
): { summary?: SimilaritySummary; findings: AuditFinding[] } {
  if (!referenceDoc) {
    return { summary: undefined, findings: [] };
  }

  const findings: AuditFinding[] = [];
  const metadataCollisionReasons: string[] = [];

  // 1. 底层元数据串标指纹碰撞比对
  const m1 = primaryDoc.metadata;
  const m2 = referenceDoc.metadata;
  if (m1.author && m2.author && m1.author === m2.author) {
    metadataCollisionReasons.push(`两份文件底层「作者」完全一致：${m1.author}`);
  }
  if (
    m1.lastModifiedBy &&
    m2.lastModifiedBy &&
    m1.lastModifiedBy === m2.lastModifiedBy
  ) {
    metadataCollisionReasons.push(
      `两份文件底层「最后修改人」完全一致：${m1.lastModifiedBy}`
    );
  }
  if (m1.company && m2.company && m1.company === m2.company) {
    metadataCollisionReasons.push(`两份文件底层「建档公司」完全一致：${m1.company}`);
  }

  if (metadataCollisionReasons.length > 0) {
    findings.push({
      id: "sim-meta-collision",
      category: "similarity",
      severity: "fatal",
      title: "极高串标废标预警：两份标书的底层作者/公司指纹完全撞车！",
      location: `${primaryDoc.fileName} vs ${referenceDoc.fileName}`,
      evidence: metadataCollisionReasons.join("；"),
      detail:
        "各省电子评标清标系统会直接比对不同投标人的文档作者、修改人与建档组织字段，若两份文件高度重合，系统会自动亮红灯提示「疑似同一人编制/围串标」并直接否决！",
      suggestion: "请务必点击「一键生成清白脱敏版」彻底抹除底层文档指纹。",
      autoCleanable: primaryDoc.fileType !== "xlsx",
    });
  }

  // 2. 正文有效段落纯本地 N-gram 查重（排除法定通用套话）
  const pParas = primaryDoc.paragraphs
    .filter((p) => p.source === "body" && !LEGAL_BOILERPLATE_REGEX.test(p.text))
    .map((p) => {
      const norm = cleanForShingle(p.text);
      return { para: p, norm, grams: buildNgrams(norm, 4) };
    })
    .filter((x) => x.norm.length >= 24);

  const rParas = referenceDoc.paragraphs
    .filter((p) => p.source === "body" && !LEGAL_BOILERPLATE_REGEX.test(p.text))
    .map((p) => {
      const norm = cleanForShingle(p.text);
      return { para: p, norm, grams: buildNgrams(norm, 4) };
    })
    .filter((x) => x.norm.length >= 24);

  const pairs: SimilarityPair[] = [];
  let totalChars = 0;
  let overlappedChars = 0;

  for (const pp of pParas) {
    totalChars += pp.norm.length;
    let bestSim = 0;
    let bestRef: (typeof rParas)[0] | null = null;

    for (const rp of rParas) {
      // 长度相差过悬殊时先做快速上限剪枝，保障大标书几百段也能毫秒算完
      const lenRatio =
        Math.min(pp.norm.length, rp.norm.length) /
        Math.max(pp.norm.length, rp.norm.length);
      if (lenRatio < 0.25 && bestSim >= 0.35) continue;

      const sim = jaccardSimilarity(pp.grams, rp.grams);
      if (sim > bestSim) {
        bestSim = sim;
        bestRef = rp;
      }
    }

    if (bestSim >= 0.45 && bestRef) {
      overlappedChars += pp.norm.length * bestSim;
      pairs.push({
        primaryLocation: pp.para.locationLabel,
        referenceLocation: bestRef.para.locationLabel,
        similarity: bestSim,
        primaryText: pp.para.text.slice(0, 140),
        referenceText: bestRef.para.text.slice(0, 140),
      });
    }
  }

  pairs.sort((a, b) => b.similarity - a.similarity);
  const overallRate =
    totalChars > 0 ? Math.min(100, Math.round((overlappedChars / totalChars) * 1000) / 10) : 0;

  if (overallRate >= 30 || pairs.length >= 3) {
    findings.push({
      id: "sim-high-overlap",
      category: "similarity",
      severity: overallRate >= 50 ? "fatal" : "warning",
      title: `标书防雷同预警：与参考标书有效正文重合度达 ${overallRate}%（检出 ${pairs.length} 处高重合段）`,
      location: pairs[0]?.primaryLocation || "正文多处",
      evidence: pairs[0]
        ? `最高重合段（${Math.round(pairs[0].similarity * 100)}%）：「${pairs[0].primaryText.slice(0, 80)}...」`
        : `综合重合率 ${overallRate}%`,
      detail:
        "现在电子评标普遍配备文本雷同率扫描仪，若技术方案、施工组织设计或个性化错别字与历史老标书/他家标书大段一致，极易触发异常一致预警甚至废标。",
      suggestion: "请重点改写下方高亮列出的高重合段落，调整叙述结构并补充针对本项目的实景方案。",
    });
  }

  return {
    summary: {
      referenceFileName: referenceDoc.fileName,
      overallRate,
      highRiskParagraphCount: pairs.length,
      metadataCollisionReasons,
      topPairs: pairs.slice(0, 15),
    },
    findings,
  };
}

export function runDateAndExpiryCheck(
  doc: ParsedDocument,
  config: AuditConfig
): AuditFinding[] {
  const findings: AuditFinding[] = [];
  const bidDate = config.bidDate
    ? new Date(`${config.bidDate}T00:00:00`)
    : new Date();
  const bidYear = bidDate.getFullYear();

  let fid = 0;

  // 1. 检出明确写着“有效期至 / 有效期限至 / 截止至 YYYY年MM月DD日”且已早于开标日的证件/授权
  const expiryRegex =
    /(?:有效期(?:限)?(?:至|止|截止(?:于|至)?)|有效至|至)\s*(20\d{2})\s*[年\-./]\s*(\d{1,2})\s*[月\-./]\s*(\d{1,2})\s*日?/g;

  // 2. 检出落款或投标日期中的明显旧年份（如开标在 2026 年，但承诺书/投标函落款还是 2023/2024 年）
  const signDateRegex =
    /(?:投标日期|日期|落款日期|签署日期|编制日期)\s*[:：]?\s*(20\d{2})\s*[年\-./]\s*(\d{1,2})\s*[月\-./]\s*(\d{1,2})\s*日?/g;

  for (const para of doc.paragraphs) {
    expiryRegex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = expiryRegex.exec(para.text)) !== null) {
      const y = Number(m[1]);
      const mo = Number(m[2]);
      const d = Number(m[3]);
      if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
      const dt = new Date(y, mo - 1, d);
      if (dt.getTime() < bidDate.getTime()) {
        fid++;
        findings.push({
          id: `date-expired-${fid}`,
          category: "date",
          severity: "fatal",
          title: `资质/授权过期雷：检出已过期日期「${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}」`,
          location: para.locationLabel,
          evidence: para.text.slice(0, 110),
          detail: `该处标注的有效期早于设定开标日（${config.bidDate || "今天"}）。营业执照、资质证书、授权委托书或投标有效期一旦过期，资格审查阶段将直接淘汰废标！`,
          suggestion: "请立即核对该证件或授权委托书是否已换发新证，并更新扫描件与文字日期。",
        });
      }
    }

    signDateRegex.lastIndex = 0;
    let sm: RegExpExecArray | null;
    while ((sm = signDateRegex.exec(para.text)) !== null) {
      const y = Number(sm[1]);
      const mo = Number(sm[2]);
      const d = Number(sm[3]);
      if (y < bidYear) {
        fid++;
        findings.push({
          id: `date-stale-sign-${fid}`,
          category: "date",
          severity: "warning",
          title: `疑似忘改旧落款日期：「${y}年${mo}月${d}日」早于今年`,
          location: para.locationLabel,
          evidence: para.text.slice(0, 110),
          detail: `落款/编制日期仍停留在 ${y} 年（当前开标年份为 ${bidYear} 年），大概率是套用老标书模板忘记改日期！`,
          suggestion: `请核实该处日期并更新为本次投标日期（${config.bidDate || "当前日期"}）。`,
        });
      }
    }
  }

  return findings;
}
