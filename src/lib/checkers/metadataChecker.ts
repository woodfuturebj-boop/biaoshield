import type {
  AuditConfig,
  AuditFinding,
  CleanSummary,
  ParsedDocument,
} from "@/types/audit";

export function runMetadataCheck(
  doc: ParsedDocument,
  config: AuditConfig
): { findings: AuditFinding[]; cleanSummary: CleanSummary } {
  const findings: AuditFinding[] = [];
  const itemsSummary: string[] = [];
  let metadataFieldsCount = 0;

  const isBlind = config.isBlindBid;
  const meta = doc.metadata;

  const sensitiveMetaPairs: Array<{
    label: string;
    value?: string;
    highRisk: boolean;
    reason: string;
  }> = [
    {
      label: "文档作者 (Author/Creator)",
      value: meta.author,
      highRisk: true,
      reason:
        "电子评标与清标系统会直接读取文档底层作者字段。如果多份标书作者相同会触发「疑似围标串标」预警；在暗标项目中暴露真实姓名或公司名将直接作废标处理。",
    },
    {
      label: "最后修改人 (LastModifiedBy)",
      value: meta.lastModifiedBy,
      highRisk: true,
      reason:
        "最后修改人字段常常自动记录电脑登录名、员工姓名或代做标书机构的账号，属于清标查串标的核心比对指纹。",
    },
    {
      label: "建档公司/组织名 (Company)",
      value: meta.company,
      highRisk: true,
      reason:
        "Office/WPS 往往会自动把安装时的组织名或上一家公司名写进底层属性，暗标或跨公司编标时极易直接穿帮废标。",
    },
    {
      label: "文档管理员 (Manager)",
      value: meta.manager,
      highRisk: true,
      reason: "底层文档属性中包含主管/管理员标识，可能泄露编制单位信息。",
    },
    {
      label: "PDF 制作软件 / 引擎指纹",
      value: [meta.creator, meta.producer].filter(Boolean).join(" / ") || undefined,
      highRisk: false,
      reason:
        "PDF 底层记录了生成工具、版本号甚至操作系统特征，多份标书若高度一致容易引起评标清标系统异常提示。",
    },
    {
      label: "文档标题 / 主题 / 关键词",
      value:
        [meta.title, meta.subject, meta.keywords].filter(Boolean).join(" | ") ||
        undefined,
      highRisk: false,
      reason:
        "套用旧标书模板修改时，底层的标题/主题/关键词字段经常残留旧项目名称或老客户信息。",
    },
  ];

  sensitiveMetaPairs.forEach((item, idx) => {
    if (!item.value) return;
    metadataFieldsCount++;
    itemsSummary.push(`${item.label}：${item.value}`);
    const severity =
      isBlind && item.highRisk
        ? "fatal"
        : item.highRisk
          ? "fatal"
          : "warning";

    findings.push({
      id: `meta-field-${idx}`,
      category: "metadata",
      severity,
      title: `文件底层隐藏「${item.label}」未清理`,
      location:
        doc.fileType === "pdf"
          ? "PDF 底层信息字典 (Info Dictionary)"
          : "Word 底层属性文件 (docProps/core.xml & app.xml)",
      evidence: `${item.label} = "${item.value}"`,
      detail: item.reason,
      suggestion:
        "无需手动翻找设置，点击下方「一键生成清白脱敏版」即可彻底抹平全部底层属性。",
      autoCleanable: doc.fileType !== "xlsx",
    });
  });

  if (meta.customProperties.length > 0) {
    const preview = meta.customProperties
      .slice(0, 4)
      .map((p) => `${p.name}=${p.value}`)
      .join("；");
    itemsSummary.push(`自定义隐藏属性 ${meta.customProperties.length} 项`);
    findings.push({
      id: "meta-custom-props",
      category: "metadata",
      severity: isBlind ? "fatal" : "warning",
      title: `发现 ${meta.customProperties.length} 条自定义底层属性（OA/WPS 隐藏标签）`,
      location: "Word 自定义属性 (docProps/custom.xml)",
      evidence: preview,
      detail:
        "办公软件和企业内网系统常会在文档里悄悄写入工号、文档 ID、审批流水号等自定义标签，肉眼不可见但机器清标一读即知。",
      suggestion: "通过「一键无痕脱敏」彻底移除整个 custom.xml 属性文件。",
      autoCleanable: doc.fileType === "docx",
    });
  }

  if (meta.hasXmpMetadata) {
    itemsSummary.push("PDF 隐藏 XMP XML 元数据流");
    findings.push({
      id: "meta-pdf-xmp",
      category: "metadata",
      severity: isBlind ? "fatal" : "warning",
      title: "PDF 包含隐藏的 XMP 扩展元数据流（文档指纹/软件痕迹）",
      location: "PDF 根目录 (/Metadata XMP Stream)",
      evidence: "检测到未清理的 /Metadata XMP 数据块（包含 DocumentID / InstanceID 等追踪指纹）",
      detail:
        "即使在普通属性里删了作者，PDF 内部的 XMP 隐形数据流依然会保留原始创建工具、历史修改轨迹与唯一文档编号。",
      suggestion: "使用「一键生成清白脱敏版 PDF」彻底剥离底层 XMP 数据流。",
      autoCleanable: doc.fileType === "pdf",
    });
  }

  if (doc.revisions.length > 0) {
    const authors = Array.from(new Set(doc.revisions.map((r) => r.author)));
    const sample = doc.revisions
      .slice(0, 3)
      .map(
        (r) =>
          `[${r.type === "insert" ? "插入" : "删除"} · ${r.author}] "${r.text.slice(0, 36)}"`
      )
      .join("；");
    itemsSummary.push(`未接受的修订痕迹 ${doc.revisions.length} 处`);
    findings.push({
      id: "meta-revisions",
      category: "metadata",
      severity: "fatal",
      title: `严重废标暗雷：文档残留 ${doc.revisions.length} 处未清理的「修订痕迹」`,
      location: doc.revisions[0].locationLabel,
      evidence: `涉及修改人：${authors.join("、")}。摘录：${sample}`,
      detail:
        "未接受/未清除的修订记录不仅会导致排版错乱、旧报价意外显露，还会把所有参与改稿人的姓名和精确修改时间全部暴露给评委与电子清标系统！",
      suggestion:
        "点击「一键生成清白脱敏版」可自动接受当前终稿正文、彻底抹除所有删除线与修改人痕迹。",
      autoCleanable: doc.fileType === "docx",
    });
  }

  if (doc.comments.length > 0) {
    const authors = Array.from(new Set(doc.comments.map((c) => c.author)));
    const sample = doc.comments
      .slice(0, 2)
      .map((c) => `[${c.author}] "${c.text.slice(0, 45)}"`)
      .join("；");
    itemsSummary.push(`内部沟通批注 ${doc.comments.length} 条`);
    findings.push({
      id: "meta-comments",
      category: "metadata",
      severity: "fatal",
      title: `严重社死/废标雷：文档残留 ${doc.comments.length} 条内部「审阅批注」`,
      location: "Word 批注文件 (word/comments.xml)",
      evidence: `批注人：${authors.join("、")}。内容摘录：${sample}`,
      detail:
        "团队内部沟通底价、吐槽甲方或催促改稿的批注一旦忘删就封装投标，极易泄露商业底牌、破坏暗标规则甚至直接废标！",
      suggestion:
        "点击「一键生成清白脱敏版」彻底删除批注文件及正文里的所有批注锚点。",
      autoCleanable: doc.fileType === "docx",
    });
  }

  if (doc.hiddenTexts.length > 0) {
    const sample = doc.hiddenTexts
      .slice(0, 3)
      .map((h) => `${h.locationLabel}："${h.text.slice(0, 35)}"`)
      .join("；");
    itemsSummary.push(`隐藏属性文字 ${doc.hiddenTexts.length} 处`);
    findings.push({
      id: "meta-hidden-text",
      category: "metadata",
      severity: "fatal",
      title: `检出 ${doc.hiddenTexts.length} 处肉眼不可见的「隐藏文字」`,
      location: doc.hiddenTexts[0].locationLabel,
      evidence: sample,
      detail:
        "Word 中设置了隐藏格式的文字平时看不见，但转成电子标书或被清标机器提取全文时会原形毕露，常导致暗标废标或莫名出现旧项目文字。",
      suggestion:
        "核查隐藏文字位置并在「一键生成清白脱敏版」中自动清除隐藏文字块。",
      autoCleanable: doc.fileType === "docx",
    });
  }

  if (doc.imageExifs.length > 0) {
    const sample = doc.imageExifs
      .slice(0, 3)
      .map((img) => {
        const kv = Object.entries(img.tags)
          .slice(0, 3)
          .map(([k, v]) => `${k}:${v}`)
          .join(", ");
        return `${img.imageName} (${kv})`;
      })
      .join("；");
    itemsSummary.push(`含拍摄设备/EXIF 痕迹的图片 ${doc.imageExifs.length} 张`);
    findings.push({
      id: "meta-image-exif",
      category: "metadata",
      severity: isBlind ? "fatal" : "warning",
      title: `内嵌的 ${doc.imageExifs.length} 张图片携带隐藏拍摄设备/软件 EXIF 指纹`,
      location: "Word 媒体包 (word/media/*.jpg)",
      evidence: sample,
      detail:
        "标书里插入的公章照、资质照、现场图如果直接从手机或 PS 导出，图片内部会偷偷藏着手机型号、拍摄时间、软件作者甚至 GPS 位置，暗标和查串标时风险极高。",
      suggestion:
        "点击「一键生成清白脱敏版」将无损剥离全部图片 EXIF/GPS 信息（画质 100% 不变）。",
      autoCleanable: doc.fileType === "docx",
    });
  }

  if (doc.externalLinks && doc.externalLinks.length > 0) {
    const sampleLinks = doc.externalLinks.slice(0, 3).join("；");
    findings.push({
      id: "meta-external-links",
      category: "metadata",
      severity: isBlind ? "fatal" : "warning",
      title: `文档内嵌 ${doc.externalLinks.length} 条外部网址或电子邮箱超链接`,
      location: "Word 外部关系表 (word/_rels/*.rels)",
      evidence: sampleLinks,
      detail:
        "电子标书里附带本公司官网网址或员工企业邮箱（mailto:），暗标评审一旦被系统抽取外链会直接暴露投标人身份并判废标！",
      suggestion: "请核查以上外链是否为本公司网址/邮箱，若属于暗标或无关外链请在 Word 中右键取消超链接。",
    });
  }

  if (doc.isScannedPdf) {
    findings.push({
      id: "meta-pdf-scanned",
      category: "metadata",
      severity: "warning",
      title: "检测到本 PDF 为「图片扫描版 / 几乎无可提取文字」",
      location: `全本 PDF（共 ${doc.pageCount} 页，可识别文字 ${doc.charCount} 字）`,
      evidence:
        "已完成底层 Info 作者、XMP 指纹及页面尺寸穿透检测；但扫描图片里的正文文字与数字需从原稿核对",
      detail:
        "直接扫描或截图转成的 PDF 内部没有文字层，任何非 OCR 校验工具都无法读取图片里的报价数字。为防止漏检大小写差额和星号响应，强烈建议同时把排版原稿 Word（.docx）拖进来复检！",
      suggestion:
        "① 本 PDF 可直接点击下方一键清除底层作者/XMP 指纹；② 请顺手把对应的 Word（.docx）原稿拖进来补全报价与文字安检。",
    });
  }

  if (doc.blankPages && doc.blankPages.length > 0) {
    findings.push({
      id: "meta-pdf-blank-pages",
      category: "metadata",
      severity: "warning",
      title: `PDF 中疑似混入 ${doc.blankPages.length} 页纯空白页/无文字页`,
      location: `第 ${doc.blankPages.slice(0, 8).join("、")} 页`,
      evidence: `未检测到可提取文字的页码：第 ${doc.blankPages.join("、")} 页`,
      detail:
        "合并多家附件或 Word 分节导出 PDF 时，常在章节末尾意外多出空白页，导致目录页码错位或暗标格式不规范。",
      suggestion: "请逐一打开上述页码确认是公章扫描页还是多余空白页，多余空白页请删除后重新导出。",
    });
  }

  if (doc.pageSizeAlerts && doc.pageSizeAlerts.length > 0) {
    findings.push({
      id: "meta-pdf-page-size",
      category: "metadata",
      severity: "warning",
      title: "PDF 页面尺寸或横竖方向存在混排异常",
      location: "PDF 页面版式尺寸检测",
      evidence: doc.pageSizeAlerts.join("；"),
      detail:
        "部分招标文件明确要求全本采用统一 A4 纵向排版；合并外部图纸或资质扫描件时极易混入非标准尺寸导致电子评标显示错位。",
      suggestion: "核查上述页码是否为必须保留的 A3 图纸，否则请统一缩放为标准 A4 尺寸。",
    });
  }

  const canClean =
    (doc.fileType === "docx" || doc.fileType === "pdf") &&
    (metadataFieldsCount > 0 ||
      meta.customProperties.length > 0 ||
      Boolean(meta.hasXmpMetadata) ||
      doc.revisions.length > 0 ||
      doc.comments.length > 0 ||
      doc.hiddenTexts.length > 0 ||
      doc.imageExifs.length > 0);

  return {
    findings,
    cleanSummary: {
      canClean,
      metadataFieldsCount,
      customPropsCount: meta.customProperties.length,
      revisionsCount: doc.revisions.length,
      commentsCount: doc.comments.length,
      hiddenTextsCount: doc.hiddenTexts.length,
      imageExifsCount: doc.imageExifs.length,
      hasXmpMetadata: Boolean(meta.hasXmpMetadata),
      itemsSummary,
    },
  };
}
