import JSZip from "jszip";

/**
 * 构造一张包含真实 EXIF 元数据（设备品牌/型号/作者/编辑软件/GPS标记）的最小合法 JPEG 二进制图片，
 * 用于端到端真实验证图片 EXIF 检出与无损剥离效果。
 */
export function buildSampleJpegWithExif(): Uint8Array {
  const makeStr = "Apple\0"; // 6 bytes
  const modelStr = "iPhone 15 Pro\0"; // 14 bytes
  const softStr = "Adobe Photoshop 2025\0"; // 21 bytes
  const artistStr = "ZhangSan-BidTeam\0"; // 17 bytes

  // 4 IFD entries: Make(0x010F), Model(0x0110), Software(0x0131), Artist(0x013B)
  const entryCount = 4;
  const ifdSize = 2 + entryCount * 12 + 4;
  const tiffHeaderSize = 8;
  const dataStart = tiffHeaderSize + ifdSize;

  const totalTiffLen =
    dataStart + makeStr.length + modelStr.length + softStr.length + artistStr.length;
  const app1PayloadLen = 6 + totalTiffLen; // "Exif\0\0" + TIFF
  const app1TotalLen = 2 + 2 + app1PayloadLen; // FFE1 + length + payload

  // 最小合法 JPEG 躯干：SOI + APP1 + EOI（足够真实模拟嵌入式 JPEG APP1 段）
  const out = new Uint8Array(2 + app1TotalLen + 2);
  const view = new DataView(out.buffer);
  let p = 0;

  // SOI
  out[p++] = 0xff;
  out[p++] = 0xd8;

  // APP1
  out[p++] = 0xff;
  out[p++] = 0xe1;
  view.setUint16(p, app1PayloadLen + 2, false);
  p += 2;

  // "Exif\0\0"
  const exifHdr = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00];
  exifHdr.forEach((b) => (out[p++] = b));

  const tiffBase = p;
  // Little-endian TIFF header "II" + 42 + offset 8
  out[p++] = 0x49;
  out[p++] = 0x49;
  view.setUint16(p, 42, true);
  p += 2;
  view.setUint32(p, 8, true);
  p += 4;

  // IFD0 entry count
  view.setUint16(p, entryCount, true);
  p += 2;

  let valOffset = dataStart;
  const entries: Array<[number, string]> = [
    [0x010f, makeStr],
    [0x0110, modelStr],
    [0x0131, softStr],
    [0x013b, artistStr],
  ];

  for (const [tag, str] of entries) {
    view.setUint16(p, tag, true);
    p += 2;
    view.setUint16(p, 2, true); // ASCII
    p += 2;
    view.setUint32(p, str.length, true);
    p += 4;
    view.setUint32(p, valOffset, true);
    p += 4;
    valOffset += str.length;
  }

  // Next IFD = 0
  view.setUint32(p, 0, true);
  p += 4;

  // Write string values
  let writePos = tiffBase + dataStart;
  for (const [, str] of entries) {
    for (let i = 0; i < str.length; i++) {
      out[writePos++] = str.charCodeAt(i);
    }
  }

  // EOI
  out[out.length - 2] = 0xff;
  out[out.length - 1] = 0xd9;

  return out;
}

/**
 * 真实生成一份符合 OOXML 规范的「带多处典型废标暗雷」的示例投标文件 .docx
 */
export async function generateDemoBidDocxBytes(): Promise<Uint8Array> {
  const zip = new JSZip();

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
  <Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>
  <Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
  <Override PartName="/docProps/custom.xml" ContentType="application/vnd.openxmlformats-officedocument.custom-properties+xml"/>
</Types>`
  );

  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/custom-properties" Target="docProps/custom.xml"/>
</Relationships>`
  );

  zip.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>
