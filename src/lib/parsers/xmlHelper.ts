/**
 * 浏览器优先、Node 测试兼容的 XML 解析与序列化辅助模块。
 * 在浏览器端直接调用原生 DOMParser / XMLSerializer，不增加前端包体积。
 */

export function parseXmlString(xmlText: string): Document {
  if (typeof globalThis.DOMParser !== "undefined") {
    return new globalThis.DOMParser().parseFromString(xmlText, "application/xml");
  }
  // 仅在 Node 自动化测试环境触发
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DOMParser: NodeDOMParser } = require("@xmldom/xmldom");
  return new NodeDOMParser().parseFromString(xmlText, "application/xml");
}

export function serializeXmlDoc(doc: Document): string {
  if (typeof globalThis.XMLSerializer !== "undefined") {
    return new globalThis.XMLSerializer().serializeToString(doc);
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { XMLSerializer: NodeXMLSerializer } = require("@xmldom/xmldom");
  return new NodeXMLSerializer().serializeToString(doc);
}

export function getElementsByLocalName(
  parent: Document | Element,
  localName: string
): Element[] {
  const all = parent.getElementsByTagName("*");
  const result: Element[] = [];
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    const name = el.localName || el.nodeName.split(":").pop();
    if (name === localName) {
      result.push(el);
    }
  }
  return result;
}

export function getFirstTextByLocalName(
  parent: Document | Element,
  localName: string
): string | undefined {
  const els = getElementsByLocalName(parent, localName);
  if (els.length === 0) return undefined;
  const text = (els[0].textContent || "").trim();
  return text.length > 0 ? text : undefined;
}
