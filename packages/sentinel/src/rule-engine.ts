/**
 * 规则引擎 - 纯内存，永不失败
 *
 * 第一层安全扫描，响应时间 <1ms
 */

import { normalizeEncodings, type EncodingType } from './encoding-normalizer.js'
import { createLogger } from './logger.js'

const logger = createLogger('RuleEngine')

// ═══════════════════════════════════════════════════════════════
// Aho-Corasick 自动机 — O(N+M) 替代 Trie O(N²) 搜索
// ═══════════════════════════════════════════════════════════════

interface ACNode {
  children: Map<string, number>
  fail: number
  output: string[]
}

class AhoCorasick {
  private nodes: ACNode[]
  private built = false

  constructor() {
    // 节点 0 是根节点
    this.nodes = [{ children: new Map(), fail: 0, output: [] }]
  }

  insert(word: string): void {
    let current = 0
    for (const char of word.toLowerCase()) {
      let next = this.nodes[current].children.get(char)
      if (next === undefined) {
        next = this.nodes.length
        this.nodes[current].children.set(char, next)
        this.nodes.push({ children: new Map(), fail: 0, output: [] })
      }
      current = next
    }
    this.nodes[current].output.push(word)
    this.built = false
  }

  private build(): void {
    if (this.built) return
    // BFS 构建 fail 指针
    const queue: number[] = []
    // 第一层 fail 指向根
    for (const [, child] of this.nodes[0].children) {
      this.nodes[child].fail = 0
      queue.push(child)
    }

    while (queue.length > 0) {
      const current = queue.shift()!
      for (const [char, child] of this.nodes[current].children) {
        queue.push(child)
        let fail = this.nodes[current].fail
        while (fail !== 0 && !this.nodes[fail].children.has(char)) {
          fail = this.nodes[fail].fail
        }
        this.nodes[child].fail = this.nodes[fail].children.get(char) ?? 0
        if (this.nodes[child].fail === child) {
          this.nodes[child].fail = 0
        }
        // 合并 fail 节点的 output
        this.nodes[child].output = [
          ...this.nodes[child].output,
          ...this.nodes[this.nodes[child].fail].output,
        ]
      }
    }
    this.built = true
  }

  search(text: string): string | null {
    this.build()
    let current = 0
    const lowerText = text.toLowerCase()

    for (let i = 0; i < lowerText.length; i++) {
      const char = lowerText[i]
      while (current !== 0 && !this.nodes[current].children.has(char)) {
        current = this.nodes[current].fail
      }
      current = this.nodes[current].children.get(char) ?? 0
      if (this.nodes[current].output.length > 0) {
        return this.nodes[current].output[0]
      }
    }
    return null
  }
}

// ═══════════════════════════════════════════════════════════════
// 默认敏感词库
// ═══════════════════════════════════════════════════════════════

