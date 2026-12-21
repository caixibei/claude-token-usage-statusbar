#!/usr/bin/env node
/**
 * UserPromptSubmit 设置钩子：把插件为本会话提炼的标题写入宿主。
 *
 * <p>mod 的函数钩子负责调用模型并生成标题，但桌面宿主不会把 classic.UserPromptSubmit
 * 的结果交给 mod；标准设置钩子是宿主真正执行的路径。mod 把标题写到工作区的
 * `.usage-title-cache/<session_id>.json`，这里在用户提交消息时读取并输出
 * hookSpecificOutput.sessionTitle。</p>
 *
 * <p>输入是宿主的 UserPromptSubmit stdin JSON（含 session_id 与 cwd），输出只写
 * 一段 JSON；读缓存或写回 appliedTitle 失败时把原因写到
 * ~/.claude/usage-toolbar/title-hook.log，不污染 stdout。</p>
 */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const logFile = path.join(os.homedir(), '.claude', 'usage-toolbar', 'title-hook.log')

/** 诊断日志：失败不影响钩子输出。 */
function log(line) {
  try {
    fs.mkdirSync(path.dirname(logFile), { recursive: true })
    fs.appendFileSync(logFile, `${new Date().toISOString()} ${line}\n`)
  } catch {
    // 诊断写盘失败时静默：标题写入本身不能因此中断。
  }
}

let input = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', chunk => {
  input += chunk
})
process.stdin.on('end', () => {
  try {
    const event = JSON.parse(input || '{}')
    const sessionId = typeof event.session_id === 'string' ? event.session_id : ''
    const cwd = typeof event.cwd === 'string' ? event.cwd : process.cwd()
    if (!sessionId) {
      log('skip: no session id')
      return
    }

    const safe = sessionId.replace(/[^A-Za-z0-9_-]/g, '')
    const file = path.join(cwd, '.usage-title-cache', `${safe}.json`)
    let cached = null
    try {
      cached = JSON.parse(fs.readFileSync(file, 'utf8'))
    } catch {
      // 首次消息还没有缓存：正常放行，等下一次提交再写入标题。
    }
    const title =
      cached && typeof cached.title === 'string' ? cached.title.trim() : ''
    if (!title) return

    // 标记已应用：面板据此把最新一条里程碑从「待应用」切换为「当前」。
    try {
      fs.writeFileSync(
        file,
        JSON.stringify({ ...cached, title, appliedAt: Date.now(), appliedTitle: title }),
      )
    } catch (error) {
      log(`applied marker failed: ${String(error)}`)
    }

    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: { hookEventName: 'UserPromptSubmit', sessionTitle: title },
      }),
    )
  } catch (error) {
    // 钩子失败时放行原消息：不输出任何内容，宿主按无标题处理。
    log(`error=${String(error)}`)
  }
})