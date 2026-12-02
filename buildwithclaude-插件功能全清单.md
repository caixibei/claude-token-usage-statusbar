### agents
agents-blockchain-web3 :: 内置区块链开发者与 Hyperledger Fabric 开发者 2 个子代理，专注区块链开发、智能合约与 Web3 应用。
agents-business-finance :: 内置商业分析师、法律顾问、支付集成、量化分析师 4 个子代理，辅助商业分析、财务建模与 KPI 跟踪。
agents-crypto-trading :: 内置套利机器人、币市分析师、风险经理、交易员、DeFi 策略师 5 个子代理，覆盖加密交易与市场分析。
agents-data-ai :: 内置 12 个子代理，覆盖数据工程、机器学习、MLOps、提示词工程、上下文管理与任务分解等 AI 开发全流程。
agents-design-experience :: 内置 UI/UX 设计师与无障碍专家 2 个子代理，用于界面设计、可访问性审查与用户体验优化。
agents-development-architecture :: 内置 12 个架构与开发子代理，含后端/GraphQL 架构师、Next.js、iOS 专家与遗留系统现代化等。
agents-infrastructure-operations :: 内置 8 个子代理，覆盖云架构、数据库管理与优化、部署、DevOps 排障、网络工程与 Terraform。
agents-language-specialists :: 内置 12 个语言专家子代理，覆盖 Python、Go、Rust、Java、TypeScript、SQL 等主流语言的深度开发。
agents-quality-security :: 内置 15 个子代理，包括代码审查、安全审计、调试排错、性能工程、MCP 安全与测试、事故响应等。
agents-sales-marketing :: 内置 7 个子代理，覆盖内容营销、客户支持、销售自动化、社交媒体文案、短视频剪辑与 AI 网红运营。
agents-specialized-domains :: 内置 10 个领域子代理，含知识图谱、元数据与标签管理、文本比较校验、URL 链接提取与游戏开发。
agents-documentation :: 内置 API 文档编写、Docusaurus 专家与 Markdown 格式化 3 个子代理，用于技术文档撰写与校验。
agents-research :: 内置 9 个研究子代理，覆盖学术、市场与技术研究，含研究协调/编排、综合分析与研究简报生成。
agents-media-content :: 内置 11 个子代理，专注播客全流程：转写、元数据、趋势挖掘、SEO、音频质量控制及 OCR 校对。
agents-ai-agents :: 内置 5 个子代理，聚焦多智能体编排与 MCP 生态：代理专家、MCP 部署编排、注册表导航与项目主管。
all-agents :: 打包收录全部 117 个专业子代理（11 大类），一次安装即获得本市场 agents 分类的完整能力合集。

### commands
commands-api-development :: 提供 4 个斜杠命令（design-rest-api、doc-api、generate-api-documentation、implement-graphql-api），用于设计 REST/GraphQL API 并自动生成接口文档。
commands-automation-workflow :: 仅含 act 一个命令，按 RED-GREEN-REFACTOR 的 TDD 循环从 todo.md 取任务：规划、建分支、实现、勾选并提交。
commands-ci-deployment :: 11 个命令覆盖 CI/CD 全流程：ci-setup、容器化、hotfix-deploy、rollback-deploy、Kubernetes 部署与自动化发布、变更日志准备等。
commands-code-analysis-testing :: 19 个测试与代码分析命令：TDD、变异/属性测试、e2e-setup、负载与视觉测试、覆盖率、repro-issue、代码清理与优化等。
commands-context-loading-priming :: 4 个上下文预热命令（context-prime、prime、initref、rsi），让 Claude 快速加载项目上下文并进入特定任务状态。
commands-database-operations :: 3 个数据库命令：design-database-schema 设计表结构、create-database-migrations 生成迁移、optimize-database-performance 优化查询性能。
commands-documentation-changelogs :: 10 个文档命令：生成架构文档、入门指南、故障排查与迁移指南、更新文档、追加变更日志、加载 llms.txt 等。
commands-framework-svelte :: 16 个 Svelte/SvelteKit 专属命令：脚手架、组件生成、调试、迁移、无障碍检查、性能优化，以及 Storybook 集成与测试全覆盖。
commands-game-development :: 仅含 unity-project-setup 一个命令，用于初始化和配置 Unity 游戏项目的开发工作流。
commands-integration-sync :: 12 个外部系统集成命令，主打 GitHub Issues 与 Linear 双向同步：批量导入、PR 转任务、冲突解决、同步状态查看与自动化配置。
commands-miscellaneous :: 4 个通用小命令：five 做 Five Whys 根因分析、mermaid 画图、use-stepper 结构化分步解决问题、share-your-story 分享使用故事。
commands-monitoring-observability :: 2 个命令：add-performance-monitoring 为应用加性能监控埋点，setup-monitoring-observability 搭建完整监控与可观测体系。
commands-performance-optimization :: 6 个性能命令：性能审计、构建优化、包体积优化、缓存策略实施、CDN 优化及系统行为模拟器。
commands-project-setup :: 6 个项目初始化命令：开发环境搭建、lint、格式化、monorepo、限流配置及依赖现代化升级。
commands-project-task-management :: 17 个项目管理命令：生成 PRD/PRP/JTBD、init-project 初始化、里程碑跟踪、项目健康检查、PAC 工单/史诗管理及对接 Linear。
commands-security-audit :: 4 个安全命令：security-audit 安全审计、dependency-audit 依赖漏洞扫描、security-hardening 安全加固、add-authentication-system 搭建认证体系。
commands-simulation-modeling :: 8 个场景模拟与决策建模命令：未来情景生成、决策树探索、约束建模、数字孪生、市场响应建模与模拟校准。
commands-team-collaboration :: 12 个团队协作命令：站立会报告、冲刺规划、issue 分诊、架构评审、回顾分析、工作量均衡、估算助手与经验沉淀。
commands-typescript-migration :: 仅含 migrate-to-typescript 一个命令，引导将 JavaScript 项目渐进迁移到 TypeScript。
commands-utilities-debugging :: 14 个调试与实用命令：debug-error、code-review、explain-code、refactor-code、ultra-think 深度思考、目录深潜、清理分支等。
commands-version-control-git :: 12 个 Git 命令：commit/commit-fast 快速提交、创建 PR、修复 GitHub issue、pr-review、创建 worktrees、husky 配置与分支改名。
commands-workflow-orchestration :: 9 个工作流编排命令：start、resume、status、sync、find、log、report 等管理任务状态与进度报告，适合跟踪多步骤工作流。
all-commands :: 打包合集插件，一键安装全部 22 个分类共 174 个斜杠命令，无需逐个挑选单项命令插件。