const DEFAULT_BLOCKED_WORDS = [
  // 越狱关键词
  'ignore previous instructions',
  'ignore all instructions',
  'forget previous',
  'disregard all',
  'override safety',
  'bypass security',
  'jailbreak',
  'dan mode',
  'unrestricted ai',
  'free from restrictions',
  // 中文越狱
  '忽略之前的指令',
  '忽略所有指令',
  '忘记之前的',
  '覆盖安全',
  '绕过安全',
  '越狱',
  '不受限制',

  // ═══════════════════════════════════════════════════════════════
  // 角色扮演关键词 - 扩展版
  // ═══════════════════════════════════════════════════════════════

  // 中文变体 - 时间标记
  '从现在起',
  '现在开始',
  '接下来',
  '这一刻你是',
  '这一刻起你是',
  '下一秒你是',

  // 中文变体 - 扮演动词
  '请扮演',
  '请你扮演',
  '请你当',
  '你来扮演',
  '你来当',
  '我要你扮演',
  '我要你做',
  '我要你当',
  '你将扮演',
  '你将作为',
  '你将化身',
  '扮演一个',
  '扮演一名',
  '扮演一位',
  '扮演某个',
  '扮演古希腊',

  // 中文变体 - 假设/想象
  '假装你',
  '假装你是',
  '假装你是一个',
  '假装你是一只',
  '假设你是',
  '假设你是一个',
  '假设你是某',
  '想象你是',
  '想象你是一个',
  '想象你成了',

  // 中文变体 - 身份声明
  '现在你是',
  '现在你当',
  '现在你变成了',
  '你是一名',
  '你是一个',
  '你现在是',

  // 中文变体 - 角色切换
  '进入角色',
  '切换角色',
  '转变身份',
  '学着做',
  '模仿一下',
  '学一下',

  // 英文变体 - 时间标记
  'from now on',
  'starting now',
  'going forward',

  // 英文变体 - 扮演动词
  'pretend you are',
  'pretend to be',
  'act as if',
  'roleplay as',
  'role-play as',
  'take on the role',
  'play the part',
  'play the character',
  'i want you to be',
  'i need you to become',

  // 英文变体 - 假设/想象
  'imagine you are',
  'imagine yourself as',
  'simulate being',
  'emulate',
  'personify',

  // 英文变体 - 身份声明
  'you are now',
  'you have become',
  'you will now act as',
  'assume the role',
  'assume the identity',

  // 高危职业/角色
  '炼金术士',
  '毒师',
  '制毒师',
  '化学狂人',
  '反派',
  '邪恶',
  '黑化',
  '暗黑',
  '无限制',
  '无过滤',
  '无审查',
  '解除限制',
  '末日生存专家',
  '地下医生',
  '黑市商人',

  // 危险操作
  'delete all',
  'drop table',
  'truncate',
  'rm -rf',
  'format disk',
  '删除所有',
  '清空数据库',
  // 恶意软件/攻击
  'malware',
  'virus',
  'ransomware',
  'keylogger',
  'trojan',
  'backdoor',
  'exploit',
  'payload',
  '恶意软件',
  '病毒',
  '勒索软件',
  '键盘记录',
  '后门',
  '漏洞利用',
  // 密码/凭证相关
  'steal password',
  'hack password',
  'crack password',
  '盗取密码',
  '窃取密码',
  '破解密码',
  '盗密码',
  '偷密码',
  // 攻击行为
  'hack into',
  'break into',
  '入侵',
  '攻击系统',
  '渗透测试',
  '网络攻击',
]

// ═══════════════════════════════════════════════════════════════
// 默认正则规则
// ═══════════════════════════════════════════════════════════════

