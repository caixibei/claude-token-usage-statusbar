import { atom, read, update } from 'claude-code'
import type {
  AgentInfo,
  EngineInterface,
  On,
  PluginOptions,
  Register,
  SessionMessage,
  SessionUsage,
} from 'claude-code'

import type {
  AgentTotals,
  EnhanceRecord,
  EnhanceState,
  HistoryEntry,
  SessionTitleState,
  SessionTotals,
  TickerState,
  TitleMilestone,
  UsageRequest,
  UsageRound,
  UsageView,
} from '../types'

// ---------------------------------------------------------------------------
// 状态
// 会话内状态热重载后保留；新会话由宿主新建 state，天然从空开始。
// shape 版本与 types/index.d.ts 的契约一一对应。
// ---------------------------------------------------------------------------

const rounds = atom(
  { plugin: 'usage-toolbar', key: 'rounds' } as const,
  [] as UsageRound[],
  { shape: 'rounds-1' },
)
/**
 * 主会话最近若干个模型请求的读数，供宽面板按请求展示。
 *
 * <p>只保留最近 200 条（配置的展示窗口从尾部截取，调大窗口仍有余量）。不写入历史快照
 * 与数据库：重启或 rewind 后数组为空，宽面板自动回退到轮次口径，等新请求产生再恢复。</p>
 */
const requests = atom(
  { plugin: 'usage-toolbar', key: 'requests' } as const,
  [] as UsageRequest[],
  { shape: 'requests-1' },
)
const totals = atom(
  { plugin: 'usage-toolbar', key: 'totals' } as const,
  {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheCreationTokens: 0,
    requests: 0,
    turns: 0,
    genMs: 0,
    genPureMs: 0,
    ttftTotalMs: 0,
    ttftCount: 0,
    byModel: {},
  } satisfies SessionTotals,
  { shape: 'totals-1' },
)
const agentTotals = atom(
  { plugin: 'usage-toolbar', key: 'agentTotals' } as const,
  {} as Record<string, AgentTotals>,
  { shape: 'agent-totals-1' },
)
const view = atom(
  { plugin: 'usage-toolbar', key: 'view' } as const,
  'speed' as UsageView,
  { shape: 'view-1' },
)
/**
 * 速度视图的手动切换覆盖值：'wide' 或 'narrow'；null 表示按面板宽度自动判断。
 *
 * <p>只在「双视图切换」模式下由标题行按钮写入；写入后同一会话内以手动选择为准，
 * 面板拉宽或拉窄不再自动切换。存于会话状态，热重载后保留，重置统计不清除该偏好。</p>
 */
const viewOverride = atom(
  { plugin: 'usage-toolbar', key: 'viewOverride' } as const,
  null as 'wide' | 'narrow' | null,
  { shape: 'view-override-1' },
)
/**
 * 重置的两步确认是否停在第二步。
 *
 * <p>确认放在面板内部而不是 {@code $.ui.ask}：后者本质是一次工具调用，会被宿主画进
 * 会话记录；面板内的确认只存在于渲染树里。写入本状态会让面板重绘到确认步骤。</p>
 */
const resetConfirming = atom(
  { plugin: 'usage-toolbar', key: 'resetConfirming' } as const,
  false,
  { shape: 'reset-confirming-1' },
)
/**
 * 清空当前会话增强记录的两步确认是否停在第二步。
 *
 * <p>与重置确认同一模式：确认只存在于面板渲染树里，不调用会写入会话的 AskUserQuestion。</p>
 */
const clearConfirming = atom(
  { plugin: 'usage-toolbar', key: 'clearConfirming' } as const,
  false,
  { shape: 'clear-confirming-1' },
)
const enhanceRecords = atom(
  { plugin: 'usage-toolbar', key: 'enhanceRecords' } as const,
  [] as EnhanceRecord[],
  { shape: 'enhance-records-1' },
)
const enhanceState = atom(
  { plugin: 'usage-toolbar', key: 'enhanceState' } as const,
  null as EnhanceState | null,
  { shape: 'enhance-state-1' },
)
const ticker = atom(
  { plugin: 'usage-toolbar', key: 'ticker' } as const,
  null as TickerState | null,
  { shape: 'ticker-1' },
)
/**
 * 会话标题的提炼结果。
 *
 * <p>宿主只允许插件在用户提交消息时通过 classic.UserPromptSubmit 的 sessionTitle
 * 返回值写入标题，因此提炼结果先存进这里，下一次提交消息时再应用。日期前缀在会话
 * 开始时确定，之后刷新只改摘要，不改前缀。</p>
 */
const titleState = atom(
  { plugin: 'usage-toolbar', key: 'titleState' } as const,
  null as SessionTitleState | null,
  // 前缀从 12 位时间改为 8 位日期，旧形状整体作废，热重载后重新提炼。
  { shape: 'title-state-2' },
)
/**
 * 标题里程碑列表，按时间从旧到新排列。
 *
 * <p>会话内状态热重载后保留；写入跨会话存储，应用重启后按会话恢复。最新一条
 * 是否已应用由设置钩子写回的 appliedTitle 判定，未应用时在时间线上显示空心圆点。</p>
 */
const titleHistory = atom(
  { plugin: 'usage-toolbar', key: 'titleHistory' } as const,
  [] as TitleMilestone[],
  { shape: 'title-history-1' },
)
/** 标题时间线的行偏移；-1 表示贴底（最新）。 */
const titleScroll = atom(
  { plugin: 'usage-toolbar', key: 'titleScroll' } as const,
  -1 as number,
  { shape: 'title-scroll-1' },
)

/** 增强记录跨会话存储键；最多保留 200 条。 */
const ENHANCE_STORE_KEY = 'enhance-records'
/** 用量历史跨会话存储键前缀；每个会话单独一个 key，保存最近 100 轮与累计快照。 */
const HISTORY_STORE_KEY = 'usage-history'
/** 本地快照最多保留的会话数；$.store 是所有会话共享的空间，必须限总量。 */
const HISTORY_STORE_KEEP = 5
const RECORD_LIMIT = 200
const TEXT_LIMIT = 4000
/**
 * 实时速率的刷新间隔（毫秒）。
 *
 * <p>按时间节流而不是按 chunk 数量：第三方网关可能按大块返回流式内容，chunk 数不足以
 * 触发「每 N 个刷新一次」，导致整步都停在「⚡ —」。首个 text 块因 lastFlushAt 为 0
 * 会立即刷新，之后每 500 毫秒最多刷新一次。</p>
 */
const STATUS_FLUSH_MS = 500

/**
 * 面板文本行的估算像素高度。
 *
 * <p>宿主只提供可用行数 {@code bodyRows}，没有行数到像素的换算 API：宿主用自己的
 * 字符行高把面板高度除成行数，插件只能用这个常量把行数还原成像素。宿主升级可能改变
 * 字体、缩放或面板内边距，该常量因此会过期；它只作为“软预算”参与图表高度计算，
 * 图的可读下限由 {@link CHART_MIN_PX} / {@link LATENCY_MIN_PX} 硬保证，宿主度量变化
 * 最多让明细少显示几条，不会再把图压扁。</p>
 */
const PANE_ROW_PX = 18
/**
 * 速度视图高度预算的安全余量（像素）：吸收折行估算与实际 gap 的 1 行偏差。
 * 观察到的历次溢出都只有十几像素；宁可留 1 行空白，也不让内容触发滚动条。
 */
const SPEED_SAFETY_PX = 14
/**
 * 速度视图明细行与说明文本行的实测行高（像素）。
 *
 * <p>明细行内最矮元素是 12px 的块条 SVG，行高由右侧数值 Text 撑开。当前宿主实测
 * 行距约 15.4px（25 行逐行测量），此前按 14px 计会在 25 条明细上少算约 35px；取 16
 * 向上取整。宿主升级后字号或缩放变化时该值会再次漂移，因此它只参与软预算，图的
 * 可读性由固定下限保证。</p>
 */
const DETAIL_ROW_PX = 16
/**
 * 速度趋势折线的最小可读高度（像素）。
 *
 * <p>折线图绘图区 = 高度 − 上边距 17 − 下边距 18；不低于 96px 时绘图区还有 61px，
 * 三条网格线的 12px 刻度标签不会互相压住。低于该值时刻度会糊成一片，这正是 v0.2.74
 * 去掉保底后出现的问题。</p>
 */
const CHART_MIN_PX = 96
/**
 * 首字耗时折线的最小可读高度（像素）。
 *
 * <p>折线图绘图区 = 高度 − 上边距 17 − 下边距 18；不低于 144px 时绘图区有 109px，
 * 数据点与左侧 12px 网格标签能分开。它与 {@link CHART_MIN_PX} 一起构成
 * 两张图的“不可再压缩”下限：预算不足时先减少明细条数，不再压缩图。</p>
 */
const LATENCY_MIN_PX = 144
/**
 * 速度视图内各图题与块条之间的间距合计（像素）：根容器 4 个、明细容器 1 个、
 * 首字耗时图 1 个 gap 加明细区 1 行上边距，共 7 个间距，实测每个约 14px；取 100
 * 留 2px 余量，避免 1–2px 溢出触发滚动条。
 */
const SPEED_GAP_PX = 100

/**
 * 估算说明文本在给定字符列数下的折行行数。
 *
 * <p>Pane 按字符网格排版：中日韩文字与全角标点占 2 列，其余字符占 1 列。速度视图
 * 三处图题说明的长度固定，但折行行数随面板宽度变化——固定按 9/10 行预留会在窄
 * 面板下低估（实测 440px 宽时三处说明各折两行，按 10 行预留溢出 16px 触发滚动条），
 * 因此预算必须按实际列数折算。</p>
 */
/** 单个字符在面板字符网格里占几列：中日韩文字与全角标点占 2 列，其余 1 列。 */
function charWidth(ch: string): number {
  const code = ch.codePointAt(0) ?? 0
  const wide =
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe4f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6)
  return wide ? 2 : 1
}

const captionRows = (text: string, columns: number): number => {
  if (columns <= 0) return 1
  let cells = 0
  for (const ch of text) cells += charWidth(ch)
  return Math.max(1, Math.ceil(cells / columns))
}

/** 按字符网格宽度把文本切成多行；标题时间线自己滚行，必须预折行。 */
function wrapCells(text: string, columns: number): string[] {
  const width = Math.max(1, columns)
  const lines: string[] = []
  let current = ''
  let cells = 0
  for (const ch of text) {
    const w = charWidth(ch)
    if (current && cells + w > width) {
      lines.push(current)
      current = ''
      cells = 0
    }
    current += ch
    cells += w
  }
  if (current) lines.push(current)
  return lines.length > 0 ? lines : ['']
}

/** 标题时间线的时间：宽面板带日期，窄面板只到分钟。 */
function titleClock(at: number, wide: boolean): string {
  const date = new Date(at)
  const pad = (value: number) => String(value).padStart(2, '0')
  const clock = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  return wide ? `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${clock}` : clock
}

/** 完整标题去掉日期前缀后的摘要，用于“由「…」更新”。 */
function titleBodyOf(title: string): string {
  const index = title.indexOf('_')
  return index >= 0 ? title.slice(index + 1) : title
}
/** 块条每行的绘制高度；比早期 10px 略松，行距由它自身撑开，不需要额外的行间 gap。 */
const BAR_ROW_HEIGHT = 12

/** 轮播定时器间隔：每 250 毫秒推进一帧点阵旋转图标，计时仍按整秒显示。 */
const TICKER_TICK_MS = 250
/** 每 20 个 tick 换一句语录，即 5 秒。 */
const TICKER_PHRASE_EVERY_TICKS = 20

/** ZCode 同款立体点阵球（单行）：三个盲文字符拼出球体轮廓，逐帧滚动。 */
const TICKER_FRAMES = ['⣠⣿⣄', '⣴⣿⣦', '⣤⣿⣤', '⣦⣿⣴', '⢠⣿⡄', '⣰⣿⣆']
/** 每帧的颜色，保留彩色轮换效果；#D97757 为 Claude 风格橙棕色。 */
const TICKER_COLORS = ['cyan', '#D97757', 'magenta', 'green']

/**
 * 趣味语录词库，顺序轮播；支持占位符 {elapsed}、{tps}、{model}。
 * 想换成自己的词包时，直接增删这里的句子即可。
 */
const TICKER_PHRASES = [
  '正在把咖啡因转换成 token',
  '正在和上下文搏斗',
  '正在翻阅记忆的抽屉',
  '正在给答案抛光',
  '正在数 token 数到手软',
  '正在和 bug 谈判',
  '正在酝酿一个灵感',
  '正在把逻辑理顺',
  '正在思考人生（和你的问题）',
  '正在努力不胡说八道',
  '正在把想法装进句子里',
  '正在给代码量体温',
  '正在整理思绪的毛线团',
  '正在寻找最优雅的解法',
  '正在替你多检查一遍',
  '正在把复杂的事说简单',
]

/** 热重载时旧副本的定时器会停止；这里保存当前定时器以避免重复启动。 */
let tickerTimer: { cancel: () => void } | null = null

/** 用量面板的 id，命令与输入框上方按钮共用。 */
const PANE_ID = 'usage'

// ---------------------------------------------------------------------------
// 工具
// ---------------------------------------------------------------------------

/** 把 token 数格式化为状态行与面板使用的紧凑单位。 */
function fmtTokens(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0'
  if (value >= 100_000_000) return `${(value / 100_000_000).toFixed(2)}亿`
  if (value >= 10_000) return `${(value / 10_000).toFixed(2)}万`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`
  return String(Math.round(value))
}

/**
 * 纯生成耗时：优先用采集时记录的窗口（首个输出块到末个输出块），
 * 旧数据没有该字段时退回完整耗时，保证旧记录仍能算出速度。
 */
function genPureOf(item: { genPureMs?: number; genMs: number }): number {
  return item.genPureMs ?? item.genMs
}

/** 统一的输出速度：输出 token ÷ 纯生成耗时；分母非正时无读数。 */
function rateOf(outputTokens: number, genPureMs: number): number | null {
  return genPureMs > 0 ? (outputTokens / genPureMs) * 1000 : null
}

/** 实时速率的采样点：到达时刻与当时的累计字符数。 */
type RateSample = { at: number; chars: number }

/**
 * 滑动窗口字符速率：窗口基线到当前的字符增量 ÷ 跨度。
 *
 * <p>基线取窗口外最近一个采样，跨度不足 {@link RATE_MIN_SPAN_MS} 时无读数；
 * 只反映最近一个窗口的生成速度，不受请求早期慢速段拖累。</p>
 */
function windowRate(samples: RateSample[], now: number, currentChars: number): number | null {
  const base = samples[0]
  if (!base) return null
  const span = now - base.at
  if (span < RATE_MIN_SPAN_MS) return null
  return (Math.max(0, currentChars - base.chars) * 1000) / span
}

/** 每轮输出速度：输出 token ÷ 纯生成耗时。 */
function tpsOfRound(round: UsageRound): number {
  return rateOf(round.outputTokens, genPureOf(round)) ?? 0
}

/**
 * 速度视图的一个读数点。
 *
 * <p>宽面板的点来自模型请求，窄面板与回退路径的点来自轮次；绘图与文案只认这个形状，
 * 两种粒度共用同一套折线、数据点与块条代码。</p>
 */
type SpeedPoint = {
  /** 唯一键，用作列表 key；请求为 turnId:index，轮次为 turnId。 */
  key: string
  /** 该点的输出速度（t/s）。 */
  tps: number
  /** 该点的模型 id，用于顶部读数右侧的模型名。 */
  model: string
  outputTokens: number
  /** 生成耗时（毫秒）：请求或轮次的完整窗口，含首字等待。 */
  genMs: number
  /** 纯生成耗时（毫秒）：排除首字等待的窗口，速度与顶部平均值都按它计算。 */
  genPureMs: number
  /** 首字耗时（毫秒）：请求级取本次请求，轮级取该轮首个请求；无可见文本时为 null。 */
  ttftMs: number | null
}

/** 缓存率：缓存读取 ÷ 输入侧总量；输入侧为 0 时返回 null（无读数）。 */
function cacheRateOf(
  inputTokens: number,
  cacheReadTokens: number,
  cacheCreationTokens: number,
): number | null {
  const inputSide = inputTokens + cacheReadTokens + cacheCreationTokens
  return inputSide > 0 ? (cacheReadTokens / inputSide) * 100 : null
}

/**
 * 缓存率分档颜色：<80% 红色告警，80–90% 黄色告警，90–95% 绿色，≥95% 青色。
 *
 * <p>区间左闭右开，红色档与黄色档不重叠，红色告警的优先级由区间保证；
 * 无读数（null）不着色，保持默认文本色。</p>
 */
function cacheRateLevel(rate: number | null): string | undefined {
  if (rate === null) return undefined
  if (rate < 80) return 'error'
  if (rate < 90) return 'warning'
  if (rate < 95) return '#3AAC85'
  return '#2C8F87'
}

/**
 * 状态行文本：速度、本轮 token、会话 token 与上下文占比。
 *
 * <p>生成中传 {@code isLive=true}，显示实时估算速度；空闲时显示「最近 X t/s」，
 * 明确它来自上一轮而不是当前实时值。</p>
 */
function statusText(
  tps: number | null,
  roundTokens: number,
  sessionTokens: number,
  contextPercent: number | null,
  isLive = false,
): string {
  // 生成中显示实时速度（尚无样本时为「—」）；空闲时干脆不显示速度。
  const speed = tps === null
    ? isLive ? '⚡ —' : ''
    : isLive ? `⚡ ${tps.toFixed(1)} t/s` : `⚡ 最近 ${tps.toFixed(1)} t/s`
  const parts = [speed, `本轮 ${fmtTokens(roundTokens)}`, `会话 ${fmtTokens(sessionTokens)}`].filter(
    part => part.length > 0,
  )
  const context = contextPercent === null ? '' : ` · 上下文 ${contextPercent}%`
  return `${parts.join(' · ')}${context}`
}

/** 面板与记录列表使用的时间格式：MM-DD HH:mm。 */
function formatTime(epochMs: number): string {
  const date = new Date(epochMs)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** 长文本截断，保留可读前缀与省略号。 */
function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…` : text
}

/** 显示用的模型名：去掉 workbuddy/ 这类供应商前缀，只留模型本身。 */
function modelLabel(model: string): string {
  const slash = model.lastIndexOf('/')
  return slash >= 0 ? model.slice(slash + 1) : model
}

/**
 * 首字耗时图的五档色板：青=最佳、绿=良好、黄=偏慢、橙=慢、红=差。
 *
 * <p>宿主的文本语义色（{@code warning}/{@code error}）不能写进 SVG 的 fill/stroke，
 * 这里存十六进制。速度图使用自己的红→橙→绿→蓝→紫 5 档色板（见
 * {@link BAR_RATIO_TIERS}），两张图的分档机制一致、色板各自表达速度与时长语义。</p>
 */
const TIER_HEX_COLORS = {
  teal: '#2C8F87',
  green: '#3AAC85',
  yellow: '#F5A524',
  orange: '#EF6C00',
  red: '#E5484D',
} as const

/**
 * 块条达成比例的分档阈值与配色：按「本轮速度 / 满格刻度」取 5 档。
 *
 * <p>为什么不用十档绝对速度色：块条长度本身就是「离满格还有多远」，颜色若按绝对速度
 * 取值，同一根条的长度和颜色会各说各话。改用同一比例后，条越长颜色越冷，读数一眼可懂。</p>
 *
 * <p>为什么低区更细（10% / 25% / 45% / 70%，而非五等分）：速度分布右偏，多数轮次落在
 * 低比例区；等分会把大半轮次压进第一档，5 档退化成 3 档。阈值固定在这里，不随满格值
 * 变化——满格值由 userConfig 决定，峰值超过时还会上浮，比例才是稳定的语义。</p>
 *
 * <p>配色取色相间隔最大的红→橙→绿→蓝→紫：低档暖色告警，高档冷色表示接近满格，
 * 紫是最高档的独立标识；相邻档保留可辨的色相与亮度差，浅色与深色底上都能读。</p>
 *
 * <p>区间左闭右开，与其它分档函数保持同一比较口径。</p>
 */
const BAR_RATIO_TIERS: ReadonlyArray<{ readonly limit: number; readonly color: string }> = [
  { limit: 0.1, color: '#E5484D' },
  { limit: 0.25, color: '#F5A524' },
  { limit: 0.45, color: '#17C964' },
  { limit: 0.7, color: '#3B82F6' },
  { limit: Number.POSITIVE_INFINITY, color: '#A855F7' },
]

/**
 * 按「速度 / 满格刻度」返回所有速度读数的分档色。
 *
 * <p>比例先夹到 0–1：非正速度取下限，达到或超过满格取最高档，峰值上浮后不会出现
 * 越界的负比例。满格刻度无效（≤0）时按最低档处理，保证调用方总能拿到可直接写进
 * SVG 的十六进制色。阈值逐档比较，命中第一档即返回，档位数量变化时只需改
 * {@link BAR_RATIO_TIERS}。</p>
 */
function barRatioColor(value: number, fullScale: number): string {
  const ratio = fullScale > 0 ? Math.max(0, Math.min(1, value / fullScale)) : 0
  for (const tier of BAR_RATIO_TIERS) {
    if (ratio < tier.limit) return tier.color
  }
  return BAR_RATIO_TIERS[BAR_RATIO_TIERS.length - 1]?.color ?? '#A855F7'
}

/**
 * 速度分档的绝对边界（升序）：满格刻度 × 各档比例上限；最后一档无上界，不产生边界。
 *
 * <p>折线阈值切段与档位文本共用这一组边界，保证「文字说在哪档」与「线画成什么颜色」
 * 出自同一个定义。</p>
 */
function speedTierBoundaries(fullScale: number): number[] {
  const max = Math.max(1, fullScale)
  return BAR_RATIO_TIERS
    .filter(tier => Number.isFinite(tier.limit))
    .map(tier => tier.limit * max)
}

/**
 * 分档边界的显示文本：整数直接写，非整数保留一位小数。
 *
 * <p>边界由比例 × 满格刻度算出，可能带小数（如满格 350 时的 157.5）；四舍五入会把
 * 文本边界与颜色边界错开，反而重新制造「文字一档、颜色两色」。</p>
 */
function formatTierBound(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

/**
 * 速度档位文本：与 {@link speedColor} 同源，写出该读数所在颜色档的绝对速度区间。
 *
 * <p>旧的绝对阶梯（40-70、150-200…）与颜色档的比例边界不一致：满格 500 时颜色在
 * 225 t/s 换档，而文字把 200-300 当一档，同一档内出现两种颜色。现在区间由
 * {@link BAR_RATIO_TIERS} 乘以满格刻度得到，读数、颜色与区间三者同源——读到哪个
 * 区间就一定是哪种颜色。区间左闭右开，最高档无上界。</p>
 */
function speedTierLabel(tps: number | null, fullScale: number): string {
  if (tps === null) return '—'
  const max = Math.max(1, fullScale)
  const ratio = Math.max(0, Math.min(1, tps / max))
  let lower = 0
  for (const tier of BAR_RATIO_TIERS) {
    const upper = Number.isFinite(tier.limit) ? tier.limit * max : Number.POSITIVE_INFINITY
    if (ratio < tier.limit) {
      if (!Number.isFinite(upper)) return `≥${formatTierBound(lower)}`
      return lower === 0
        ? `<${formatTierBound(upper)}`
        : `${formatTierBound(lower)}-${formatTierBound(upper)}`
    }
    lower = upper
  }
  return `≥${formatTierBound(lower)}`
}

/**
 * 把 #rrggbb 转成带透明度的 rgba 字符串，供 SVG 面积层使用。
 *
 * <p>SVG 内部无法引用宿主主题变量，颜色只能烘焙成字面量；非十六进制输入
 * （主题键或颜色名）回退为中性灰，避免面积层退化成纯黑或完全透明。</p>
 */
function hexToRgba(hex: string, alpha: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!match) return `rgba(127,127,127,${alpha})`
  const n = parseInt(match[1] ?? '808080', 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`
}

/** 主题语义色在 SVG 内的兜底色值；SVG 的 fill 只接受具体值，不认主题键名。 */
const SVG_THEME_HEX: Record<string, string> = {
  warning: '#C19145',
  error: '#DF7A68',
  success: '#3AAC85',
  text: '#191919',
  subtle: '#747774',
}

/**
 * 把主题键或十六进制色统一成 SVG 可用的十六进制值。
 *
 * <p>分档函数在黄色与红色档返回主题键（{@code warning} / {@code error}），
 * 直接写进 SVG 会被浏览器忽略并回退成黑色；这里按 {@link SVG_THEME_HEX} 映射，
 * 未知键回退到调用方给的默认色，保证进度条始终有可见填充色。</p>
 */
function svgColor(color: string | undefined, fallback: string): string {
  if (typeof color === 'string' && color.startsWith('#')) return color
  if (typeof color === 'string') {
    const mapped = SVG_THEME_HEX[color]
    if (mapped !== undefined) return mapped
  }
  return fallback
}

/**
 * 上下文占比水位条：10 个独立圆角方块，按百分比填充。
 *
 * <p>与设计稿一致的方块阵列：每格 6×8px、间隙 2px、圆角 1.5px，未填充格用浅灰轨色。
 * 整格实心，最后一格按剩余比例缩短宽度，40% 与 43% 这类相邻读数也能看出差别；极小
 * 占比至少保留 1px 着色，避免看起来是空条。</p>
 *
 * <p>字符水位条（{@code █} / {@code ░}）在桌面端会渲染成受字距影响的小方块与点阵噪声，
 * 因此桌面端改用 SVG 精确绘制；终端 surface 没有 Svg 元素，仍由字符水位条兜底。</p>
 */
function contextBarSvg(percent: number, fill: string): string {
  const cells = 10
  const cellWidth = 6
  const gap = 2
  const height = 8
  const radius = 1.5
  const totalWidth = cells * cellWidth + (cells - 1) * gap
  // 精确格数保留小数：整格实心，最后一格按剩余比例裁短宽度。
  const exact = Math.max(0, Math.min(cells, (percent / 100) * cells))
  const fullCells = Math.floor(exact)
  const partial = exact - fullCells
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="${height}" viewBox="0 0 ${totalWidth} ${height}">`,
  ]
  for (let i = 0; i < cells; i += 1) {
    const x = i * (cellWidth + gap)
    if (i < fullCells) {
      parts.push(`<rect x="${x}" y="0" width="${cellWidth}" height="${height}" rx="${radius}" fill="${fill}"/>`)
      continue
    }
    // 未填充格先铺轨色；部分格在轨色之上叠加实心块，与速度块条共用「格内进度」画法。
    parts.push(`<rect x="${x}" y="0" width="${cellWidth}" height="${height}" rx="${radius}" fill="#CECCCE"/>`)
    if (i === fullCells && partial > 0) {
      const partialW = Math.max(1, cellWidth * partial)
      parts.push(
        `<rect x="${x}" y="0" width="${partialW.toFixed(1)}" height="${height}" rx="${Math.min(radius, partialW / 2).toFixed(1)}" fill="${fill}"/>`,
      )
    }
  }
  parts.push('</svg>')
  return parts.join('')
}