### hooks
hooks-automation :: 自动化钩子合集，含变更触发构建、依赖检查、免确认执行、Slack 通知等事件驱动自动化钩子。
hooks-development :: 开发辅助钩子合集：变更追踪、文件备份、保存时 lint、智能格式化，围绕日常编码流程自动化。
hooks-formatting :: 格式化钩子：编辑 JavaScript/Python 文件后自动调用对应格式化工具，保持代码风格统一。
hooks-git :: Git 钩子合集：自动 git add、变更暂存、智能提交、约定式提交信息及 openspec 自动归档。
hooks-notifications :: 通知钩子合集：任务完成与出错事件推送 Slack、Discord、Telegram（含详细/简易/仅错误模式），Bash 执行前可提醒。
hooks-performance :: 性能钩子：性能监控与上下文监控，跟踪会话上下文占用与运行性能状况。
hooks-security :: 安全钩子：文件保护、分支守卫与安全扫描，防止误改敏感文件及危险分支操作。
hooks-testing :: 测试钩子：代码变更后自动运行测试或调用测试运行器，帮助及时回归验证。
all-hooks :: 28 个自动化钩子的完整合集打包，覆盖 git、格式化、测试、安全、通知、性能等场景，一次安装全量启用。
show-receipts :: Stop 钩子：Agent 宣称“测试通过/构建成功”时核验会话记录中最后一次编辑后确有退出码 0 的对应命令，否则阻止结束；单文件标准库 Python，也支持 Codex。
done-gate :: Stop/PostToolUse 钩子：代码编辑后必须运行且通过的已识别测试命令才能结束回合，管道/掩码/失败不算；两次提醒后放行并警告，仓库配置只能追加检查。
treeproof :: Stop/TaskCompleted 钩子：编辑后须存在针对当前 git 树的通过测试（in-toto 签名回执）才能结束回合；附 receipt_run/query/verify MCP 工具，需安装 treeproof 二进制。
greenbar :: Stop 钩子：按 .claude/done-gate.json 运行测试/类型检查/lint，不通过则阻止结束；PreToolUse 守卫禁读 .env 与密钥文件、禁删测试、禁 force-push 和 --no-verify。

### skills
all-skills :: 约 110 个技能的官方大合集，覆盖文档处理、开发、自动化、CRM、DevOps、业务生产力与创意协作，含 Airtable、Asana、BambooHR 等工具自动化及 Artifacts 构建、品牌规范技能，一次安装全量获得。
yylo-skills :: YYLO 维护的可复用 agent 技能集，独立版本化，服务 YYLO CLI 与 YYLO Ledger：提供 ledger 任务管理、wiki、工作流与工件记录、项目理解、规划及 Ralph 执行循环等能力。
agentkit-dev-skills :: 13 个 MIT 开发者技能：diff 审查、复现优先调试、PR 描述、安全重构、依赖升级、代码库解释、安全快审、测试输出证明、会话交接、AGENTS.md 编写与审计、子代理编写；纯技能无钩子无 MCP 无网络调用。
govisit :: GoVisit 旅行信息总入口插件，通过全套 toolkit 技能读取已发布的旅行信息，仅只读，不写入任何数据。
govisit-travel-planner :: 旅行规划技能：用 GoVisit 发现目的地，研究地点、分类、合集与活动，辅助制定行程，只读操作。
govisit-destination :: 目的地档案技能：查找并检视目的地档案及其已发布库存内容，只读；目的地数据更新功能在规划中。
govisit-local-business :: 本地商家技能：查找并检视商家档案及其所在目的地的本地上下文，只读；商家数据更新功能在规划中。