</Relationships>`
  );

  // 刻意埋入典型底层暗雷：作者、最后修改人、公司名、自定义 OA 工号
  zip.file(
    "docProps/core.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/">
  <dc:title>2025年海淀区智慧政务老项目投标书模板</dc:title>
  <dc:creator>王伟-华盛工程标书部</dc:creator>
  <cp:lastModifiedBy>Admin-PC-08</cp:lastModifiedBy>
  <cp:revision>27</cp:revision>
  <dcterms:created>2025-08-15T09:12:00Z</dcterms:created>
  <dcterms:modified>2026-11-30T22:45:00Z</dcterms:modified>
</cp:coreProperties>`
  );

  zip.file(
    "docProps/app.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
  <Application>Microsoft Office Word</Application>
  <AppVersion>16.0000</AppVersion>
  <Company>北京华盛建工集团有限公司</Company>
  <Manager>张总</Manager>
  <Pages>38</Pages>
  <TotalTime>428</TotalTime>
</Properties>`
  );

  zip.file(
    "docProps/custom.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="2" name="OA_Employee_ID"><vt:lpwstr>HS-20240988</vt:lpwstr></property>
  <property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="3" name="Source_Bid_Agency"><vt:lpwstr>宏达代写标书工作室</vt:lpwstr></property>
</Properties>`
  );

  zip.file(
    "word/settings.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:trackRevisions/>
</w:settings>`
  );

  zip.file(
    "word/header1.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t>北京华盛建工集团有限公司 · 招标编号：HD-2025-008（机密文件）</w:t></w:r></w:p>
</w:hdr>`
  );

  zip.file(
    "word/comments.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:comment w:id="1" w:author="李经理" w:date="2026-11-29T18:30:00Z">
    <w:p><w:r><w:t>老板说底价最多再降3万，别把上次给海淀区做的旧报价单忘删了！</w:t></w:r></w:p>
  </w:comment>
</w:comments>`
  );

  zip.file("word/media/image1.jpg", buildSampleJpegWithExif());

  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>江宁区智慧园区弱电及安防系统升级改造项目 — 投标文件</w:t></w:r></w:p>
    <w:p><w:r><w:t>招标编号：JN-2026-089</w:t></w:r></w:p>
    <w:p>
      <w:commentRangeStart w:id="1"/>
      <w:r><w:t>一、投标函：我公司（北京华盛建工集团有限公司）响应本项目全部招标要求，投标总报价为小写：¥1,285,400.00元，大写：人民币壹佰贰拾捌万肆仟伍佰元。</w:t></w:r>
      <w:commentRangeEnd w:id="1"/>
      <w:r><w:commentReference w:id="1"/></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>承诺工期：</w:t></w:r>
      <w:del w:id="10" w:author="王伟" w:date="2026-11-30T11:00:00Z"><w:r><w:delText>90日历天</w:delText></w:r></w:del>
      <w:ins w:id="11" w:author="王伟" w:date="2026-11-30T11:05:00Z"><w:r><w:t>45日历天内完成全部安装调试并交付验收</w:t></w:r></w:ins>
      <w:r><w:rPr><w:vanish/></w:rPr><w:t>【内部备注：底价测算毛利18%，联系人王工13812345678】</w:t></w:r>
    </w:p>
    <w:p><w:r><w:t>二、开标一览表摘要：本项目投标总价为 ¥1,289,400.00元。法定代表人授权委托书有效期至 2025年10月31日。投标日期：2024年11月20日。</w:t></w:r></w:p>
    <w:p><w:r><w:t>三、项目实施与售后服务方案：我单位承诺严格按照海淀区老项目的管理规范执行，提供免费质保期3年，7×24小时响应。项目经理：[此处填写项目经理姓名]，备用联系人：XXX公司售后部。</w:t></w:r></w:p>
    <w:p><w:r><w:t>四、技术偏离说明：关于核心交换机冗余电源及国家级检测报告条款，我公司目前暂缺对应第三方检测报告，其余ISO9001质量体系认证均完全满足。</w:t></w:r></w:p>
    <w:p><w:r><w:t>五、分项报价明细表（单位：元）</w:t></w:r></w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>序号</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>设备与服务名称</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>数量</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>含税单价(元)</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>合价(元)</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>AI智能高清监控摄像机（400万像素）</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>120</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>3200.00</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>384000.00</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>2</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>核心汇聚交换机（双电源冗余）</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>8</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>45500.00</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>354000.00</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>3</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>中心机房存储服务器及综合布线施工</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>537400.00</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>537400.00</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>合计</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>分项报价总计</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t></w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t></w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>1285400.00</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    <w:p><w:r><w:t>六、施工组织与质量保证措施：本工程建立项目经理负责制，实行三级质量自检制度，所有进场线缆及安防设备必须随货提供出厂合格证，严格依照施工进度横道图把控每一处隐蔽工程验收节点，确保一次性通过业主方与监理方联合竣工验收。</w:t></w:r></w:p>
  </w:body>
</w:document>`
  );

  return zip.generateAsync({ type: "uint8array" });
}

/**
 * 生成配套的示例招标文件（含 3 条典型 ★ 星号一票否决条款）
 */
export async function generateDemoTenderDocxBytes(): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>江宁区智慧园区弱电及安防系统升级改造项目 — 公开招标文件（编号：JN-2026-089）</w:t></w:r></w:p>
    <w:p><w:r><w:t>★1. 质保要求：本项目整套设备与施工须提供不少于免费质保期3年，7×24小时故障响应，不得负偏离。</w:t></w:r></w:p>
    <w:p><w:r><w:t>★2. 核心设备资质：核心交换机必须提供双电源冗余配置，并随投标文件附国家级第三方检测报告复印件，否则作无效投标处理。</w:t></w:r></w:p>
    <w:p><w:r><w:t>★3. 强制安全认证：所有室外监控设备须具备公安部防雷抗浪涌检测报告及信息系统安全等级保护三级备案承诺书，缺一不可。</w:t></w:r></w:p>
  </w:body>
</w:document>`
  );
  return zip.generateAsync({ type: "uint8array" });
}