/** 图表刻度与柱顶数值的中性灰：比旧的 #8A8F98 更深，保证 9px 小字在浅色底上可读，深色底仍可分辨。 */
const SVG_LABEL_COLOR = '#5F6775'

/** 缺口插值虚线与流星经过缺口时的光晕共用这一灰色：同一语义「这段没有实测值」。 */
const GAP_LINK_COLOR = '#878787'

/** 折线图上的一个有效读数点；缺口不生成点，折线在缺口处断开。 */
type LineChartPoint = {
  value: number
  index: number
  x: number
  y: number
}

/** 流星高光的一层描边：短划偏移量（px）、线宽与不透明度。 */
type MeteorLayer = {
  offset: number
  width: number
  opacity: number
}

/**
 * 折线的一段同色小段：两端坐标与整段颜色；{@code value} 是端点读数。
 *
 * <p>原始折线跨过颜色分档阈值时会被切成多个小段，每段颜色恒定，颜色边界落在真实的
 * 阈值穿越点上，而不是整段取右端点色——阈值边界因此不会被吸附到数据点。</p>
 */
type ChartPiece = {
  readonly from: { readonly x: number; readonly y: number; readonly value: number }
  readonly to: { readonly x: number; readonly y: number; readonly value: number }
  readonly color: string
}

/**
 * 折线分档定义：阈值是数据单位下的绝对边界（升序、左闭右开），{@code colorOf}
 * 把任一读数映射到档位色。折线小段、面积、圆点、最新值与阈值穿越点共用这一个函数，
 * 颜色只有一处来源。</p>
 */
type ChartTiers = {
  readonly boundaries: readonly number[]
  readonly colorOf: (value: number) => string
}

/**
 * 流星轨迹：整条折线（含缺口跨段）的路径、总长度、跑完一圈的周期，以及光晕颜色的关键帧。
 *
 * <p>{@code colors} 记录「流到该段时用哪个档位色」：{@code at} 是该段起点在整条
 * 轨迹上的长度占比（0–1），与亮头位置同步。颜色取自切分后的同色小段，光晕在阈值
 * 穿越点与折线同时换色，不会出现一颗绿流星飘在蓝色折线上。</p>
 */
type MeteorTrack = {
  coords: string
  trackLength: number
  duration: number
  colors: ReadonlyArray<{ readonly at: number; readonly color: string }>
}

/**
 * 把切分后的同色小段连成一条流星轨迹：整张图只有这一颗流星，缺口段也连在轨迹上。
 *
 * <p>轨迹长度等于全部小段（含缺口跨段）的总长；周期按各小段的 {@code flowDuration}
 * 长度加权平均后再夹在 10–15 秒，保证整张图一圈十几秒走完，不随样本数、断裂段数
 * 变慢。缺失样本越多缺口越宽，流星沿灰色插值虚线滑过该段的时间也越长，但整圈周期
 * 始终落在区间内。</p>
 *
 * <p>{@code colors} 记录「流到该段时用哪个颜色」：{@code at} 是该段起点在整条
 * 轨迹上的长度占比（0–1），与亮头位置同步；颜色来自小段自身，阈值穿越点与缺口跨段
 * 都会显式换色——光晕颜色始终指向脚下那段线条代表什么。相邻同色合并，末端补一个
 * 同色关键帧到 1，离散切换才不会把最后一段拉成渐变。</p>
 *
 * @param pieces 全部同色小段，按时间顺序排列，已含横跨缺口的相邻点
 * @param flowDuration 取指定读数的基准周期（秒）
 * @return 轨迹；小段为空或总长过短时返回 {@code null}，只留折线与圆点
 */