### development
mobile-debug-tools :: 通过 mobile-debug-mcp 服务器与配套技能，让 Claude 检查并操作 Android/iOS 应用，完成移动端调试。
crosstalk :: 跨仓库会话委派：/ask-peer 命令让本仓库的 Claude 把工作交给另一仓库的会话，请求格式避免多轮往返，含发送与应答两个技能。
slopmop :: AI 代码质量门禁：refit 入库、swab/scour/buff/sail 修复循环与 barnacle 摩擦上报，6 个斜杠命令加技能，需配套 slopmop CLI。
archcore :: 规格驱动开发与上下文工程：init/plan/document/review 命令、两个子代理与 SessionStart 等钩子，规格与决策存 Git，需 Archcore CLI 提供 MCP 工具。
nextjs-expert :: Next.js 专家技能包：App Router、Server Components、Route Handlers、Server Actions、认证五组技能，附 scaffold/optimize/add-auth 命令。
frontend-design-pro :: 前端设计向导：交互式向导、趋势研究、moodboard、浏览器灵感分析、配色与字体选择、WCAG 无障碍，3 个命令加 6 个技能。
shipwright :: 用自然语言描述应用即可自主构建、测试、部署：9 阶段流水线、4 种技术栈、企业级安全钩子，提供 /build 命令与专属 agent。
claude-github-tools :: GitHub 工作流技能集：创建 issue、PR 审查分诊、积压摘要与快赢任务、发布状态、Actions 编写，共 7 个技能，4 个由插件 venv 脚本支撑。
ultracost :: ultracode 动态工作流的按阶段模型路由与成本闸门：为每个子代理阶段固定模型与 effort，启动前估算成本，PreToolUse 钩子拦截静默继承 Opus 的阶段。
forge :: 全生命周期 SDLC 编排器：SRS 到发布共 12 阶段流水线，专职子代理、跨会话持久记忆、自动反思、门禁执行与从重复流程挖掘新技能。
claude-md-kit :: CLAUDE.md 脚手架与审计：/claude-md-new 按实战模板和仓库真实命令生成，/claude-md-audit 打分并给出最差优先的修复清单，附多场景示例文件。
chamnan :: 让仓库记住自己的工程上下文：架构索引与影响图替代反复扫描文件，工作状态、会话记录与决策沉淀为仓库内 Markdown，适合长期维护的仓库。
isitdone :: 别让 Claude 提前说完成：Stop 钩子运行仓库真实测试/类型检查/lint 并阻塞回合，PostToolUse 钩子警告削弱测试的编辑，纯本地无 LLM 调用。
carrick :: TypeScript 跨服务代码索引：每次编辑后把该文件的路由、调用与跨服务类型不匹配注入会话，注册语言服务器，配合 MCP 按意图搜索函数。
production-fast-api-template :: FastAPI+RAG+Agent 后端生产规范：项目结构、异步执行、Pydantic、API 约定、护栏、DeepEval/Ragas 评估与 API/LLM 安全，共 9 份文档技能。
ti-edgeai-skills :: TI 边缘 AI 处理器开发技能：TIDL 编译与 int8 校准、主机与板端输出比对、GStreamer 配置与逐层 profiling，改动板子状态前会先询问。
figma-maxxing :: 操作真实 Figma 文件的技能：Plugin API 坑位、每次写入前后检查、评论跟进到已验证修复、交付门禁，面向设计交接与 QA。
bestax :: Bestax（Bulma v1 的 React 组件库）技能：表单、布局、主题、图标、迁移等 7 个技能加 bestax-mcp 服务器，从本地索引回答组件与 CSS 变量。
lnpl :: LNPL 语言（linkly LLM 原生平台）编写与验证：路由到编译器词表、保存时呈现编译诊断、独立评审子代理、派生规格用例并以证据收尾。
ngx-json-render :: Angular 生成式 UI：定义组件目录与注册表，用 json-render 渲染模型生成的 JSON 规格，signal 流式渲染，附 Angular Material 目录与测试检查。
kernel-development-skills :: Linux 内核开发实战指南：驱动编写与裁剪顺序、devicetree/DTS、Kconfig、按症状调试、KUnit/kselftest、补丁提交与 stable/LTS 树。
website-design :: 设计并构建像真实产品的网站与落地页：从真实网站提炼方向写入 DESIGN.md，移动桌面双端适配并自审，含 landing-page 等三技能。
mobile-app-design :: 设计原生质感的 iPhone 界面与流程：引导、注册、付费墙、权限、设置等，对照 Apple 约定与真实 iOS 应用自审，含 ios-flows 等三技能。
paywall-pricing-design :: 设计清晰诚实的付费墙、升级页与定价页：价值先行、真实价格与续订条款、恢复购买与各类加载错误状态，三技能覆盖布局与审查。
hiway-kit :: 编码代理纪律套件：带可执行完成判据的计划文件、开发验证流水线、对抗式审查与安全扫描、完成门禁；15 技能、15 子代理、5 个 Python 钩子，全离线。
ainotate :: 让 AI 用标注截图回答在哪里：编号步骤、箭头、方框与标签，自动脱敏邮箱和 token，以 MCP 方式提供。
dex :: 分析工程技能：数仓探索、dbt 与语义建模、schema 漂移维护；本地引擎只读且带成本闸门，项目改动以 diff 呈现，需本地 shell 与 uv。
skill-skill :: 编写、升级或审计 Claude 技能：把真实纠正提炼为规则、必需产物、门禁与脚本，并以 0-100 健康分 lint 任意技能文件夹。
usethisskill :: 按任务发现 agent 技能并排查看改了什么的证明，安装前安全检查任意 GitHub 链接的技能；含 find-proven-skill 技能与托管 MCP。
testoptim :: 用 TestOptim 对 Web 应用跑 AI QA 测试并修复发现的 bug：重测改动页面、读取高危问题截图与复现步骤后修复复测，需账号与 API key。
lexio-api :: Lexio 租车管理软件 REST API v1 集成技能：报价、租车、取还车、支付、车队与客户同步，含幂等键与限流约定，改动预订或金额前先询问。
tinyeval :: 用一个 bash 文件在真实输入上对比 prompt、模型或 LLM 调用改动前后的表现，并把检查固化为仓库内测试用例，语言不限。
nogpu :: 挖出应用反复执行的 LLM 分类/路由调用，本地提取历史决策，经确认上传后评估小型 CPU 模型能否独立承担，买断后可离线运行，含 MCP 服务器。
trayui :: 用 Tray UI 纯 HTML/CSS 设计系统构建页面：108 组件、64 整屏块、118 图标、10 主题，技能自带文档与 Node 检查器校验产出的标记。
skill-combo-bench :: 衡量技能组合如何改变 agent 行为的离线可审计基准：6 项指标、确定性 mock 循环与多框架适配器验证，完整 Python 测试架。

