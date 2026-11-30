import type { AuditConfig, AuditFinding, ParsedDocument } from "@/types/audit";

const DEFAULT_PLACEHOLDER_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "未填写括号占位符", regex: /[\[【（(]\s*(?:此处填写|请填写|填入|待补充|待定|插入.*|填写.*名称)\s*[\]】）)]/g },
  { label: "XXX / 某某 模板残留词", regex: /(?:XXX|xxx|某某某|某某)(?:公司|项目|单位|先生|女士|局|中心|银行)/g },
  { label: "20XX 空白年份占位符", regex: /20[Xx]{2}\s*年/g },
  { label: "“模板/示例”字样残留", regex: /(?:标书模板|参考模板|填写示例|样例数据|仅供示例)/g },
  { label: "落款空白未填日期", regex: /(?:20\d{2}|20\s{1,4}|____)\s*年[\s_＿]{1,6}月[\s_＿]{1,6}日/g },
];

const BLIND_BID_ENTITY_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: "企业/公司全称字样", regex: /[\u4e00-\u9fa5]{2,20}(?:有限责任公司|股份有限公司|有限公司|集团有限公司|建筑工程公司|科技有限公司)/g },
  { label: "手机号码", regex: /(?<!\d)1[3-9]\d{9}(?!\d)/g },
  { label: "统一社会信用代码", regex: /(?<![0-9A-Z])[0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10}(?![0-9A-Z])/g },
];