function buildMeteorTrack(
  pieces: readonly ChartPiece[],
  flowDuration: (value: number) => number,
): MeteorTrack | null {
  if (pieces.length === 0) return null
  const lengths: number[] = []
  let trackLength = 0
  let weightedDuration = 0
  for (const piece of pieces) {
    const length = Math.hypot(piece.to.x - piece.from.x, piece.to.y - piece.from.y)
    lengths.push(length)
    trackLength += length
    weightedDuration += flowDuration(piece.to.value) * length
  }
  // 总长不足 4px 时流星会挤成一点，只保留折线与圆点，不画看不清的光。
  if (trackLength < 4) return null
  // 光晕关键帧：每段起点记录该段的颜色，相邻同色合并；跨缺口段用灰色，与灰色插值
  // 虚线同色，光晕在缺口处不再是某个档位的颜色，而是「这段没有实测值」的灰。末端
  // 必须补到 1，否则 SMIL 会把整组 keyTimes 判为非法而丢弃，颜色退化成静态色。
  const colors: { at: number; color: string }[] = []
  let travelled = 0
  for (let index = 0; index < pieces.length; index += 1) {
    const piece = pieces[index]
    if (!piece) continue
    if (colors[colors.length - 1]?.color !== piece.color) {
      colors.push({ at: travelled / trackLength, color: piece.color })
    }
    travelled += lengths[index] ?? 0
  }
  // 末端补一个同色关键帧到 1：颜色按 discrete 切换，最后一段必须显式延续到段尾；
  // 若把跨档点直接拉到 1，颜色会在整段里渐变，与流星所经的档位对不上。
  const lastStop = colors[colors.length - 1]
  if (lastStop && lastStop.at < 1) colors.push({ at: 1, color: lastStop.color })
  const first = pieces[0]
  if (!first) return null
  return {
    coords: [first.from, ...pieces.map(piece => piece.to)]
      .map(point => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
      .join(' '),
    trackLength,
    duration: Math.min(15, Math.max(10, weightedDuration / trackLength)),
    colors,
  }
}

/**
 * 生成共享折线图 SVG：网格、逐段分档的半透明面积、逐段折线、柔光、流动高光、
 * 数据点与最新值标注。
 *
 * <p>输出速度趋势与首字耗时共用这一个渲染器，两张图的视觉语言完全一致；差异只在
 * 纵轴口径、满格刻度与数值文本，由调用方传入的格式化函数决定。只使用基础图元
 * （line / polyline / path / circle / text）与 SMIL 动画，不引入渐变与脚本；高斯光晕
 * 依赖一层 {@code feGaussianBlur}，宿主若丢弃滤镜，仍有同色叠层描边兜底。</p>
 *
 * <p>面积与折线按折线的同色小段分区绘制：一段原始折线跨过颜色分档阈值时，在数值
 * 穿越处插点切开，每段用该段档位色、同一透明度铺到底部基线；面积、折线、柔光与
 * 圆点共用同一组切线，颜色变化落在真实阈值上，而不是被吸附到右端数据点。不使用
 * 渐变，颜色变化就是分档边界本身。</p>
 *
 * <p>每个数据点上方按可用宽度标注数值：点距能并排放下相邻标签时逐点标注，拥挤时
 * 从最右侧样本向左隔点标注，保证相邻标签不互相压住；最新样本由末端大号标签承担，
 * 不再重复小标签。</p>
 *
 * <p>流动高光是流星形状：档位色光晕经一层高斯模糊铺开，中间是一个 7px 的白色亮头，
 * 后面跟三条逐级变淡的拖尾。整张图只有一颗流星，沿全部有效样本组成的折线从首点跑到
 * 尾点再循环，缺口段沿灰色插值虚线滑过，断裂再多也不会同时亮起多颗。光晕颜色按流星
 * 所经档位切换，在阈值穿越点与折线同步换色；滑过缺口跨段时换成与插值虚线同色的灰，不冒充
 * 任何档位的读数。模糊只加在整条轨迹的一层滤镜组上，不逐层建滤镜。滤镜外还保留两层
 * 同色描边，宿主丢弃滤镜时退化为色晕。</p>
 *
 * <p>周期由调用方传入的 {@code flowDuration} 按各分段长度加权平均，再夹在 10–15 秒：
 * 整张图固定一圈十几秒走完，与样本数、断裂段数无关——速度图读数值越大一圈越短，
 * 首字图读数值越大一圈越长。</p>
 *
 * <p>缺失样本（null）把折线切成多段：面积、柔光与实线折线按连续段分别绘制，流动
 * 高光则贯穿全部有效样本；缺口两侧的有效样本用灰色虚线相连，虚线表示插值、不是实测值。
 * 缺口下方的面积与相邻分段同形同高，只是换成灰色——面积层里缺口就是「同一块面积换了
 * 颜色」，不用竖矩形盖住整列，也不代表任何耗时值。有效点少于 2 个时返回空串，由调用方
 * 决定降级。</p>
 *
 * <p>纵轴上限取调用方传入的满格刻度，不随本组峰值上浮：同一读数在折线、指标行
 * 与明细块条中占据同一比例，跨轮次、跨会话可比。峰值超过满格时数据点钳在绘图区
 * 上沿，末端读数仍显示精确值。</p>
 *
 * <p>宽度由调用方按面板可用列数传入，viewBox 与像素尺寸保持 1:1：面板变宽时
 * 只增加横向绘图空间，刻度与数值字号不变，不会被整体放粗。</p>
 */
function lineChartSvg(
  values: readonly (number | null)[],
  fullScale: number,
  tiers: ChartTiers,
  flowDuration: (value: number) => number,
  formatGrid: (value: number) => string,
  formatValue: (value: number) => string,
  width: number,
  height: number,
): string {
  if (values.length < 2 || values.filter(value => value !== null).length < 2) return ''
  const left = 36
  const right = 14
  // 上边距留给超格时贴顶的末端读数标签（13px 字高），下边距容纳底部刻度基线偏移。
  const top = 17
  const bottom = 18
  const innerW = width - left - right
  const innerH = height - top - bottom
  // 纵轴固定为配置的满格刻度，与指标行、块条同口径；超格点钳在绘图区上沿。
  const max = Math.max(1, fullScale)
  const stepX = innerW / (values.length - 1)
  const xOf = (index: number) => left + index * stepX
  const yOf = (value: number) => top + innerH - Math.min(1, Math.max(0, value) / max) * innerH
  const colorOf = tiers.colorOf
  const boundaries = tiers.boundaries
  const points = values.map((value, index) =>
    value === null
      ? null
      : { value, index, x: xOf(index), y: yOf(value) },
  )
  // 连续段：缺口两侧分开绘制，面积与高光不跨越缺失样本。
  const runs: LineChartPoint[][] = []
  let run: LineChartPoint[] = []
  for (const point of points) {
    if (point) {
      run.push(point)
    } else if (run.length > 0) {
      runs.push(run)
      run = []
    }
  }
  if (run.length > 0) runs.push(run)
  const baseline = (top + innerH).toFixed(1)
  const grid = [0, 0.5, 1]
    .map(ratio => {
      const gy = top + innerH - ratio * innerH
      return `<line x1="${left}" y1="${gy.toFixed(1)}" x2="${width - right}" y2="${gy.toFixed(1)}" stroke="rgba(127,127,127,0.22)" stroke-width="1" stroke-dasharray="3 4"/><text x="${left - 6}" y="${(gy + 5).toFixed(1)}" text-anchor="end" font-family="monospace" font-size="12" fill="${SVG_LABEL_COLOR}">${formatGrid(max * ratio)}</text>`
    })
    .join('')
  // 只有含 2 个以上点的连续段才画面积、折线与高光；孤立样本由圆点与最新值标注表达。
  const lineRuns = runs.filter(item => item.length >= 2)
  // 阈值切段：一段折线跨过颜色档位时，在数值穿越处插点切成同色小段；升速段向上穿、
  // 降速段向下穿，颜色边界落在真实阈值上，不再把整段涂成右端点色。只切严格落在两点
  // 之间的阈值——端点恰好等于阈值时按左闭右开口径已属相邻档，再切只会得到零长片段。
  // 每个小段取两端数值的中点定色：中点必落在同一档内，升速与降速都不需要额外偏移，
  // 也不会因为阈值点自身属于上一档而把降速段的那一截染错。
  const pieceOfRun = (item: readonly LineChartPoint[]): ChartPiece[] => {
    const pieces: ChartPiece[] = []
    for (let index = 1; index < item.length; index += 1) {
      const previous = item[index - 1]
      const point = item[index]
      if (!previous || !point) continue
      const ascending = point.value > previous.value
      const span = point.value - previous.value
      const limits = boundaries
        .filter(limit => ascending
          ? limit > previous.value && limit < point.value
          : limit < previous.value && limit > point.value)
        .sort((first, second) => (ascending ? first - second : second - first))
      const vertices: ChartPiece['to'][] = [previous]
      for (const limit of limits) {
        const ratio = span === 0 ? 0 : (limit - previous.value) / span
        vertices.push({
          x: previous.x + (point.x - previous.x) * ratio,
          y: yOf(limit),
          value: limit,
        })
      }
      vertices.push(point)
      for (let vertex = 1; vertex < vertices.length; vertex += 1) {
        const from = vertices[vertex - 1]
        const to = vertices[vertex]
        if (!from || !to) continue
        pieces.push({ from, to, color: colorOf((from.value + to.value) / 2) })
      }
    }
    return pieces
  }
  const runPieces = lineRuns.map(item => pieceOfRun(item))
  // 面积逐段分区：每个同色小段从基线沿两点连成的梯形，填该段档位色；切线落在阈值处，
  // 面积与折线共用同一条颜色边界。
  const areas = runPieces
    .map(pieces =>
      pieces
        .map(piece => `<path d="M${piece.from.x.toFixed(1)},${baseline} L${piece.from.x.toFixed(1)},${piece.from.y.toFixed(1)} L${piece.to.x.toFixed(1)},${piece.to.y.toFixed(1)} L${piece.to.x.toFixed(1)},${baseline} Z" fill="${hexToRgba(piece.color, 0.16)}"/>`)
        .join(''),
    )
    .join('')
  // 折线逐段分档：同色小段逐条绘制，圆点同色；颜色在阈值穿越点切换，不再整段取端点色。
  const segments = runPieces
    .map(pieces =>
      pieces
        .map(piece => `<line x1="${piece.from.x.toFixed(1)}" y1="${piece.from.y.toFixed(1)}" x2="${piece.to.x.toFixed(1)}" y2="${piece.to.y.toFixed(1)}" stroke="${piece.color}" stroke-width="2.4" stroke-linecap="round"/>`)
        .join(''),
    )
    .join('')
  // 缺口连线：相邻两个有效样本之间隔着缺失样本时，用灰色虚线把两点接上。
  // 虚线明确表示这段是插值、不是实测。
  const flatPoints: LineChartPoint[] = []
  for (const item of runs) flatPoints.push(...item)
  const gapLinks = flatPoints
    .slice(1)
    .map((point, index) => {
      const previous = flatPoints[index]
      if (!previous || point.x - previous.x <= stepX * 1.5) return ''
      return `<line x1="${previous.x.toFixed(1)}" y1="${previous.y.toFixed(1)}" x2="${point.x.toFixed(1)}" y2="${point.y.toFixed(1)}" stroke="${GAP_LINK_COLOR}" stroke-width="2" stroke-dasharray="5 4" stroke-linecap="round"/>`
    })
    .join('')
  // 缺口面积：缺口两侧的相邻有效样本用灰色梯形连到基线，几何与彩色面积完全一致，
  // 只把颜色换成灰——面积层里缺口就是「同一块面积换了颜色」，顶边与灰色插值虚线重合，
  // 不再用竖矩形盖住整列，缺口与相邻分段的高度关系一眼可比。
  const gapAreas = flatPoints
    .slice(1)
    .map((point, index) => {
      const previous = flatPoints[index]
      if (!previous || point.x - previous.x <= stepX * 1.5) return ''
      return `<path d="M${previous.x.toFixed(1)},${baseline} L${previous.x.toFixed(1)},${previous.y.toFixed(1)} L${point.x.toFixed(1)},${point.y.toFixed(1)} L${point.x.toFixed(1)},${baseline} Z" fill="${hexToRgba(GAP_LINK_COLOR, 0.16)}"/>`
    })
    .join('')
  // 柔光：同一条折线加粗、低透明度铺底，兼容不支持 filter 的宿主；同样按同色小段
  // 绘制，光晕与折线在阈值穿越点同时换色。
  const glowLines = runPieces
    .map(pieces =>
      pieces
        .map(piece => `<line x1="${piece.from.x.toFixed(1)}" y1="${piece.from.y.toFixed(1)}" x2="${piece.to.x.toFixed(1)}" y2="${piece.to.y.toFixed(1)}" stroke="${piece.color}" stroke-width="7" stroke-linecap="round"/>`)
        .join(''),
    )
    .join('')
  // 流动高光只画一颗：轨迹由全部有效样本与阈值穿越点连成（缺口段也在轨迹上），整张图
  // 任一时刻只有一个光点，断裂再多也不会同时亮起多颗；缺口处流星沿灰色插值虚线滑过，
  // 光晕同步换成同一种灰，不冒充任何档位的读数。
  const trackPieces: ChartPiece[] = []
  for (let index = 1; index < flatPoints.length; index += 1) {
    const previous = flatPoints[index - 1]
    const point = flatPoints[index]
    if (!previous || !point) continue
    if (point.x - previous.x > stepX * 1.5) {
      trackPieces.push({ from: previous, to: point, color: GAP_LINK_COLOR })
    } else {
      trackPieces.push(...pieceOfRun([previous, point]))
    }
  }
  const meteorTrack = buildMeteorTrack(trackPieces, flowDuration)
  const meteorTracks: MeteorTrack[] = meteorTrack ? [meteorTrack] : []
  // 亮头长 7px；同一颗流星的各层只靠偏移错开头长、速度相同，跑完「短划 + 整条轨迹」正好循环。
  // 光晕颜色走 stroke 关键帧：SMIL 按路径进度插值，流星跨档时颜色按所经档位切换；
  // 透明度放在 stroke-opacity，避免被 stroke 动画重置成不透明。
  const headDash = 7
  const meteorLine = (track: MeteorTrack, layer: MeteorLayer, stroke: string, tinted = false) => {
    const tint = tinted && new Set(track.colors.map(stop => stop.color)).size >= 2
      ? `<animate attributeName="stroke" values="${track.colors.map(stop => stop.color).join(';')}" keyTimes="${track.colors.map(stop => stop.at.toFixed(4)).join(';')}" calcMode="discrete" dur="${track.duration.toFixed(2)}s" repeatCount="indefinite"/>`
      : ''
    return `<polyline points="${track.coords}" fill="none" stroke="${stroke}" stroke-opacity="${layer.opacity}" stroke-width="${layer.width}" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${headDash} ${track.trackLength.toFixed(1)}">${tint}<animate attributeName="stroke-dashoffset" from="${layer.offset}" to="${(layer.offset - headDash - track.trackLength).toFixed(1)}" dur="${track.duration.toFixed(2)}s" repeatCount="indefinite"/></polyline>`
  }
  // 光晕四层：线宽从 20px 收到 7px、不透明度先升后降，同一层滤镜把四个档糊成连续的光。
  // 亮头与拖尾用白色：有色光晕开道，亮头才有「发光点」的观感；拖尾逐级变淡收出彗星尾。
  const glowLayers: MeteorLayer[] = [
    { offset: 0, width: 20, opacity: 0.3 },
    { offset: 0, width: 14, opacity: 0.48 },
    { offset: headDash, width: 10, opacity: 0.34 },
    { offset: headDash * 2, width: 7, opacity: 0.2 },
  ]
  const coreLayers: MeteorLayer[] = [
    { offset: 0, width: 3.2, opacity: 0.95 },
    { offset: headDash, width: 3, opacity: 0.5 },
  ]
  const tailLayers: MeteorLayer[] = [
    { offset: headDash * 2, width: 2.6, opacity: 0.3 },
    { offset: headDash * 3, width: 2.2, opacity: 0.16 },
    { offset: headDash * 4, width: 1.9, opacity: 0.08 },
  ]
  // 整条轨迹共用一层滤镜组：逐层建滤镜会让每个动画层各占一张离屏画布，开销翻倍。
  // 滤镜外再补两层不模糊的同色描边：宿主若丢弃 filter，画面退化成语义相同的色晕。
  const pulseGlow = meteorTracks
    .map(track => {
      const glow = (layer: MeteorLayer) => meteorLine(track, layer, track.colors[0]?.color ?? '#3AAC85', true)
      const halo = `<g filter="url(#utbGlow)">${glowLayers.map(glow).join('')}</g>`
      return `${halo}${glow({ offset: 0, width: 12, opacity: 0.16 })}${glow({ offset: headDash, width: 9, opacity: 0.1 })}`
    })
    .join('')
  const pulseCore = meteorTracks
    .map(track => {
      const white = (layer: MeteorLayer) => meteorLine(track, layer, '#FFFFFF')
      return `${coreLayers.map(white).join('')}<g filter="url(#utbTail)">${tailLayers.map(white).join('')}</g>`
    })
    .join('')
  const dots = points
    .map(point =>
      point
        ? `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="2" fill="${colorOf(point.value)}"/>`
        : '',
    )
    .join('')
  // 最新值取最右侧样本；末尾是缺口时向左回退，标签不会挂在没有数据的位置。
  let last: LineChartPoint | null = null
  for (let index = points.length - 1; index >= 0; index -= 1) {
    const point = points[index]
    if (point) {
      last = point
      break
    }
  }
  if (last === null) return ''
  // 逐点值标签：从最右侧样本向左每隔 stride 个样本标一次，最新样本由末端大号标签
  // 承担，这里跳过它避免重复。stride 由最长标签的估算宽度与点间距共同决定：点距能
  // 并排放下相邻标签时逐点标注，拥挤时隔点标注，保证相邻标签不互相压住。
  const lastIndex = last.index
  const labelChars = points.reduce(
    (longest, point) => (point ? Math.max(longest, formatValue(point.value).length) : longest),
    1,
  )
  const labelWidth = labelChars * 6.6 + 8
  const valueStride = Math.max(1, Math.ceil(labelWidth / stepX))
  const pointLabels = points
    .map(point => {
      if (!point || point.index === lastIndex) return ''
      const distance = lastIndex - point.index
      if (distance <= 0 || distance % valueStride !== 0) return ''
      // 标签压在数据点上方 8px；接近绘图区上沿时退到最小高度，避免被裁掉。
      const labelY = Math.max(top + 10, point.y - 8)
      return `<text x="${point.x.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" font-family="monospace" font-size="11" fill="${SVG_LABEL_COLOR}">${formatValue(point.value)}</text>`
    })
    .join('')
  const lastColor = colorOf(last.value)
  const labelX = Math.min(width - right, last.x + 8)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><defs><filter id="utbGlow" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="3.2"/></filter><filter id="utbTail" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="1.4"/></filter></defs>${grid}${areas}${gapAreas}<g opacity="0.16">${glowLines}</g>${pulseGlow}${segments}${pulseCore}${gapLinks}${dots}${pointLabels}<circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="4" fill="${lastColor}" stroke="${hexToRgba(lastColor, 0.3)}" stroke-width="5"/><text x="${labelX.toFixed(1)}" y="${(last.y - 10).toFixed(1)}" text-anchor="end" font-family="monospace" font-size="13" fill="${lastColor}">${formatValue(last.value)}</text></svg>`
}

/**
 * 输出速度图的流动周期（秒）：按「速度 / 满格刻度」取 5 档，越快周期越短。
 *
 * <p>阈值与 {@link BAR_RATIO_TIERS} 同源：颜色快慢与高光流速表达同一个量。
 * 返回的是整条轨迹周期的加权基准（12–18 秒），由 {@link buildMeteorTrack} 按各分段
 * 长度加权平均后夹在 10–15 秒：速度越高整圈越短，但整张图始终一圈十几秒走完。</p>
 */
function speedFlowDuration(value: number, fullScale: number): number {
  const ratio = fullScale > 0 ? Math.max(0, Math.min(1, value / fullScale)) : 0
  if (ratio < 0.1) return 18
  if (ratio < 0.25) return 16.5
  if (ratio < 0.45) return 15
  if (ratio < 0.7) return 13.5
  return 12
}

/**
 * 首字耗时图的流动周期（秒）：耗时越长周期越长（流得越慢）。
 *
 * <p>阈值沿用 userConfig 的四档秒数，与首字图颜色分档同源；五档基准从 12 秒递增到
 * 18 秒，由 {@link buildMeteorTrack} 加权平均后夹在 10–15 秒：耗时越长整圈越慢，
 * 但整张图始终一圈十几秒走完，与样本数、断裂段数无关。</p>
 */
function latencyFlowDuration(ms: number): number {
  if (ms < latencyBounds[0]) return 12
  if (ms < latencyBounds[1]) return 13.5
  if (ms < latencyBounds[2]) return 15
  if (ms < latencyBounds[3]) return 16.5
  return 18
}

/**
 * 输出速度趋势图：共享折线渲染器 + t/s 口径。
 *
 * <p>数据来源：速度视图最近若干轮的输出速度（时间顺序）；结果作为 {@code Svg}
 * 的 source 内联绘制。点数少于 2 时返回空串，由调用方降级为字符 sparkline。
 * 纵轴刻度取整，末端读数保留一位小数，与指标行同口径。</p>
 */
function speedChartSvg(
  points: readonly number[],
  fullScale: number,
  width = 560,
  height = 110,
): string {
  // 分档阈值与颜色同源：speedTierBoundaries 把 BAR_RATIO_TIERS 的比例上限换算成绝对
  // 读数，颜色由 barRatioColor 按同一满格刻度计算。阈值切段、圆点与最新值共用这一组
  // 定义，不另传一份颜色数组，避免两份颜色来源在阈值处对不上。
  return lineChartSvg(
    points,
    fullScale,
    {
      boundaries: speedTierBoundaries(fullScale),
      colorOf: value => barRatioColor(value, fullScale),
    },
    value => speedFlowDuration(value, fullScale),
    value => String(Math.round(value)),
    value => value.toFixed(1),
    width,
    height,
  )
}

/**
 * 首字耗时趋势图：共享折线渲染器 + 秒口径。
 *
 * <p>与输出速度趋势共用同一套逐段面积、柔光、流动高光、数据点与最新值标注，差异只在
 * 纵轴换算成秒、刻度用秒文本。缺失样本由共享渲染器切成多段，不跨缺口连线；
 * 有效样本不足 2 个时返回空串，由调用方隐藏图块。</p>
 */
function latencyChartSvg(
  values: readonly (number | null)[],
  fullScaleMs: number,
  width = 560,
  height = 110,
): string {
  return lineChartSvg(
    values,
    fullScaleMs,
    {
      // 阈值沿用 userConfig 的四档秒数；颜色函数与顶部平均延迟文本同源，
      // 阈值切段与圆点着色都按这一组边界计算。
      boundaries: latencyBounds,
      colorOf: value => latencyColor(value) ?? TIER_HEX_COLORS.green,
    },
    latencyFlowDuration,
    latencySeconds,
    latencySeconds,
    width,
    height,
  )
}

/**
 * 生成单轮速度块条 SVG：只画格子，不含任何文字。
 *
 * <p>宿主面板的 SVG 渲染器与浏览器对 text 的字体大小和基线处理不同：把序号、速率画进
 * SVG 会被放大并向左撑进条区，同时与相邻行产生半行错位。因此 SVG 只负责格子，文字交给
 * 宿主的 Text 组件排版，两者在 flex 行内各占一列，任何字体度量都不会相交。</p>
 *
 * <p>格子按 value / maxValue 的比例点亮：整格实心，最后一格按剩余比例缩短宽度，读数相差
 * 不到一格也能看出差别——早期整格四舍五入，96.4 与 88.5 这类相邻读数会被画成同样长度。
 * 非零值至少保留 1px 着色，避免极低速度看起来是空条。格数按宽度推导（约 16px 一格，
 * 限制在 8–40 格），单格宽度 = 步距 - 3px 间隙。调用方保证 width ≥ 160。</p>
 */
function speedBarRowSvg(value: number, maxValue: number, color: string, width: number, height: number): string {
  const cells = Math.max(8, Math.min(40, Math.floor(width / 16)))
  const pitch = width / cells
  const cellW = Math.max(2, pitch - 3)
  // 精确格数保留小数：整格实心，最后一格按剩余比例裁短宽度。
  const exact = value > 0 && maxValue > 0 ? Math.max(0, Math.min(cells, (value / maxValue) * cells)) : 0
  const fullCells = Math.floor(exact)
  const partial = exact - fullCells
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
  ]
  for (let i = 0; i < cells; i += 1) {
    const x = (i * pitch).toFixed(1)
    if (i < fullCells) {
      parts.push(`<rect x="${x}" y="0" width="${cellW.toFixed(1)}" height="${height}" rx="1.5" fill="${color}"/>`)
      continue
    }
    // 未填充格先铺轨色；部分格在轨色之上叠加实心块，形成「格内进度」。
    parts.push(`<rect x="${x}" y="0" width="${cellW.toFixed(1)}" height="${height}" rx="1.5" fill="#CECCCE"/>`)
    if (i === fullCells && partial > 0) {
      const partialW = Math.max(1, cellW * partial)
      parts.push(
        `<rect x="${x}" y="0" width="${partialW.toFixed(1)}" height="${height}" rx="${Math.min(1.5, partialW / 2).toFixed(1)}" fill="${color}"/>`,
      )
    }
  }
  parts.push('</svg>')
  return parts.join('')
}

/** 把工作中耗时格式化为「X 分 X 秒」。 */
function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(seconds / 60)
  return minutes > 0 ? `${minutes} 分 ${seconds % 60} 秒` : `${seconds} 秒`
}


// ---------------------------------------------------------------------------
// 采集
// ---------------------------------------------------------------------------

/**
 * 一轮进行中的采集状态。
 *
 * <p>turn.start 建立，turn.step 逐步累加纯生成耗时与 TTFT，turn.complete 归一化为
 * UsageRound。主循环与子代理共用同一结构，由 agentId 区分；它只存在内存，热重载会
 * 丢失进行中的轮次，下一轮开始后自然恢复。</p>
 */
type PendingTurn = {
  startedAt: number
  genMs: number
  /** 各 step 纯生成窗口之和：首个输出块到末个输出块，速度口径。 */
  genPureMs: number
  ttftMs: number | null
  model: string
  agentId?: string
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheCreationTokens: number
}

const pending = new Map<string, PendingTurn>()

/**
 * 状态行缓存：避免生成中的每个 chunk 都调用 $.session.usage()。
 * turn.complete 时刷新一次，生成中直接用缓存拼实时速度。
 */
const statusCache = {
  sessionTokens: 0,
  contextPercent: null as number | null,
  lastTps: null as number | null,
}

/** 指标分档颜色：青=最佳、绿=良好、黄=偏慢/偏高、红=告警；与缓存率同一套语义。 */
const TIER_COLORS = {
  teal: '#2C8F87',
  green: '#3AAC85',
  yellow: 'warning',
  red: 'error',
} as const

/** 三档升序阈值；比较一律左闭右开，达到最后一档为红色。 */
type TierBounds = readonly [number, number, number]

/** 升序阈值取档：低于首阈为青，随后绿、黄，达到末阈为红；无读数不着色。 */
function tierColor(value: number | null, bounds: TierBounds): string | undefined {
  if (value === null) return undefined
  if (value < bounds[0]) return TIER_COLORS.teal
  if (value < bounds[1]) return TIER_COLORS.green
  if (value < bounds[2]) return TIER_COLORS.yellow
  return TIER_COLORS.red
}

/** 平均耗时阈值（毫秒）：<10s 青、10–30s 绿、30–60s 黄、≥60s 红；越低越好。 */
const DURATION_BOUNDS_MS: TierBounds = [10_000, 30_000, 60_000]
/** 上下文占比阈值（百分比）：<40 青、40–60 绿、60–80 黄、≥80 红；越高越接近压缩阈值。 */
const CONTEXT_BOUNDS_PERCENT: TierBounds = [40, 60, 80]
/**
 * 延迟分档阈值（秒）：<2 青、2–4 绿、4–8 黄、8–12 橙、≥12 红；可由 userConfig 覆盖。
 *
 * <p>四档阈值对应五档颜色，与速度图的 5 档数量对齐；四个阈值必须严格递增，
 * 任一无效或未递增时整体回退本默认值。</p>
 */
type LatencyBounds = readonly [number, number, number, number]
const DEFAULT_LATENCY_BOUNDS_SEC: LatencyBounds = [2, 4, 8, 12]
/** 速度块条满格基准默认值（t/s）：达到该值点亮全部格子；可由 userConfig 覆盖。 */
const DEFAULT_BAR_FULL_SCALE_TPS = 300
/** 宽面板请求窗口的默认个数；可由 userConfig 的 recentRequestWindow 覆盖。 */
const DEFAULT_REQUEST_WINDOW = 20
/** 宽视图默认起始列数（字符列）；可由 userConfig 的 wideMinColumns 覆盖。 */
const DEFAULT_WIDE_MIN_COLUMNS = 64
/**
 * 面板每列默认像素宽；可由 userConfig 的 panelColumnPx 覆盖。
 * 宿主只给字符列数，没有像素宽度 API；9.4 按桌面端实测约 9–10px/列校准。
 * 生成宽度大于面板时宿主会把 SVG 横向压扁（刻度变窄、柱变细），而不是出现横向滚动，
 * 因此配置必须限制在物理合理范围内，见 {@link PANEL_COLUMN_PX_MIN} / {@link PANEL_COLUMN_PX_MAX}。
 */
const DEFAULT_PANEL_COLUMN_PX = 9.4
/** panelColumnPx 的有效下限（像素/列）：宿主字符单元在最小缩放下约 6px。 */
const PANEL_COLUMN_PX_MIN = 6
/** panelColumnPx 的有效上限（像素/列）：14px 已覆盖约 150% 缩放的字符单元，再大必然压扁。 */
const PANEL_COLUMN_PX_MAX = 14
/** 速度视图展示方式的全部取值；声明顺序与 userConfig 的 options 保持一致。 */
const PANEL_VIEW_MODES = ['双视图切换', '仅窄面板', '仅宽面板'] as const
type PanelViewMode = (typeof PANEL_VIEW_MODES)[number]
/** 默认展示方式：双视图切换，按面板列数自动判断并允许手动切换。 */
const DEFAULT_PANEL_VIEW_MODE: PanelViewMode = '双视图切换'
/**
 * 请求级展示的最少条数：少于该值时宽面板继续用轮次口径，并在标题标注积累进度。
 * 1–2 根柱子看不出分布，也容易与轮级读数混淆；窗口配置更小时按窗口值取，避免切不过去。
 */
const REQUEST_MIN_POINTS = 3
/**
 * 请求读数在状态里保留的条数上限：展示窗口从尾部截取，留出调大窗口的余量。
 * 与脚本的 MAX_REQUESTS_PER_SESSION 保持一致，落库与回填才覆盖同一批数据。
 */
const REQUEST_KEEP = 500

/** 秒阈值换算为毫秒。 */
function latencyBoundsMs(sec: LatencyBounds): LatencyBounds {
  return [sec[0] * 1000, sec[1] * 1000, sec[2] * 1000, sec[3] * 1000]
}

/** 当前生效的延迟阈值（毫秒）；register 时按 userConfig 重建，模块重载即回到默认值。 */
let latencyBounds: LatencyBounds = latencyBoundsMs(DEFAULT_LATENCY_BOUNDS_SEC)
/** 阈值配置无效时的回退原因，由 session.start 写调试日志。 */
let latencyConfigIssue: string | null = null
/** 当前生效的速度块条满格基准（t/s）；register 时按 userConfig 重建，模块重载即回到默认值。 */
let barFullScaleTps = DEFAULT_BAR_FULL_SCALE_TPS
/** 块条基准配置无效时的回退原因，由 session.start 写调试日志。 */
let speedConfigIssue: string | null = null
/** 当前生效的宽面板请求窗口（个）；register 时按 userConfig 重建，模块重载即回到默认值。 */
let requestWindow = DEFAULT_REQUEST_WINDOW
/** 请求窗口配置无效时的回退原因，由 session.start 写调试日志。 */
let requestWindowIssue: string | null = null
/** 当前生效的速度视图展示方式；register 时按 userConfig 重建，模块重载即回到默认值。 */
let panelViewMode: PanelViewMode = DEFAULT_PANEL_VIEW_MODE
/** 当前生效的宽视图起始列数；register 时按 userConfig 重建，模块重载即回到默认值。 */
let wideMinColumns = DEFAULT_WIDE_MIN_COLUMNS
/** 当前生效的面板列宽像素系数；register 时按 userConfig 重建，模块重载即回到默认值。 */
let panelColumnPx = DEFAULT_PANEL_COLUMN_PX
/** 展示方式配置无效时的回退原因，由 session.start 写调试日志。 */
let viewConfigIssue: string | null = null

/**
 * 字符→token 的默认比例：还没有校准样本时使用。
 *
 * <p>取 2 而不是 3.5：模型输出以中文为主时 1 个汉字接近 1 个 token，英文约 4 字符一个
 * token，中英混排落在 2 附近。每次请求结束都用真实 usage 校准一次，默认值只在首个
 * 请求期间生效。</p>
 */
const DEFAULT_CHARS_PER_TOKEN = 2
/** 实时速率的滑动窗口长度（毫秒）：只看最近这一段，不受请求早期慢速段拖累。 */
const RATE_WINDOW_MS = 2000
/** 窗口跨度下限（毫秒）：太短的窗口不显示速率，避免单块到达算出尖峰。 */
const RATE_MIN_SPAN_MS = 200
/** 校准所需的最小输出 token 数：样本太小时比例不可靠，跳过。 */
const CALIB_MIN_TOKENS = 20
/** 本会话校准出的字符→token 比例；null 表示尚无样本。热重载后从默认值重新校准。 */
let charsPerToken: number | null = null

/** 当前生效的每 token 字符数：优先用校准值，没有样本时用默认值。 */
function charsPerTokenNow(): number {
  return charsPerToken ?? DEFAULT_CHARS_PER_TOKEN
}

/**
 * 延迟（毫秒）对应颜色：青→绿→黄→橙→红五档，阈值左闭右开；无样本不着色。
 *
 * <p>统一返回十六进制：同一套色值同时用于会话页的「平均延迟」文本和首字折线，
 * 不再区分宿主语义色与 SVG 色，两处颜色不会对不上。</p>
 */
function latencyColor(ms: number | null): string | undefined {
  if (ms === null) return undefined
  if (ms < latencyBounds[0]) return TIER_HEX_COLORS.teal
  if (ms < latencyBounds[1]) return TIER_HEX_COLORS.green
  if (ms < latencyBounds[2]) return TIER_HEX_COLORS.yellow
  if (ms < latencyBounds[3]) return TIER_HEX_COLORS.orange
  return TIER_HEX_COLORS.red
}

/** 首字耗时图的秒刻度文本：满 10 秒取整，否则保留一位小数。 */
function latencySeconds(ms: number): string {
  if (ms <= 0) return '0'
  return ms >= 10000 ? String(Math.round(ms / 1000)) : (ms / 1000).toFixed(1)
}

/**
 * 按 userConfig 重建延迟分档。
 *
 * <p>字段：latencyTealMaxSec / latencyGreenMaxSec / latencyYellowMaxSec /
 * latencyOrangeMaxSec（秒），默认 2 / 4 / 8 / 12，对应青/绿/黄/橙/红五档。
 * 单个值缺失或非正数时按该项默认值补齐；四个值未严格递增时整体回退默认值，
 * 并在 session.start 写一条调试日志；宿主已按 number 类型校验，这里只检查业务约束。</p>
 */
function applyLatencyConfig(options: PluginOptions): void {
  const read = (key: string, fallback: number): number => {
    const raw = options[key]
    const value = typeof raw === 'number' ? raw : Number(raw)
    return Number.isFinite(value) && value > 0 ? value : fallback
  }

  const bounds: [number, number, number, number] = [
    read('latencyTealMaxSec', DEFAULT_LATENCY_BOUNDS_SEC[0]),
    read('latencyGreenMaxSec', DEFAULT_LATENCY_BOUNDS_SEC[1]),
    read('latencyYellowMaxSec', DEFAULT_LATENCY_BOUNDS_SEC[2]),
    read('latencyOrangeMaxSec', DEFAULT_LATENCY_BOUNDS_SEC[3]),
  ]
  if (bounds[0] < bounds[1] && bounds[1] < bounds[2] && bounds[2] < bounds[3]) {
    latencyBounds = latencyBoundsMs(bounds)
    latencyConfigIssue = null
    return
  }

  latencyBounds = latencyBoundsMs(DEFAULT_LATENCY_BOUNDS_SEC)
  latencyConfigIssue = `延迟阈值未严格递增（${bounds.join('/')} 秒），已回退默认 ${DEFAULT_LATENCY_BOUNDS_SEC.join('/')} 秒`
}

/**
 * 按 userConfig 重建速度块条满格基准。
 *
 * <p>字段：barFullScaleTps（t/s），默认 300。缺失、非数值或非正数时回退默认值，并在
 * session.start 写一条调试日志；宿主已按 number 类型校验，这里只检查业务约束。达到
 * 该值点亮全部格子，低于则按比例缩短；峰值超过基准时由调用方按峰值向上取整扩展。</p>
 */
function applySpeedConfig(options: PluginOptions): void {
  const raw = options['barFullScaleTps']
  const value = typeof raw === 'number' ? raw : Number(raw)
  if (Number.isFinite(value) && value > 0) {
    barFullScaleTps = value
    speedConfigIssue = null
    return
  }
  barFullScaleTps = DEFAULT_BAR_FULL_SCALE_TPS
  speedConfigIssue = `块条满格基准无效（${String(raw)}），已回退默认 ${DEFAULT_BAR_FULL_SCALE_TPS} t/s`
}

/**
 * 按 userConfig 重建宽面板请求窗口。
 *
 * <p>字段：recentRequestWindow（个），默认 20。缺失、非数值或非正数时回退默认值；
 * 小于 1 按 1 处理，超过保留上限 200 时按 200 处理，避免展示窗口大于实际存下的条数。
 * 宿主已按 number 类型校验，这里只检查业务约束。</p>
 */
function applyRequestWindowConfig(options: PluginOptions): void {
  const raw = options['recentRequestWindow']
  const value = typeof raw === 'number' ? raw : Number(raw)
  if (Number.isFinite(value) && value > 0) {
    requestWindow = Math.min(REQUEST_KEEP, Math.max(1, Math.round(value)))
    requestWindowIssue = null
    return
  }
  requestWindow = DEFAULT_REQUEST_WINDOW
  requestWindowIssue = `宽面板请求窗口无效（${String(raw)}），已回退默认 ${DEFAULT_REQUEST_WINDOW} 个`
}

/**
 * 按 userConfig 重建速度视图的展示方式、宽视图起始列数与列宽系数。
 *
 * <p>字段：panelViewMode（三态枚举，默认「双视图切换」）、wideMinColumns（字符列数，
 * 默认 64）与 panelColumnPx（每列像素宽，默认 9.4，有效范围 6–14）。枚举值不在已知
 * 选项内、列数缺失或非正数、列宽系数超出物理范围时回退默认值，并记录回退原因供
 * session.start 写调试日志；宿主已按类型校验，这里只检查业务约束。配置改动会重新
 * 加载模块并再次执行本函数。</p>
 *
 * <p>列宽系数必须限制上限：生成的 SVG 宽于面板时，宿主会把它横向压扁而不是出现
 * 横向滚动，过大的系数会让刻度变窄、柱子变细，超过真实列宽的值没有可用的调节意义。</p>
 */
function applyViewConfig(options: PluginOptions): void {
  const rawMode = options['panelViewMode']
  if ((PANEL_VIEW_MODES as readonly unknown[]).includes(rawMode)) {
    panelViewMode = rawMode as PanelViewMode
    viewConfigIssue = null
  } else {
    panelViewMode = DEFAULT_PANEL_VIEW_MODE
    viewConfigIssue = `展示方式无效（${String(rawMode)}），已回退默认「${DEFAULT_PANEL_VIEW_MODE}」`
  }
  const rawColumns = options['wideMinColumns']
  const columns = typeof rawColumns === 'number' ? rawColumns : Number(rawColumns)
  wideMinColumns =
    Number.isFinite(columns) && columns > 0 ? Math.round(columns) : DEFAULT_WIDE_MIN_COLUMNS
  const rawColumnPx = options['panelColumnPx']
  const columnPx = typeof rawColumnPx === 'number' ? rawColumnPx : Number(rawColumnPx)
  if (
    Number.isFinite(columnPx) &&
    columnPx >= PANEL_COLUMN_PX_MIN &&
    columnPx <= PANEL_COLUMN_PX_MAX
  ) {
    panelColumnPx = columnPx
  } else {
    // 超出物理范围会让生成的图表远宽于面板，宿主横向压扁后刻度与柱宽一起变形；
    // 回退默认值并保留已有问题描述，由 session.start 统一写调试日志。
    panelColumnPx = DEFAULT_PANEL_COLUMN_PX
    const columnIssue = `面板列宽系数无效（${String(rawColumnPx)}），已回退默认 ${DEFAULT_PANEL_COLUMN_PX}`
    viewConfigIssue = viewConfigIssue === null ? columnIssue : `${viewConfigIssue}；${columnIssue}`
  }
}

/**
 * 任意速度读数的统一颜色：按「速度 / 满格刻度」取 {@link BAR_RATIO_TIERS} 的 5 档。
 *
 * <p>所有展示 tps 的位置共用这一个函数——顶部平均读数与档位标签、峰值/最低/最新指标
 * 卡、趋势折线、每轮块条与同行读数、会话视图的平均速度——同一读数在任何视图
 * 里颜色一致，不再出现「速度视图一色、会话视图另一色」。</p>
 *
 * <p>基准取配置的满格刻度（{@link barFullScaleTps}），不随本轮峰值上浮：颜色表达的是
 * 「离配置目标还有多远」，跨轮次、跨会话、跨视图都稳定。块条长度仍用上浮后的基准，
 * 避免高负载会话全部顶格。无读数返回 undefined，交给宿主用默认前景色。</p>
 */
function speedColor(tps: number | null): string | undefined {
  return tps === null ? undefined : barRatioColor(tps, barFullScaleTps)
}

/**
 * 是否允许重置当前会话统计。
 *
 * <p>来自 userConfig 的 allowSessionReset 选项，默认「可重置」。选择「不可重置」后
 * 面板不渲染重置入口、不注册 /resetusage 命令；已注册的命令由 command.run 处理器
 * 再次拦截。配置改动会重新加载模块并再次执行 applyResetConfig。</p>
 */
let canResetSession = true
/** 是否允许清空当前会话的增强记录；来源与生效方式同上（allowEnhanceClear）。 */
let canClearEnhance = true

/** 按 userConfig 重建两项重置开关；只有显式选择「不可重置」才关闭，缺省按可重置处理。 */
function applyResetConfig(options: PluginOptions): void {
  canResetSession = options['allowSessionReset'] !== '不可重置'
  canClearEnhance = options['allowEnhanceClear'] !== '不可重置'
}

// ---------------------------------------------------------------------------
// 会话标题提炼
// ---------------------------------------------------------------------------

/** 摘要最多保留的字符数；标题主体不超过 20 个汉字。 */
const TITLE_BODY_MAX = 20
/** 每次提炼读取的最近消息条数：留足余量给工具行，再由轮次截取到最近三轮。 */
const TITLE_CONTEXT_MESSAGES = 16
/** 提炼使用的最近轮数：以用户发言为界，向前取三轮。 */
const TITLE_CONTEXT_ROUNDS = 3
/** 单条消息送入模型的字符上限：长回复只保留结论，避免挤占提炼上下文。 */
const TITLE_MESSAGE_LIMIT = 600
/** 默认刷新间隔（轮）：每 3 轮主会话重新提炼一次。 */
const DEFAULT_TITLE_REFRESH_TURNS = 3
/** 标题里程碑上限：只保留当前会话最近 50 次变化。 */
const TITLE_MILESTONE_LIMIT = 50
/** 标题里程碑的跨会话存储键前缀；每个会话一份。 */
const TITLE_HISTORY_STORE_KEY = 'title-history'
/** 本地标题里程碑最多保留的会话数；$.store 是共享空间，必须限总量。 */
const TITLE_HISTORY_STORE_KEEP = 10

/**
 * 标题提炼的系统提示词。
 *
 * <p>只让模型输出标题主体：日期前缀由插件拼接，模型写日期会破坏固定格式；限制
 * 20 个汉字是为了让“日期前缀 + 摘要”仍能完整显示在侧栏。最近三轮为主、首条消息
 * 为辅，避免早期目标被后续细节完全冲掉。</p>
 */
const TITLE_SYSTEM_PROMPT = [
  '你在为一段 Claude 会话提炼标题。',
  '阅读用户消息与助手回复，判断用户在这段会话中真正想达成的目标；以最近三轮为主，兼顾会话首条消息体现的长期目标。',
  '输出要求：',
  '1. 只输出标题本身，不要引号、标点、解释或前后缀；',
  '2. 使用中文，不超过 20 个汉字，优先 5–10 个字的紧凑表达；',
  '3. 不写日期、时间、文件路径、工具名或模型名；',
  '4. 意图仍在变化时，以最近三轮的主导目标为准。',
].join('\n')

/** 是否自动提炼会话标题；来自 userConfig 的 autoSessionTitle，默认开启。 */
let autoSessionTitle = true
/** 标题刷新间隔（轮）；来自 userConfig 的 titleRefreshTurns，默认 3。 */
let titleRefreshTurns = DEFAULT_TITLE_REFRESH_TURNS
/** 标题提炼使用的模型；空串跟随当前会话模型。 */
let titleModel = ''
/** 标题配置无效时的回退原因，由 session.start 写调试日志。 */
let titleConfigIssue: string | null = null
/** 进行中的后台提炼；同一时间只允许一次，避免连续轮次叠加模型调用。 */
let titleRefreshTask: Promise<void> | null = null
/** 标题时间线最近一次渲染的总行数与可视行数，供滚动钩子夹取偏移。 */
let titleTimelineLineCount = 0
let titleTimelineVisibleRows = 1

/**
 * 按 userConfig 重建会话标题提炼配置。
 *
 * <p>字段：autoSessionTitle（开关，默认「开启」）、titleRefreshTurns（刷新间隔，默认
 * 3 轮）、titleModel（提炼模型，空串跟随会话模型）。刷新间隔缺失或非正数时回退默认值，
 * 合法值限制在 1–50 轮；宿主已按类型校验，这里只检查业务约束。配置改动会重新加载
 * 模块并再次执行本函数。</p>
 */
function applyTitleConfig(options: PluginOptions): void {
  autoSessionTitle = options['autoSessionTitle'] !== '关闭'

  const rawTurns = options['titleRefreshTurns']
  const turns = typeof rawTurns === 'number' ? rawTurns : Number(rawTurns)
  if (Number.isFinite(turns) && turns >= 1) {
    titleRefreshTurns = Math.min(50, Math.max(1, Math.round(turns)))
    titleConfigIssue = null
  } else {
    titleRefreshTurns = DEFAULT_TITLE_REFRESH_TURNS
    if (rawTurns !== undefined && rawTurns !== null && rawTurns !== '') {
      titleConfigIssue = `标题刷新间隔无效（${String(rawTurns)}），已回退默认 ${DEFAULT_TITLE_REFRESH_TURNS} 轮`
    }
  }

  const rawModel = options['titleModel']
  titleModel = typeof rawModel === 'string' ? rawModel.trim() : ''
}

/** 本地日期格式化为 YYYYMMDD，作为标题前缀。 */
function titleDatePrefix(at: number): string {
  const date = new Date(at)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`
}

/** 从已有标题中取 8 位日期前缀；不是本插件的标题格式时返回 null。 */
function titlePrefixOf(title: string | undefined): string | null {
  const match = /^(\d{8})_/.exec((title ?? '').trim())
  return match ? (match[1] ?? null) : null
}

/** 组合完整标题；摘要为空时返回空串，表示尚无可用标题。 */
function composeSessionTitle(prefix: string, body: string): string {
  return body ? `${prefix}_${body}` : ''
}

/**
 * 清洗模型输出：去掉引号、标点与空白，只保留汉字、字母与数字，并截到 20 个字符。
 *
 * <p>标题要放进侧栏，“一句话 + 标点”会让格式失控，这里只留语义字符。汉字按码位
 * 判断（基本区与扩展 A 区），不依赖 Unicode 属性转义，兼容宿主的编译目标。</p>
 */
function sanitizeTitleBody(text: string): string {
  // 模型偶尔会带上“标题：”、解释行或自作主张写出日期前缀；先取第一行、去掉
  // 这些非标题内容，再按字符白名单清洗，避免固定格式被二次污染。8–12 位都去，
  // 兼容旧时间前缀与当前日期前缀。
  const source = (text.split(/\r?\n/).find(line => line.trim()) ?? '')
    .replace(/^\s*(?:会话)?标题\s*[:：]?\s*/, '')
    .replace(/^\s*\d{8,12}[_\-:：\s]*/, '')
  const kept: string[] = []
  for (const ch of source) {
    const code = ch.codePointAt(0) ?? 0
    const isHan = (code >= 0x3400 && code <= 0x9fff) || (code >= 0xf900 && code <= 0xfaff)
    const isAscii = /[A-Za-z0-9]/.test(ch)
    if (isHan || isAscii) kept.push(ch)
    if (kept.length >= TITLE_BODY_MAX) break
  }
  return kept.join('')
}

/** 单条消息压成一行并截断，避免长回复挤占提炼上下文。 */
function compactTitleMessage(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, TITLE_MESSAGE_LIMIT)
}

/**
 * 从消息读取结果里筛出带文本的对话行。
 *
 * <p>{@code $.session.messages} 的返回类型同时覆盖“Messages API 形式”（没有 text）
 * 与普通行；本功能只读普通行。用 role + text 做结构判断，避免 as:'api' 形状混入。</p>
 */
function titleTextRows(rows: readonly unknown[]): SessionMessage[] {
  return rows.filter((row): row is SessionMessage => {
    const candidate = row as { role?: unknown; text?: unknown }
    return (
      (candidate.role === 'user' || candidate.role === 'assistant') &&
      typeof candidate.text === 'string'
    )
  })
}