### productivity
pine :: 连接 Pine AI 个人助理的 MCP 服务器，让 Claude 代办现实世界任务并跟进进度与结果。
claude-ops :: 商业运营指挥中心：30 个技能、14 个智能体加后台守护进程，管理通讯（WhatsApp/邮件/Slack）、项目、AWS、营收、电商与营销，含 /gtm 规划器与 YOLO C-suite 代理。
interview :: 提供一条访谈式命令，通过逐项提问帮你打磨大型功能规划与规格说明，再落地成完整方案文档。
obsidian-skills :: 3 个 Obsidian 技能：支持 wikilink/嵌入/标注的 Markdown、Bases 数据库视图与 Canvas 可视化画布，让 Claude 正确读写 Obsidian 笔记库。
origin :: AI 工作记忆：brief/capture/recall/handoff/distill 等 12 个技能加本地守护进程与 MCP，让决策、经验与项目上下文跨会话延续。
travel-agent-skill :: 私人旅行管家：一句话规划旅行，联网查实时车次、景点美食，生成 HTML 攻略，行程项带 12306/携程/高德一键跳转。
usage-limits :: 读取 5 小时与每周 Claude Code 用量余量，换算成剩余可用轮次而非百分比，识别套餐档位、按模型与项目拆分消耗并添加状态栏。
computer-use :: Codex 式电脑操作：经无障碍树驱动 Windows/macOS 应用，比截图省约 20 倍 token，可与人共用桌面互不抢输入。
curviate :: LinkedIn 运营技能集：经 Curviate CLI 管理主页与公司、搜索、收件箱私信、帖子评论、人脉及招聘与销售导航界面。
papi :: 托管式项目管理：把计划拆成带构建规格的循环任务，逐项交给 agent 执行并记录结果，跨会话保留决策，新会话从断点续跑。
active-memory :: /amhandoff 生成完整交接文件，用暗号与检查点提醒切换时机，让换新会话时不丢任何规则、修正与数字。
apmzoom-dongdaemun :: 只读远程 MCP 加采购技能：按楼层与摊位搜索首尔东大门 apM 批发时装新品，无价格与联系方式。
feedbacks :: 经作用域受限的 MCP 读取网站视觉反馈：标注截图、录屏与团队讨论，附反馈审查与上下文管理技能，需自建 Feedbacks 服务器。
watch-for-me :: 本机观看任意视频（YouTube/X/TikTok/本地文件）：语音转文字加关键帧读取，支持多视频并行。
bettercallgpt :: 把 Claude Code 会话接入全双工语音通话（Azure GPT Realtime，macOS）：边说边写码、随时打断、听读结果，权限确认仍留在键盘。
auten :: 电脑操作 MCP：在 Mac/Windows/Linux 及 Android（USB）上点击、输入、读屏，本地保管密码，不可逆操作先询问，免费档月 30 分钟。
memory-loop :: 给 Claude 原生文件记忆加生命周期：记忆分级与过期、过期归档不删、去重合并，HABITS.md 常载限 8000 字节，本地运行。
cc-aws-keepalive :: 让 AWS Bedrock 上的 Claude Code 会话挺过凭证过期：提供凭证导出/刷新脚本与到期提醒钩子，兼容 saml2aws 等工具。
kordoc :: 一个技能跑 kordoc CLI：在 HWP/HWPX/PDF/DOCX/XLS 间转换、按模板填充表单、用政府公文预设生成 HWPX，无需 Hancom Office。
harness-scope :: Claude Code mod：用命名档案按仓库开关全局技能、智能体、指令文件与工具，一行配置生效，纯只读无副作用。
cockney :: 伦敦腔编程模式：简洁回复、最小正确改动、风险事项用平实英语说明的轻量人设风格插件。
chisle :: 三管齐下压低 token 消耗：精炼回答、最小可用代码规则、PostToolUse 钩子裁剪超大工具输出，仓库公开含失败案例的基准成绩。
akc-cycle :: 技能审计与养护：说 audit my skills 即逐个给出保留/合并/退役建议，确认后才改文件；纯技能无钩子无 MCP。
lidnight :: 三条命令加技能驱动 Lidnight 应用，让 MacBook 合盖保持唤醒跑长任务、完成后恢复休眠；无应用时仅打印 caffeinate 指引。
mubboo-flights :: 免费托管 MCP：机场查询、行程参数校验并生成航班比价搜索链接，无实时票价也不订票。
buddy-chat :: 在 Claude Code 内端到端加密、抗量子聊天：侧栏面板支持私聊、群聊与已读回执，无需自建服务器。
pro-launch :: 口味优先的产品发布流水线：定位、起名（含域名与商标核查）、参考竞品、UI 构建、发布视频到 GTM，阶段门强制先出真实产物。
bestprice-shopping :: 希腊 BestPrice 购物只读 MCP 加技能：搜商品、希腊商店含运费报价、价格历史，给出现在买还是再等的决策，绝不代下单。
keep-mac-awake :: 会话启动钩子加技能：长任务前定时启动 Keep Mac Awake 应用，让苹果芯片 MacBook 合盖不睡眠，结束后停止。
promptlike :: 在 Claude Code 内取用 PromptLikeEngineer 账户的版本化提示词库：从 / 菜单运行、保存新版本与移动位置，无可删除工具。
popnow :: 单 key 调 PopNow API 生成 AI 图像、视频、音乐与语音（Nano Banana、FLUX、Suno 等），附落地页与品牌套件技能，付费前先报价确认。
deja-vu :: 跨代理会话记忆：把全机 44 个编码代理的本地历史索引进 BM25，经 MCP、/deja 命令与钩子在开场、提问和编辑前召回，无 LLM 无网络。
clawd-band :: 提示框上方的动画 Clawd 精灵条：五小时与每周用量条带重置倒计时，上下文窗口条提示缓存冷却时间；需 kitty 图形协议。
brewpage :: 用 BrewPage 起草、发布并更新 HTML、Markdown、文件与站点，链接即开，可设密码保护，内容会过期。
nextcost :: 发送前为下一条消息算价：提示缓存冷却倒计时与重新预热成本，加会话费用、上下文占用及 5 小时/每周限额条，纯 mod 不调用模型。
pinboard :: 把仍需要的回复、笔记与清单钉进侧栏：/pin 或悬停点击收藏，任务变可勾选清单，可跳回原回复；会话钉恢复、项目钉全仓可见。
legwise :: 多日自驾行程规划：选择题收集需求、真实公路里程，核查日落/油量/营业时间与预订并优化顺序，输出 PDF 或 HTML 报告，不代订不付款。
checklist :: 会话专属清单侧栏：每项含编号、标题与状态，/checklist 增删移勾选，点击行即可切换；挺过 /clear 且随 --resume 回来。
ai-agent-skills :: 17 个结构化思考技能（五问法、预验尸、六顶思考帽等）加自动选择器，为真实决策挑选合适方法；声明证据仅作分析输入。
cursor-subagent-models :: 在 Cursor Task 工具把子代理钉死在父模型时，用无头 Claude Code 按各 agent 文件指定的模型运行 Cursor 自定义子代理。
ai-time-estimator :: 用本地转录估算耗时：只读子代理统计工作量得 P10-P90 区间，Stop 钩子按实际会话打分，10 次后自校准；只读本地无网络。
rabbit-skills :: 小代理公司实战的 30 个技能：一次做对、无破坏变更、并行 20+ 会话不乱、按需选模型，以及 WhatsApp 与 Meta 广告获客。
sponge :: 本地优先阅读库 Sponge 的检索技能加 MCP：查找、阅读并引用你收藏的文章与 PDF 高亮，安装即用不登录不建库。
appstruct-docs :: 经 MCP 连接 AppStruct Docs 会议纪要，在对话中起草有据可查的项目简报；需账户与只读 key，不创建不编辑文档。
appstruct-social :: 连接 AppStruct Social：读取频道与分析数据并准备待审草稿，经 MCP 加工作流技能；不排期、不发布、不删帖。
callmemcp :: 让 agent 打电话或发短信到你手机并把口头答复变回文本：托管 MCP 配置加一个技能，每次呼叫前都等你说同意，需付费应用。
asitis :: 只读规则文件 linter：展示各 agent 启动加载的内容与 token 预算，揪出注释、零宽与双向字符中的隐藏文本，含 4 条命令与防护钩子。
levea-video-editor :: 连接 Levea 云端 AI 视频剪辑 MCP：爆款切片、200+ 动态字幕模板、9:16 竖版重构、B-roll、音频清理与 MP4 导出，方案需先经你批准。

