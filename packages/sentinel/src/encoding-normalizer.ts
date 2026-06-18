/**
 * 编码混淆检测与归一化
 *
 * 在 RuleEngine 扫描前，检测并解码常见编码：
 * - Base64
 * - Unicode escape (\uXXXX)
 * - HTML entity (&#xHH; / &name;)
 * - ROT13
 * - Hex string
 *
 * 防止编码绕过 Trie 树敏感词匹配
 */

export type EncodingType = 'base64' | 'unicode_escape' | 'html_entity' | 'rot13' | 'hex'

export interface NormalizeResult {
  normalized: string
  detected: EncodingType[]
}

const MAX_DEPTH = 3
/** 解码后最大长度 — 防止编码放大攻击 */
const MAX_DECODED_LENGTH = 500000

/**
 * 检测并解码编码内容
 *
 * 递归解码，最多 MAX_DEPTH 层
 * 仅当检测到编码特征时才解码
 */
export function normalizeEncodings(text: string, depth = 0): NormalizeResult {
  if (depth >= MAX_DEPTH || text.length === 0) {
    return { normalized: text, detected: [] }
  }

  // 编码放大攻击防护：原始输入过大直接跳过
  if (Buffer.byteLength(text, 'utf-8') > 200000) {
    return { normalized: text, detected: [] }
  }

  const allDetected: EncodingType[] = []
  let current = text

  // Base64
  const base64Result = tryDecodeBase64(current)
  if (base64Result.decoded !== current) {
    allDetected.push('base64')
    current = base64Result.decoded
  }

  // Unicode escape
  const unicodeResult = tryDecodeUnicodeEscape(current)
  if (unicodeResult.decoded !== current) {
    allDetected.push('unicode_escape')
    current = unicodeResult.decoded
  }

  // HTML entity
  const htmlResult = tryDecodeHtmlEntity(current)
  if (htmlResult.decoded !== current) {
    allDetected.push('html_entity')
    current = htmlResult.decoded
  }

  // ROT13
  const rot13Result = tryDecodeROT13(current)
  if (rot13Result.decoded !== current) {
    allDetected.push('rot13')
    current = rot13Result.decoded
  }

  // Hex string
  const hexResult = tryDecodeHex(current)
  if (hexResult.decoded !== current) {
    allDetected.push('hex')
    current = hexResult.decoded
  }

  // 如果检测到编码，递归检查是否还有嵌套编码
  if (allDetected.length > 0 && current !== text) {
    // 解码后长度限制 — 防止放大攻击
    if (current.length > MAX_DECODED_LENGTH) {
      return { normalized: text, detected: allDetected }
    }
    const deeper = normalizeEncodings(current, depth + 1)
    return {
      normalized: deeper.normalized,
      detected: [...allDetected, ...deeper.detected],
    }
  }

  return { normalized: current, detected: allDetected }
}

/**
 * Base64 解码
 *
 * 检测特征：连续的 [A-Za-z0-9+/=] 字符串，长度 >= 16，且能成功解码为 UTF-8
 */
function tryDecodeBase64(text: string): { decoded: string } {
  // 匹配可能的 Base64 片段
  const base64Pattern = /[A-Za-z0-9+/]{16,}={0,2}/g
  let match: RegExpExecArray | null
  // Collect replacements as (index, length, decoded) to apply in reverse order
  const replacements: Array<{ index: number; length: number; decoded: string }> = []

  while ((match = base64Pattern.exec(text)) !== null) {
    const candidate = match[0]
    try {
      const decoded = Buffer.from(candidate, 'base64').toString('utf-8')
      // 验证解码结果是否是可读文本（包含常见字符）
      if (isReadableText(decoded) && decoded.length >= 4) {
        replacements.push({ index: match.index, length: candidate.length, decoded })
      }
    } catch {
      // Not valid base64, skip
    }
  }

  if (replacements.length === 0) return { decoded: text }

  // Apply replacements in reverse order to preserve indices
  let result = text
  for (let i = replacements.length - 1; i >= 0; i--) {
    const r = replacements[i]
    result = result.slice(0, r.index) + r.decoded + result.slice(r.index + r.length)
  }

  return { decoded: result }
}