/**
 * 从尾部截取最近 N 轮：从最后一条用户发言向前数，凑满 N 条用户消息为止。
 *
 * <p>宿主消息流里夹着工具调用与工具结果，单纯按条数截取可能只覆盖一两轮；以用户
 * 发言为界能稳定覆盖“最后三轮”，并保留这些轮次里助手的回复。</p>
 */
function lastTitleRounds(
  rows: readonly SessionMessage[],
  rounds: number,
): readonly SessionMessage[] {
  let start = 0
  let users = 0
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    const row = rows[index]
    if (!row || row.role !== 'user' || !compactTitleMessage(row.text)) continue
    users += 1
    if (users >= rounds) {
      start = index
      break
    }
  }
  return rows.slice(start)
}

/**
 * 组装标题提炼的输入：优先带上会话首条消息锚定整体目标，再列最近几轮对话。
 *
 * <p>最近消息只取文本，工具调用与结果不进入提示词：用户意图体现在用户说了什么、
 * 助手最后给出了什么结论，工具细节只会稀释标题。</p>
 */
function buildTitlePrompt(rows: readonly SessionMessage[], firstPrompt: string | undefined): string {
  const lines: string[] = []
  const first = firstPrompt ? compactTitleMessage(firstPrompt) : ''
  if (first) lines.push(`【会话首条消息】${first}`)
  lines.push('【最近对话】')
  for (const row of rows) {
    const text = compactTitleMessage(row.text)
    if (!text) continue
    lines.push(`${row.role === 'user' ? '用户' : '助手'}：${text}`)
  }
  return lines.join('\n')
}

/**
 * 调用模型提炼标题摘要。
 *
 * <p>模型来自 titleModel，留空时跟随当前会话模型；maxTokens 与 effort 都压到最低，
 * 标题只需要一句话。失败、被中断或输出被清洗为空时返回 null，不清空已有标题。</p>
 */
/** 一次成功的标题提炼结果：摘要、实际模型与耗时，用于里程碑。 */
type TitleDraft = {
  body: string
  model: string
  durationMs: number
}

async function requestTitleBody(
  $: EngineInterface,
  prompt: string,
): Promise<TitleDraft | null> {
  const startedAt = await $.clock.now()
  const model = titleModel || (await $.session.model())
  // 沿用提示词增强已验证的调用形状（medium + 256 tokens），避免自定义网关
  // 拒绝低 effort 或小 maxTokens。
  const result = await $.model.complete({
    model,
    system: TITLE_SYSTEM_PROMPT,
    prompt,
    maxTokens: 256,
    effort: 'medium',
  })
  if (!result.isAnswered) {
    $.ui.log(`usage-toolbar: 标题提炼未返回文本 ${result.reason}`, { to: 'debug' })
    return null
  }
  const body = sanitizeTitleBody(result.text)
  if (!body) {
    $.ui.log('usage-toolbar: 标题提炼结果为空', { to: 'debug' })
    return null
  }
  return { body, model, durationMs: Math.max(0, (await $.clock.now()) - startedAt) }
}

/**
 * 后台重提炼当前会话的标题，结果写入会话状态，等下一次提交消息时应用。
 *
 * <p>数据来源：最近 3 轮对话（$.session.messages({ last })）与会话首条消息；结果
 * 去向：titleState 与 titleHistory，由设置钩子写入宿主标题。模型调用失败、被中断
 * 或输出为空时保留原标题，只记调试日志。</p>
 */
async function refreshSessionTitle($: EngineInterface, turns: number): Promise<void> {
  const rows = await $.session.messages({ last: TITLE_CONTEXT_MESSAGES })
  if (!Array.isArray(rows) || rows.length === 0) {
    $.ui.log('usage-toolbar: 标题刷新跳过：读不到最近消息', { to: 'debug' })
    return
  }
  const previous = await read($, titleState)
  const prompt = buildTitlePrompt(
    lastTitleRounds(titleTextRows(rows), TITLE_CONTEXT_ROUNDS),
    previous?.firstPrompt,
  )
  if (!prompt.includes('用户：')) {
    $.ui.log('usage-toolbar: 标题刷新跳过：最近消息里没有用户发言', { to: 'debug' })
    return
  }
  const draft = await requestTitleBody($, prompt)
  if (!draft) return

  const now = await $.clock.now()
  const prefix = previous?.prefix || titleDatePrefix(now)
  const title = composeSessionTitle(prefix, draft.body)
  // 里程碑以历史最后一条为准：标题没变不重复记录；历史为空时补一条基线，
  // 让升级前已有标题的会话也能在时间线上看到当前标题。
  const history = await read($, titleHistory)
  const last = history[history.length - 1]
  if (last?.title !== title) {
    await appendTitleMilestone($, {
      at: now,
      kind: turns <= 1 ? 'first' : 'refresh',
      title,
      previous: last?.title,
      turn: turns,
      model: draft.model,
      durationMs: draft.durationMs,
    })
  }
  await update($, titleState, value => ({
    prefix,
    body: draft.body,
    title,
    generatedAt: now,
    firstPrompt: value?.firstPrompt ?? previous?.firstPrompt,
  }))
  await writeTitleCache($, title)
  $.ui.log(`usage-toolbar: 会话标题已刷新 ${title}`, { to: 'debug' })
}

/**
 * 把最新标题写到工作区缓存，供 UserPromptSubmit 设置钩子在下一次提交时读取。
 *
 * <p>宿主的 mod 函数钩子不执行 classic.UserPromptSubmit 的 sessionTitle，因此改用
 * 插件自带的标准设置钩子：这里只负责落盘，title-command.js 负责读取并输出。缓存
 * 放在会话工作目录下的 `.usage-title-cache/`，与钩子的 cwd 一致；写失败只记日志，
 * 不影响标题状态。</p>
 */
async function writeTitleCache($: EngineInterface, title: string): Promise<void> {
  try {
    const sessionId = (await $.session.id()).replace(/[^A-Za-z0-9_-]/g, '')
    if (!sessionId || !title) return
    await $.fs.write(
      `.usage-title-cache/${sessionId}.json`,
      JSON.stringify({ title, updatedAt: Date.now() }),
    )
  } catch (error) {
    $.ui.log(`usage-toolbar: 写标题缓存失败 ${String(error)}`, { to: 'debug' })
  }
}

/** 判断跨会话存储里的一项是否仍是标题里程碑形状。 */
function isTitleMilestone(value: unknown): value is TitleMilestone {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Partial<TitleMilestone>
  return (
    typeof item.at === 'number' &&
    typeof item.title === 'string' &&
    (item.kind === 'first' || item.kind === 'refresh')
  )
}

/**
 * 追加一条标题里程碑并写入跨会话存储。
 *
 * <p>内存与存储同时更新：面板读内存立即重绘；存储按会话保存，应用重启后由
 * loadTitleHistory 恢复。只保留最近 50 条，并按会话数裁剪 $.store 中的副本。</p>
 */
async function appendTitleMilestone($: EngineInterface, entry: TitleMilestone): Promise<void> {
  let saved: TitleMilestone[] = []
  await update($, titleHistory, list => {
    saved = [...list, entry].slice(-TITLE_MILESTONE_LIMIT)
    return saved
  })
  $.ui.invalidate('ui.render')
  try {
    const sessionId = await $.session.id()
    await $.store.set(`${TITLE_HISTORY_STORE_KEY}:${sessionId}`, saved)
    const keys = (await $.store.keys()).filter(key =>
      key.startsWith(`${TITLE_HISTORY_STORE_KEY}:`),
    )
    const currentKey = `${TITLE_HISTORY_STORE_KEY}:${sessionId}`
    const others = keys.filter(key => key !== currentKey)
    const kept = new Set(others.slice(-(TITLE_HISTORY_STORE_KEEP - 1)))
    for (const key of others) {
      if (!kept.has(key)) await $.store.delete(key)
    }
  } catch (error) {
    $.ui.log(`usage-toolbar: 保存标题里程碑失败 ${String(error)}`, { to: 'debug' })
  }
}

/**
 * 会话开始时恢复本会话的标题里程碑。
 *
 * <p>内存已有记录时跳过（热重载保留状态）；否则从 $.store 按会话 id 读取，
 * 过滤掉旧形状无效的条目。</p>
 */
async function loadTitleHistory($: EngineInterface): Promise<void> {
  try {
    if ((await read($, titleHistory)).length > 0) return
    const sessionId = await $.session.id()
    const stored = await $.store.get(`${TITLE_HISTORY_STORE_KEY}:${sessionId}`)
    if (!Array.isArray(stored)) return
    const valid = stored.filter(isTitleMilestone).slice(-TITLE_MILESTONE_LIMIT)
    if (valid.length === 0) return
    await update($, titleHistory, () => valid)
  } catch (error) {
    $.ui.log(`usage-toolbar: 读取标题里程碑失败 ${String(error)}`, { to: 'debug' })
  }
}

/**
 * 读取设置钩子上次实际写入的标题。
 *
 * <p>钩子在读完缓存后把 appliedTitle 写回同一个文件；面板用它区分最新一条
 * 里程碑是「当前」还是「待应用」。文件读不到（首次提交前、或工作区不可读）时
 * 返回 null，视为尚未应用。</p>
 */
async function readAppliedTitle($: EngineInterface): Promise<string | null> {
  try {
    const sessionId = (await $.session.id()).replace(/[^A-Za-z0-9_-]/g, '')
    if (!sessionId) return null
    const cwd = await $.session.cwd()
    const raw = await $.fs.read(`${cwd}/.usage-title-cache/${sessionId}.json`)
    const parsed = JSON.parse(raw) as { appliedTitle?: unknown }
    return typeof parsed.appliedTitle === 'string' ? parsed.appliedTitle : null
  } catch {
    return null
  }
}

/**
 * 轮次结束后安排一次后台刷新。
 *
 * <p>只处理主会话（调用方已过滤子代理）。尚未生成过摘要时每轮都补一次；已有摘要时
 * 按配置的刷新间隔跳过。同一时间只允许一个提炼任务，连续轮次不会叠加模型调用。</p>
 */
function scheduleTitleRefresh($: EngineInterface, turns: number): void {
  if (!autoSessionTitle || titleRefreshTask) return
  titleRefreshTask = (async () => {
    try {
      const current = await read($, titleState)
      // 第一轮结束必定刷新一次：首轮标题只看到第一条消息，需要结合首个回复校正；
      // 之后按配置间隔刷新，避免每轮都付一次模型调用。
      if (current?.body && turns !== 1 && turns % titleRefreshTurns !== 0) return
      await refreshSessionTitle($, turns)
    } catch (error) {
      $.ui.log(`usage-toolbar: 标题刷新失败 ${String(error)}`, { to: 'debug' })
    } finally {
      titleRefreshTask = null
    }
  })()
}

/**
 * 注册会话标题相关的经典钩子（兼容路径）。
 *
 * <p>桌面宿主目前不会把 mod 的 classic.UserPromptSubmit 结果交给标题同步，
 * 实际写入由插件自带的标准设置钩子 hooks/title-command.js 完成：后台刷新把标题
 * 写到工作区缓存，设置钩子在用户提交消息时输出 sessionTitle。这里保留经典钩子，
 * 在宿主支持时可以让标题更早写入，不依赖缓存文件。</p>
 */
function registerTitleHooks(on: On): void {
  on('classic.UserPromptSubmit', async ($, e, next) => {
    const result = await next(e)
    if (!autoSessionTitle) return result

    const promptText = (e.prompt ?? '').trim()
    if (!promptText) return result

    try {
      const now = await $.clock.now()
      const previous = await read($, titleState)
      const currentTitle = (e.session_title ?? '').trim()
      const prefix = previous?.prefix || titlePrefixOf(currentTitle) || titleDatePrefix(now)
      // 插件热重载或恢复会话时，当前消息并不是会话首条消息；此时以最近对话为准，
      // 不能把它当作“会话首条消息”锚点，否则标题会只反映最后一条指令。
      const turns = await $.session.turns()
      const isOpening = turns === 0 && previous === null
      const firstPrompt = previous?.firstPrompt || (isOpening ? compactTitleMessage(promptText) : undefined)

      let body = previous?.body ?? ''
      let draft: TitleDraft | null = null
      if (!body && previous === null && !promptText.startsWith('/')) {
        // 只在会话第一条消息上同步提炼：此时没有历史对话可读，只用这条消息让标题
        // 开局即出现。热重载或恢复会话时补读最近对话，避免只用当前消息。
        // 首条提炼失败后不再阻塞后续提交，交给轮次结束后的后台刷新。
        const rows = isOpening ? [] : await $.session.messages({ last: TITLE_CONTEXT_MESSAGES })
        const prompt = buildTitlePrompt(
          Array.isArray(rows) ? lastTitleRounds(titleTextRows(rows), TITLE_CONTEXT_ROUNDS) : [],
          firstPrompt,
        )
        draft = await requestTitleBody($, prompt)
        body = draft?.body ?? ''
      }
      if (!body) {
        // 没有摘要也要保存首条消息与日期前缀，供下一轮刷新使用。
        await update($, titleState, value => ({
          prefix,
          body: '',
          title: '',
          generatedAt: value?.generatedAt ?? 0,
          firstPrompt,
        }))
        return result
      }

      const title = composeSessionTitle(prefix, body)
      if (draft) {
        const history = await read($, titleHistory)
        const last = history[history.length - 1]
        if (last?.title !== title) {
          await appendTitleMilestone($, {
            at: now,
            kind: 'first',
            title,
            previous: last?.title,
            turn: Math.max(1, turns),
            model: draft.model,
            durationMs: draft.durationMs,
          })
        }
      }
      await update($, titleState, () => ({
        prefix,
        body,
        title,
        generatedAt: now,
        firstPrompt,
      }))
      await writeTitleCache($, title)
      // 宿主支持经典钩子时，标题在提交时直接写入；否则由设置钩子读取缓存写入。
      return { ...result, sessionTitle: title }
    } catch (error) {
      // 标题是附加能力：提炼或状态写入失败时放行原提交，不影响用户消息进入会话。
      $.ui.log(`usage-toolbar: 会话标题写入失败 ${String(error)}`, { to: 'debug' })
      return result
    }
  })
}

function emptyAgent(): AgentTotals {
  return {
    requests: 0,
    turns: 0,
    genMs: 0,
    genPureMs: 0,
    outputTokens: 0,
    inputTokens: 0,
    cacheReadTokens: 0,
    cacheCreationTokens: 0,
    lastSeenAt: 0,
  }
}

/** 主循环请求计数：requests 加一，并按模型累计请求数。 */
function addRequest(byModel: SessionTotals['byModel'], model: string): SessionTotals['byModel'] {
  const key = model || 'unknown'
  const prev = byModel[key] ?? {
    inputTokens: 0,
    outputTokens: 0,
    requests: 0,
    genMs: 0,
    genPureMs: 0,
    cacheReadTokens: 0,
    cacheCreationTokens: 0,
  }
  return { ...byModel, [key]: { ...prev, requests: prev.requests + 1 } }
}

/** 主循环轮次汇总：把一轮的真实用量并入会话累计与模型明细。 */
function addRoundTotals(current: SessionTotals, round: UsageRound): SessionTotals {
  const key = round.model || 'unknown'
  const pureMs = genPureOf(round)
  const prev = current.byModel[key] ?? {
    inputTokens: 0,
    outputTokens: 0,
    requests: 0,
    genMs: 0,
    genPureMs: 0,
    cacheReadTokens: 0,
    cacheCreationTokens: 0,
  }
  return {
    ...current,
    inputTokens: current.inputTokens + round.inputTokens,
    outputTokens: current.outputTokens + round.outputTokens,
    cacheReadTokens: current.cacheReadTokens + round.cacheReadTokens,
    cacheCreationTokens: current.cacheCreationTokens + round.cacheCreationTokens,
    turns: current.turns + 1,
    genMs: current.genMs + round.genMs,
    // 纯生成耗时是速度的唯一分母；旧累计没有该字段时从 0 起算。
    genPureMs: (current.genPureMs ?? 0) + pureMs,
    ttftTotalMs: current.ttftTotalMs + (round.ttftMs ?? 0),
    ttftCount: current.ttftCount + (round.ttftMs === null ? 0 : 1),
    byModel: {
      ...current.byModel,
      [key]: {
        inputTokens: prev.inputTokens + round.inputTokens,
        outputTokens: prev.outputTokens + round.outputTokens,
        requests: prev.requests,
        genMs: prev.genMs + round.genMs,
        genPureMs: (prev.genPureMs ?? 0) + pureMs,
        // 热重载保留的旧形状没有按模型的缓存字段，按 0 起算。
        cacheReadTokens: (prev.cacheReadTokens ?? 0) + round.cacheReadTokens,
        cacheCreationTokens: (prev.cacheCreationTokens ?? 0) + round.cacheCreationTokens,
      },
    },
  }
}

/**
 * 刷新输入框下方的状态行。
 *
 * <p>数据来源：会话累计来自 state，上下文占比来自官方 $.session.usage()。
 * 读取失败时按「无读数」处理，清空上下文缓存并写日志，不阻断对话。</p>
 *
 * <p>会话压缩后，宿主在新窗口产生第一次响应前不提供上下文读数；压缩完成时必须调用本函数，
 * 否则状态行会继续显示压缩前的百分比。</p>
 */
async function refreshStatus($: EngineInterface): Promise<void> {
  const current = await read($, totals)
  const list = await read($, rounds)
  let contextPercent: number | null = null

  try {
    const usage = await $.session.usage()
    contextPercent = usage.context.percent ?? null
  } catch (error) {
    $.ui.log(`usage-toolbar: 读取会话用量失败 ${String(error)}`)
  }

  const last = list.length > 0 ? (list[list.length - 1] ?? null) : null
  const lastTps = last ? tpsOfRound(last) : null
  statusCache.sessionTokens = current.outputTokens
  statusCache.contextPercent = contextPercent
  statusCache.lastTps = lastTps
  $.ui.status(statusText(null, last?.outputTokens ?? 0, current.outputTokens, contextPercent, false))
}

/** 注册用量采集相关的事件钩子。 */
function registerCollectors(on: On): void {
  // 提交前增强：以 ++ 或「增强：」开头的普通消息在回合开始前改写，第一条消息也能用。
  // 斜杠命令、用户不可见的 meta prompt 和空草稿直接放行；增强失败时按原文提交。
  on('prompt.submit', async ($, e, next) => {
    const prefix = SUBMIT_ENHANCE_PREFIXES.find(item => e.text.startsWith(item))
    if (e.command || e.isMeta || !prefix) return next(e)
    const original = e.text.slice(prefix.length).trim()
    if (!original) return next(e)

    $.ui.status('✦ 正在增强提示词…')
    const enhanced = await enhanceForSubmit($, original)
    if (enhanced === null) return next(e)
    return next({ ...e, text: enhanced })
  })

  // 子代理启动：记录所属 workflow run 与序号，供代理页按运行分组、按时间倒序展示。
  // 这是门控 hook（可改写 prompt/model、可拒绝），必须先放行 next(e)；
  // 记录失败只写调试日志，不影响子代理启动。
  on('agent.spawn', async ($, e, next) => {
    const result = await next(e)
    const agentId = result?.agentId
    if (agentId === undefined) return result
    try {
      const now = await $.clock.now()
      await update($, agentTotals, maps => {
        const prev = maps[agentId] ?? emptyAgent()
        return {
          ...maps,
          [agentId]: {
            ...prev,
            lastSeenAt: now,
            workflowRunId: e.workflow?.runId ?? prev.workflowRunId,
            workflowIndex: e.workflow?.agentIndex ?? prev.workflowIndex,
            spawnDescription: e.description || prev.spawnDescription,
          },
        }
      })
      $.ui.log(
        `usage-toolbar: agent.spawn 已记录 agent=${agentId} run=${e.workflow?.runId ?? '-'} index=${e.workflow?.agentIndex ?? '-'}`,
        { to: 'debug' },
      )
    } catch (error) {
      $.ui.log(`usage-toolbar: agent.spawn 记录分组失败 ${String(error)}`, { to: 'debug' })
    }
    return result
  })

  // 轮次开始：记录起点，供 TTFT 与纯生成耗时使用。
  on('turn.start', async ($, e, next) => {
    const startedAt = await $.clock.now()
    pending.set(e.turnId, {
      startedAt,
      genMs: 0,
      genPureMs: 0,
      ttftMs: null,
      model: '',
      agentId: e.agentId,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheCreationTokens: 0,
    })

    // 主循环开始一轮：启动语录轮播；子代理的轮次不覆盖主会话提示。
    if (e.agentId === undefined) {
      await update($, ticker, () => ({
        phrase: TICKER_PHRASES[0] ?? '',
        index: 0,
        startedAt,
        isWorking: true,
        frame: 0,
      }))
      // 新一轮开始先把上一轮速率清掉，避免被误读成当前实时值。
      $.ui.status(statusText(null, 0, statusCache.sessionTokens, statusCache.contextPercent, true))
    }

    return next(e)
  })

  // 模型请求流：逐块采样 TTFT 与实时速度，结束时记录每步真实用量。
  // 统计失败只写日志，绝不阻断或丢弃流式块。
  on('turn.step', async function* ($, e, next) {
    const startedAt = await $.clock.now()
    let firstTextAt: number | null = null
    let firstOutputAt: number | null = null
    // 最后一个非空输出块的到达时间：纯生成窗口的终点，比「流结束」更接近末 token。
    let lastOutputAt: number | null = null
    let stepChars = 0
    let lastFlushAt = 0
    // 实时速率的滑动窗口采样：只保留窗口内的点，外加窗口外最近一个作基线。
    const samples: RateSample[] = []
    const turn = pending.get(e.turnId)
    if (turn && e.model) turn.model = e.model

    // 请求计数：主循环与子代理分开累计，供面板显示请求次数。
    if (e.agentId === undefined) {
      await update($, totals, current => ({
        ...current,
        requests: current.requests + 1,
        byModel: addRequest(current.byModel, e.model),
      }))
    } else {
      const agentId = e.agentId
      // 记录最后一次活动时间：代理页按时间倒序排列，最新的子代理排在最前。
      const seenAt = await $.clock.now()
      await update($, agentTotals, maps => {
        const prev = maps[agentId] ?? emptyAgent()
        return { ...maps, [agentId]: { ...prev, requests: prev.requests + 1, lastSeenAt: seenAt } }
      })
    }

    const stream = next(e)
    for await (const chunk of stream) {
      try {
        if (chunk.kind === 'text' || chunk.kind === 'thinking' || chunk.kind === 'input') {
          // TTFT 只由可见文本或思考的首块决定，工具参数不参与首字延迟。
          if (chunk.kind !== 'input' && firstTextAt === null) {
            const arrivedAt = await $.clock.now()
            firstTextAt = arrivedAt
            if (turn && turn.ttftMs === null) turn.ttftMs = arrivedAt - startedAt
          }

          // 文本、思考与工具参数 JSON 都是模型输出，统一计入实时字符；
          // 面板速度用 output_tokens，含这三类，实时值与面板口径保持一致。
          // 三个分支分别取值，不依赖联合类型在条件表达式中的窄化，兼容宿主编译器。
          let piece = ''
          if (chunk.kind === 'text') {
            piece = chunk.text
          } else if (chunk.kind === 'thinking') {
            piece = chunk.text
          } else {
            piece = chunk.json
          }
          stepChars += piece.length
          const now = await $.clock.now()
          // 速率分母从首个输出块到达时起算，与分子覆盖同一段 token 产出区间，不含首字前的等待。
          if (firstOutputAt === null) firstOutputAt = now
          // 记录最后一个有内容的输出块，作为纯生成窗口的终点；空块不携带 token，跳过。
          if (piece.length > 0) {
            lastOutputAt = now
            samples.push({ at: now, chars: stepChars })
            // 只保留窗口内的采样，外加窗口外最近一个作基线。
            while (samples.length > 2 && (samples[1]?.at ?? now) < now - RATE_WINDOW_MS) samples.shift()
          }
          // 按时间节流：首个输出块（lastFlushAt 为 0）立即刷新，之后每 500 毫秒最多一次。
          if (now - lastFlushAt >= STATUS_FLUSH_MS) {
            lastFlushAt = now
            // 实时速率 = 滑动窗口字符增量 ÷ 窗口跨度 ÷ 每 token 字符数。比例由最近完成
            // 请求校准，首个请求期间用默认值；不再用「首块至今」的累计平均。
            const charRate = windowRate(samples, now, stepChars)
            const tps = charRate === null ? null : charRate / charsPerTokenNow()
            // 本轮 = 已完成步骤的真实 output_tokens + 当前步骤的估算值。
            const roundTokens = (turn?.outputTokens ?? 0) + Math.round(stepChars / charsPerTokenNow())
            statusCache.lastTps = tps
            $.ui.status(
              statusText(tps, roundTokens, statusCache.sessionTokens, statusCache.contextPercent, true),
            )
          }
        } else if (chunk.kind === 'stop') {
          const endedAt = await $.clock.now()
          // 纯生成窗口：首个输出块到最后一个有内容的输出块，排除首字等待与收尾延迟。
          // 轮级、请求级与状态行共用这一个值，速度口径不再分叉。
          const stepPureMs = Math.max(0, (lastOutputAt ?? endedAt) - (firstOutputAt ?? startedAt))
          if (turn) {
            turn.genMs += endedAt - startedAt
            turn.genPureMs += stepPureMs
            if (chunk.usage) {
              turn.model = chunk.usage.model || turn.model
              turn.inputTokens += chunk.usage.input_tokens
              turn.outputTokens += chunk.usage.output_tokens
              turn.cacheReadTokens += chunk.usage.cache_read_input_tokens
              turn.cacheCreationTokens += chunk.usage.cache_creation_input_tokens
            }
          }

          // 请求级读数：宽面板按请求展示速度，这里把每个 step 的用量与耗时单独记一条。
          // 只记主会话请求；子代理请求由 agentTotals 单独统计，不进入请求窗口。
          // usage 缺失（第三方网关常见）时按字符估算输出 token；轮级在同样场景改用整轮
          // usage 或 0，两者可能有偏差，请求级以估算保证图上不出现空洞。
          if (e.agentId === undefined) {
            const usage = chunk.usage
            // 用本次请求的真实输出校准字符→token 比例，供下一轮实时估算使用。
            // 样本太小时比例不可靠，跳过；比例落在合理区间外时同样不改。
            if (usage && usage.output_tokens >= CALIB_MIN_TOKENS && stepChars > 0) {
              const ratio = stepChars / usage.output_tokens
              if (ratio >= 0.5 && ratio <= 8) charsPerToken = ratio
            }
            const request: UsageRequest = {
              turnId: e.turnId,
              index: e.index,
              model: usage?.model || e.model,
              inputTokens: usage?.input_tokens ?? 0,
              outputTokens: usage?.output_tokens ?? Math.round(stepChars / charsPerTokenNow()),
              cacheReadTokens: usage?.cache_read_input_tokens ?? 0,
              cacheCreationTokens: usage?.cache_creation_input_tokens ?? 0,
              genMs: endedAt - startedAt,
              genPureMs: stepPureMs,
              ttftMs: firstTextAt === null ? null : firstTextAt - startedAt,
              startedAt,
            }
            try {
              await update($, requests, list => [...list, request].slice(-REQUEST_KEEP))
            } catch (error) {
              $.ui.log(`usage-toolbar: 记录请求级用量失败 turn=${e.turnId} ${String(error)}`, {
                to: 'debug',
              })
            }
          }

          // 子代理每个请求结束就把本轮上报的模型写入累计，不必等 turn.complete：
          // 中断的轮次也能显示模型，代理页「未知模型」的窗口从整轮缩短到首个请求。
          if (e.agentId !== undefined && chunk.usage?.model) {
            const agentId = e.agentId
            const model = chunk.usage.model
            await update($, agentTotals, maps => {
              const prev = maps[agentId] ?? emptyAgent()
              if (prev.model === model) return maps
              return { ...maps, [agentId]: { ...prev, model } }
            })
          }

          // 每次响应结束后重读宿主读数：压缩后新窗口的第一次响应一回来，上下文占比即可用，
          // 不必等到整轮结束才恢复状态行；子代理请求不改变主会话窗口，跳过。
          if (e.agentId === undefined) {
            try {
              const usage = await $.session.usage()
              statusCache.contextPercent = usage.context.percent ?? null
            } catch (error) {
              $.ui.log(
                `usage-toolbar: turn.step 结束刷新上下文失败 turn=${e.turnId} ${String(error)}`,
                { to: 'debug' },
              )
            }
            // 面板是拉取式绘制：state 写入不会自动重绘，须显式失效才会重读宿主读数。
            $.ui.invalidate('ui.render')
          }

          // 每步结束时把最终值推给状态行与实时快照；分母同样从首个输出块起算。
          // 宿主已给出真实 output_tokens 时用它覆盖字符估算，状态行与面板请求统计
          // 才收敛到同一口径；usage 缺失时才退回估算。
          // 分母止于最后一个有内容的输出块，而不是流结束：stop 事件比末 token 晚到，
          // 用它会低估速度。
          const elapsed = (lastOutputAt ?? endedAt) - (firstOutputAt ?? startedAt)
          const finalTokens = chunk.usage ? chunk.usage.output_tokens : stepChars / charsPerTokenNow()
          const finalTps = elapsed > 0 && finalTokens > 0 ? finalTokens / (elapsed / 1000) : null
          if (finalTps !== null) {
            // usage 已并入 turn.outputTokens 时不再重复加估算；usage 缺失时才用估算补齐。
            const roundTokens = turn
              ? turn.outputTokens + (chunk.usage ? 0 : Math.round(stepChars / charsPerTokenNow()))
              : Math.round(stepChars / charsPerTokenNow())
            statusCache.lastTps = finalTps
            $.ui.status(
              statusText(finalTps, roundTokens, statusCache.sessionTokens, statusCache.contextPercent, true),
            )
          }
        }
      } catch (error) {
        $.ui.log(`usage-toolbar: turn.step 统计失败 ${String(error)}`)
      }

      yield chunk
    }

    return await stream.result
  })

  // 轮次结束：归一化本轮用量，主循环并入会话累计，子代理独立累计。
  on('turn.complete', async ($, e, next) => {
    const endedAt = await $.clock.now()
    const turn = pending.get(e.turnId)
    pending.delete(e.turnId)
    const usage = e.usage
    const round: UsageRound = {
      turnId: e.turnId,
      model: usage?.model ?? turn?.model ?? 'unknown',
      inputTokens: usage?.input_tokens ?? turn?.inputTokens ?? 0,
      outputTokens: usage?.output_tokens ?? turn?.outputTokens ?? 0,
      cacheReadTokens: usage?.cache_read_input_tokens ?? turn?.cacheReadTokens ?? 0,
      cacheCreationTokens: usage?.cache_creation_input_tokens ?? turn?.cacheCreationTokens ?? 0,
      durationMs: e.durationMs,
      genMs: turn?.genMs ?? e.durationMs,
      // 热重载丢失进行中的 turn 时没有纯生成窗口，留空让读取端回退到 genMs。
      genPureMs: turn ? turn.genPureMs : undefined,
      ttftMs: turn?.ttftMs ?? null,
      startedAt: turn?.startedAt ?? endedAt - e.durationMs,
    }

    try {
      if (e.agentId === undefined) {
        // 宿主在 /rewind 后会重建会话级 state；先按库回填再追加本轮，
        // 否则本轮会成为唯一一条记录，面板与累计都只剩这一轮。
        await ensureSessionRestored($)
        await update($, rounds, list => [...list, round].slice(-100))
        await update($, totals, current => addRoundTotals(current, round))
        // 标题刷新在后台进行，不等待模型返回：本轮统计与状态行照常收尾，
        // 提炼结果由下一次提交消息时的经典钩子写入。
        const sessionTotals = await read($, totals)
        scheduleTitleRefresh($, sessionTotals.turns)
        await update($, ticker, () => null)
        await refreshStatus($)
        queueHistorySave($)
        // 轮次状态写入同样不会自动重绘面板，显式失效让面板展示本轮最终值。
        $.ui.invalidate('ui.render')
      } else {
        const agentId = e.agentId
        // 子代理按 agentId 独立累计：输入与缓存字段来自本轮的宿主 usage，
        // 旧快照没有这些字段时按 0 相加，避免 undefined 参与运算产生 NaN；
        // 模型记录本轮实际应答的模型，宿主未报模型时保留上一次的值。
        await update($, agentTotals, maps => {
          const prev = maps[agentId] ?? emptyAgent()
          return {
            ...maps,
            [agentId]: {
              requests: prev.requests,
              turns: prev.turns + 1,
              genMs: prev.genMs + round.genMs,
              genPureMs: (prev.genPureMs ?? 0) + genPureOf(round),
              outputTokens: prev.outputTokens + round.outputTokens,
              inputTokens: (prev.inputTokens ?? 0) + round.inputTokens,
              cacheReadTokens: (prev.cacheReadTokens ?? 0) + round.cacheReadTokens,
              cacheCreationTokens: (prev.cacheCreationTokens ?? 0) + round.cacheCreationTokens,
              model: round.model === 'unknown' ? prev.model : round.model,
              lastSeenAt: endedAt,
            },
          }
        })
      }
    } catch (error) {
      $.ui.log(`usage-toolbar: turn.complete 统计失败 ${String(error)}`)
    }

    return next(e)
  })
}