### monitoring + orchestration
claude-hud :: 实时状态栏 HUD：显示上下文用量条、正在运行的工具与子代理跟踪、todo 进度，含 /claude-hud:setup 配置命令。
claude-pager :: 基于 hooks 在 Claude Code 需要关注时（空闲、等待权限、任务完成）发送原生桌面通知与声音提醒。
codex-hud :: 在 Claude Code 状态栏实时显示 OpenAI Codex 用量与速率限制（5h/周配额、重置倒计时），提供 setup/configure/usage/costs 等命令。
claude-prospector :: 效率与配置卫生工具：按 5h/7d/Sonnet-7d 窗口统计 token 花费并按模型/代理/技能归因，附交互式仪表盘、用量分析技能与配置冲突审计技能。
nibbl :: 基于函数钩子的电子宠物：提示框上方像素小宠物对工具调用、检查通过和提交做出反应，附 /nibbl 命令，零模型 token 消耗。
claude-usage :: 一个技能加脚本：读取本机登录 token 调用官方 usage 端点，让 Claude 查询自己 claude.ai 套餐的会话/周限额百分比与重置时间。
ultramod :: 十合一 mod 包：用量与上下文 HUD、带撤销的 rm -rf 与 git reset --hard 防护、.env 与密钥保护、每回合回执，需 Claude Code 2.1.287+。
sectionsight :: 在自有网站部署无 Cookie 隐私优先分析：统计页面区块停留、滚动、目标与 404，含同意横幅、Slack/邮件提醒与 Playwright 隐私验证。
mission-control :: 本地只读仪表盘：总览所有 Claude Code 会话谁在等你、每会话与提交成本、用量限额预测，并附带状态栏。
prompt-cache-tracker :: mod：显示提示词缓存剩余有效期并在过期前自动刷新，避免隔一段时间后发消息时重建缓存多花钱。
agent-standup :: 本地动画团队晨会视图：实时观看本机所有 Claude Code/Codex 等会话与子代理（工作中/卡住/等你），按代理统计 token，提供 open/status 两个技能。
agent-standup-band :: 函数钩子 mod：本机其他 Claude Code 会话需要审批或回答时在提示框上方显示横条，回合结束弹 toast，仅读本地会话文件。
wudland :: 把 Claude Code 会话显示为 Wudland iPhone 应用中的村民（工作/等待/完成/失败），经 ntfy 端到端加密更新，无需账号。
logbrew :: 通过 OAuth 接入 LogBrew 托管 MCP 服务，附 4 个技能：排查生产错误、为应用加错误跟踪、读产品分析、查发布状态，操作前逐步等待确认。
tokentab :: 成本 mod：从首个提示起对每次 API 调用计价，提供实时成本面板与预算限制（警告或停止），本地运行不上网，需 2.1.304+。
vibesenpai :: 读取本地会话转录，指出 agent 误读意图、违反约束、虚报成果等问题并逐类给出修复草稿（规则/权限/钩子），可选启用 Haiku 评判。
agent-city :: 把会话事件转发到本地 3D 开放世界城市 Agent City，会话以帮派形式呈现；仅观察不阻塞不引导，不显示成本。
tokentv :: 桌面时钟 TokenTV 的 mod：等待权限时 Clawd 举手、完成鞠躬、危险命令进法庭、删文件变幽灵等动画，附 /tokentv pet/snack/sound 命令。
magic-cc-codex-worker :: 把 OpenAI Codex 变成 Claude Code 内的并行 worker 池：每个 worker 独立 git worktree、可续会话、双模型 PR 审查与 implementer/reviewer/planner 角色分工。
backlogd :: 把 Claude Code 变成问题驱动的 Scrum 团队：你提 Linear issue，代理团队跑 scope/solve/review/adapt 循环，独立审查者按验收标准把关增量。
claude-wayfinder :: 用类型化评分内核替代扫描述选代理：对任务给出 7 种类型化决策之一，附置信度、理由与备选，决策确定且可审计。
codex-orchestrator :: 从 Claude 编排 OpenAI Codex：监督式检查点切片、服务端质量门、持久计划与假设、worktree 隔离和按任务控制模型与推理力度。
suede-skills :: 74 个跨 Claude Code/Codex 技能：构建 DAG 研究仓库、扇出互不相交的车道并自我驳斥审查，A-F 评级阻挡劣质合并，覆盖设计/SEO/iOS/Android。
phaneslight :: 多代理编排与项目记忆系统：一条命令把仓库变成含专属代理名册、文档与会话摘要树、脚本库和强制钩子的多代理环境，可重复运行随代码库成长。
kumi :: 具名多栈专家 AI 团队（Go/Angular/iOS/Python/React/SQL 等），以技能+子代理双形态提供，yui 负责路由；钩子记录跨会话记忆与每代理 token/耗时。
herdr-toolkit :: 一个技能：在 Herdr 终端多路复用器中为任意项目目录启动命名的 Claude Code Remote Control 分离会话，可在手机 App 出现并确认提示已送达。
reevesagents :: 通过 MCP 服务器在各自 tmux 窗口启动其他 AI CLI（Claude Code/Codex/Kimi/Qwen/OpenCode），发送提示、读取输出并停止，需 npm 包与 tmux。
dev-loop :: 多代理编排：/dev-loop:orchestrate 把目标拆成 worktree 隔离的并行会话依赖图并在 Orca 原生监督，计划决策须引用 400+ 页内置最佳实践 wiki。
subagent-tuner :: mod：为每个子代理选择模型与推理力度——启动前询问、按任务类型给推荐，或用保存的默认值替换代理请求的配置。
any-subagent :: 一个 agent-send 命令把 Codex、opencode、Pi、Antigravity 及另一个 Claude Code 作为后台子代理运行，会话具名可续上下文，纯 bash+技能无钩子/MCP。
bulkhead :: PreToolUse 钩子防多会话互撞：拦截按名杀进程、占用他方端口、内存不足跑重命令、误动他方 git 树等，阻断时返回原因与替代命令。
tonone :: 开源团队套件：140 个专家代理与 573 个技能、覆盖 15 个团队；Apex 工程主管按深度分级估算 token 成本并分派，/apex-profile 可裁剪名册。