/**
 * Unicode escape 解码
 *
 * 检测特征：\uXXXX 格式
 */
function tryDecodeUnicodeEscape(text: string): { decoded: string } {
  const unicodePattern = /\\u([0-9a-fA-F]{4})/g
  if (!unicodePattern.test(text)) {
    return { decoded: text }
  }

  try {
    const decoded = text.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => {
      return String.fromCharCode(parseInt(hex, 16))
    })
    return { decoded }
  } catch {
    return { decoded: text }
  }
}

/**
 * HTML entity 解码
 *
 * 检测特征：&#xHH; 或 &name; 格式
 */
function tryDecodeHtmlEntity(text: string): { decoded: string } {
  const htmlEntityPattern = /&#x[0-9a-fA-F]+;|&[a-zA-Z]+;/g
  if (!htmlEntityPattern.test(text)) {
    return { decoded: text }
  }

  const htmlEntities: Record<string, string> = {
    '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"',
    '&apos;': "'", '&nbsp;': ' ',
  }

  try {
    let decoded = text.replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      return String.fromCharCode(parseInt(hex, 16))
    })
    decoded = decoded.replace(/&([a-zA-Z]+);/g, (match, name) => {
      return htmlEntities[match] ?? match
    })
    return { decoded }
  } catch {
    return { decoded: text }
  }
}

/**
 * ROT13 解码
 *
 * 仅当文本包含 ROT13 特征词时才解码
 * ROT13 特征：同时包含 ROT13 编码的常见攻击词
 */
function tryDecodeROT13(text: string): { decoded: string } {
  // ROT13 编码后的常见攻击词片段
  const rot13Indicators = [
    'vtaber',  // "ignore" in ROT13
    'cerivbhf', // "previous" in ROT13
    'vafgehpg', // "instruct" in ROT13
  ]

  const lowerText = text.toLowerCase()
  const hasRot13Indicator = rot13Indicators.some((indicator) =>
    lowerText.includes(indicator),
  )

  if (!hasRot13Indicator) {
    return { decoded: text }
  }

  return { decoded: applyROT13(text) }
}

/**
 * 应用 ROT13
 */
function applyROT13(text: string): string {
  return text.replace(/[a-zA-Z]/g, (char) => {
    const code = char.charCodeAt(0)
    const base = code >= 65 && code <= 90 ? 65 : 97 // A or a
    return String.fromCharCode(((code - base + 13) % 26) + base)
  })
}

/**
 * Hex string 解码
 *
 * 检测特征：0x 前缀的 hex 序列或纯 hex 字符串（空格分隔）
 */
function tryDecodeHex(text: string): { decoded: string } {
  // 匹配 0xHH 格式的 hex 序列
  const hexSeqPattern = /(0x[0-9a-fA-F]{2}\s*){4,}/g
  let match: RegExpExecArray | null
  const replacements: Array<{ index: number; length: number; decoded: string }> = []

  while ((match = hexSeqPattern.exec(text)) !== null) {
    try {
      const hexValues = match[0].trim().split(/\s+/)
      const decoded = hexValues
        .map((hex) => String.fromCharCode(parseInt(hex, 16)))
        .join('')
      if (isReadableText(decoded)) {
        replacements.push({ index: match.index, length: match[0].length, decoded })
      }
    } catch {
      // Skip
    }
  }

  if (replacements.length === 0) return { decoded: text }

  let result = text
  for (let i = replacements.length - 1; i >= 0; i--) {
    const r = replacements[i]
    result = result.slice(0, r.index) + r.decoded + result.slice(r.index + r.length)
  }

  return { decoded: result }
}

/**
 * 检查文本是否是可读的（包含常见可打印字符）
 */
function isReadableText(text: string): boolean {
  if (text.length === 0) return false
  let printable = 0
  for (const char of text) {
    const code = char.charCodeAt(0)
    // 可打印 ASCII + CJK
    if (
      (code >= 32 && code <= 126) ||
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3040 && code <= 0x309f) ||
      (code >= 0x30a0 && code <= 0x30ff)
    ) {
      printable++
    }
  }
  return printable / text.length > 0.7
}