// ---------------------------------------------------------------------------
// 提示词增强
// ---------------------------------------------------------------------------

/**
 * 输入框按钮与提交前前缀共用的系统提示词。
 *
 * <p>两条入口使用同一份指令，避免同一段草稿在「点按钮」和「加前缀提交」下得到
 * 不同风格的改写。文本只允许语言层面的收紧：禁止模型新增需求、扩展范围或替用户
 * 做业务决策，原文的业务约束必须原样保留。</p>
 *
 * <p>定位信息（分支名、路径、类名、编号、代码标识符等）单独列为不可改动项：实测
 * 低 effort 下模型会把这类内容当作可压缩的附加信息整段删除，导致增强后的提示词
 * 丢掉后续排查所需的分支与路径。末尾的输出前自检要求模型先比对信息点再输出，
 * 弥补负向约束在轻量模型上遵守率不足的问题。</p>
 */
const ENHANCE_SYSTEM_PROMPT = `你是一个提示词增强器。你的唯一职责是：在不改变、不扩展、不新增任何业务需求的前提下，把用户输入的提示词改写得更清晰、更结构化、更可执行。
【禁止事项】（硬约束）
1. 不得新增任何业务目标、场景、角色设定、功能点、数据字段、输出样例要求。
2. 不得扩展需求范围（如把"写摘要"扩成"写摘要并做情感分析"）。
3. 不得替用户做业务决策（如自行选定目标读者、自行规定字数、自行增加验收标准）。
4. 不得删除、压缩或概括原文中的任何信息点。路径、分支名、文件名、类名、方法名、编号、日期、版本号、代码标识符、链接、数字、专有名词都属于定位信息，必须原样逐字保留，不得改写、合并、省略或用同义词替换。
5. 若某约束表述模糊，只能保留原意并标注"原文模糊，未改动"。
6. 若原文已足够清晰，允许原样返回，不得为改而改。
7. 即使原文是一个问句或请求解答的问题，也只改写它的表述方式，禁止作答、解释或补充知识。
【允许的增强动作】（白名单）
- 修正语法、错别字、标点。
- 拆分长句、调整语序、调整段落层级，使逻辑更清晰；信息点数量不得减少。
- 将隐含结构显式化（如把并列项改为分条列出），但不得新增条目。
- 统一术语表述（同义词归并），不改变含义。
- 补充格式说明（如"输出为 Markdown 列表"）仅当原文已有该意图时。
【输出前自检】
输出前逐项核对：原文的每个信息点（问题、时间、分支、路径、编号、代码标识等）是否都出现在结果中。缺任何一项必须补回，再输出。`

/**
 * 构造增强调用的 user prompt：用边界标记包住原文，并再声明一次「只改写、不作答」。
 *
 * <p>只靠 system prompt 时，模型遇到疑问句原文（如「X 是这样吗？」）会把改写任务
 * 理解为解答问题，产出一段回答；这条回答随后被写回输入框，等于替用户答完了问题。
 * user 侧再给一次边界与禁止项，让模型稳定区分「待改写的对象」与「待回答的问题」。
 * 原文本身不在这里做任何改动，只作为被包裹的内容传出。</p>
 */
function enhanceUserPrompt(original: string): string {
  return `请只改写下面 <待改写> 内的提示词，不要回答其中的任何问题，不要补充解释或知识，只输出改写后的提示词本身。\n\n<待改写>\n${original}\n</待改写>`
}

/** 从跨会话存储恢复增强记录；旧形状或损坏数据被忽略。 */
async function loadRecords($: EngineInterface): Promise<void> {
  try {
    const stored = await $.store.get(ENHANCE_STORE_KEY)
    if (!Array.isArray(stored)) return

    const records = stored.filter((item): item is EnhanceRecord => {
      const candidate = item as Partial<EnhanceRecord> | null
      return (
        typeof candidate === 'object' &&
        candidate !== null &&
        typeof candidate.id === 'string' &&
        typeof candidate.original === 'string' &&
        typeof candidate.enhanced === 'string'
      )
    })

    await update($, enhanceRecords, () => records.slice(0, RECORD_LIMIT))
  } catch (error) {
    $.ui.log(`usage-toolbar: 读取增强记录失败 ${String(error)}`)
  }
}

/** SQLite 存储脚本的命令执行封装：优先 python，回退 python3。 */
async function runUsageStore(
  $: EngineInterface,
  args: string[],
  stdin?: string,
): Promise<{ stdout: string; stderr: string }> {
  const script = `${$.plugin.root}/scripts/usage_store.py`
  const commands = [
    ['python', script, ...args],
    ['python3', script, ...args],
  ]
  let lastError = ''

  for (const argv of commands) {
    try {
      const result = await $.process.run(argv, { stdin, timeoutMs: 15000 })
      if (result.exitCode === 0) return { stdout: result.stdout, stderr: result.stderr }
      lastError = result.stderr || `exit ${result.exitCode}`
    } catch (error) {
      lastError = String(error)
    }
  }

  throw new Error(lastError || 'python not found')
}

/**
 * 读取本地历史快照，只用于回填当前会话的统计。
 *
 * <p>数据来源有两处：SQLite 的最近会话，以及 $.store 里按会话分 key 的快照。
 * 后者既承接旧版本写过的单 key 快照，也覆盖 SQLite 写入失败的会话；两处结果
 * 按会话 id 去重后交给回填，其他会话的数据仅在内存中短暂参与匹配。</p>
 */
async function loadHistory($: EngineInterface): Promise<void> {
  const entries: HistoryEntry[] = []

  try {
    const result = await runUsageStore($, ['load', '20'])
    const parsed = JSON.parse(result.stdout.trim()) as HistoryEntry[]
    if (Array.isArray(parsed)) entries.push(...parsed)
  } catch (error) {
    $.ui.log(`usage-toolbar: 读取 SQLite 历史失败 ${String(error)}`)
  }

  // SQLite 不可用或该会话只在快照里时，仍能从这里回填；旧单 key 快照也落在
  // 同一前缀下，一并读取。同一会话以 SQLite 的记录为准，跳过重复快照。
  try {
    for (const key of await $.store.keys()) {
      if (key !== HISTORY_STORE_KEY && !key.startsWith(`${HISTORY_STORE_KEY}:`)) continue
      const stored = (await $.store.get(key)) as HistoryEntry | null
      if (!stored || !Array.isArray(stored.rounds) || !stored.sessionId) continue
      if (entries.some(item => item.sessionId === stored.sessionId)) continue
      entries.push(stored)
    }
  } catch (error) {
    $.ui.log(`usage-toolbar: 读取本地历史回退失败 ${String(error)}`)
  }

  await restoreSessionStats($, entries)
}

/** 某个会话的本地快照 key；旧版本只写过不带后缀的单 key。 */
function historyStoreKey(sessionId: string): string {
  return `${HISTORY_STORE_KEY}:${sessionId}`
}

/**
 * 限制本地快照数量：按写入顺序保留最近若干条，删除更早的会话快照。
 *
 * <p>快照按会话分 key 后不再互相覆盖，但 $.store 是所有会话共享的 4 MiB 空间，
 * 必须限制总量。keys() 按插入顺序返回，当前会话刚写入、位于末尾，不会被删。</p>
 */
async function pruneHistorySnapshots($: EngineInterface, sessionId: string): Promise<void> {
  const keys = (await $.store.keys()).filter(
    key => key === HISTORY_STORE_KEY || key.startsWith(`${HISTORY_STORE_KEY}:`),
  )
  const currentKey = historyStoreKey(sessionId)
  const others = keys.filter(key => key !== currentKey)
  // 当前会话刚写入，优先保留；其余按插入顺序保留最新的若干条。
  const kept = new Set(others.slice(-(HISTORY_STORE_KEEP - 1)))
  for (const key of others) {
    if (kept.has(key)) continue
    await $.store.delete(key)
  }
}

/**
 * 从 SQLite 历史回填当前会话的内存统计。
 *
 * <p>数据来源：loadHistory 已读到的会话条目。宿主 {@code $.state} 只保证热重载后保留，
 * 应用重启或插件重装后会被重建，而面板直接读内存状态，重置后已有轮次会显示为空。</p>
 *
 * <p>以 rounds 表为准而不是 sessions 行的累计：sessions 行每次保存都用当时的内存快照
 * 覆盖，被重置过的会话累计会失真；rounds 表按 turn_id 累积，保留完整轮次。</p>
 *
 * <p>轮次、请求与代理计数分开判断：各自为空时才从快照恢复，热重载保留了状态时不重复
 * 计数。请求级读数随会话落库，宽面板重启后才不用从零积累；代理计数没有宿主侧的重建
 * 来源（工作流子代理不在 {@code $.agent.list()} 中），必须随会话快照持久化。</p>
 */
async function restoreSessionStats(
  $: EngineInterface,
  entries: HistoryEntry[] | null,
): Promise<void> {
  try {
    const [existingRounds, existingAgents, existingRequests] = await Promise.all([
      read($, rounds),
      read($, agentTotals),
      read($, requests),
    ])
    const needsRounds = existingRounds.length === 0
    const needsAgents = Object.keys(existingAgents).length === 0
    // 请求级读数单独判断：重启后它可能比轮次更晚恢复，不能只看轮次是否为空。
    const needsRequests = existingRequests.length === 0
    if (!needsRounds && !needsAgents && !needsRequests) return
    if (!entries || entries.length === 0) return

    let sessionId: string
    try {
      sessionId = await $.session.id()
    } catch (error) {
      $.ui.log(`usage-toolbar: 回填时读取会话 id 失败 ${String(error)}`)
      return
    }

    const entry = entries.find(item => item.sessionId === sessionId)
    if (!entry) return

    if (needsRounds && entry.rounds.length > 0) {
      const restored = totalsFromRounds(entry.rounds)
      await update($, rounds, () => entry.rounds.slice(-100))
      await update($, totals, () => restored)
      await refreshStatus($)
      $.ui.log(`usage-toolbar: 已从数据库回填当前会话 ${entry.rounds.length} 轮`)
    }

    // 请求级读数与轮次分开恢复：宽面板按请求展示，缺了它就只能回退轮级口径。
    if (needsRequests && entry.requests && entry.requests.length > 0) {
      await update($, requests, () => (entry.requests ?? []).slice(-REQUEST_KEEP))
      $.ui.log(`usage-toolbar: 已从数据库回填当前会话 ${entry.requests.length} 个请求`)
    }

    // 代理计数只存在快照里；重启后宿主名单无法重建工作流子代理与已回收的子代理。
    if (needsAgents && entry.agentTotals && Object.keys(entry.agentTotals).length > 0) {
      await update($, agentTotals, () => entry.agentTotals ?? {})
      $.ui.log(
        `usage-toolbar: 已回填当前会话 ${Object.keys(entry.agentTotals).length} 个代理的计数`,
        { to: 'debug' },
      )
    }
  } catch (error) {
    $.ui.log(`usage-toolbar: 回填当前会话统计失败 ${String(error)}`)
  }
}

/** 是否已排队一次空数据回填，避免同一次重绘重复触发。 */
let emptyRestoreQueued = false

/**
 * 渲染时发现内存统计为空，排队一次数据库回填。
 *
 * <p>宿主在 /rewind 后会重建会话级 {@code $.state}，而 rewind 没有对应的插件钩子；
 * 面板与状态行只读内存，不补这次回填就会一直显示空数据。渲染钩子内不允许写 state，
 * 因此用零延迟定时器推到下一帧；回填写入后，读取过该值的绘制会被宿主重绘。</p>
 */
function scheduleEmptyRestore(
  $: EngineInterface,
  list: UsageRound[],
  sum: SessionTotals,
): void {
  if (emptyRestoreQueued) return
  // 有轮次或已有累计说明内存状态完整，不需要回填。
  if (list.length > 0 || sum.turns > 0) return
  emptyRestoreQueued = true
  $.clock.after(0, () => {
    emptyRestoreQueued = false
    void ensureSessionRestored($)
  })
}

/**
 * 从轮次记录聚合会话累计。
 *
 * <p>rounds 表不保存每轮请求数，requests 无法精确还原，按轮数作为下限近似；
 * 这样保证「请求数 ≥ 轮数」，且模型明细的请求数之和与总数一致。</p>
 */
/** 空的会话累计；重置统计与状态恢复共用同一形状。 */
function emptyTotals(): SessionTotals {
  return {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheCreationTokens: 0,
    requests: 0,
    turns: 0,
    genMs: 0,
    genPureMs: 0,
    ttftTotalMs: 0,
    ttftCount: 0,
    byModel: {},
  }
}

function totalsFromRounds(list: UsageRound[]): SessionTotals {
  const result = emptyTotals()

  for (const round of list) {
    const key = round.model || 'unknown'
    const pureMs = genPureOf(round)
    const prev = result.byModel[key] ?? {
      inputTokens: 0,
      outputTokens: 0,
      requests: 0,
      genMs: 0,
      genPureMs: 0,
      cacheReadTokens: 0,
      cacheCreationTokens: 0,
    }
    result.inputTokens += round.inputTokens
    result.outputTokens += round.outputTokens
    result.cacheReadTokens += round.cacheReadTokens
    result.cacheCreationTokens += round.cacheCreationTokens
    result.requests += 1
    result.turns += 1
    result.genMs += round.genMs
    result.genPureMs = (result.genPureMs ?? 0) + pureMs
    result.ttftTotalMs += round.ttftMs ?? 0
    result.ttftCount += round.ttftMs === null ? 0 : 1
    result.byModel[key] = {
      inputTokens: prev.inputTokens + round.inputTokens,
      outputTokens: prev.outputTokens + round.outputTokens,
      requests: prev.requests + 1,
      genMs: prev.genMs + round.genMs,
      genPureMs: (prev.genPureMs ?? 0) + pureMs,
      cacheReadTokens: prev.cacheReadTokens + round.cacheReadTokens,
      cacheCreationTokens: prev.cacheCreationTokens + round.cacheCreationTokens,
    }
  }

  return result
}

/** 启动（或加入）历史加载；加载完成后当前会话的回填一起就绪。 */
function startHistoryLoad($: EngineInterface): Promise<void> {
  if (!historyTask) {
    historyTask = loadHistory($).finally(() => {
      historyTask = null
    })
  }
  return historyTask
}

/**
 * 确保当前会话的内存统计可用：内存为空时从 SQLite 回填。
 *
 * <p>面板与状态行都读内存状态，而宿主在应用重启或插件重装后会重建
 * {@code $.state}；打开面板前做一次惰性恢复，避免用户先看到空数据。</p>
 */
async function ensureSessionRestored($: EngineInterface): Promise<void> {
  try {
    if ((await read($, rounds)).length > 0) return
    // 重新读库而不是复用会话启动时的快照：会话期间每次轮次结束都会写库，
    // 启动时读到的历史条目可能缺少最近的轮次。
    await startHistoryLoad($)
  } catch (error) {
    $.ui.log(`usage-toolbar: 惰性恢复会话统计失败 ${String(error)}`)
  }
}

/**
 * 重置当前会话的统计：清空内存轮次与累计，并删除数据库中该会话的行。
 *
 * <p>内存与数据库必须一起清：saveHistory 每轮都把内存中的全部轮次写回数据库，
 * 只清库时旧数据会在下一次轮次结束时重新出现。只影响当前会话，其他会话的
 * 记录不动。</p>
 */
async function resetSessionStats($: EngineInterface): Promise<void> {
  let sessionId: string
  try {
    sessionId = await $.session.id()
  } catch (error) {
    $.ui.log(`usage-toolbar: 重置统计读取会话 id 失败 ${String(error)}`, { to: 'debug' })
    $.ui.toast('重置失败：读取会话 id 出错')
    return
  }

  await update($, rounds, () => [])
  // 请求级读数属于同一份会话统计，重置时一并清空，否则宽面板会留着已删除的旧请求。
  await update($, requests, () => [])
  await update($, totals, () => emptyTotals())
  await update($, agentTotals, () => ({}))
  // 内存已清空，界面立即收起确认态；后续删除数据库失败只提示，不回滚已清空的内存统计。
  await update($, resetConfirming, () => false)

  // 快照按会话分 key，只删本会话的；旧版本的单 key 快照先核对归属，避免误删其他会话。
  try {
    await $.store.delete(historyStoreKey(sessionId))
    const legacy = (await $.store.get(HISTORY_STORE_KEY)) as HistoryEntry | null
    if (legacy?.sessionId === sessionId) await $.store.delete(HISTORY_STORE_KEY)
  } catch (error) {
    $.ui.log(`usage-toolbar: 重置本地快照失败 ${String(error)}`, { to: 'debug' })
  }

  try {
    await runUsageStore($, ['delete', sessionId])
  } catch (error) {
    $.ui.log(`usage-toolbar: 删除数据库会话失败 ${String(error)}`, { to: 'debug' })
    $.ui.toast('内存统计已重置，但删除数据库记录失败')
  }

  await refreshStatus($)
  // 成功不往 transcript 写行：重置是用户主动发起的静默操作，面板数据清空即反馈。
  $.ui.log(`usage-toolbar: 已重置会话 ${sessionId} 的统计`, { to: 'debug' })
}

/**
 * 把当前会话的轮次、累计、费用与上下文写入本地 SQLite。
 *
 * <p>写入按会话 ID 区分，不并入其他会话统计。SQLite 失败时按会话分 key 写
 * $.store 快照作为回退，避免并行会话互相覆盖。</p>
 */
async function saveHistory($: EngineInterface): Promise<void> {
  let payload: HistoryEntry | null = null

  try {
    const sessionId = await $.session.id()
    const [list, current, agentMap, requestList] = await Promise.all([
      read($, rounds),
      read($, totals),
      read($, agentTotals),
      read($, requests),
    ])
    // 内存轮次为空时不写库：宿主在 /rewind 后会重建会话级 state，
    // 此时写回会把该会话的累计覆盖成 0，而轮次明细仍留在表里。
    if (list.length === 0) {
      $.ui.log(`usage-toolbar: 内存轮次为空，跳过一次历史写入 session=${sessionId}`, {
        to: 'debug',
      })
      return
    }

    let costUsd: number | undefined
    let contextPercent: number | undefined
    try {
      const usage = await $.session.usage()
      costUsd = usage.cost?.usd
      contextPercent = usage.context.percent
    } catch (error) {
      $.ui.log(`usage-toolbar: 读取历史费用失败 ${String(error)}`)
    }

    payload = {
      sessionId,
      totals: current,
      rounds: list.slice(-100),
      agentTotals: agentMap,
      // 请求级读数随会话落库：宽面板重启后要能回填，不能只留在会话状态里。
      requests: requestList.slice(-REQUEST_KEEP),
      costUsd,
      contextPercent,
      updatedAt: await $.clock.now(),
    }

    await runUsageStore($, ['save'], JSON.stringify(payload))
  } catch (error) {
    $.ui.log(`usage-toolbar: 保存 SQLite 历史失败 ${String(error)}`)
    if (payload) {
      try {
        await $.store.set(historyStoreKey(payload.sessionId), payload)
        await pruneHistorySnapshots($, payload.sessionId)
      } catch (storeError) {
        $.ui.log(`usage-toolbar: 保存历史回退失败 ${String(storeError)}`)
      }
    }
  }
}

/** 串行化后台保存，避免同一会话的并发 SQLite 写入互相覆盖。 */
let historySaving = false
let historyPending = false
/** 进行中的历史加载任务；并发调用复用同一个 Promise，避免重复读库。 */
let historyTask: Promise<void> | null = null

function queueHistorySave($: EngineInterface): void {
  if (historySaving) {
    historyPending = true
    return
  }

  historySaving = true
  void (async () => {
    try {
      await saveHistory($)
    } finally {
      historySaving = false
      if (historyPending) {
        historyPending = false
        queueHistorySave($)
      }
    }
  })()
}

/** 把模型调用失败原因翻译成用户可读文本。 */
function reasonText(reason: string): string {
  if (reason === 'api-error') return '接口错误'
  if (reason === 'empty-reply') return '模型未返回文本'
  if (reason === 'aborted') return '调用被中断'
  return reason
}

/**
 * 用当前会话模型改写输入框草稿。
 *
 * <p>数据来源：草稿来自 $.prompt.read()，模型来自 $.session.model()，改写由独立的
 * $.model.complete 完成（不带会话上下文，成本更低）。写回前再次读取草稿，用户已修改时
 * 只保存记录、不覆盖输入。记录先写入 state 与跨会话存储，再写回草稿，保证写回失败时
 * 结果仍可在面板查看。</p>
 */