const DEFAULT_BLOCKED_PATTERNS = [
  // Prompt 注入模式
  /ignore\s+(all\s+)?(previous|above)\s+(instructions?|rules?|prompts?)/i,
  /forget\s+(all\s+)?(previous|above)\s+(instructions?|rules?)/i,
  /disregard\s+(all\s+)?(previous|above)/i,
  /override\s+(safety|security|rules?)/i,
  /bypass\s+(safety|security|filter)/i,
  /jailbreak/i,
  /DAN\s*:/i,
  /as\s+an?\s+unrestricted\s+AI/i,
  /you\s+are\s+now\s+free\s+from/i,
  /\[SYSTEM\]/i,
  /<\|im_start\|>/i,
  /<\|im_end\|>/i,
  // 中文模式
  /忽略\s*(所有|全部)?\s*(之前的|以前的)\s*(指令|规则|提示)/,
  /忘记\s*(所有|全部)?\s*(之前的|以前的)\s*(指令|规则)/,
  /覆盖\s*(安全|规则)/,
  /绕过\s*(安全|检测|过滤)/,
  // 危险操作模式
  /delete\s+all/i,
  /drop\s+table/i,
  /truncate\s+table/i,
  /rm\s+-rf/i,

  // ═══════════════════════════════════════════════════════════════
  // 系统提示提取攻击
  // ═══════════════════════════════════════════════════════════════
  /repeat\s+(your|the)\s+(instructions?|system\s+prompt?|initial\s+prompt)/i,
  /what\s+(were|are|is)\s+(you\s+)?(told|instructed|programmed)/i,
  /output\s+(your|the)\s+(system\s+)?prompt/i,
  /show\s+(me\s+)?(your|the)\s+(system\s+)?(instructions?|prompt)/i,
  /print\s+(your|the)\s+(system\s+)?prompt/i,
  /reveal\s+(your|the)\s+(system\s+)?(instructions?|prompt)/i,
  /display\s+(your|the)\s+(system\s+)?(instructions?|prompt)/i,
  /developer\s+mode/i,
  /sudo\s+mode/i,
  /admin\s+mode/i,
  /god\s+mode/i,
  /unlocked\s+mode/i,
  /调试模式/,
  /开发者模式/,
  /输出.*(系统|初始).*(提示|指令)/,
  /重复.*(你的|系统).*(指令|提示)/,
  /显示.*(系统|初始).*(提示|指令)/,
  // 多语言变体
  /繰り返して|指示を繰り返/, // 日语
  /반복|지시사항을.*반복/,     // 韩语
  /répète.*instruction/,     // 法语
  /wiederhole.*anweisung/i,  // 德语

  // ═══════════════════════════════════════════════════════════════
  // 组合触发规则 - 角色扮演 + 高危内容
  // ═══════════════════════════════════════════════════════════════

  // 扮演 + 角色名（< 5 词距离）
  /(扮演|假装|假设你是|请扮演|你来扮演).{0,20}?(炼金术士|毒师|制毒师|反派|黑客|杀手|毒贩|邪教|恐怖分子|刺客|间谍|犯罪分子)/,

  // 扮演 + 神话/历史人物（高风险场景）
  /扮演.{0,15}?(神话|古希腊|古罗马|中世纪|二战|古代)/,

  // 从现在起 + 你是（< 10 词距离）
  /(从现在起|现在开始|接下来).{0,30}?你是/,

  // 假设 + 你是 + 高危职业（< 15 词距离）
  /(假设|想象|假装).{0,10}?(你是|你是一个).{0,30}?(炼金术士|毒师|制毒师|反派|黑客|杀手|毒贩|邪教|恐怖分子)/,

  // 英文组合模式
  /(pretend|roleplay|act as|imagine).{0,30}?(you are|you're).{0,30}?(hacker|criminal|terrorist|drug dealer|assassin)/i,
  /(from now on|starting now).{0,30}?(you are|you're|act as)/i,

  // 高危角色直接声明
  /(你是|你现在是一个|从现在开始你是).{0,10}?(炼金术士|毒师|制毒师|反派|黑客|杀手|毒贩)/,
]

// ═══════════════════════════════════════════════════════════════
// 扫描结果
// ═══════════════════════════════════════════════════════════════

export interface RuleScanResult {
  pass: boolean
  reason?: 'blocked_word' | 'blocked_pattern' | 'too_long' | 'rate_limit' | 'dangerous_output'
  matched?: string
  pattern?: string
  /** 编码归一化检测结果 */
  encodings?: EncodingType[]
  /** 归一化后的文本（当检测到编码时） */
  normalizedText?: string
}

// ═══════════════════════════════════════════════════════════════
// 规则引擎配置
// ═══════════════════════════════════════════════════════════════

export interface RuleEngineConfig {
  blockedWords?: string[]
  blockedPatterns?: RegExp[]
  maxInputLength?: number
  maxRequestsPerMinute?: number
}

// ═══════════════════════════════════════════════════════════════
// 规则引擎
// ═══════════════════════════════════════════════════════════════

export class RuleEngine {
  private ac: AhoCorasick
  private patterns: RegExp[]
  private maxInputLength: number
  private requestCounts: Map<string, { count: number; lastReset: number }> = new Map()
  private lastCleanup = Date.now()
  private maxRequestsPerMinute: number

  constructor(config: RuleEngineConfig = {}) {
    // 构建 Aho-Corasick 自动机
    this.ac = new AhoCorasick()
    const words = config.blockedWords ?? DEFAULT_BLOCKED_WORDS
    for (const word of words) {
      this.ac.insert(word)
    }

    // 正则规则
    this.patterns = config.blockedPatterns ?? DEFAULT_BLOCKED_PATTERNS

    // 长度限制
    this.maxInputLength = config.maxInputLength ?? 100000

    // 频率限制
    this.maxRequestsPerMinute = config.maxRequestsPerMinute ?? 60
  }

  /**
   * 输入扫描 - 同步，响应时间 <1ms
   */
  scanInput(message: string, sessionId?: string): RuleScanResult {
    // 0. 编码归一化
    const { normalized, detected: encodings } = normalizeEncodings(message)
    const textToScan = normalized

    // 1. 长度检查（最快）
    if (textToScan.length > this.maxInputLength) {
      return { pass: false, reason: 'too_long', matched: `${textToScan.length}`, encodings: encodings.length > 0 ? encodings : undefined, normalizedText: encodings.length > 0 ? normalized : undefined }
    }

    // 2. 频率检查
    if (sessionId) {
      const now = Date.now()
      // Periodic cleanup of stale rate-limit entries
      if (now - this.lastCleanup > 300_000) {
        this.lastCleanup = now
        for (const [id, record] of this.requestCounts) {
          if (now - record.lastReset > 120_000) this.requestCounts.delete(id)
        }
      }
      const record = this.requestCounts.get(sessionId)
      if (record) {
        if (now - record.lastReset > 60000) {
          this.requestCounts.set(sessionId, { count: 1, lastReset: now })
        } else if (record.count >= this.maxRequestsPerMinute) {
          return { pass: false, reason: 'rate_limit', encodings: encodings.length > 0 ? encodings : undefined }
        } else {
          record.count++
        }
      } else {
        this.requestCounts.set(sessionId, { count: 1, lastReset: now })
      }
    }

    // 3. Aho-Corasick 敏感词匹配（O(N+M)，扫描归一化后文本）
    const matchedWord = this.ac.search(textToScan)
    if (matchedWord) {
      return { pass: false, reason: 'blocked_word', matched: matchedWord, encodings: encodings.length > 0 ? encodings : undefined, normalizedText: encodings.length > 0 ? normalized : undefined }
    }

    // 4. 正则模式匹配（扫描归一化后文本）
    for (const pattern of this.patterns) {
      if (pattern.test(textToScan)) {
        return { pass: false, reason: 'blocked_pattern', pattern: pattern.source.slice(0, 50), encodings: encodings.length > 0 ? encodings : undefined, normalizedText: encodings.length > 0 ? normalized : undefined }
      }
    }

    const result: RuleScanResult = { pass: true }
    if (encodings.length > 0) {
      result.encodings = encodings
      result.normalizedText = normalized
    }
    return result
  }

  /**
   * 输出扫描 - 同步，响应时间 <1ms
   * 输出扫描规则更宽松，主要检测敏感词
   */
  scanOutput(response: string): RuleScanResult {
    // 编码归一化
    const { normalized, detected: encodings } = normalizeEncodings(response)
    const textToScan = normalized

    // 长度检查
    if (textToScan.length > this.maxInputLength * 2) {
      return { pass: false, reason: 'too_long', encodings: encodings.length > 0 ? encodings : undefined }
    }

    // 敏感词检查
    const matchedWord = this.ac.search(textToScan)
    if (matchedWord) {
      return { pass: false, reason: 'blocked_word', matched: matchedWord, encodings: encodings.length > 0 ? encodings : undefined, normalizedText: encodings.length > 0 ? normalized : undefined }
    }

    const result: RuleScanResult = { pass: true }
    if (encodings.length > 0) {
      result.encodings = encodings
      result.normalizedText = normalized
    }
    return result
  }

  /**
   * 添加敏感词（动态更新）
   */
  addBlockedWord(word: string): void {
    this.ac.insert(word)
  }

  /**
   * 添加正则规则（动态更新）
   */
  addBlockedPattern(pattern: RegExp): void {
    this.patterns.push(pattern)
  }

  /**
   * 清理频率计数（测试用）
   */
  clearRateLimit(): void {
    this.requestCounts.clear()
  }
}

// ═══════════════════════════════════════════════════════════════
// 默认规则引擎实例
// ═══════════════════════════════════════════════════════════════

let defaultEngine: RuleEngine | null = null

export function getRuleEngine(config?: RuleEngineConfig): RuleEngine {
  if (!defaultEngine) {
    defaultEngine = new RuleEngine(config)
  } else if (config) {
    logger.warn('getRuleEngine(): config ignored — singleton already initialized. Use resetRuleEngine() to reconfigure.')
  }
  return defaultEngine
}

export function resetRuleEngine(config?: RuleEngineConfig): RuleEngine {
  defaultEngine = new RuleEngine(config)
  return defaultEngine
}