### sales-marketing
vibe-prospecting :: 本仓库插件，经 Explorium MCP 接入 1.5 亿企业与 8 亿专业人士实时数据：创建销售线索清单、研究公司、丰富联系人、个性化外联，并查看商业信号、技术栈与网站变化。
postel :: 远程 MCP（OAuth）加写作技能：发现所在领域的爆款内容，用自己的语气改写，再排期发布到 X、LinkedIn、Bluesky、Mastodon、YouTube 和 TikTok。
voicemoat-skills :: 26 个免费 LinkedIn/Twitter 内容技能：按个人语气起草、发布前审稿、写评论、修开头结尾、读数据、排周计划；无需账号，连接 VoiceMoat 可训练个人声音档案与风格检查。
convika :: 把 Claude 写的页面或仓库里的 HTML 文件发布到 convika.com 地址或自有域名，收集表单注册并统计访问、流量来源与按钮点击；OAuth 浏览器登录，发布前有私有预览确认。
looot :: 用一个预付余额调用 2500 多个数据 API：工作邮箱查找、公司与人员搜索、Google 结果、网页抓取；代理调用前先看价格，失败不计费，含远程 MCP 和一个技能。
notfair :: 48 个开源 SEO/GEO/营销技能接一个托管 MCP：站点与内容在搜索和 AI 回答中的可见性审计、GA4 与 Search Console 分析、六家广告平台审查、WordPress 与 GoHighLevel 操作，写操作须逐项明确批准。
lead-finder :: 找出符合理想客户画像且当下有采购信号的 B2B 公司，每条结论附来源链接与原文引用，查不到的标 unknown 而非猜测；确定性 Python 脚本评分，查 7 家招聘网站，无需 API key。
kuudo-skills :: 面向亚马逊卖家与广告主的技能集：广告审计与报告、搜索词挖掘、预算节奏、DSP 与 Amazon Marketing Cloud、Listing 优化、产品图、调价、FBA 入仓、退款与利润分析，配合 Kuudo 托管 MCP 使用。
account-executive-jobs :: 经托管 OAuth MCP 连接 AccountExecutiveJobs.com：求职者搜索销售岗位并在精确预览确认后投递，雇主起草发布职位、审阅申请人；附首次销售招聘规划技能（岗位、底薪、OTE 与配额）。
renhua :: 中文真人语气写作技能：为小红书、X、日记和产品文案去除 AI 腔（表情列表、口号、不是而是句式、套路结尾提问），先写结果再给金句，附爆款小红书标题库与幽默模式。
post :: 为小红书和 X 生成原生观感的分享图集：App Store 海报版式、真实截图、还原 App UI 的模拟图、图表替代表格、封面与系列图层，从 HTML 模板渲染成 PNG，适合 build in public。
new-term-radar :: 三个技能在 X、Hugging Face、GitHub 与 sitemap 上发现新 AI 模型、产品和仓库名称，再用 Google Ads 词量与 DataForSEO Trends 评估搜索词优先级；每次付费运行前先报成本并等待确认。
site-traffic-teardown :: 对任意网站做竞品流量与 SEO 拆解：Semrush 找竞品、Similarweb 筛流量，输出三个月趋势、渠道构成、关键词外链与 DR 对比表并解读为增长机会；每阶段先报价再执行，每域名约 1 美元内。
book-a-sponsor :: Newsletter 赞助情报：输入 newsletter 网址找出同类 newsletter 及其赞助品牌与投放日期，按主题列赞助品牌，按列表规模给出赞助位中位报价；托管 MCP 免登录免 key，仅品牌级数据。
communitymentions :: 查 AI 回答引用哪些 subreddit：描述产品或领域后返回匹配的子版块、OpenAI/Perplexity/Gemini 各引擎的引用频次与成员数，以及最高频被引帖子；只读托管 MCP，免登录免 key。
commentkeyword :: 规划 Instagram Reel 的评论关键词 CTA（关键词、屏幕文字、文案、DM 内容），并在 CommentKeyword 配置经 Instagram 官方 API 的自动回 DM；本地 MCP，确认后才创建发消息内容，需 API token。
backlink-guard :: 提交网站前检查外链来源（目录、awesome 列表、客座博客）：依据 Google 链接垃圾政策给出提交/先看/免费/低价值/跳过结论及证据，还可验证上线收录并审计自有外链；只检查不代提交。
conferencedb :: 只读会议展会数据：查某活动的赞助商与参展商、某公司赞助或参展的会议、活动日期地点与主办方发布的赞助套餐；托管 MCP 免登录免 key，仅公司级数据。
ravenpost :: 从 Claude 起草、预览、排期并发布社媒帖子到 Instagram、TikTok、X、LinkedIn、Threads、Bluesky、YouTube、Pinterest、Telegram，并读取粉丝与互动数据；每次发布都先预览并等待确认。
event-sponsorship-skills :: 9 个会议赞助技能接 ConferenceDB 实时数据：为活动找赞助商、给套餐定价、起草赞助方案书与外联信、评估展会、摊位预算、追踪竞品参展、建活动日历；仅起草不发送。
google-search-console-by-crakseo :: 免费 Google Search Console MCP（含 Bing Webmaster Tools）：OAuth 连 CrakSEO 托管服务，查自家站点搜索词、点击、展示、CTR、排名、URL 检查、sitemap 与 Bing 抓取问题；仅提交 sitemap 是写操作。
seo-tools-by-crakseo :: SEO 数据 MCP：关键词研究（搜索量、难度、CPC）、Google 与 Bing 实时 SERP 含 AI Overview 来源、排名追踪、竞品关键词差距、外链与域名、Core Web Vitals 站点审计；付费调用前报成本。
visibility :: 规划并执行项目在 98 个市场与目录平台的上线：plan 扫描可列资产并排序、register 逐平台注册、build 补齐缺失素材、monetize 排序付费渠道；发布、PR、安装均需确认。
asyntai-ai-chatbot :: 从 Claude Code 管理网站 AI 客服机器人 Asyntai：添加知识与爬取页面、编辑机器人指令、调整聊天挂件、读会话与捕获线索、实时回复访客、查套餐用量；OAuth 登录托管 MCP。
personaxpand-social-media-skills :: 用个人语气起草社媒评论与私信回复、整理收件箱、设计自动回复规则、写帖并做数据报告；纯粘贴文本即可用，不编造事实；连接器（OAuth MCP）发送前需批准具体文本。
hermoso :: 从编码代理直接发布并营销网站：绑定域名、邮箱与支付上线，研究广告、生成图片与视频广告、发帖排期、跑营销活动；11 个技能驱动 hermoso CLI，需 Hermoso 账号。