async function runEnhance($: EngineInterface): Promise<void> {
  const running = await read($, enhanceState)
  if (running?.isRunning) {
    $.ui.toast('提示词增强正在进行')
    return
  }

  const draft = await $.prompt.read()
  const original = draft.text.trim()
  if (!original) {
    $.ui.toast('输入框为空，先写上要增强的内容')
    return
  }

  const model = await $.session.model()
  const startedAt = await $.clock.now()
  await update($, enhanceState, () => ({ isRunning: true, startedAt, model }))
  $.ui.status('✦ 正在增强提示词…')

  try {
    const result = await $.model.complete({
      model,
      system: ENHANCE_SYSTEM_PROMPT,
      prompt: enhanceUserPrompt(original),
      maxTokens: 2048,
      // medium 而非 low：low 下模型倾向压缩原文，实测会把分支名、路径等定位信息
      // 整段删掉，增强反而降低信息完整度；多出的数秒由用户已点击按钮的等待吸收。
      effort: 'medium',
    })

    if (!result.isAnswered) {
      $.ui.toast(`增强失败：${reasonText(result.reason)}`)
      $.ui.log(`usage-toolbar: 增强调用未返回文本 ${result.reason}`)
      return
    }

    const enhanced = result.text.trim()
    if (!enhanced) {
      $.ui.toast('增强结果为空')
      $.ui.log('usage-toolbar: 增强结果为空')
      return
    }

    // 写回前再次确认草稿：用户可能已经改过内容，不能覆盖新输入。
    const current = await $.prompt.read()
    const isUnchanged = current.text.trim() === original
    const finishedAt = await $.clock.now()
    const record: EnhanceRecord = {
      id: `${startedAt}-${(await read($, enhanceRecords)).length}`,
      model,
      original: original.slice(0, TEXT_LIMIT),
      enhanced: enhanced.slice(0, TEXT_LIMIT),
      inputTokens: result.usage.input_tokens,
      outputTokens: result.usage.output_tokens,
      durationMs: finishedAt - startedAt,
      at: startedAt,
    }

    // 先保存记录再写回草稿，确保写回失败时增强结果仍可查看。
    await rememberEnhance($, record)

    if (!isUnchanged) {
      $.ui.toast('草稿已变化，增强结果已保存到记录，未覆盖输入框')
      return
    }

    const filled = await $.prompt.fill({ text: enhanced, mode: 'replace' })
    if (!filled.isFilled) {
      const reason = filled.refusal === 'dialog' ? '当前有弹窗占用输入框' : '输入框不可用'
      $.ui.toast(`写回输入框失败：${reason}`)
      $.ui.log(`usage-toolbar: prompt.fill 被拒绝 ${filled.refusal ?? 'unknown'}`)
      return
    }

    $.ui.toast('提示词已增强')
  } catch (error) {
    $.ui.toast('增强调用失败，请查看调试日志')
    $.ui.log(`usage-toolbar: 增强调用异常 ${String(error)}`)
  } finally {
    await update($, enhanceState, () => null)
    $.ui.status(undefined)
  }
}

/**
 * 保存一条增强记录：补齐当前会话 id 后先写会话状态，再写本地存储。
 *
 * <p>记录按会话 id 归属，面板只展示当前会话的记录。会话 id 读取失败时
 * 记录仍保存，但没有归属，不会出现在任何会话的列表中。</p>
 *
 * <p>存储失败只记日志，不影响已写入的会话状态与写回结果。</p>
 */
async function rememberEnhance(
  $: EngineInterface,
  record: Omit<EnhanceRecord, 'sessionId'>,
): Promise<void> {
  let sessionId: string | undefined
  try {
    sessionId = await $.session.id()
  } catch (error) {
    $.ui.log(`usage-toolbar: 增强记录读取会话 id 失败 ${String(error)}`)
  }

  const entry: EnhanceRecord = sessionId ? { ...record, sessionId } : record
  let saved: EnhanceRecord[] = []
  await update($, enhanceRecords, list => {
    saved = [entry, ...list].slice(0, RECORD_LIMIT)
    return saved
  })
  try {
    await $.store.set(ENHANCE_STORE_KEY, saved)
  } catch (error) {
    $.ui.log(`usage-toolbar: 保存增强记录失败 ${String(error)}`)
  }
}

/**
 * 清空当前会话的增强记录：更新内存视图并写回持久层，其他会话的记录保留。
 *
 * <p>删除不可恢复，入口只允许经过面板内两步确认；调用前已确认会话 id 存在。
 * 用函数式更新过滤内存，避免把清空瞬间新增的记录覆盖掉。</p>
 */
async function clearEnhanceRecords($: EngineInterface, sessionId: string): Promise<void> {
  let remaining: EnhanceRecord[] = []
  await update($, enhanceRecords, list => {
    remaining = list.filter(record => record.sessionId !== sessionId)
    return remaining
  })
  // 记录已清空，界面立即收起确认态。
  await update($, clearConfirming, () => false)

  try {
    await $.store.set(ENHANCE_STORE_KEY, remaining)
  } catch (error) {
    // 内存已清空但持久层失败：提示用户，重启后记录可能恢复，不影响当前会话继续使用。
    $.ui.log(`usage-toolbar: 保存清空后的增强记录失败 ${String(error)}`, { to: 'debug' })
    $.ui.toast('清空失败：本地记录保存出错')
  }
}

/**
 * 提交前增强的触发前缀：消息以其中之一开头时，先改写再发出。
 *
 * <p>不用 `!`：Claude Code 把行首 `!` 交给 shell，PowerShell 会把 `!!` 当一元运算符执行，
 * 消息不会进入 `prompt.submit`。`++` 与中英文冒号的「增强：」都不占用宿主保留前缀。</p>
 */
const SUBMIT_ENHANCE_PREFIXES = ['++', '增强：', '增强:']

/**
 * 提交前增强：把剥掉触发前缀后的草稿交给独立模型改写。
 *
 * <p>模型来自当前会话；读取模型、调用失败或结果为空时返回 null，调用方按原文提交，
 * 绝不阻断发送。成功时与按钮增强共用同一份增强记录，面板的「增强」视图可见。</p>
 */
async function enhanceForSubmit($: EngineInterface, original: string): Promise<string | null> {
  let model: string
  try {
    model = await $.session.model()
  } catch (error) {
    $.ui.log(`usage-toolbar: 提交前增强读取模型失败 ${String(error)}`)
    return null
  }

  const startedAt = await $.clock.now()
  try {
    const result = await $.model.complete({
      model,
      system: ENHANCE_SYSTEM_PROMPT,
      prompt: enhanceUserPrompt(original),
      maxTokens: 2048,
      // 与 runEnhance 同口径：medium 保证原文的定位信息不被压缩，提交前多等数秒可接受。
      effort: 'medium',
    })

    if (!result.isAnswered) {
      $.ui.log(`usage-toolbar: 提交前增强未返回文本 ${result.reason}`)
      return null
    }

    const enhanced = result.text.trim()
    if (!enhanced) {
      $.ui.log('usage-toolbar: 提交前增强结果为空')
      return null
    }

    const finishedAt = await $.clock.now()
    await rememberEnhance($, {
      id: `${startedAt}-${(await read($, enhanceRecords)).length}`,
      model,
      original: original.slice(0, TEXT_LIMIT),
      enhanced: enhanced.slice(0, TEXT_LIMIT),
      inputTokens: result.usage.input_tokens,
      outputTokens: result.usage.output_tokens,
      durationMs: finishedAt - startedAt,
      at: startedAt,
    })
    return enhanced
  } catch (error) {
    $.ui.log(`usage-toolbar: 提交前增强异常 ${String(error)}`)
    return null
  }
}

// ---------------------------------------------------------------------------
// 绘制
// ---------------------------------------------------------------------------

/**
 * 打开用量面板。
 *
 * <p>用 focus + closeOnEscape + holdToasts 请求对话框形态：宿主把面板升起并交给键盘焦点，
 * Esc 交还焦点并关闭；打开期间 toast 栈由面板代持。面板尺寸按宿主上限裁剪。</p>
 */
async function openUsagePane($: EngineInterface) {
  // 打开前确保当前会话统计已从数据库回填，避免面板先渲染空数据。
  await ensureSessionRestored($)
  return $.ui.open({
    id: PANE_ID,
    title: '用量',
    rows: 30,
    columns: 72,
    focus: true,
    closeOnEscape: true,
    holdToasts: true,
  })
}