export function runLeakageAndTemplateCheck(
  doc: ParsedDocument,
  config: AuditConfig
): AuditFinding[] {
  const findings: AuditFinding[] = [];
  let fid = 0;

  const companyTerms = config.companyNames
    .split(/[,，、;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  const oldForbiddenTerms = config.forbiddenOldWords
    .split(/[,，、;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  // 1. 暗标模式：严查我司名称/简称、公司名、手机号、页眉页脚泄密
  if (config.isBlindBid) {
    const companyHitLocations: Array<{ loc: string; hit: string; excerpt: string }> = [];
    const entityHitLocations: Array<{ loc: string; label: string; hit: string }> = [];

    for (const para of doc.paragraphs) {
      for (const term of companyTerms) {
        if (para.text.includes(term)) {
          companyHitLocations.push({
            loc: para.locationLabel,
            hit: term,
            excerpt: para.text.slice(0, 90),
          });
        }
      }

      for (const pat of BLIND_BID_ENTITY_PATTERNS) {
        pat.regex.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = pat.regex.exec(para.text)) !== null) {
          const hit = m[0];
          // 如果恰好是招标人/采购人名称则豁免
          if (config.purchaserName && hit.includes(config.purchaserName.trim())) {
            continue;
          }
          if (
            config.purchaserName &&
            config.purchaserName.trim().includes(hit)
          ) {
            continue;
          }
          entityHitLocations.push({
            loc: para.locationLabel,
            label: pat.label,
            hit,
          });
        }
      }
    }

    companyHitLocations.slice(0, 12).forEach((item) => {
      fid++;
      findings.push({
        id: `leak-blind-company-${fid}`,
        category: "leakage",
        severity: "fatal",
        title: `暗标一票否决雷：暴露了投标人名称「${item.hit}」`,
        location: item.loc,
        evidence: item.excerpt,
        detail:
          "暗标评审严格禁止出现任何可识别投标人身份的字样（包括正文、表格、页眉页脚与文本框），一旦出现评委将直接按暗标废标处理！",
        suggestion: `请立即定位到「${item.loc}」，彻底删除或替换为「我单位/投标人」等中性表述。`,
      });
    });

    // 去重并汇报自动检出的公司名/手机号/税号
    const seenEntities = new Set<string>();
    entityHitLocations.forEach((item) => {
      const key = `${item.loc}|${item.hit}`;
      if (seenEntities.has(key)) return;
      seenEntities.add(key);
      if (seenEntities.size > 10) return;
      fid++;
      findings.push({
        id: `leak-blind-entity-${fid}`,
        category: "leakage",
        severity: "fatal",
        title: `暗标疑似泄密：检出${item.label}「${item.hit}」`,
        location: item.loc,
        evidence: `位置「${item.loc}」出现：${item.hit}`,
        detail:
          "在暗标模式下，任何具体公司全称、个人手机号或信用代码都会暴露投标主体身份（若为招标人或国家标准机构名称请忽略，否则必废标）。",
        suggestion: "逐一核实该处是否为本公司或人员信息，若是请立刻抹除。",
      });
    });

    // 暗标模式下检查所有页眉页脚是否非空
    const nonEmptyHf = doc.paragraphs.filter(
      (p) =>
        (p.source === "header" || p.source === "footer") &&
        !/^[-—第页共\d\s/]+$/.test(p.text)
    );
    if (nonEmptyHf.length > 0) {
      fid++;
      findings.push({
        id: `leak-blind-hf-${fid}`,
        category: "leakage",
        severity: "fatal",
        title: `暗标高危：页眉/页脚存在非页码文字（共 ${nonEmptyHf.length} 处）`,
        location: nonEmptyHf[0].locationLabel,
        evidence: nonEmptyHf
          .slice(0, 3)
          .map((p) => `${p.locationLabel}：「${p.text.slice(0, 40)}」`)
          .join("；"),
        detail:
          "绝大多数暗标格式规定明确要求「不得出现页眉页脚文字或公司标识」，套用老模板时最容易忘删页眉！",
        suggestion: "请在 Word 页眉页脚视图中检查并清空非必要的文字与 LOGO。",
      });
    }
  }

  // 2. 用户自定义的「上家残留/旧项目禁词」全本抓鬼
  if (oldForbiddenTerms.length > 0) {
    for (const term of oldForbiddenTerms) {
      const hits = doc.paragraphs.filter((p) => p.text.includes(term));
      if (hits.length > 0) {
        fid++;
        findings.push({
          id: `leak-old-term-${fid}`,
          category: "leakage",
          severity: "fatal",
          title: `张冠李戴废标雷：全本发现 ${hits.length} 处残留旧词「${term}」`,
          location: hits.slice(0, 3).map((h) => h.locationLabel).join("、"),
          evidence: hits[0].text.slice(0, 110),
          detail:
            "套用老标书修改时残留上家项目名、旧甲方名称或旧地名，会被评委判定为敷衍抄袭、实质性不响应招标人要求，直接扣光技术分甚至废标！",
          suggestion: `请在文档中按 Ctrl+H 全局检索「${term}」，逐一核对正文、表格、页眉页脚并彻底替换。`,
        });
      }
    }
  }

  // 3. 自动检测常见「未填占位符 / XXX公司 / 20XX年」
  for (const para of doc.paragraphs) {
    for (const pat of DEFAULT_PLACEHOLDER_PATTERNS) {
      pat.regex.lastIndex = 0;
      const m = pat.regex.exec(para.text);
      if (m) {
        fid++;
        findings.push({
          id: `leak-placeholder-${fid}`,
          category: "leakage",
          severity: "fatal",
          title: `低级漏填雷：发现${pat.label}「${m[0]}」`,
          location: para.locationLabel,
          evidence: para.text.slice(0, 110),
          detail:
            "标书中残留「XXX公司」「20XX年」「[此处填写]」等空白模板字样，是临近截标赶工最常见的低级硬伤，极易导致资格审查不通过或投标无效。",
          suggestion: `立即定位到「${para.locationLabel}」将占位符补全为真实准确内容。`,
        });
      }
    }
  }

  // 4. 招标编号一致性交叉检测（若用户填了本次招标编号）
  const targetCode = config.projectCode.trim();
  if (targetCode.length >= 4) {
    const codeFound = doc.paragraphs.some((p) => p.text.includes(targetCode));
    if (!codeFound) {
      fid++;
      findings.push({
        id: `leak-code-missing-${fid}`,
        category: "leakage",
        severity: "warning",
        title: `全文未检索到本次招标编号「${targetCode}」`,
        location: "全本标书",
        evidence: `全本 ${doc.paragraphs.length} 处段落/表格/页眉中均未出现「${targetCode}」`,
        detail:
          "投标函、封面或开标一览表通常要求准确填写本次招标编号；若全文未出现，需确认是否写错编号或漏写。",
        suggestion: "请核对标书封面、投标函与页眉中的招标编号是否与招标公告完全一致。",
      });
    }

    // 扫描文中所有形如「编号：XXXX-XXXX」且与本次招标编号不一致的疑似残留旧编号
    const codeRegex = /(?:招标编号|项目编号|采购编号)[:：\s]*([A-Za-z0-9\-_/]{5,32})/g;
    const wrongCodes = new Map<string, string>();
    for (const para of doc.paragraphs) {
      codeRegex.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = codeRegex.exec(para.text)) !== null) {
        const found = m[1].trim();
        if (found && found !== targetCode && !wrongCodes.has(found)) {
          wrongCodes.set(found, para.locationLabel);
        }
      }
    }
    wrongCodes.forEach((loc, wrongCode) => {
      fid++;
      findings.push({
        id: `leak-wrong-code-${fid}`,
        category: "leakage",
        severity: "fatal",
        title: `致命串号雷：发现与本次不符的旧招标编号「${wrongCode}」`,
        location: loc,
        evidence: `本次应填「${targetCode}」，但此处写成了「${wrongCode}」`,
        detail:
          "套用历史标书封面或投标函模板时最常出现漏改招标编号的情况，开标形式审查阶段可直接判定为未响应本项目招标文件而废标！",
        suggestion: `立即把「${loc}」中的编号更正为「${targetCode}」。`,
      });
    });
  }

  return findings;
}