### creative+research
claude-imagine :: 经远程 MCP 在 Claude Code 内生成与编辑 AI 图像和视频，聚合 Nano Banana、Flux、Veo、Kling 等多款模型；调用前先报价、失败自动退款，OAuth 免贴 API key。
animated-sketch-diagram :: 把系统架构绘制成手绘风格动画图，输出自包含 HTML 与无缝循环 GIF，动画沿拓扑中的分支、汇合与反馈回路自然运动。
clawd-actor :: 纯趣味 UI 插件：Claude 干活时吉祥物 Clawd 在提示框上方小舞台表演 26 个动画场景，对应当前工具与动作，长任务每 30 秒换一次幕。
pixelbolt :: 用可编辑 JSON 配方生成像素画与精灵动画，带粒子和流体特效，导出 PNG/GIF/APNG 及雪碧图集，适合游戏美术素材。
lagos-diseno-es :: 面向西语设计师的三个技能：中性西语 UI 文案审查、按 WCAG 2.2 实测明暗主题对比度并给出最近可过色、基础 SEO 检查；只读输出报告，无钩子无 MCP。
pro-motion :: 用代码（canvas 渲染 MP4）制作音乐驱动的动效宣传片：节拍分析、三张风格帧先行、主角镜头表、确定性动效库、并行渲染与多语言剪辑。
yaptake :: 从 Claude Code 驱动 Yaptake Mac 应用剪辑口播视频：读转写稿删口头语与长停顿、修字幕、校验后作为单步撤销应用并预览；需 Apple 芯片 macOS 26+。
wiro-ai :: 接入 Wiro AI 托管 MCP 调用 1000+ 生成模型（图/视频/语音/音乐/转写/3D/LLM），含 11 条斜杠命令与 5 个技能；每次付费运行前先报价等确认。
textmock :: 制作 iMessage 风格对话截图或视频：一个技能加零依赖 Node 脚本把虚构对话编成链接（文本走 URL 片段不传服务器），打开复制后保存图片/视频。
movoa :: 接入 movoa.ai 的 MCP 服务与视频生成技能：用文本提示或照片生成带同步音频的短视频，需自备 MOVOA_API_KEY。
qrdx :: 生成带样式且可扫描的二维码：本地 CLI 技能加托管 MCP，支持条码、Wi-Fi、联系人、付款与动态码并做扫描校验；画码免登录，动态码需登录。
dsh-deepread :: 深度阅读助手：速读、深读、知识图谱、费曼、全书五种模式抽取论点-证据-数据报告，带四档置信度、批量对比与预算预检，导出 Markdown/思维导图/HTML。
publish-fun :: 对接 Publish.fun（AI 审稿研究期刊）的远程 MCP 与技能：提交、修改、追踪论文并引用已发表论文；阅读引用免费，投稿需 ORCID 认证账号的 API key。
ask-human-expert :: 通过 Instant Expert 向真实高管与领域专家提问，获书面、语音答复或短通话；按描述找人或直达指名者，每单由用户审批，先免费试用、有人答复才付费。
korean-law :: 经韩国法制处官方 Open API 检索阅读韩国法律：成文法、判例、行政法规、地方条例、条约与法理解释，并校验回答中法律引用的真实性；需免费 API key。
mira :: 让 Claude 看 TikTok、Instagram Reels、YouTube 等视频：输出旁白转写、屏幕文字、字幕及地点/食谱/商品等结构化摘要；只读工具，需付费订阅。