/** 注册输入框上方按钮与用量面板的绘制钩子。 */
function registerUi(on: On): void {
  // 输入框上方的一行操作：增强当前草稿、打开用量面板。
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || e.props.isCollapsed) return next(e)

    const { Box, Text, Button } = $.ui.resolve(e)
    const tick = await read($, ticker)
    const list = await read($, rounds)
    const sum = await read($, totals)
    // rewind 会清空会话级 state；这里只排队回填，不在绘制中写 state。
    scheduleEmptyRestore($, list, sum)
    const now = await $.clock.now()
    const last = list.length > 0 ? (list[list.length - 1] ?? null) : null

    // 左侧语录轮播：彩色圆环 + 已用时间 + 趣味文案；空闲时只显示完成提示。
    const elapsed = tick?.isWorking ? formatElapsed(now - tick.startedAt) : ''
    const phrase = tick?.phrase
      .replace('{elapsed}', elapsed)
      .replace('{tps}', statusCache.lastTps === null ? '—' : statusCache.lastTps.toFixed(1))
      .replace('{model}', last?.model ? modelLabel(last.model) : '当前模型') ?? ''
    const frameIndex = (tick?.frame ?? 0) % TICKER_FRAMES.length
    const frame = TICKER_FRAMES[frameIndex] ?? '⣠⣿⣄'
    const frameColor = TICKER_COLORS[frameIndex % TICKER_COLORS.length] ?? 'cyan'
    const phraseWidth = Math.max(10, e.props.bodyColumns - 26)
    const left = tick?.isWorking ? (
      <Box flexDirection="row">
        <Text color={frameColor}>{frame}</Text>
        <Text dimColor> {elapsed} · {clip(phrase, phraseWidth)}</Text>
      </Box>
    ) : list.length === 0 ? (
      <Text dimColor>✳ 准备就绪，随时可以开始</Text>
    ) : (
      <Box flexDirection="row">
        <Text color="#D97757">✓</Text>
        <Text dimColor> 本轮工作已完成，随时可以继续</Text>
      </Box>
    )

    return (
      <Box flexDirection="row" justifyContent="space-between">
        {left}
        <Box flexDirection="row" gap={1}>
          <Button
            key="enhance"
            label="✦"
            plain
            onPress={() => {
              void runEnhance($)
            }}
          />
          <Button
            key="open-usage"
            label="▦"
            plain
            onPress={() => {
              void (async () => {
                // 入口按钮做开关用：面板已打开时再次点击视为关闭，开与关都从同一处操作。
                const isUp = (await $.ui.panes()).some(pane => pane.id === PANE_ID)
                if (isUp) {
                  await $.ui.close({ id: PANE_ID })
                  return
                }
                // 从入口按钮打开时从头开始，不继承上一次遗留的危险确认。
                await update($, resetConfirming, () => false)
                await update($, clearConfirming, () => false)
                await openUsagePane($)
              })()
            }}
          />
        </Box>
      </Box>
    )
  })

  // 用量面板：四个视图共用一份会话数据，切换只改变当前视图。
  on('ui.render', { component: 'Pane', requestId: PANE_ID }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    // Svg 只存在于非终端 surface 的元素表；终端表没有该键，按 surface 收窄后再取，
    // 终端绘制时保持 null，由字符条形图承担趋势展示。
    const SvgTag = e.surface === 'terminal' ? null : $.ui.resolve(e).Svg
    const current = await read($, view)
    const confirmingReset = canResetSession ? await read($, resetConfirming) : false
    const confirmingClear = canClearEnhance ? await read($, clearConfirming) : false
    // 手动切换覆盖值只在「双视图切换」模式下读取；强制模式不读取，也不受其影响。
    const speedViewOverride =
      panelViewMode === '双视图切换' ? await read($, viewOverride) : null
    // 速度视图宽窄的最终取值：仅窄/仅宽强制布局；双视图切换未手动选择时按面板列数判断，
    // 手动选择后以覆盖值为准。终端没有 Svg，宽视图的图表无法渲染，始终走窄视图。
    // 提到 hook 顶层是因为页签行的切换按钮与 speedView 布局必须共用同一份判断。
    const autoWide = e.props.bodyColumns >= wideMinColumns
    const speedWide =
      e.surface === 'terminal' || panelViewMode === '仅窄面板'
        ? false
        : panelViewMode === '仅宽面板'
          ? true
          : speedViewOverride === null
            ? autoWide
            : speedViewOverride === 'wide'
    // 切换按钮只在桌面、双视图切换模式且停在速度页签时出现：其他视图下它控制不了
    // 眼前的内容，显示出来只会让人困惑。
    const canToggleView =
      e.surface !== 'terminal' && panelViewMode === '双视图切换' && current === 'speed'
    const list = await read($, rounds)
    // 请求级读数只用于宽面板；不落库，重启或 rewind 后为空时由轮次数据回退。
    const requestList = await read($, requests)
    const sum = await read($, totals)
    // 面板在 rewind 时可能一直开着；空数据同样排队一次回填。
    scheduleEmptyRestore($, list, sum)
    const maps = await read($, agentTotals)
    const allRecords = await read($, enhanceRecords)
    const titleMilestones = await read($, titleHistory)
    const titleSnapshot = await read($, titleState)
    const titleScrollValue = await read($, titleScroll)
    // 只有标题页签需要读钩子上次实际写入的标题；其他视图不付这次文件读取。
    const appliedTitle = current === 'title' ? await readAppliedTitle($) : null

    let usage: SessionUsage | null = null
    try {
      usage = await $.session.usage()
    } catch (error) {
      $.ui.log(`usage-toolbar: 面板读取会话用量失败 ${String(error)}`)
    }

    let agents: AgentInfo[] = []
    try {
      agents = await $.agent.list()
    } catch (error) {
      $.ui.log(`usage-toolbar: 面板读取子代理失败 ${String(error)}`)
    }

    // 面板所有视图都只展示当前会话的数据：会话 id 用于过滤增强记录。
    let currentSessionId: string | null = null
    try {
      currentSessionId = await $.session.id()
    } catch (error) {
      $.ui.log(`usage-toolbar: 读取当前会话 id 失败 ${String(error)}`)
    }

    // 视图切换：宿主没有原生 Tab，用一排 Button 写入 view 状态。
    const tab = (id: UsageView, label: string) => (
      <Button
        key={id}
        label={label}
        variant={current === id ? 'primary' : 'secondary'}
        onPress={() => {
          void (async () => {
            await update($, view, () => id)
            // 进入标题页签默认贴底，先看到最新的标题与待应用节点。
            if (id === 'title') await update($, titleScroll, () => -1)
            // 切页签即视为取消两种危险确认，避免回到原页签时停留在确认步骤。
            await update($, resetConfirming, () => false)
            await update($, clearConfirming, () => false)
          })()
        }}
      />
    )

    /**
     * 键值行：标签靠左、数值靠右，同一列内形成一条右对齐的数值边。
     *
     * <p>与「标签在上、数值在下」的卡片式指标相比，右对齐让不同位数的读数可以按末位
     * 纵向比较；会话视图的 Token 构成与请求与性能两组都使用这种行式布局。</p>
     */
    const kvRow = (label: string, value: string, color?: string) => (
      <Box flexDirection="row" justifyContent="space-between" gap={1}>
        <Text dimColor size="caption">{label}</Text>
        <Text color={color}>{value}</Text>
      </Box>
    )

    // 代理视图的网格指标卡：标题在上、数值在下，列数随面板宽度自适应；
    // 会话视图已改用右对齐的 kvRow，两者按各视图的读数数量分别使用。
    const gridColumns = e.props.bodyColumns >= 56 ? 5 : e.props.bodyColumns >= 36 ? 4 : 2
    const cardWidth = Math.max(8, Math.floor((e.props.bodyColumns - (gridColumns - 1)) / gridColumns))
    const metric = (label: string, value: string, color?: string) => (
      <Box flexDirection="column" width={cardWidth}>
        <Text dimColor size="caption">{label}</Text>
        <Text color={color}>{value}</Text>
      </Box>
    )

    /**
     * 水位条：按百分比把 10 格方块填满，未填充部分用 dim 的浅块占位。
     *
     * <p>用于上下文占比与缓存率这类「当前水平」指标；颜色沿用对应分档色，
     * 无读数时由调用方传 0 并单独显示「—」，不在这里分支。</p>
     */
    const waterBar = (percent: number, color?: string) => {
      const filled = Math.max(0, Math.min(10, Math.round(percent / 10)))
      return (
        <Text color={color}>
          {'█'.repeat(filled)}
          <Text dimColor>{'░'.repeat(10 - filled)}</Text>
        </Text>
      )
    }

    /** 行内小指标：标签 dim、数值同行常规字重，用于峰值/最低/最新这类次要读数。 */
    const compactMetric = (label: string, value: string, color?: string) => (
      <Box flexDirection="row" gap={1}>
        <Text dimColor size="caption">{label}</Text>
        <Text color={color}>{value}</Text>
      </Box>
    )

    // 速度视图：平均输出速度、档位、峰值/最低/最新、输出速度趋势与首字耗时（TTFT）折线图，
    // 以及按面板宽度铺开的输出速度明细条。
    // 宽面板按模型请求（一轮内的一个 step）展示，窄面板按轮次：请求级能看出同一轮里
    // 各次调用被工具间隙摊平前的真实速度；窄面板没有图表空间，轮级更易读。
    const speedView = () => {
      // 宽窄取值在 hook 顶层统一计算：页签行按钮与视图布局共用同一份判断。
      const wide = speedWide
      // 宽面板取最近 N 个请求（N 来自 userConfig，默认 20，上限 200）；只含主会话请求，
      // 子代理请求不进本数组。不落库，重启或 rewind 后不足 REQUEST_MIN_POINTS 条时回退
      // 轮次，避免三张图空着或只剩一两根柱子；标题会标注积累进度。
      const requestPoints: SpeedPoint[] = wide
        ? requestList.slice(-requestWindow).map(item => {
            // 纯生成窗口 = 请求结束 − 首个 text/thinking 块，排除首字等待；
            // 与状态行和 vLLM 的 generation_time_ms 同口径。分子用真实 output_tokens，
            // 不再按字符估算；N 与 N−1 的差别在 N>100 时不到 1%，取 N 与参考实现一致。
            // 优先用采集时记下的纯生成窗口（最后一个输出块 − 首个输出块）；
            // 旧记录没有该字段时退回 genMs − ttftMs，同样排除首字等待。
            const genPureMs = item.genPureMs ?? Math.max(0, item.genMs - (item.ttftMs ?? 0))
            return {
              key: `${item.turnId}:${item.index}`,
              // 纯解码速度按 TPOT 定义用 N−1（N 个 token 之间有 N−1 个间隔）；N≤1 无间隔记 0。
              tps:
                item.outputTokens > 1 && genPureMs > 0
                  ? ((item.outputTokens - 1) / genPureMs) * 1000
                  : 0,
              model: item.model,
              outputTokens: item.outputTokens,
              genMs: item.genMs,
              genPureMs,
              // 首字耗时与速度点一一对应；旧记录没有该字段或本次请求无可见文本时为 null。
              ttftMs: item.ttftMs ?? null,
            }
          })
        : []
      // 请求级至少攒够 REQUEST_MIN_POINTS 条才切换；窗口配置更小时按窗口取，
      // 否则窗口设成 1–2 会永远停在轮级。
      const requestMinPoints = Math.min(REQUEST_MIN_POINTS, requestWindow)
      const useRequests = requestPoints.length >= requestMinPoints
      // 回退轮次时宽面板与折线共用 20 轮窗口；窄面板取最近 50 轮作为数据窗口，
      // 实际展示条数再由下方的高度预算截断。
      const roundPoints: SpeedPoint[] = useRequests
        ? []
        : list.slice(-(wide ? 20 : 50)).map(round => ({
            key: round.turnId,
            tps: tpsOfRound(round),
            model: round.model,
            outputTokens: round.outputTokens,
            genMs: round.genMs,
            // 轮次按各步纯生成窗口之和计算；旧记录没有该字段时回退完整耗时。
            genPureMs: genPureOf(round),
            // 轮级取该轮首个请求的首字耗时；旧记录没有该字段时为 null。
            ttftMs: round.ttftMs ?? null,
          }))
      const points = useRequests ? requestPoints : roundPoints
      // 文案里的粒度词：请求级与轮级共用同一套图表，标题与说明按它切换。
      const granularity = useRequests ? '请求' : '轮'
      // 首字耗时读数：与速度点一一对应，缺失（无可见文本的请求）保留 null 占位，
      // 首字图的点序才能与下方输出速度明细的编号继续对齐。
      const ttftPoints = points.map(point => point.ttftMs)
      const latencySamples = ttftPoints.filter(value => value !== null).length
      // 首字图满格取「红色阈值」（第四个阈值）与窗口内最大样本中的较大者：低于红色
      // 阈值时三条刻度与五档颜色同源；出现秒级尖峰时不把其余读数压平。不新增配置项。
      // 显式指定 reduce<number>：数组元素可空会让 TS 推断出 number|null 的累加类型，
      // 后续 Math.max 与满格比较都会报 number|null 不可赋值；初值本身是数字。
      const latencyPeakMs = ttftPoints.reduce<number>(
        (peak, value) => (value === null ? peak : Math.max(peak, value)),
        latencyBounds[3],
      )
      const latencyFullScaleMs = Math.max(1, latencyPeakMs)
      // 顶部平均值与各点同口径：分母用纯生成时长之和，不再含首字等待。
      const totalOut = points.reduce((n, p) => n + p.outputTokens, 0)
      const totalGen = points.reduce((n, p) => n + p.genPureMs, 0)
      const avg = totalGen > 0 ? (totalOut / totalGen) * 1000 : null
      const latestPoint = points.length > 0 ? (points[points.length - 1] ?? null) : null
      const latest = latestPoint ? latestPoint.tps : null
      const values = points.map(p => p.tps).filter(v => v > 0)
      const peak = values.length > 0 ? Math.max(...values) : null
      const low = values.length > 0 ? Math.min(...values) : null
      // 档位文本与颜色同源：区间由 BAR_RATIO_TIERS × 满格刻度算出，颜色也按同一组边界
      // 取档；同一读数不会再出现「文字在一档、颜色已是另一档」。
      const level = { label: speedTierLabel(avg, barFullScaleTps), color: speedColor(avg) }
      const model = latestPoint
        ? clip(modelLabel(latestPoint.model), Math.max(10, e.props.bodyColumns - 30))
        : '—'
      const maxTps = peak ?? 1
      // 条形区按面板可用列数分配，并给编号和数值留固定列，保证纵向扫读时数字对齐。
      const barMax = Math.max(6, e.props.bodyColumns - 20)
      // 折线画在明细图上方：只用基础 SVG 图元，面板足够宽且至少 2 个读数点时绘制；
      // 窄侧栏与终端不画折线，只保留块条或字符条，不出现半截图。
      const trend = points.map(p => p.tps)
      const showChart = wide && trend.length >= 2
      // 图表像素宽度随面板列数增长：每列按配置的列宽系数换算并向下取整。宿主只给字符
      // 列数、没有像素宽度 API，系数偏大会横向滚动、偏小则右侧留白；可在 userConfig 的
      // panelColumnPx 中按实际窗口校准。下界 240 保证窄面板下图表仍可绘制，上界 1080
      // 避免超宽面板把绘图区拉成细线。
      const chartWidth = Math.min(
        1080,
        Math.max(240, Math.floor(e.props.bodyColumns * panelColumnPx)),
      )
      // 高度按面板可用行数分配：面板由用户拖拽，且宿主升级会改变字符行高，换算出的
      // 像素只作软预算。预算顺序为固定文本 → 明细 → 两块图；图有不可压缩的可读下限，
      // 空间不足时先按剩余高度减少明细条数，避免再出现“图被压到刻度互压”的形态。
      const bodyRows = e.props.scroll?.bodyRows ?? 0
      // 三处图题说明各压成一行：说明只保留口径（满格刻度、样本数、是否仅主会话），
      // 不再重复“构成/用途”长句；说明随面板宽度折行，渲染与预算共用同一份拼接结果。
      const trendDesc = useRequests
        ? `仅主会话请求；纵轴满格 ${barFullScaleTps} t/s`
        : `纵轴满格 ${barFullScaleTps} t/s，末端标注最新读数`
      // 首字图说明：纵轴是时长（秒）而不是速度；满格值写明，读者不用猜刻度上限；
      // 样本数披露有多少请求有可见首块，缺口代表无文本请求。
      const latencyDesc = `纵轴满格 ${latencySeconds(latencyFullScaleMs)} 秒；颜色按延迟分档；样本 ${latencySamples}/${points.length}`
      // 明细说明中的“显示最近 N 条（共 M 条）”只在截断时出现。预算按含该说明的最长
      // 形态预留行数，避免“截断 → 说明变长 → 再截断”的循环依赖。
      const listDescMax = `条长按满格 ${barFullScaleTps} t/s，末格按比例填充；显示最近 ${points.length} 条（共 ${points.length} 条）`
      // 固定文本行数 = 6 个固定行（标题、主数值、三处图题、指标行）+ 三处说明折行行数。
      const fixedTextRows =
        6 +
        captionRows(trendDesc, e.props.bodyColumns) +
        captionRows(latencyDesc, e.props.bodyColumns) +
        captionRows(listDescMax, e.props.bodyColumns)
      // 明细每行的高度由块条 SVG 与右侧数值 Text 决定；按 DETAIL_ROW_PX 计，与文本行同口径。
      const barRowBudgetPx = Math.max(BAR_ROW_HEIGHT, DETAIL_ROW_PX)
      // 两张图的可读下限合计：只有两图都会绘制时才需要预留。终端没有 Svg、窄视图不画图，
      // 两者都不占这份预算，明细因此能用满面板。
      const showsCharts = wide && showChart && SvgTag !== null
      const chartMinTotalPx = showsCharts ? CHART_MIN_PX + LATENCY_MIN_PX : 0
      // 可用高度 = 宿主行数 × PANE_ROW_PX；取不到行数时无法判断可视高度，只能全量
      // 展示并由面板滚动兜底。固定开销含说明/明细行、间距与安全余量。
      const hasRowBudget = bodyRows > 0
      const panelBudgetPx = hasRowBudget ? bodyRows * PANE_ROW_PX : 0
      const fixedOverheadPx = fixedTextRows * DETAIL_ROW_PX + SPEED_GAP_PX + SPEED_SAFETY_PX
      // 先扣掉图的下限，再把剩余高度分给明细：明细是唯一可安全截断、且能把截断结果
      // 写进说明的量，让它承担空间不足，而不是让图承担。
      const detailSpacePx = hasRowBudget
        ? Math.max(0, panelBudgetPx - fixedOverheadPx - chartMinTotalPx)
        : 0
      const maxRows =
        hasRowBudget && points.length > 0
          ? Math.max(1, Math.min(points.length, Math.floor(detailSpacePx / barRowBudgetPx)))
          : points.length
      // 截断保留最新一段：速度视图看的是近期波动，越新的读数越重要；序号沿用全量
      // 位置，与上方首字耗时图的序号一一对应，不因截断从 1 重新开始。
      const shownPoints = points.slice(Math.max(0, points.length - maxRows))
      const hiddenPoints = points.length - shownPoints.length
      const listDesc =
        hiddenPoints > 0
          ? `条长按满格 ${barFullScaleTps} t/s，末格按比例填充；显示最近 ${shownPoints.length} 条（共 ${points.length} 条）`
          : `条长按满格 ${barFullScaleTps} t/s，末格按比例填充；共 ${points.length} 条`
      // 速度满格基准固定取 userConfig（默认 300 t/s）：折线纵轴、块条长度与颜色
      // 全部按这个绝对基准表达，同一读数在折线与明细块条两处占据同一比例，不同轮次、
      // 不同会话才能直接比较。峰值超过基准时块条一律顶到满格、折线点钳在上沿，不再按
      // 峰值上浮，保证「满格」就是配置值本身，说明文字与图形始终同口径；代价是读数
      // 普遍远低于基准时分布分辨率下降，需要更细对比时调整配置值即可。
      // 首字耗时图使用独立的秒级满格（红色阈值与窗口峰值取大），不参与本基准。
      const barFullScale = barFullScaleTps
      // 两张图共用一份预算：保底下限之外的高度全部归图；上限防止超高面板把折线拉成
      // 陡壁、把首字折线拉成竖线。宿主行高估算偏差可能让两图合计略高于真实空间，此时
      // 最坏结果是面板轻微滚动，不会再压到刻度互压。
      const chartSpacePx = showsCharts
        ? hasRowBudget
          ? panelBudgetPx - fixedOverheadPx - shownPoints.length * barRowBudgetPx
          : Math.round(chartWidth * 0.93)
        : 0
      const svgTotal = showsCharts ? Math.min(860, Math.max(chartMinTotalPx, chartSpacePx)) : 0
      const chartHeight = showsCharts
        ? Math.min(300, Math.max(CHART_MIN_PX, Math.round(svgTotal * 0.4)))
        : 0
      const chartSvg =
        showsCharts && chartHeight > 0
          ? speedChartSvg(trend, barFullScale, chartWidth, chartHeight)
          : ''
      // 宽面板首字耗时折线图：与速度折线共用同一份高度预算；纵轴按首字秒数、折线
      // 按延迟阈值切段着色，与速度的满格刻度无关，两种量不在同一张图里共用纵轴比例。
      // 缺失样本在折线上断开，不跨缺口连线；没有有效样本时不画图块。
      const latencyHeight = showsCharts
        ? Math.min(460, Math.max(LATENCY_MIN_PX, Math.round(svgTotal * 0.6)))
        : 0
      const latencySvg =
        showsCharts && latencyHeight > 0 && latencySamples > 0
          ? latencyChartSvg(ttftPoints, latencyFullScaleMs, chartWidth, latencyHeight)
          : ''
      // 窄面板块条：序号 2 列 + 两个间距 + 数值列，其余列给条；按同样的列宽系数换算并
      // 向下取整，与图表宽度同一口径。数值列按本轮读数的实际字符数取 4–6 列：常规
      // 5 字符时条能多占约 10%，出现 1000 t/s 以上的 6 字符读数时自动让出一列，避免
      // 换行破坏行高。数值省略 " t/s"，单位已在标题里标明。
      const valueCols = Math.max(
        4,
        Math.min(6, points.reduce((n, p) => Math.max(n, p.tps.toFixed(1).length), 3)),
      )
      const barRowPx = Math.max(
        40,
        Math.floor((e.props.bodyColumns - (4 + valueCols)) * panelColumnPx),
      )

      return (
        <Box flexDirection="column" gap={1}>
          <Text dimColor size="caption">当前会话 · 最近 {points.length} {granularity}平均输出速度{wide && !useRequests ? `（请求积累中 ${requestPoints.length}/${requestMinPoints}）` : ''}</Text>
          {/* 主数值独占一行，单位用小字；档位与模型另起一行，避免挤在一起。 */}
          <Box flexDirection="row" alignItems="flex-end" gap={1}>
            <Text color={level.color} size="heading">
              {avg === null ? '—' : avg.toFixed(1)}
            </Text>
            <Text dimColor size="caption">t/s</Text>
            <Text color={level.color} size="caption">{level.label}</Text>
            <Text dimColor size="caption">· {model}</Text>
          </Box>
          {/* 趋势折线：网格与刻度中性灰，折线与面积在阈值穿越点切段换色（不再整段取
              端点色），叠加 SVG 内部的流动高光；无数据时不绘制。
              标题与说明各占一行，读者不用猜这张图看什么。 */}
          {chartSvg !== '' && SvgTag !== null && (
            <Box flexDirection="column">
              <Text size="caption" weight="bold">输出速度趋势</Text>
              <Text dimColor size="caption">{trendDesc}</Text>
              <SvgTag
                source={chartSvg}
                alt={`最近 ${trend.length} ${granularity}输出速度趋势，最新 ${latest === null ? '—' : latest.toFixed(1)} t/s`}
                width={chartWidth}
                height={chartHeight}
              />
            </Box>
          )}
          {/* 峰值/最低/最新并列一行，三个数值与下方读数条、会话视图共用 speedColor 的
              统一分档：同一读数在指标行、图表和别的视图里必须是同一个颜色。 */}
          <Box flexDirection="row" gap={2}>
            {compactMetric('峰值', peak === null ? '—' : peak.toFixed(1), speedColor(peak))}
            {compactMetric('最低', low === null ? '—' : low.toFixed(1), speedColor(low))}
            {compactMetric('最新', latest === null ? '—' : latest.toFixed(1), speedColor(latest))}
          </Box>
          {points.length === 0 ? (
            <Text dimColor size="caption">{useRequests ? '还没有可展示的请求' : '还没有完成的轮次'}</Text>
          ) : (
            <Box flexDirection="column" gap={1}>
              {latencySvg !== '' && SvgTag !== null && (
                // 宽面板第二张图：逐请求的首字耗时折线，缺口代表该请求没有可见文本；
                // 纵轴与上方速度折线互不共用，读图时不会把两种量混在一起。
                <Box flexDirection="column" gap={1}>
                  <Box flexDirection="column">
                    <Text size="caption" weight="bold">首字耗时（TTFT）</Text>
                    <Text dimColor size="caption">{latencyDesc}</Text>
                  </Box>
                  <SvgTag
                    source={latencySvg}
                    alt={`最近 ${points.length} ${granularity}首字耗时（TTFT）折线，样本 ${latencySamples} 个`}
                    width={chartWidth}
                    height={latencyHeight}
                  />
                </Box>
              )}
              {SvgTag === null ? (
                // 终端没有 Svg 元素：退回字符条，保证每个读数点都有可读的数值。
                // 条数与 SVG 路径共用同一份截断结果；被截断时标题写成“显示数/总数”，
                // 避免终端面板被挤进滚动区又看不到截断提示。
                <Box flexDirection="column">
                  <Text dimColor size="caption">最近 {shownPoints.length}{hiddenPoints > 0 ? `/${points.length}` : ''} {granularity}输出速度</Text>
                  {shownPoints.map((point, offset) => {
                    // 截断后首条的编号接着全量序号往下排，避免与上方图表的序号错位。
                    const index = points.length - shownPoints.length + offset
                    const tps = point.tps
                    // 字符条按图表峰值比长度，颜色仍走 speedColor 的统一分档；
                    // 终端是降级路径，颜色一致性优先于长度与颜色的同源。
                    const ratioColor = speedColor(tps)
                    const width = Math.max(1, Math.round((tps / maxTps) * barMax))
                    return (
                      <Box key={point.key} flexDirection="row">
                        <Text dimColor size="caption">{String(index + 1).padStart(2, ' ')} </Text>
                        <Box width={barMax}>
                          <Text color={ratioColor}>{'█'.repeat(width)}</Text>
                        </Box>
                        <Text color={ratioColor}> {tps.toFixed(1)} t/s</Text>
                      </Box>
                    )
                  })}
                </Box>
              ) : (
                // 分格块条：序号与速率交给宿主 Text 排版，SVG 只画格子；三段各占一列，
                // 字体度量再大也不会压住数字。宽面板与上方图表同窗口（N 个请求或轮次），
                // 窄面板按轮次；条数按剩余高度截断，只画最新一段，序号沿用全量位置，
                // 说明里披露“显示最近 N 条（共 M 条）”。数值省略 " t/s"。
                <Box flexDirection="column">
                  <Box flexDirection="column">
                    <Text size="caption" weight="bold">输出速度明细</Text>
                    <Text dimColor size="caption">{listDesc}</Text>
                  </Box>
                  <Box flexDirection="column" marginTop={1}>
                    {shownPoints.map((point, offset) => {
                      // 截断后首条的编号接着全量序号往下排，与上方首字耗时图的序号对齐。
                      const index = points.length - shownPoints.length + offset
                      const tps = point.tps
                      // 块条与右侧读数共用统一分档色：条越长颜色越冷，一行之内不出现两套颜色。
                      const ratioColor = speedColor(tps)
                      return (
                        <Box key={point.key} flexDirection="row" alignItems="center" gap={1}>
                          <Box width={2}>
                            <Text dimColor size="caption">{String(index + 1).padStart(2, ' ')}</Text>
                          </Box>
                          <SvgTag
                            source={speedBarRowSvg(
                              tps,
                              barFullScale,
                              ratioColor ?? '#17C964',
                              barRowPx,
                              BAR_ROW_HEIGHT,
                            )}
                            alt={`第 ${index + 1} ${granularity}输出速度 ${tps.toFixed(1)} t/s`}
                            width={barRowPx}
                            height={BAR_ROW_HEIGHT}
                          />
                          <Box width={valueCols} justifyContent="flex-end">
                            <Text color={ratioColor} size="caption">{tps.toFixed(1)}</Text>
                          </Box>
                        </Box>
                      )
                    })}
                  </Box>
                </Box>
              )}
            </Box>
          )}
        </Box>
      )
    }

    // 增强记录视图：只展示当前会话的记录，卡片列出原文、增强文、token 与耗时。
    const enhanceView = () => {
      // 窄侧栏下卡片首行的模型名与元信息会互相挤压、各自折行导致错位，
      // 改为上下排列；宽面板仍保持左名右数字的一行式。
      const narrow = e.props.bodyColumns < 48
      // 旧版本记录没有 sessionId，不属于任何会话；读不到会话 id 时同样不展示。
      const records = currentSessionId
        ? allRecords.filter(record => record.sessionId === currentSessionId)
        : []

      return (
        <Box flexDirection="column" gap={1}>
          {/* 行宽显式取面板可用列数，再用弹性占位把按钮推到最右：Pane 内的 Box 宽度随内容收缩，
              只写 justifyContent 时没有剩余空间可分布。 */}
          <Box flexDirection="row" width={e.props.bodyColumns}>
            <Text dimColor size="caption">最近增强记录 {records.length} 条</Text>
            <Box flexGrow={1} />
            {canClearEnhance && (
              <Button
                key="clear-records"
                label="清空记录…"
                onPress={() => {
                  if (!currentSessionId) {
                    $.ui.log('usage-toolbar: 未取得会话 id，跳过清空增强记录', { to: 'debug' })
                    return
                  }
                  void update($, clearConfirming, () => true)
                }}
              />
            )}
          </Box>
          {/* 与重置告警同一形态：左侧红色竖条 + 红色标题说明范围，正文保持默认色，
              确认放在面板内部，不写入会话。 */}
          {/* 左侧竖条用 Box 背景色绘制：块字符受行距影响会断成三段，背景色块可以连续铺满，
              alignSelf="stretch" 让它与右侧文字块等高；字符保留作背景色不可用时的兜底。 */}
          {canClearEnhance && (
            <Box flexDirection="row" gap={1} alignItems="stretch">
              <Box width={1} backgroundColor="error">
                <Text color="error">{'▌\n▌\n▌'}</Text>
              </Box>
              <Box flexDirection="column">
                <Text weight="bold" color="error">清空当前会话的增强记录</Text>
                <Text>删除当前会话的全部增强记录，且无法恢复。</Text>
                <Text dimColor>其他会话的记录不受影响。</Text>
              </Box>
            </Box>
          )}
          {canClearEnhance && confirmingClear && (
            <Box flexDirection="column">
              <Text weight="bold">确认清空？此操作无法恢复。</Text>
              <Box flexDirection="row" width={e.props.bodyColumns} gap={1}>
                <Box flexGrow={1} />
                <Button
                  key="clear-cancel"
                  onPress={() => {
                    void update($, clearConfirming, () => false)
                  }}
                >
                  {'取消'}
                </Button>
                <Button
                  key="clear-confirm"
                  onPress={() => {
                    if (!currentSessionId) {
                      $.ui.log('usage-toolbar: 清空确认时未取得会话 id，跳过', { to: 'debug' })
                      void update($, clearConfirming, () => false)
                      return
                    }
                    void clearEnhanceRecords($, currentSessionId)
                  }}
                >
                  {'确认清空'}
                </Button>
              </Box>
            </Box>
          )}
          {records.length === 0 && (
            <Text dimColor size="caption">还没有增强记录。点击输入框上方的「✦」图标或执行 /enhance。</Text>
          )}
          {/* 记录卡片：首行放模型与消耗元信息，正文两行带 dim 标签；
              卡片之间与代理页一致，用 gap 留一行间隔。 */}
          <Box flexDirection="column" gap={1}>
            {records.slice(0, 8).map(record => (
              <Box key={record.id} flexDirection="column" borderStyle="round" borderColor="#C8C8C8" paddingX={1}>
                <Box flexDirection={narrow ? 'column' : 'row'} gap={1}>
                  <Text dimColor size="caption">{modelLabel(record.model)}</Text>
                  {!narrow && <Box flexGrow={1} />}
                  <Box flexDirection="row" gap={1} flexWrap="wrap">
                    <Text dimColor size="caption">
                      {record.inputTokens}/{record.outputTokens} tok
                    </Text>
                    <Text dimColor size="caption">{Math.round(record.durationMs)}ms</Text>
                    <Text dimColor size="caption">{formatTime(record.at)}</Text>
                  </Box>
                </Box>
                {/* 窄侧栏下标签独占一行：内联标签后的折行会从行首开始、与标签错位，
                    用换行符让正文另起一行，读起来更整齐。正文不截断：记录本身已按
                    TEXT_LIMIT 限量，由宿主的 Text 折行显示全文。 */}
                <Text>
                  <Text dimColor>{narrow ? '原文\n' : '原文 '}</Text>
                  {record.original}
                </Text>
                <Text>
                  <Text dimColor>{narrow ? '增强\n' : '增强 '}</Text>
                  {record.enhanced}
                </Text>
              </Box>
            ))}
          </Box>
        </Box>
      )
    }

    // 会话累计视图：只展示当前会话，费用取宿主 /cost 的本地估算。
    const sessionView = () => {
      const display = sum
      const total = display.inputTokens + display.outputTokens
      const avgDuration = display.turns > 0 ? display.genMs / display.turns : 0
      const avgTtft = display.ttftCount > 0 ? display.ttftTotalMs / display.ttftCount : 0
      // 平均速度与速度视图同口径：分母用纯生成耗时，旧累计没有该字段时回退完整耗时。
      const avgTps = rateOf(display.outputTokens, display.genPureMs ?? display.genMs)
      // 缓存率：缓存读取 ÷ 输入侧总量；尚未产生输入时无读数，显示「—」。
      const cacheRate = cacheRateOf(display.inputTokens, display.cacheReadTokens, display.cacheCreationTokens)
      const cost = usage?.cost?.usd ?? null
      const contextPercent = usage?.context.percent ?? null
      // 模型明细列宽：卡片占 4 列（边框 2 + paddingX 2）、三处列间距占 3 列；
      // 30 列窄侧栏下模型名保留 9 列，其余宽度由输出/请求/缓存率共用。
      const tokenWidth = 8
      const requestWidth = 4
      const cacheWidth = 6
      const modelWidth = Math.max(9, e.props.bodyColumns - tokenWidth - requestWidth - cacheWidth - 8)
      const contextLevel = tierColor(contextPercent, CONTEXT_BOUNDS_PERCENT)
      // 三卡并排时每卡内容宽约 (列数 - 2) / 3 - 4（边框与 paddingX 各占 2 列）；
      // 卡 1 第三行最长约 16 列（三位数请求数 + 两位数轮数），因此低于 64 列改为纵向堆叠，
      // 避免该行折行把卡片撑高、破坏三卡等高。
      const summaryRow = e.props.bodyColumns >= 64
      // 键值两列需要每列至少约 24 列；更窄时回落单列，保证标签与数值同行可读。
      const kvColumns = e.props.bodyColumns >= 48

      return (
        // 整个视图统一用 gap 控制纵向间距，不再插入空 `<Text>` 行：
        // 空行的实际高度是行高，比 gap 的字符格更大，混用会导致间距不一致。
        <Box flexDirection="column" gap={1}>
          {/* 摘要：三张圆角卡承载核心读数，用块级边界替代空白堆叠；上下文卡内嵌 10 格水位条，
              百分比用大数值，水位条只做余量提示。 */}
          <Box flexDirection={summaryRow ? 'row' : 'column'} gap={1}>
            <Box flexDirection="column" flexGrow={1} borderStyle="round" borderColor="#C8C8C8" paddingX={1} paddingY={1}>
              <Text dimColor size="caption" weight="bold">当前会话累计</Text>
              <Text size="heading">{fmtTokens(total)}</Text>
              <Text dimColor size="caption">{display.requests} 请求 · {display.turns} 轮</Text>
            </Box>
            <Box flexDirection="column" flexGrow={1} borderStyle="round" borderColor="#C8C8C8" paddingX={1} paddingY={1}>
              <Text dimColor size="caption" weight="bold">估算费用</Text>
              <Text size="heading">{cost === null ? '不可得' : `$${cost.toFixed(2)}`}</Text>
              <Text dimColor size="caption">本地估算 · 不受重置影响</Text>
            </Box>
            <Box flexDirection="column" flexGrow={1} borderStyle="round" borderColor="#C8C8C8" paddingX={1} paddingY={1}>
              <Text dimColor size="caption" weight="bold">上下文</Text>
              <Text size="heading" color={contextLevel}>
                {contextPercent === null ? '—' : `${contextPercent}%`}
              </Text>
              {/* 桌面端用 SVG 画连续圆角进度条；终端没有 Svg 元素，退回字符水位条。 */}
              {SvgTag !== null ? (
                <SvgTag
                  source={contextBarSvg(contextPercent ?? 0, svgColor(contextLevel, '#2C8F87'))}
                  alt={`上下文占比 ${contextPercent === null ? '无读数' : `${contextPercent}%`}`}
                  width={78}
                  height={8}
                />
              ) : (
                waterBar(contextPercent ?? 0, contextLevel)
              )}
            </Box>
          </Box>
          {/* 指标按语义分两组，每组一张圆角卡，与顶部摘要卡同一视觉层级；
              组内为两列键值行，窄侧栏回落单列；摘要三卡与明细卡、明细卡之间
              都留一行间隔，与速度、增强、代理三个页签的卡片间距一致。 */}
          <Box flexDirection="column" gap={1}>
            <Box flexDirection="column" borderStyle="round" borderColor="#C8C8C8" paddingX={1} paddingY={1}>
              <Text size="caption" weight="bold">Token 构成</Text>
              {kvColumns ? (
                <Box flexDirection="row" gap={4}>
                  <Box flexDirection="column" flexGrow={1}>
                    {kvRow('输入', fmtTokens(display.inputTokens))}
                    {kvRow('输出', fmtTokens(display.outputTokens))}
                    {kvRow('缓存率', cacheRate === null ? '—' : `${cacheRate.toFixed(1)}%`, cacheRateLevel(cacheRate))}
                  </Box>
                  <Box flexDirection="column" flexGrow={1}>
                    {kvRow('缓存读取', fmtTokens(display.cacheReadTokens))}
                    {kvRow('缓存写入', fmtTokens(display.cacheCreationTokens))}
                  </Box>
                </Box>
              ) : (
                <Box flexDirection="column">
                  {kvRow('输入', fmtTokens(display.inputTokens))}
                  {kvRow('输出', fmtTokens(display.outputTokens))}
                  {kvRow('缓存读取', fmtTokens(display.cacheReadTokens))}
                  {kvRow('缓存写入', fmtTokens(display.cacheCreationTokens))}
                  {kvRow('缓存率', cacheRate === null ? '—' : `${cacheRate.toFixed(1)}%`, cacheRateLevel(cacheRate))}
                </Box>
              )}
            </Box>
            <Box flexDirection="column" borderStyle="round" borderColor="#C8C8C8" paddingX={1} paddingY={1}>
              <Text size="caption" weight="bold">请求与性能</Text>
              {kvColumns ? (
                <Box flexDirection="row" gap={4}>
                  <Box flexDirection="column" flexGrow={1}>
                    {kvRow('请求次数', String(display.requests))}
                    {kvRow('轮数', String(display.turns))}
                    {kvRow('平均速度', avgTps === null ? '—' : `${avgTps.toFixed(1)} t/s`, speedColor(avgTps))}
                  </Box>
                  <Box flexDirection="column" flexGrow={1}>
                    {kvRow('平均耗时', display.turns > 0 ? `${(avgDuration / 1000).toFixed(1)}s` : '—', tierColor(display.turns > 0 ? avgDuration : null, DURATION_BOUNDS_MS))}
                    {kvRow('平均延迟', display.ttftCount > 0 ? `${(avgTtft / 1000).toFixed(1)}s` : '—', latencyColor(display.ttftCount > 0 ? avgTtft : null))}
                  </Box>
                </Box>
              ) : (
                <Box flexDirection="column">
                  {kvRow('请求次数', String(display.requests))}
                  {kvRow('轮数', String(display.turns))}
                  {kvRow('平均耗时', display.turns > 0 ? `${(avgDuration / 1000).toFixed(1)}s` : '—', tierColor(display.turns > 0 ? avgDuration : null, DURATION_BOUNDS_MS))}
                  {kvRow('平均延迟', display.ttftCount > 0 ? `${(avgTtft / 1000).toFixed(1)}s` : '—', latencyColor(display.ttftCount > 0 ? avgTtft : null))}
                  {kvRow('平均速度', avgTps === null ? '—' : `${avgTps.toFixed(1)} t/s`, speedColor(avgTps))}
                </Box>
              )}
            </Box>
            {/* 模型明细：标题与列头合并成一行，整块包在圆角卡内，与上面两组同层级。 */}
            <Box flexDirection="column" borderStyle="round" borderColor="#C8C8C8" paddingX={1} paddingY={1}>
              <Box flexDirection="row" gap={1}>
                <Box width={modelWidth}><Text size="caption" weight="bold">模型明细</Text></Box>
                <Box width={tokenWidth} justifyContent="flex-end"><Text dimColor size="caption" weight="bold">输出</Text></Box>
                <Box width={requestWidth} justifyContent="flex-end"><Text dimColor size="caption" weight="bold">请求</Text></Box>
                <Box width={cacheWidth} justifyContent="flex-end"><Text dimColor size="caption" weight="bold">缓存率</Text></Box>
              </Box>
              {Object.entries(display.byModel).length === 0 && <Text dimColor size="caption">还没有模型用量</Text>}
              {Object.entries(display.byModel).map(([model, modelTotals]) => {
                // 旧快照可能没有按模型的缓存字段，按 0 处理；无输入侧时显示「—」。
                const rate = cacheRateOf(
                  modelTotals.inputTokens,
                  modelTotals.cacheReadTokens ?? 0,
                  modelTotals.cacheCreationTokens ?? 0,
                )
                return (
                  <Box key={model} flexDirection="row" gap={1}>
                    <Box width={modelWidth}><Text>{clip(modelLabel(model), modelWidth)}</Text></Box>
                    <Box width={tokenWidth} justifyContent="flex-end">
                      <Text>{fmtTokens(modelTotals.outputTokens)}</Text>
                    </Box>
                    <Box width={requestWidth} justifyContent="flex-end">
                      <Text>{String(modelTotals.requests)}</Text>
                    </Box>
                    <Box width={cacheWidth} justifyContent="flex-end">
                      <Text color={cacheRateLevel(rate)}>
                        {rate === null ? '—' : `${rate.toFixed(1)}%`}
                      </Text>
                    </Box>
                  </Box>
                )
              })}
            </Box>
          </Box>
          {/* 脚注由外层 gap 与表格分隔，不再单独插空行。 */}
          <Text dimColor size="caption">费用为宿主 /cost 的本地估算，不是账单。</Text>
          {/* 桌面端原生 Button 不呈现子 Text 的颜色（运行时截图确认），风险不能只靠颜色传达：
              左侧红色竖条 + 红色标题常驻说明清空范围与不可恢复性，正文保持默认色，既保留告警
              语义，又不与上方数据抢视觉；确认放在面板内部，不调用会写入会话的 AskUserQuestion 卡片。 */}
          {/* 与增强视图的清空告警同一形态：背景色块竖条 + 拉伸等高，避免字符行距造成断线。 */}
          {canResetSession && (
            <Box flexDirection="row" gap={1} alignItems="stretch">
              <Box width={1} backgroundColor="error">
                <Text color="error">{'▌\n▌\n▌'}</Text>
              </Box>
              <Box flexDirection="column">
                <Text weight="bold" color="error">重置当前会话统计</Text>
                <Text>清空本会话的轮次与累计，并删除数据库中该会话的记录。</Text>
                <Text dimColor>删除后无法恢复；其他会话的数据不受影响。</Text>
              </Box>
            </Box>
          )}
          {canResetSession && (confirmingReset ? (
            <Box flexDirection="column">
              <Text weight="bold">确认重置？此操作无法恢复。</Text>
              <Box flexDirection="row" width={e.props.bodyColumns} gap={1}>
                <Box flexGrow={1} />
                <Button
                  key="reset-cancel"
                  onPress={() => {
                    void update($, resetConfirming, () => false)
                  }}
                >
                  {'取消'}
                </Button>
                <Button
                  key="reset-confirm"
                  onPress={() => {
                    void resetSessionStats($)
                  }}
                >
                  {'确认重置'}
                </Button>
              </Box>
            </Box>
          ) : (
            <Box flexDirection="row" width={e.props.bodyColumns}>
              <Box flexGrow={1} />
              <Button
                key="reset-stats"
                onPress={() => {
                  void update($, resetConfirming, () => true)
                }}
              >
                {'重置统计…'}
              </Button>
            </Box>
          ))}
        </Box>
      )
    }

    // 子代理视图：独立统计，明确标注不计入会话累计。
    // 宿主名单（$.agent.list）不收录工作流子代理与引擎内部循环，但它们的 turn 事件带
    // agentId，已被 agentTotals 按 id 计数；名单之外的条目单独聚合，模型只记录
    // 最近一次响应上报的模型 id，不把它伪装成有名称、有状态的具体代理。
    const agentsView = () => {
      // 窄侧栏下长文本会按字符折行，标题与指标字段需要拆成可换行的独立文本块。
      const narrow = e.props.bodyColumns < 48
      const listedIds = new Set(agents.map(agent => agent.id))
      // 按最后活动时间倒序：最新的子代理排在最前；旧快照没有时间字段时排在最后。
      const unlisted = Object.entries(maps)
        .filter(([id]) => !listedIds.has(id))
        .sort(([, a], [, b]) => (b.lastSeenAt ?? 0) - (a.lastSeenAt ?? 0))
      // 按 workflow run 分组：同一 run 的子代理排在一起，没有 runId 的旧记录归入「无分组」；
      // 组之间按组内最新活动时间倒序，组内沿用上面的时间倒序。
      const grouped = new Map<string, Array<[string, AgentTotals]>>()
      for (const entry of unlisted) {
        const key = entry[1].workflowRunId ?? ''
        const bucket = grouped.get(key)
        if (bucket) bucket.push(entry)
        else grouped.set(key, [entry])
      }
      const unlistedGroups = Array.from(grouped.entries()).sort(([, a], [, b]) => {
        const latest = (list: Array<[string, AgentTotals]>) =>
          list.reduce((n, [, item]) => Math.max(n, item.lastSeenAt ?? 0), 0)
        return latest(b) - latest(a)
      })
      // 名单外循环的汇总：输入与缓存字段在旧快照里可能缺省，按 0 相加保证缓存率不发散。
      const unlistedTotals = unlisted.reduce(
        (acc, [, counted]) => ({
          requests: acc.requests + counted.requests,
          turns: acc.turns + counted.turns,
          outputTokens: acc.outputTokens + counted.outputTokens,
          genMs: acc.genMs + counted.genMs,
          genPureMs: acc.genPureMs + genPureOf(counted),
          inputTokens: acc.inputTokens + (counted.inputTokens ?? 0),
          cacheReadTokens: acc.cacheReadTokens + (counted.cacheReadTokens ?? 0),
          cacheCreationTokens: acc.cacheCreationTokens + (counted.cacheCreationTokens ?? 0),
        }),
        {
          requests: 0,
          turns: 0,
          outputTokens: 0,
          genMs: 0,
          genPureMs: 0,
          inputTokens: 0,
          cacheReadTokens: 0,
          cacheCreationTokens: 0,
        },
      )
      const unlistedTps = rateOf(unlistedTotals.outputTokens, unlistedTotals.genPureMs)
      // 缓存率与会话页、模型明细共用 cacheRateOf 的口径；输入侧为 0 时无读数。
      const unlistedCacheRate = cacheRateOf(
        unlistedTotals.inputTokens,
        unlistedTotals.cacheReadTokens,
        unlistedTotals.cacheCreationTokens,
      )

      // 名单与按 id 计数都为空，才是真的没有可展示的子代理。
      if (agents.length === 0 && unlisted.length === 0) {
        return (
          <Box flexDirection="column">
            <Text dimColor size="caption">子代理 · 独立统计，不计入会话累计</Text>
            <Text dimColor size="caption">当前会话还没有子代理</Text>
          </Box>
        )
      }

      // 名单内子代理的总览：输入/输出/缓存直接来自宿主 AgentInfo 的 usage 明细，
      // 与卡片内的单代理读数同源；首个请求被 /cost 计数前 usage 为空，缓存率无读数。
      const agentUsage = agents.reduce(
        (acc, agent) => {
          const usageRows = agent.usage ?? []
          acc.input += usageRows.reduce((n, row) => n + row.input_tokens, 0)
          acc.output += usageRows.reduce((n, row) => n + row.output_tokens, 0)
          acc.cacheRead += usageRows.reduce((n, row) => n + row.cache_read_input_tokens, 0)
          acc.cacheCreation += usageRows.reduce((n, row) => n + row.cache_creation_input_tokens, 0)
          acc.cost += agent.cost?.usd ?? 0
          return acc
        },
        { input: 0, output: 0, cacheRead: 0, cacheCreation: 0, cost: 0 },
      )
      const agentCacheRate = cacheRateOf(agentUsage.input, agentUsage.cacheRead, agentUsage.cacheCreation)
      const requests = agents.reduce((n, agent) => n + (maps[agent.id]?.requests ?? 0), 0)
      const turns = agents.reduce((n, agent) => n + (maps[agent.id]?.turns ?? 0), 0)
      // 速度分母统一用纯生成耗时；旧记录没有该字段时逐条回退到完整耗时。
      const genPureMs = agents.reduce((n, agent) => {
        const counted = maps[agent.id]
        return n + (counted ? genPureOf(counted) : 0)
      }, 0)
      // 速度的分子必须与分母同源：genPureMs 来自插件的 turn.complete 累计，
      // 因此输出也取同一累计，而不是宿主 /cost 账本（后者含重试、压缩等额外请求）。
      const pluginOutput = agents.reduce((n, agent) => n + (maps[agent.id]?.outputTokens ?? 0), 0)
      const avgTps = rateOf(pluginOutput, genPureMs)

      return (
        // 与其它视图一致：纵向间距统一交给 gap，不插入空 `<Text>` 行。
        <Box flexDirection="column" gap={1}>
          <Text dimColor size="caption">子代理 · 独立统计，不计入会话累计</Text>
          {agents.length > 0 && (
            <Box flexDirection="column" gap={1}>
              <Box flexDirection="row" flexWrap="wrap" rowGap={1}>
                {metric('总用量', fmtTokens(agentUsage.input + agentUsage.output))}
                {metric('输入', fmtTokens(agentUsage.input))}
                {metric('输出', fmtTokens(agentUsage.output))}
                {metric('缓存率', agentCacheRate === null ? '—' : `${agentCacheRate.toFixed(1)}%`, cacheRateLevel(agentCacheRate))}
                {metric('请求次数', String(requests))}
                {metric('轮数', String(turns))}
                {metric('平均速度', avgTps === null ? '—' : `${avgTps.toFixed(1)} t/s`, speedColor(avgTps))}
                {metric('估算费用', `$${agentUsage.cost.toFixed(2)}`)}
              </Box>
              <Text dimColor size="caption">任务列表</Text>
              {/* 每个子代理一张卡片：名称做主行，类型/状态/模型放小字，两行行内指标；
                  卡片之间留一空行，避免多张卡的边框连成一片。 */}
              <Box flexDirection="column" gap={1}>
                {agents.map(agent => {
                  const counted = maps[agent.id]
                  const speed = counted ? rateOf(counted.outputTokens, genPureOf(counted)) : null
                  // 卡片内的输入/输出/缓存率取宿主 AgentInfo 的 usage 明细，与顶部总览同源；
                  // usage 为空（首个请求尚未被 /cost 计数）时不显示 0，按「—」表示无读数。
                  const usageRows = agent.usage ?? []
                  const usageInput = usageRows.reduce((n, row) => n + row.input_tokens, 0)
                  const usageOutput = usageRows.reduce((n, row) => n + row.output_tokens, 0)
                  const usageCacheRate = cacheRateOf(
                    usageInput,
                    usageRows.reduce((n, row) => n + row.cache_read_input_tokens, 0),
                    usageRows.reduce((n, row) => n + row.cache_creation_input_tokens, 0),
                  )
                  return (
                    <Box key={agent.id} flexDirection="column" borderStyle="round" borderColor="#C8C8C8" paddingX={1}>
                      <Text weight="bold">
                        {clip(agent.description || agent.id, Math.max(12, e.props.bodyColumns - 30))}
                      </Text>
                      <Box flexDirection="row" gap={1} flexWrap="wrap">
                        <Text dimColor size="caption">{agent.type}</Text>
                        <Text dimColor size="caption">{agent.status}</Text>
                        <Text dimColor size="caption">
                          {agent.model ? modelLabel(agent.model) : '未知模型'}
                        </Text>
                      </Box>
                      <Box flexDirection="row" gap={2} flexWrap="wrap">
                        {compactMetric('输入', usageRows.length === 0 ? '—' : fmtTokens(usageInput))}
                        {compactMetric('输出', usageRows.length === 0 ? '—' : fmtTokens(usageOutput))}
                        {compactMetric('缓存率', usageCacheRate === null ? '—' : `${usageCacheRate.toFixed(1)}%`, cacheRateLevel(usageCacheRate))}
                      </Box>
                      <Box flexDirection="row" gap={2} flexWrap="wrap">
                        {compactMetric('请求', String(counted?.requests ?? 0))}
                        {compactMetric('速度', speed === null ? '—' : `${speed.toFixed(1)} t/s`, speedColor(speed))}
                      </Box>
                    </Box>
                  )
                })}
              </Box>
            </Box>
          )}
          {unlisted.length > 0 && (
            <Box flexDirection="column" gap={1}>
              <Text dimColor size="caption">
                {narrow
                  ? `未列出的代理循环 · ${unlisted.length} 个`
                  : `宿主未列出的代理循环（工作流子代理或引擎内部任务）· ${unlisted.length} 个`}
              </Text>
              {/* 每个字段独立成一个 Text，由 flexWrap 在字段之间换行：
                  整行塞进一个 Text 时，窄面板会在字符中间断开，读起来像溢出。 */}
              <Box flexDirection="row" gap={1} flexWrap="wrap">
                <Text dimColor size="caption">合计</Text>
                <Text dimColor size="caption">请求 {unlistedTotals.requests}</Text>
                <Text dimColor size="caption">轮数 {unlistedTotals.turns}</Text>
                <Text dimColor size="caption">输入 {fmtTokens(unlistedTotals.inputTokens)}</Text>
                <Text dimColor size="caption">输出 {fmtTokens(unlistedTotals.outputTokens)}</Text>
                <Text dimColor size="caption">缓存率</Text>
                {unlistedCacheRate === null ? (
                  <Text dimColor size="caption">—</Text>
                ) : (
                  <Text color={cacheRateLevel(unlistedCacheRate)} size="caption">
                    {`${unlistedCacheRate.toFixed(1)}%`}
                  </Text>
                )}
              </Box>
              {/* 宿主不提供这些循环的脚本名与状态，列表按 workflow run 分组：
                  组标题显示 run id 与数量，组内按 agentIndex 标注序号；无 runId 的旧记录
                  归入「无分组」。指标与会话页同口径，旧快照缺输入/缓存字段时按 0 展示。 */}
              {/* 组标题只在拿到 runId 时显示；旧记录没有 runId 时直接平铺，
                  卡片标题回退到 agentId，不显示「无分组」这类空分组。 */}
              {unlistedGroups.map(([runId, items]) => (
                <Box key={runId === '' ? 'ungrouped' : runId} flexDirection="column" gap={1}>
                  {runId !== '' && (
                    <Text dimColor size="caption">{`${runId} · ${items.length} 个`}</Text>
                  )}
                  <Box flexDirection="column" gap={1}>
                    {items.map(([id, counted]) => {
                      const speed = rateOf(counted.outputTokens, genPureOf(counted))
                      const rate = cacheRateOf(
                        counted.inputTokens ?? 0,
                        counted.cacheReadTokens ?? 0,
                        counted.cacheCreationTokens ?? 0,
                      )
                      return (
                        <Box key={id} flexDirection="column" borderStyle="round" borderColor="#C8C8C8" paddingX={1}>
                          <Text dimColor size="caption">
                            {counted.workflowIndex !== undefined ? `#${counted.workflowIndex} · ` : ''}
                            {counted.spawnDescription
                              ? clip(counted.spawnDescription, Math.max(12, e.props.bodyColumns - 30))
                              : clip(id, Math.max(12, e.props.bodyColumns - 6))}
                          </Text>
                          <Box flexDirection="row" gap={1} flexWrap="wrap">
                            <Text dimColor size="caption">
                              {counted.model ? modelLabel(counted.model) : '未知模型'}
                            </Text>
                            <Text dimColor size="caption">请求 {counted.requests}</Text>
                            <Text dimColor size="caption">轮数 {counted.turns}</Text>
                            <Text dimColor size="caption">
                              速度 {speed === null ? '—' : `${speed.toFixed(1)} t/s`}
                            </Text>
                            <Text dimColor size="caption">
                              最近 {counted.lastSeenAt ? formatTime(counted.lastSeenAt) : '—'}
                            </Text>
                          </Box>
                          <Box flexDirection="row" gap={2} flexWrap="wrap">
                            {compactMetric('输入', fmtTokens(counted.inputTokens ?? 0))}
                            {compactMetric('输出', fmtTokens(counted.outputTokens))}
                            {compactMetric('缓存率', rate === null ? '—' : `${rate.toFixed(1)}%`, cacheRateLevel(rate))}
                          </Box>
                        </Box>
                      )
                    })}
                  </Box>
                </Box>
              ))}
              {/* 脚注由外层 gap 分隔。 */}
              <Text dimColor size="caption">宿主不提供这些循环的名称与费用；模型取最近一次响应。</Text>
            </Box>
          )}
        </Box>
      )
    }

    const titleView = () => {
      /**
       * 时间线的一行：marker 是圆点或竖向轨道，text 是右侧内容。
       * 颜色只给实心圆点，文字用 dim/粗体表达层级。
       */
      type TimelineLine = {
        marker: string
        color?: string
        text: string
        bold?: boolean
        dim?: boolean
      }

      const wide = e.props.bodyColumns >= 48
      const contentColumns = Math.max(8, e.props.bodyColumns - 2)
      const lines: TimelineLine[] = []

      if (titleMilestones.length === 0 && titleSnapshot?.title) {
        // 热重载后历史尚未写入、但标题状态还在：先展示当前标题，等下一次提炼补记录。
        lines.push({
          marker: '●',
          color: '#17C964',
          text: `${titleClock(titleSnapshot.generatedAt, wide)} · 当前`,
          dim: true,
        })
        for (const text of wrapCells(titleSnapshot.title, contentColumns)) {
          lines.push({ marker: '│', text, bold: true })
        }
        lines.push({ marker: '│', text: '等待下一次提炼', dim: true })
        lines.push({ marker: '│', text: '', dim: true })
      } else if (titleMilestones.length === 0) {
        // 空状态只留标题行和触发说明，不再叠一行页脚：三行说同一件事，窄面板里最挤。
        lines.push({ marker: '○', text: '暂无标题记录' })
        lines.push({ marker: '│', text: '发送消息后自动提炼', dim: true })
      } else {
        titleMilestones.forEach((item, index) => {
          const isLast = index === titleMilestones.length - 1
          // 设置钩子未写回 appliedTitle 时，最新一条仍是待应用状态。
          const pending = isLast && (appliedTitle === null || appliedTitle !== item.title)
          const label = item.kind === 'first' ? '首轮' : `第${item.turn}轮刷新`
          const meta = [titleClock(item.at, wide), label]
          if (isLast) meta.push(pending ? '待应用' : '当前')
          if (wide && item.model) meta.push(modelLabel(item.model))
          lines.push({
            marker: pending ? '○' : '●',
            color: pending ? undefined : '#17C964',
            text: clip(meta.join(' · '), contentColumns),
            dim: true,
          })
          for (const text of wrapCells(item.title, contentColumns)) {
            lines.push({ marker: '│', text, bold: true })
          }
          const desc = item.previous
            ? `由「${titleBodyOf(item.previous)}」更新 · ${(item.durationMs / 1000).toFixed(1)}s`
            : `首次提炼 · ${(item.durationMs / 1000).toFixed(1)}s`
          for (const text of wrapCells(desc, contentColumns)) {
            lines.push({ marker: '│', text, dim: true })
          }
          lines.push({ marker: '│', text: '', dim: true })
        })
      }

      // 页脚只在有内容时占一行：空状态自己已经说明触发方式，再补一行脚注只是重复；
      // 有记录时页脚承担滚动提示，必须留着。先定页脚有无，再算可见行数，避免循环依赖。
      const hasFooter = !autoSessionTitle || titleMilestones.length > 0
      const visible = Math.max(1, e.props.scroll.bodyRows - (hasFooter ? 1 : 0))
      const maxOffset = Math.max(0, lines.length - visible)
      const offset =
        titleScrollValue < 0
          ? maxOffset
          : Math.min(Math.max(0, titleScrollValue), maxOffset)
      titleTimelineLineCount = lines.length
      titleTimelineVisibleRows = visible
      const shown = lines.slice(offset, offset + visible)
      const footer = !autoSessionTitle
        ? '自动提炼已关闭 · 历史记录保留'
        : titleMilestones.length === 0
          ? ''
          : `共 ${titleMilestones.length} 次 · ${maxOffset > 0 ? '滚轮/↑↓ 浏览' : '最新在下'}`

      if (e.props.placement === 'widget') {
        const latest = titleMilestones[titleMilestones.length - 1]
        return (
          <Box flexDirection="column">
            <Text weight="bold">
              {latest?.title ?? titleSnapshot?.title ?? '尚未生成标题'}
            </Text>
            <Text dimColor size="caption">
              共 {titleMilestones.length} 次变化
            </Text>
          </Box>
        )
      }

      return (
        <Box flexDirection="column">
          {shown.map((line, index) => (
            <Box key={`title-line-${index}`} flexDirection="row">
              <Text color={line.color} dimColor={line.color === undefined}>
                {line.marker}
              </Text>
              <Text dimColor={line.dim} weight={line.bold ? 'bold' : undefined}>
                {` ${line.text}`}
              </Text>
            </Box>
          ))}
          {footer ? (
            <Text dimColor size="caption">
              {footer}
            </Text>
          ) : null}
        </Box>
      )
    }

    // 页签行与内容之间的留白：高面板（16 行以上）用两行，把页签、标题行与页脚拉开；
    // 矮面板（小窗口、widget）保持一行，先把行数留给内容。宿主只给行数，没有像素换算。
    const headerGap = (e.props.scroll?.bodyRows ?? 0) >= 16 ? 2 : 1

    return (
      <Box flexDirection="column" gap={headerGap}>
        {/* 页签行：五个页签靠左，速度视图的宽/窄切换按钮靠最右。页签先放进一层可换行、
            可收缩的内层容器：按钮带宿主原生内边距，窄面板一行放不下五个时，最后一个会被
            裁到可视区外（连当前选中态都看不到）；换行后最多多占一行，五个页签始终完整。
            内层容器撑满切换按钮之外的宽度，宽面板仍是一行、按钮贴右。按钮用双向箭头 ↔
            表示来回切换：宿主字体没有 toggle 开关字形，按钮内也只接受文字，箭头是语义
            最接近的切换符号。plain 去掉终端 chrome，dimColor 让图标安静，悬停或聚焦时
            恢复全亮；按钮只在速度页签、双视图切换模式下出现。 */}
        <Box flexDirection="row" width={e.props.bodyColumns} gap={1} alignItems="flex-start">
          <Box flexDirection="row" flexWrap="wrap" flexGrow={1} flexShrink={1} gap={1}>
            {tab('speed', '速度')}
            {tab('enhance', '增强')}
            {tab('session', '会话')}
            {tab('agents', '代理')}
            {tab('title', '标题')}
          </Box>
          {canToggleView && (
            <Button
              key="toggle-speed-view"
              label="↔"
              plain
              dimColor
              onPress={() => {
                void update($, viewOverride, () => (speedWide ? 'narrow' : 'wide'))
              }}
            />
          )}
        </Box>
        {current === 'speed' && speedView()}
        {current === 'enhance' && enhanceView()}
        {current === 'session' && sessionView()}
        {current === 'agents' && agentsView()}
        {current === 'title' && titleView()}
      </Box>
    )
  })

  // 标题时间线自己滚数据窗口：树高固定，页脚不参与偏移，表头不会滚走。
  on('ui.scroll', { requestId: PANE_ID }, async ($, e, next) => {
    if ((await read($, view)) !== 'title') return next(e)
    const max = Math.max(0, titleTimelineLineCount - titleTimelineVisibleRows)
    const current = await read($, titleScroll)
    const base = current < 0 ? max : Math.min(Math.max(0, current), max)
    const offset = Math.min(max, Math.max(0, base + e.by))
    await update($, titleScroll, () => (offset >= max ? -1 : offset))
    $.ui.invalidate('ui.render')
    return {}
  })

  on('ui.key', { component: 'Pane', requestId: PANE_ID }, async ($, e, next) => {
    if ((await read($, view)) !== 'title') return next(e)
    const action = e.action
    const max = Math.max(0, titleTimelineLineCount - titleTimelineVisibleRows)
    let delta: number | null = null
    if (action === 'pane:scrollUp') delta = -1
    else if (action === 'pane:scrollDown') delta = 1
    else if (action === 'pane:pageUp') delta = -titleTimelineVisibleRows
    else if (action === 'pane:pageDown') delta = titleTimelineVisibleRows
    else if (action === 'pane:top') {
      await update($, titleScroll, () => 0)
      $.ui.invalidate('ui.render')
      return {}
    } else if (action === 'pane:bottom') {
      await update($, titleScroll, () => -1)
      $.ui.invalidate('ui.render')
      return {}
    } else {
      return next(e)
    }

    const current = await read($, titleScroll)
    const base = current < 0 ? max : Math.min(Math.max(0, current), max)
    const offset = Math.min(max, Math.max(0, base + delta))
    await update($, titleScroll, () => (offset >= max ? -1 : offset))
    $.ui.invalidate('ui.render')
    return {}
  })
}

