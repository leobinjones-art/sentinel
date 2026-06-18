/**
 * PII 检测与脱敏
 *
 * 纯规则检测，无 LLM 依赖
 * 支持：CN 身份证、手机号、邮箱、信用卡号、姓名、地址片段
 */

export type PIIType =
  | 'cn_id_card'
  | 'cn_phone'
  | 'email'
  | 'credit_card'
  | 'cn_name'
  | 'cn_address'

export interface PIIEntity {
  type: PIIType
  value: string
  start: number
  end: number
}

export interface RedactOptions {
  mode: 'mask' | 'replace' | 'remove'
  /** 要检测的 PII 类型（默认全部） */
  types?: PIIType[]
}

const ALL_PII_TYPES: PIIType[] = ['cn_id_card', 'cn_phone', 'email', 'credit_card', 'cn_name', 'cn_address']

// ═══════════════════════════════════════════════════════════════
// 正则模式
// ═══════════════════════════════════════════════════════════════

// Store pattern source strings to create fresh RegExp on each call (avoids /g lastIndex bug)
const PATTERN_SOURCES: Record<PIIType, string> = {
  cn_id_card: '\\b\\d{6}(?:19|20)\\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])\\d{3}[\\dXx]\\b',
  cn_phone: '\\b1[3-9]\\d{9}\\b',
  email: '\\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}\\b',
  credit_card: '\\b(?:\\d{4}[\\s-]?){3}\\d{4}\\b',
  cn_name: '(?:[\\u4e00-\\u9fff]{1}[·\\u00b7]?){1,3}(?=[，。！？\\s,.\\n]|$)',
  cn_address: '(?:[\\u4e00-\\u9fff]+(?:省|市|区|县|镇|乡|村|路|街|道|号|室|楼|栋|单元))+(?:\\d*)',
}

function getPiiPattern(type: PIIType): RegExp {
  return new RegExp(PATTERN_SOURCES[type], 'g')
}

// ═══════════════════════════════════════════════════════════════
// 中文姓氏（常见 200+）
// ═══════════════════════════════════════════════════════════════

const CN_SURNAMES = '赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜戚谢邹喻柏水窦章云苏潘葛奚范彭郎鲁韦昌马苗凤花方俞任袁柳酆鲍史唐费廉岑薛雷贺倪汤滕殷罗毕郝邬安常乐于时傅皮卞齐康伍余元卜顾孟平黄和穆萧尹姚邵湛汪祁毛禹狄米贝明臧计伏成戴谈宋茅庞熊纪舒屈项祝董梁杜阮蓝闵席季麻强贾路娄危江童颜郭梅盛林刁钟徐邱骆高夏蔡田樊胡凌霍虞万支柯昝管卢莫经房裘缪干解应宗丁宣贲邓郁单杭洪包诸左石崔吉钮龚程嵇邢滑裴陆荣翁荀羊於惠甄曲家封芮羿储靳汲邴糜松井段富巫乌焦巴弓牧隗山谷车侯宓蓬全郗班仰秋仲伊宫宁仇栾暴甘钭厉戎祖武符刘景詹束龙叶幸司韶郜黎蓟薄印宿白怀蒲邰从鄂索咸籍赖卓蔺屠蒙池乔阴郁胥能苍双闻莘党翟谭贡劳逄姬申扶堵冉宰郦雍却璩桑桂濮牛寿通边扈燕冀郏浦尚农温别庄晏柴瞿阎充慕连茹习宦艾鱼容向古易慎戈廖庾终暨居衡步都耿满弘匡国文寇广禄阙东欧殳沃利蔚越夔隆师巩厍聂晁勾敖融冷訾辛阚那简饶空曾母沙乜养鞠须丰巢关蒯相查后荆红游竺权逯盖益桓公'

const surnameSet = new Set<string>()
for (const ch of CN_SURNAMES) {
  surnameSet.add(ch)
}

/**
 * 检测文本中的 PII
 */
export function detectPII(text: string, types?: PIIType[]): PIIEntity[] {
  const targetTypes = types ?? ALL_PII_TYPES
  const entities: PIIEntity[] = []

  for (const type of targetTypes) {
    const pattern = getPiiPattern(type)

    let match: RegExpExecArray | null

    while ((match = pattern.exec(text)) !== null) {
      // 姓名需要额外验证：必须以姓氏开头且长度 2-4
      if (type === 'cn_name') {
        const name = match[0]
        if (name.length < 2 || name.length > 4) continue
        if (!surnameSet.has(name[0])) continue
      }

      // 信用卡需要 Luhn 校验
      if (type === 'credit_card') {
        const digits = match[0].replace(/[\s-]/g, '')
        if (!luhnCheck(digits)) continue
      }

      // 身份证需要校验位验证
      if (type === 'cn_id_card') {
        if (!validateCNIdCard(match[0])) continue
      }

      entities.push({
        type,
        value: match[0],
        start: match.index,
        end: match.index + match[0].length,
      })
    }
  }

  // 按 start 位置排序
  entities.sort((a, b) => a.start - b.start)

  return entities
}

/**
 * 脱敏 PII
 */
export function redactPII(text: string, entities: PIIEntity[], options: RedactOptions = { mode: 'mask' }): string {
  // 从后往前替换，避免偏移
  const sorted = [...entities].sort((a, b) => b.start - a.start)
  let result = text

  for (const entity of sorted) {
    const replacement = getReplacement(entity, options)
    result = result.slice(0, entity.start) + replacement + result.slice(entity.end)
  }

  return result
}

function getReplacement(entity: PIIEntity, options: RedactOptions): string {
  switch (options.mode) {
    case 'remove':
      return ''
    case 'replace':
      return `[REDACTED_${entity.type.toUpperCase()}]`
    case 'mask':
    default:
      return maskValue(entity.value, entity.type)
  }
}

function maskValue(value: string, type: PIIType): string {
  switch (type) {
    case 'cn_id_card':
      return value.slice(0, 4) + '**********' + value.slice(-2)
    case 'cn_phone':
      return value.slice(0, 3) + '****' + value.slice(-4)
    case 'email': {
      const atIdx = value.indexOf('@')
      if (atIdx <= 1) return '***' + value.slice(atIdx)
      return value[0] + '***' + value.slice(atIdx)
    }
    case 'credit_card':
      return '****-****-****-' + value.slice(-4)
    case 'cn_name':
      return value[0] + '**'
    case 'cn_address':
      return value.slice(0, 3) + '***'
    default:
      return '***'
  }
}

/**
 * Luhn 校验
 */
function luhnCheck(digits: string): boolean {
  let sum = 0
  let alternate = false
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = parseInt(digits[i], 10)
    if (alternate) {
      n *= 2
      if (n > 9) n -= 9
    }
    sum += n
    alternate = !alternate
  }
  return sum % 10 === 0
}

/**
 * CN 身份证校验位验证
 */
function validateCNIdCard(id: string): boolean {
  if (id.length !== 18) return false
  const weights = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]
  const checkChars = '10X98765432'
  let sum = 0
  for (let i = 0; i < 17; i++) {
    sum += parseInt(id[i], 10) * weights[i]
  }
  const checkChar = checkChars[sum % 11]
  return id[17].toUpperCase() === checkChar
}