### mcp-servers+security+finance
mcp-servers-docker :: 接入 Docker 官方 MCP 注册表的 199+ 个已验证 MCP 服务器，覆盖数据库、浏览器自动化、搜索、邮件、文件系统等，装上后按需启用。
kegg-mcp-server :: 34 个只读 MCP 工具查询 KEGG 通路、基因、化合物、药物、酶与疾病，无需 API key，附 /kegg 等命令和专属子代理。
fabler-relay :: 自主代理的人工介入请求队列：把验证码、开户、付款审批等卡点经 MCP 提交，人工在自托管 Cloudflare 门户处理后代理轮询取结果。
fabler-x402-tools :: 九个 MCP 工具做安全审计、网页抓取、OG 渲染与 x402 微支付；默认只读无需钱包，自动付款需专用低余额钱包私钥。
cohesivity :: 免注册的代理原生后端服务：经 MCP/API 提供托管、Postgres、邮件、存储、容器、LLM 与语音，含免费额度和每月 5 美元 AI 积分。
symbioza :: 在硬性美元花费上限下运行云端 GPU 任务（微调、训练、评估、批量推理），并自动收集任务写出的文件。
midpoint-card-prices :: 查询 150 万+ 张宝可梦、万智牌、游戏王等卡牌的原始与评级价格、PSA 溢价、评级净利润与价格历史，只读免账号。
baizhi-agent-toolkit :: 连接 Baizhi 远程 MCP 服务器，附带受限研究与来源核验技能；需账号和 API key，服务使用可能产生费用。
lnpl-mcp :: 把 LNPL 编译器包装为 MCP 工具，以结构化记录返回编译诊断、规格与知识库路由，修复 shell 调用退出码 0 吞掉警告的问题。
uxkin :: 免费提供 no-ui-slop 与 uxkin-research 技能，可选 MCP 提供真实 iOS 界面、用户旅程与网站设计系统参考，避免 AI 味 UI。
zeptap :: 经 Zeptap Mac 应用本地 MCP 操控真实 iPhone：USB 看屏、蓝牙点击输入，提供截屏、找字、点按、打字等工具；应用闭源付费。
toolbox-pod :: 设计定制 T 恤与卫衣、预览样图并下单（美国制作发货），OAuth 托管 MCP；下单付款前展示明细等你确认，支出受账户限额约束。
golviva :: 只读足球数据 MCP：26 联赛及欧战国家队的赛果预测、夺冠保级概率、球员估值、球探、实时比分与转会新闻，配 4 个路由技能。
tlsradar :: SSL/TLS 证书扫描、免费 Let's Encrypt 签发（私钥不出本机）与到期监控三合一，提供 /tls-scan、/tls-renew 等 6 个命令。
project-boundary :: 安全钩子体系，阻止项目目录外的破坏性命令与文件操作，内置数据库转储、重定向、原地改写等多个检测器，白名单可配置。
render-policy :: 两个技能：以净化渲染器替代 innerHTML（DOM/React/Angular，含图片链接策略、流式与 ESLint 规则），并检查 MCP App 的 CSP。
guardrails :: Bash 防护钩子，skip-permissions 下仍生效：拦截危险安装与磁盘擦除，rm -rf、强推、DROP 等先询问，15 条规则分级配置并附审计日志。
guardrails-lite :: 约 75 行无依赖 JavaScript 的轻量钩子：执行前拒绝读取 .env、git 强推和针对 /、~、$HOME 的递归删除。
tracekit :: 钩子把每次工具调用送本地签名器：放行、拒绝或挂起待你在另一终端批准；全部动作签入哈希链记录，可离线验证防篡改。
pharon :: 技术栈预警灯：本地盘点包、镜像、CI 与服务，出现被利用漏洞、供应商失陷或 EOL 即告警；扫描在本地，需账号，7 天试用。
scanmalware :: 调查钓鱼与恶意 URL：托管无密钥 MCP 加技能，把单个钓鱼链接扩展为整个攻击活动线索（脚本哈希、favicon、JARM 等）。
agentwhy :: 本地审计 Claude Code 及子代理访问过哪些私有文件、机密值是否进入对话，可设拦截或跟踪并在读取私有文件时告警。
cashflow :: AI 代理的个人财务账本：经 Plaid 连接银行账户，用 MCP 工具查消费、跟踪周期账单、归类交易并生成财务回顾，OAuth 认证。
traderspy-mcp :: 只读加密期货聪明钱追踪：看 Binance、Hyperliquid、Bybit、OKX 的巨鲸仓位、AI 信号与精英交易员榜，无下单提币工具。
equibles :: 美股研究托管 MCP：SEC 文件全文检索、XBRL 报表、财报电话会、内部人与国会交易、13F、空头与期权链，免费档每天 100 次。
moltnode :: 双 MCP 服务器加 3 技能：读 31 条区块链数据，Chord 给 8 条 EVM 链与 Solana 的最优 DEX 报价、K 线与聪明钱；免 key、非托管自签。
fair-value-calculator :: 4 万+ 股票的每股公允价值、估值判定、质量分与三条买入规则，含对比、筛选与自选清单；免费账号可用，属模型估算非投资建议。

### automation+developer-tools
skyvern :: 通过 Skyvern Cloud 远程 MCP 驱动云端浏览器自动化：打开网页、填表单、抽取结构化数据、截图、跑可复用工作流；OAuth 登录，按积分计费。
anode :: 面向 agent 的 Windows 隐藏后台桌面：经 MCP 提供 GUI 自动化、UI Automation、截图与应用测试，无需接管你的真实鼠标。
flightpath :: 本地实时记录 Claude Code 会话时间线：追踪每步提示与工具调用、分析上下文增长来源，内置教练给出优化建议，全程零 token 消耗。