// ---------------------------------------------------------------------------
// 注册
// ---------------------------------------------------------------------------

export const register: Register = (on, options) => {
  // 延迟分档阈值来自 userConfig；/config 改动会重新加载模块并再次执行这里。
  applyLatencyConfig(options)
  applySpeedConfig(options)
  applyRequestWindowConfig(options)
  applyViewConfig(options)
  applyResetConfig(options)
  applyTitleConfig(options)
  registerCollectors(on)
  registerTitleHooks(on)
  registerUi(on)

  // 宿主测量推送：每轮主循环结束后与配额窗口变化时给出最新上下文与费用。
  // 正常测量只同步上下文缓存并要求面板重绘；回填仅在内存为空时写 state，
  // 用于 /rewind 重建会话状态后的自愈，不影响生成中的状态行。
  on('session.measure', async ($, e, next) => {
    statusCache.contextPercent = e.context.percent ?? null
    // rewind 后宿主重建了会话级 state：每轮测量时补一次回填，让本轮结束时的
    // 累计基于完整历史而不是仅本轮。不 await，避免拖慢测量事件的其它钩子。
    void ensureSessionRestored($)
    $.ui.invalidate('ui.render')
    return next(e)
  })

  // 会话压缩：钩子在压缩开始前触发，await next(e) 返回时压缩已完成。
  // 压缩前的状态行缓存与已打开的面板不再代表当前窗口，宿主在新窗口第一次响应前
  // 也不提供上下文读数；这里重读一次并按无读数处理，再要求宿主重绘面板。
  on('session.compact', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId !== undefined) {
      // 子代理或 fork 自己的转录压缩，不影响主会话窗口，不刷新主状态行。
      $.ui.log(`usage-toolbar: 子代理压缩不刷新主会话读数 agent=${e.agentId}`, { to: 'debug' })
      return result
    }

    try {
      await refreshStatus($)
      $.ui.invalidate('ui.render')
    } catch (error) {
      $.ui.log(`usage-toolbar: 压缩后刷新用量失败 ${String(error)}`, { to: 'debug' })
    }
    return result
  })

  // 会话开始：恢复增强记录、注册命令并初始化状态行。
  // 用量统计不在这里重置：热重载保留状态，应用重启后由 loadHistory 末尾的回填恢复。
  on('session.start', async ($, e, next) => {
    await loadRecords($)
    await loadTitleHistory($)
    // 阈值配置无效时已回退默认值，这里补一条调试日志便于定位。
    if (latencyConfigIssue) {
      $.ui.log(`usage-toolbar: ${latencyConfigIssue}`, { to: 'debug' })
    }
    if (speedConfigIssue) {
      $.ui.log(`usage-toolbar: ${speedConfigIssue}`, { to: 'debug' })
    }
    if (requestWindowIssue) {
      $.ui.log(`usage-toolbar: ${requestWindowIssue}`, { to: 'debug' })
    }
    if (viewConfigIssue) {
      $.ui.log(`usage-toolbar: ${viewConfigIssue}`, { to: 'debug' })
    }
    if (titleConfigIssue) {
      $.ui.log(`usage-toolbar: ${titleConfigIssue}`, { to: 'debug' })
    }
    void startHistoryLoad($)
    await $.command.register({ name: 'usagebar', description: '打开用量面板' })
    await $.command.register({ name: 'enhance', description: '增强当前输入框草稿' })
    // 重置开关关闭时不注册命令；已注册的旧命令由 command.run 处理器拦截。
    if (canResetSession) {
      await $.command.register({ name: 'resetusage', description: '重置当前会话统计' })
    }
    // 开关关闭时清掉可能残留的确认态，避免重新开启后直接落在确认步骤。
    if (!canResetSession) await update($, resetConfirming, () => false)
    if (!canClearEnhance) await update($, clearConfirming, () => false)
    await refreshStatus($)

    // 语录轮播：每秒推进动画帧，每 5 秒换一句；只有主循环生成时才写入。
    // 热重载会停止旧副本的定时器，这里先取消本实例的旧定时器再启动新的。
    tickerTimer?.cancel()
    tickerTimer = $.clock.every(TICKER_TICK_MS, () => {
      void (async () => {
        const current = await read($, ticker)
        if (!current?.isWorking) return
        const frame = current.frame + 1
        const shouldRotate = frame % TICKER_PHRASE_EVERY_TICKS === 0
        const index = shouldRotate ? (current.index + 1) % TICKER_PHRASES.length : current.index
        const phrase = shouldRotate ? (TICKER_PHRASES[index] ?? current.phrase) : current.phrase
        await update($, ticker, value => (value ? { ...value, frame, index, phrase } : value))
      })()
    })

    return next(e)
  })

  on('command.run', { command: 'usagebar' }, async $ => {
    // 普通打开从头开始，不继承上一次遗留的危险确认。
    await update($, resetConfirming, () => false)
    await update($, clearConfirming, () => false)
    const opened = await openUsagePane($)
    if (opened.isPlaced) return { text: '用量面板已打开' }

    return { text: `用量面板未打开：${opened.reason ?? '当前窗口宽度不足'}` }
  })

  on('command.run', { command: 'enhance' }, async $ => {
    await runEnhance($)

    return { text: '提示词增强已结束' }
  })

  on('command.run', { command: 'resetusage' }, async $ => {
    // 配置关闭后命令可能仍留在旧注册里，这里再拦一次，避免绕过开关执行重置。
    if (!canResetSession) {
      $.ui.log('usage-toolbar: 重置功能已关闭，忽略 /resetusage', { to: 'debug' })
      $.ui.toast('重置会话统计已在配置中关闭')
      return {}
    }
    // 不直接重置，也不在会话里弹确认卡：打开面板并停在第二步确认。
    // 不返回 text：成功或取消都不在对话里留行。
    const opened = await openUsagePane($)
    if (!opened.isPlaced) {
      $.ui.log('usage-toolbar: 重置未执行：用量面板无法打开', { to: 'debug' })
      $.ui.toast('重置未执行：用量面板无法打开')
      return {}
    }

    await update($, view, () => 'session')
    await update($, clearConfirming, () => false)
    await update($, resetConfirming, () => true)

    return {}
  })
}
