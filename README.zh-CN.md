# Codex 多智能体工具包

[English](README.md) | 简体中文

面向 Codex 的轻量级个人开发团队。给出开发目标后，由主对话协调规划、实现、测试和审查，使用 Codex 原生子智能体和 Skills；运行时不依赖 ECC、OMX、任务守护进程或其他智能体 harness。

## 从这里开始

如果你希望复用开发分工和交接流程，不必每次重新编写协调提示词，可以试试这个工具包。也可以先做规划或只读审查。

| 接下来要做什么 | 使用入口 |
| --- | --- |
| 让 Lead 按任务选择合适的团队流程 | `$team <goal>` |
| 修改前先理清方案 | `$team-plan <goal>` |
| 实现功能并验证 | `$team-dev <goal>` |
| 检查分支或差异 | `$team-review <scope>` |
| 调查原因不明的故障 | `$team-debug <symptom>` |
| 根据发现自主选择下一项改进 | `$team-improve <goal>` |

**第一次使用：**先[让 Codex 安装](docs/codex-install.md)，再按[首次任务指南](docs/first-task.md)操作。指南包含一个小型开发练习、验收检查，以及遇到问题时的反馈方式。

当前是 `Beta` 分支，用于试用尚未转正的工具包改动。`Beta` 的改动通过 PR 合入。默认安装请参阅 [`master`](https://github.com/wo-shi-lao-luo/codex_multi_agent/tree/master)。可用模型和权限取决于你的 Codex 账号及客户端。指引和校验器不能保证实际运行行为、成本降低或结果改善；请检查真实修改和验证证据。

当前版本: `2.10.0`（Beta 预览版）

处理较大任务时，调度器根据可用并发名额、依赖关系和文件独占写入范围，选出可并行的工作包。Lead 通过 Codex 启动子 Agent，协调集成，也可以接手可随时中断的任务。开发者在交接前自测，集成负责人对合并结果做冒烟检查。测试者可以验证已冻结的成果，同时继续推进无关开发。小任务仍可由 Lead 直接完成。详见[调度命令](skills/team-core/references/orchestration-cli.md)。

会话看板同时展示任务进度和 Agent 活动时间线。启用可选调度提醒后，子 Agent 停止时可提示 Lead 检查任务队列。提醒需要受信任的 Hooks，并由 Lead 在当前会话轮次中激活。仅凭停止信号无法通过验收、释放资源或启动下一个 Agent。

Beta 预览分支提供独立的浏览器任务看板，可切换项目和会话，在卡片上处理人工交接，也包含扩展后的 Team 反馈和任务规划。详情见[更新日志](CHANGELOG.zh-CN.md)。完整 Windows x64 用户安装器会复用符合要求的 Node.js `>=26.13.0 <27`／SQLite `>=3.54.0`，否则将固定版本 Node.js `26.13.0` 配置到私有缓存，并校验官方归档摘要；不会修改 `PATH` 或安装全局 npm 包。`-WhatIf` 不下载也不配置运行时。底层仅部署 payload 的命令仍保持离线。阅读 Team 指引无需 Node.js；执行 Board 命令则需要运行时，并通过已安装的 `task-board.ps1` 启动器运行，适用时明确说明例外或安全降级。默认测试运行需要兼容的 Board 运行时或显式提供运行时归档，不会联网回退。macOS 和 Linux 的运行时安装尚未验证。详见[安装说明](docs/codex-install.md)、[设置与诊断](docs/setup.md)、[Task Board 契约](skills/team-core/references/task-coordination.md)、[设计](docs/task-coordination-design.md)和[实施计划](docs/task-coordination-plan.md)。完整安装会验证运行时与安装回执。对信任的安装可另行运行启动器 doctor，Codex 会话实际加载情况也需单独核验。

启用可选的 Team Observer 后，已授权的执行任务可以请求在 Codex Desktop 右侧显示当前会话，包括单个 Lead 执行的任务。观察页面只读，打开功能取决于当前宿主。普通问答、独立咨询和用户退出仍属例外。Lead 在关键节点汇报进展，任务协调和人工验收继续遵守原有保护。

可选观察台通过注册的 MCP 和生命周期 Hooks 获取会话活动。需要在 Codex 中单独检查并信任 Hooks。未注册 Observer 时，已有安装保留旧版只记录的行为。打开请求进入队列不能证明面板已经可见。详见[开发观察台约定](skills/team-core/references/task-coordination.md#development-observer)和[安装选项](docs/codex-install.md#optional-team-observer)。

## 工作流入口

- `$team <goal>` — 推荐的统一入口。用户提出要实际开展工程工作时，Codex 可能按任务匹配选择 `$team`；也可以显式调用。Lead 会按意图、授权、证据和风险选择或组合已有流程，不需要再输入第二条工作流命令。小型修复、只运行测试和指定范围的维护也可能适用；普通事实或解释性问题不会进入完整流程。用户明确选择的工作流或退出 Team 的要求优先。自动选择取决于宿主和模型匹配，并非加载保证；显式调用 `$team` 仍是可靠的备用方式。入口只适用于当前任务及直接相关的后续工作。详见[工作流路由约定](skills/team-core/references/workflow-routing.md)。
- `$team-dev <goal>` — 规划、实现、测试、审查并汇报开发任务。
- `$team-plan <goal>` — 制定可供决策的计划，不编辑代码。
- `$team-review <scope>` — 并行审查分支、代码差异或变更集。
- `$team-debug <symptom>` — 先调查不确定的故障，再决定是否修改。
- `$team-improve <goal>` — [在指定范围内沿线索持续排查](skills/team-improve/SKILL.md)。普通模式与 Persistent Mode 下均可由 Team 自动选择。可以要求只读汇报，也可以授权在指定范围内修复。仅给时限不代表允许修改。
- `$team-ai-simulate <AI agent or workflow>` — 显式地在本地模拟有界的 AI 行为，再决定是否工程化。
- `$team-doc-check <task>` — 采用或重新检查项目文档，并生成针对当前任务的就绪度评估。
- `$team-project-rules <task>` — 检查、起草或维护目标项目的 `AGENTS.md` 指引。
- `$team-code-maintain <files>` — 安全整理指定代码，或接手已完成编写者工作后的可读性调整。
- `$team-delivery-check <operation>` — 根据项目策略和当前证据检查计划中的提交、推送、拉取请求、合并、发布或安装源码。

## 团队成员

`team-explorer`、`team-researcher`、`team-architect`、`team-ai-architect`、`team-docs-maintainer`、`team-designer`、`team-data-scientist`、`team-frontend-engineer`、`team-backend-engineer`、`team-fullstack-engineer`、`team-database-specialist`、`team-tester`、`team-ai-tester`、`team-reviewer`、`team-ai-simulation-actor-basic`、`team-ai-simulation-actor-advanced`、`team-ai-engineer`、`team-code-maintainer` 和 `team-delivery-checker` 是 Codex 自定义智能体。`team-designer` 按需提供页面设计指导；每条用户流程由一名工程师负责生产界面。`team-data-scientist` 是可选的研究角色，负责可复现的数据分析和传统机器学习/深度学习原型；生产数据库变更仍由数据库专家负责，应用 LLM 工作流仍由 AI 工程师负责，独立的项目验收仍由现有测试员/审查员负责。基础和高级模拟角色都只负责一个受限的行为节点，并遵守相同边界；`team-ai-architect` 负责提出 AI 领域设计方案，`team-ai-engineer` 实现分配给它的应用 AI 行为，`team-ai-tester` 负责评估分配给它的应用 AI 行为和模拟用例，`team-code-maintainer` 负责在指定范围内进行不改变行为的格式整理，`team-delivery-checker` 则检查 Git 交付范围、项目策略和证据，不修改 Git 或执行交付操作。主 Codex 对话负责 Lead 工作，持有任务状态、整合结果并给出最终答复。

外部信息收集可由 `$team` 按需路由到 `team-researcher`（`gpt-6-luna` / medium），用于查找并整理带来源的证据、适用条件、冲突和缺口。Lead 统一控制任务预算和授权同伴；主机工具支持时，同伴可直接向现有 researcher 请求有界证据。这不保证降低 token 用量。详见[外部研究约定](skills/team-core/references/external-research.md)。

在有界的事实、证据和澄清事项上，只有 Lead 的初始授权明确列出参与者、共享任务范围/预算和停止条件，且主机支持相应操作时，现有同伴才可直接通信。授权后无需逐条消息再经 Lead 批准；这不会改变 Lead 的权限、角色边界或更高优先级的限制。详见[同伴通信约定](skills/team-core/references/peer-communication.md)。

对于需要数据集画像、统计分析、特征/切分设计或传统机器学习/深度学习原型的研究任务，`$team` 可以按需路由到 `team-data-scientist`，并使用[data-science Skill](skills/data-science/SKILL.md)。它是可选且按任务匹配的角色；不会授权付费算力或自动下载，也不能替代软件测试和独立验收。

`$team` 是由 Lead 使用的 Skill 入口，不是新增的自定义智能体或模型分配。原有各流程入口仍可直接使用。

## 模型分配

| 角色 | 模型 | 推理强度 |
| --- | --- | --- |
| 架构师 | `gpt-6.3-astra` | high |
| 探索员 | `gpt-6-luna` | medium |
| 信息收集 | `gpt-6-luna` | medium |
| 文档维护者 | `gpt-6-luna` | high |
| Designer | `gpt-6.3-astra` | medium |
| Data scientist | `gpt-6.2-sol` | high |
| 前端、后端、全栈、测试 | `gpt-6.2-sol` | medium |
| AI 测试员 | `gpt-6.3-astra` | high |
| 数据库专家 | `gpt-6.2-sol` | high |
| 审查员 | `gpt-6.3-astra` | high |
| AI 模拟角色基础档 | `gpt-6-luna` | medium |
| AI 模拟角色高级档 | `gpt-6.2-sol` | medium |
| AI 架构师 | `gpt-6.3-astra` | xhigh |
| AI 工程师 | `gpt-6.2-sol` | medium |
| 代码维护者 | `gpt-6-luna` | medium |
| Git 交付检查员 | `gpt-6-luna` | high |

Lead 日常开发建议使用 GPT-6.2 Sol / medium，复杂架构和跨模块排障用 GPT-6.2 Astra / high。请在主会话中选择模型。可选配置片段将通用子智能体设为 GPT-6.2 Sol / medium；具名团队角色保留各自显式配置。已经合并旧配置片段的用户需要手动更新其中两个 `default_subagent_*` 值；安装器不会合并全局配置。

这些模型分配是工作负载选择，不代表经过测量的质量保证。请参阅官方[子智能体模型指南](https://learn.chatgpt.com/docs/agent-configuration/subagents)，并在目标账号和客户端中确认模型是否可用。

Lead 在实施前检查重要设计决策。GPT-6.3 Astra 仅用于上表指定的五个角色，不改变 Lead 或通用子智能体的默认配置。可在有代表性的项目中对比遗漏、返工和完成时间。

本工具包没有自动模型回退机制。Git 历史中的旧模型分配可作为人工恢复时的参考，但不要同时启用第二套配置。如果模型不可用或出现可复现的退化，应先查明原因并确认替代模型可用，再进行范围明确的配置修改，同时更新对应的校验器并完成验证。不要静默切换模型，也不要假定旧模型能够绕过服务中断或账号限额。

`2.0.0` 在现有 Team 工作流基础上新增可选的会话 Task Board、Lead 串行执行、基于实际身份的独立证据，以及同仓库注册工作区支持；完整记录见[更新日志](CHANGELOG.zh-CN.md)。该版本仍属于 2.x 预览产品线，不代表宣告稳定版。请用安装收据中的源码提交号和软件包摘要确认实际安装内容，不能只看版本号。

当任务明确涉及提交、推送、拉取请求、合并、发布或安装源码时，`$team-delivery-check` 会根据项目策略和当前证据检查对应的 Git 范围。交付意图明确时可触发该检查；普通编辑或代码审查本身不会触发。辅助脚本只读收集机械证据，`ready-for-review` 不代表语义审查通过，也不授权执行 Git 操作。详见 [Git 交付检查约定](skills/team-core/references/git-delivery.md)。

前端和后端指引会按实际客户端或服务端风险选择检查。即使任务只是 demo，真实数据、权限和副作用仍需按风险处理；而仅使用静态假数据的任务，不会自动套用整套生产加固要求。详见[共享 Web 工程指引](skills/team-core/references/web-engineering.md)，以及按需选用的[前端状态与数据](skills/frontend-engineering/references/state-data.md)和[后端服务可靠性](skills/backend-engineering/references/service-reliability.md)参考。

## 应用 AI 开发与架构变更

在你自己的应用中开发 AI 智能体或工作流时，[ai-engineering](skills/ai-engineering/SKILL.md) 会按任务需要选择共享指引，分别处理[工作流形态](skills/team-core/references/ai-workflow-design.md)、[指令与可复用 Skills](skills/team-core/references/ai-instruction-design.md)、[上下文组装与保留](skills/team-core/references/ai-context-design.md)，以及[工具契约与副作用](skills/team-core/references/ai-tool-design.md)。只读取当前任务需要的指引。这些内容帮助定义目标应用的行为；Codex 开发用的 Skills 和文件链接不会自动传给目标应用的模型。

专门的 [ai-testing-engineering](skills/ai-testing-engineering/SKILL.md) Skill 和 `team-ai-tester` 负责应用 AI 行为评估；确定性代码和集成边界仍由普通软件测试验证。独立审查会从已批准意图，追踪到权威指令或工作流源码、实际运行时组装和调用，以及验证证据；仅通过静态检查不能证明模型遵循了指引或结果有所改善。

重要的架构、契约或工作流变更使用[迁移完整性指引](skills/team-core/references/architecture-migration.md)，检查受影响的调用方、状态与完成门槛、配置、数据和兼容性。完成汇报要区分组件完成与产品迁移完成，并列明待验证项。指引复用项目已有权威来源和阶段包；内部变更若不改变行为和契约，无需执行全面迁移检查。

## 为单个用户安装

### 人工快速开始

请在要安装工具包的机器上使用 Codex，并提供[工具包仓库](https://github.com/wo-shi-lao-luo/codex_multi_agent)。你不需要手动克隆。如果 Codex 需要本地检出目录，它应先与你确认一个安全的新目录。远程或云端 Codex 会话无法在你的电脑上安装文件。

### 可复制给 Codex 的请求

> 请从 https://github.com/wo-shi-lao-luo/codex_multi_agent 为这台机器上的当前用户安装或更新此工具包。阅读仓库 README 和 `docs/codex-install.md`；如果需要本地检出，请先让我确认一个安全的新目录。使用本地执行环境并遵循指南；如果源码不明确或存在冲突，请暂停。

### 手动安装（可选）

共用实现面向 Windows、macOS 和 Linux，使用 PowerShell 7。请单独安装 `pwsh`，然后在本仓库中通过 PowerShell 或常用 shell 运行以下命令。前置依赖和文件系统限制见[平台设置](docs/platform-support.md)；历史验证覆盖范围及尚存限制见[平台矩阵](docs/platform-support.md#platform-matrix-and-evidence)。

在 macOS/Linux 上，可先使用引导式设置入口进行只读就绪检查，再明确执行安装和验证：

```sh
sh scripts/setup.sh
sh scripts/setup.sh -Action Install
sh scripts/setup.sh -Action Verify
```

设置工具使用已有的 PowerShell 和 Codex，提示缺失的前置依赖，并在不登录、不请求推理的情况下检查已安装 Skill 的发现情况。通过获准网络路径准备依赖、可用选项及沙箱要求见[设置指南](docs/setup.md)。三个平台仍都可以直接使用以下 PowerShell 命令：

```powershell
pwsh -NoProfile -File ./scripts/validate.ps1
pwsh -NoProfile -File ./scripts/install-user.ps1
```

更新已有安装时，使用：

```powershell
pwsh -NoProfile -File ./scripts/update-user.ps1
```

详尽的源码选择、预览和发现检查步骤见[Codex 安装指南](docs/codex-install.md)。更新入口使用与安装器相同的收据、`-WhatIf` 预览、冲突保护和 `-Force` 备份行为；只有显式启用集成选项时才会修改对应的 Codex 配置。安装、升级和降级由同一个部署管理器处理。目标版本不再包含、但由收据管理的组件会被移除，包括保留 Skills 中已经过时的文件。遇到未知或已修改的内容时会阻止替换，除非显式使用 `-Force` 先备份。请参阅[安全部署](docs/safe-deployment.md)，了解如何在尝试新版本前固定经过测试的稳定快照、离线恢复、降级或在不改动当前检出版本的情况下部署本地 Git 提交。备份和恢复管理器有意放在 agent/Skill 发现路径之外；项目数据不会随工具包回退。

要在不改动实际 Codex 或 Skills 目录的情况下验证可分发的软件包，请运行：

```powershell
pwsh -NoProfile -File ./scripts/test.ps1
```

统一入口在独立的 PowerShell 进程中运行校验器和隔离测试套件，记录环境和检查结果，并在所需依赖不可用时返回失败。完整套件的本地夹具需要 Git、Node.js，以及兼容的 Task Board 运行时或显式提供的运行时归档；不会下载依赖。安装相关套件始终离线运行。测试使用唯一的系统临时目录并清理自己的夹具。覆盖范围包括软件包元数据、阶段验证、安装/更新/恢复、本地运行时辅助脚本、AI 模拟、生成产物保护、格式化工具行为、Team 路由、Git 交付证据、共享测试支持、Web 指引，以及 Windows/Unix 文件系统边界。

要单独检查公开文档的结构和同步情况，请运行：

```powershell
pwsh -NoProfile -File ./scripts/validate-docs.ps1 -ProjectRoot .
pwsh -NoProfile -File ./tests/test-bilingual-docs.ps1
```

安装器会把 agents 复制到 `~/.codex/agents`，把 Skills（包括内部 `team-core` 策略包和反馈运行时）复制到 `~/.agents/skills`。除非你明确启用受管理的集成，否则 `~/.codex/config.toml` 保持不变。可选的 [`config/recommended-config.toml`](config/recommended-config.toml) 建议每个会话最多同时打开六个子线程，不计 Lead。如果之前合并过旧版本，请将 `max_concurrent_threads_per_session` 从 `3` 手动改为 `6`。当前 Codex 会话实际允许的上限可能更低；配置值不能证明设置已加载，也不能证明六个线程当前可用。

安装器写入前会先验证工具包。使用 `-WhatIf` 可预览操作。如果目标位置已有文件或 Skill 目录，且收据没有记录为未改动的安装内容，安装器就会停止；只有在确实希望备份并替换冲突内容时才使用 `-Force`。即使使用 `-Force`，也会拒绝受管理路径中的链接或大小写冲突。默认情况下，安装收据和备份保存在 `~/.agents/codex-multi-agent/`。

agent 名称使用 `team-` 前缀，以避免与个人 agent 重名。安装收据没有记录的历史组件会保留原样；手动删除前应先确认其归属。

`2.0.0` 版本新增 Task Board 和工作区感知执行、用户视角 QA、安全的 PR 目标同步、可移植设置与验证、统一 `$team` 入口、Git 交付检查、按风险选择检查的 Web 指引、共享测试支持、AI 开发与评估指引、迁移完整性检查及首次使用引导。该版本属于 2.x 预览产品线，不代表宣告稳定版。工具包自有的本地产物采用范围明确的 Git 保护，并检查实际索引。文档治理元数据、导航索引和审查记录保留在当前检出目录中，但不会通过 Git 共享；新检出的仓库需要根据现有文档自行建立采用及审查状态。用户编写的项目文档、PRD、蓝图、阶段验证包和原生规格仍可纳入版本控制。已跟踪的本地产物或与用户显式包含规则冲突的情况需要用户决定如何处理。工具包不会安装 Git hook 或后台监控，用户仍可手动强制暂存。详见[生成产物 Git 保护约定](skills/team-core/references/generated-artifacts.md)。支持哪些工作流、何时记录结果，见[反馈记录规则](skills/team-core/references/feedback-recording.md#purpose-and-boundary)。`$team-ai-simulate` 单独保留有范围限制的本地运行记录。在标准路径下，`$team-dev` 会在目标项目中创建并校验由 Git 跟踪的阶段验证包；符合轻量路径的任务使用简短的现有记录，同时保留已有阶段、规格及人工核验产物要求。两条路径都在条件允许时使用 `test-first`，否则记录采用的替代路径。首次提出修复方案和每次实质性策略变更前，工作流会检查失败机制并选择与风险相称的验证；针对单个案例的权宜绕过需要明确且有界的用户批准。修复失败两次或连续两次检查没有结论时，先复盘策略。证据能缩小原因范围或证实改进时可以继续。连续三步没有进展、达到明确上限或需要用户决策时暂停。项目自身的问题优先核对本地证据，涉及平台行为时查阅上游资料。正常推进的长时间操作按任务设置进度检查点。测试执行采用风险分层和基于证据的结果复用；测试范围不清楚时可定向请 Explorer 查找，但 E2E/人工覆盖和仓库门禁仍具有约束力。请参阅[修复决策检查与诊断循环约定](skills/team-core/references/repair-loop-guard.md)、[反馈记录规则](skills/team-core/references/feedback-recording.md)、[测试与验收约定](skills/team-core/references/test-acceptance-contract.md)、[TDD 流程](skills/team-core/references/tdd-protocol.md)、[代码注释约定](skills/team-core/references/code-comments.md)、[代码可读性约定](skills/team-core/references/code-readability.md)、[代码格式化工具](docs/formatter-tool.md)、[项目指引约定](skills/team-core/references/project-rules.md)、[AI 模拟指南](docs/ai-simulation.md)、[版本规则](docs/release-versioning.md)和[更新日志](CHANGELOG.zh-CN.md)。0.1.0 版本还将 `sql-safety` 更名为 `database-engineering`，并将 `test-strategy` 更名为 `testing-engineering`。历史 Skill 目录如果未记录在安装收据中，会保持不变；由收据管理且已停用的 Skills 会与所选目标版本保持一致。

Lead 可以直接设计并实现页面。需要专业设计支持或独立判断时，可委派 `team-designer`。委派开发时，由一名 `team-frontend-engineer` 或负责小范围跨端改动的 `team-fullstack-engineer` 负责整个页面或流程。详见 [UI 交付约定](skills/team-core/references/ui-quality.md)。用 [UX 设计](skills/ux-design/SKILL.md) 梳理用户旅程、操作控制和异常恢复，用[前端设计](skills/frontend-design/SKILL.md) 处理布局、视觉优化和评审。两项 Skill 均已内置。渲染检查和功能测试分别留证。按受影响的界面区块、布局和交互状态核对[实际显示结果](skills/team-core/references/ui-coverage.md)。缺少必需的渲染证据时，注明哪些组合尚未验证，不能宣称相应范围已可发布。

如果新安装的 Skill 没有立即显示，请重启 Codex。

## 工作约定

[工作区管理](skills/team-core/references/workspace-governance.md)遵循项目目录约定，分开存放现行说明和历史证据。替换系统时要核对默认命令实际运行的实现。新增临时目录保护时，默认用 `_work/` 覆盖各层级的临时文件。Team 会检查暂存区和待推送的提交历史。遇到已跟踪文件或规则冲突时需要先核实。

实现组件或能力前，先看能否复用项目内部代码、已有依赖和框架能力，再考虑外部项目或自行实现。需要选择或引入外部内容时，按[复用与第三方指引](skills/team-core/references/reuse-and-third-party.md)检查适配程度、代码质量、维护情况、接入成本和实际许可证。GitHub Star/Fork 只是参考信号，不是质量保证，也没有最低数量门槛。保留来源、版本和必要声明；使用许可不明确时，暂停引入受影响的内容。不强制联网搜索、添加依赖、调用额外 Agent 或审计整个上游项目。

用户直接提出代码排版或可读性整理请求时，使用 `$team-code-maintain` 和 `team-code-maintainer`，沿用项目已有的格式化工具并执行适当范围的检查；辅助工具不会安装依赖或替换不受支持的格式化工具。在重要功能开发任务中转交格式整理时，须等原编写者冻结文件，并保留该任务原有的 Tester/Reviewer 门槛。详见[代码可读性约定](skills/team-core/references/code-readability.md)和[格式化工具指南](docs/formatter-tool.md)。

使用 Team 本身不要求多 Agent 执行。按[执行约定](skills/team-core/references/execution-contract.md)，边界清楚、范围明确、可逆且影响较低的应用变更（包括小型功能、简单接线和配置迁移），可以由 Lead 轻量完成，也可由一个匹配的专家承担。适用的项目规则、领域指引、实际回归/TDD、注释和真实边界验证仍须遵守，已有项目、阶段与人工核验要求也要保留。不会仅因任务符合轻量路径就自动创建全量文档清单、结构化阶段包或反馈记录。实际检查须标为自检，不能冒充独立证据。实质风险和必要门禁仍须执行相应角色与检查。详见[角色分配规则](skills/team-core/references/role-routing.md)和[AI 评估约定](skills/team-core/references/ai-evaluation.md)。

`$team-delivery-check` 只在交付意图明确时触发。常规轻量 Commit/Push/PullRequest 评估可以由 Lead 自检并明确标注；用户要求独立检查、重要或复杂的范围、正式发布操作与安装源码评估，仍按 [Git 交付约定](skills/team-core/references/git-delivery.md)使用具名检查器。可复用仍有效的范围内证据，但须检查当前操作和新增待交付提交的中间历史。评估不会授权 Git 操作或安装。仅运行测试的请求不需要生产代码编写者或虚构的待审查差异。任务匹配仍是尽力而为、仅限当前任务，用户直接选择的工作流或退出要求优先。

`$team-plan` 和 `$team-dev` 会根据重要风险和未解决的不确定性选择轻量检查或更完整的设计探索，而不是按任务或文件规模判断；除非相关新证据改变了适用范围，已确认的决定不会重复进入审批。详见共享的[设计探索约定](skills/team-core/references/design-exploration.md)。

阶段测试计划遵循[人工到自动化的覆盖约定](skills/team-core/references/test-acceptance-contract.md#manual-scope-and-automated-coverage)：E2E 计划要包含每个人工场景或要求，并保留等价的条件、结果和检查点。遇到用户新增或修改的要求时，同步更新 E2E、适用的其他层测试、覆盖映射和相关证据。无法自动化的观察项仍要列出，并等待用户决定是否例外；写进计划不代表已经通过测试。不会增加后台监控，也不会自动改写已归档的验收记录。

[高效测试执行规则](skills/team-core/references/test-acceptance-contract.md#efficient-test-execution)默认适用于 Codex 执行的所有产品测试。优先使用可重复的程序化执行入口和结构化结果摘要；通过合适的 API/集成入口广泛覆盖业务规则，同时保留完整的浏览器用户流程及独立的 UI/客户端风险。只有在条件和断言等价且有证据支持时才合并重复断言；保留渲染视觉检查和人工验收。不强制新增 API、生产代码测试缝隙、每步截图流程，也不宣称已测得 token 节省。

QA 按[已批准的依据和用户视角](skills/team-core/references/test-acceptance-contract.md#qa-inputs-and-user-perspective-verification)验证。分配的用例是最低范围：测试中顺带发现的相关功能、数据、UI 和 UX 问题也要报告，但不要求每轮全面检查整个应用。Lead 将明确且已获授权的缺陷交回原工程师修复；需求不清、无关改动和偏好问题由用户决定。复测实际修复后的版本，质量建议与用户验收分开。沿用现有记录和适当范围的检查，不增加角色或报告。

### 文档就绪度

团队规划和开发流程遵循[文档治理约定](skills/team-core/references/documentation-governance.md)。已有项目会先按任务范围发现并采用现有文档；新增或修改的文档要分类，复用旧证据前要重新检查。docs/governance 标记表示项目已纳入治理跟踪，不代表整个项目的文档检查都已通过。优先使用 docs/，适用的活动 PRD 放在 docs/PRD，确认已被替代的材料放在 docs/legacy；不要求固定文档清单，也不创建空分类目录。是否就绪取决于任务所需信息，不取决于文件名。跨文档检查会区分重复的细则、互补指引、同一范围内的冲突和合理的重复引用，并按主题与适用范围判断权威性。尚未解决的意图问题保留给用户决定，受影响的工作暂停，独立工作可以继续。运行时哈希只能发现变化，不能证明语义充分或用户已批准。检查按任务范围进行，不增加后台监控，也不会自动采用 OpenSpec。

已确认的约束会贯穿实现、实际调用与回退路径、测试和交接，包括小型修复与调试；详见[约束延续约定](skills/team-core/references/approved-constraints.md)。如果项目已有跨任务复用的 Agent 开发指引，[来源映射约定](skills/team-core/references/agent-documentation.md)说明如何按需组织来源链接及只读 Inspect；它不会创建强制目录，也不能证明语义已获批准。[结果导向的交接](skills/team-core/references/agent-handoffs.md)用于连贯延续工作并保留待验收事项，而不是建立第二份任务清单。

`$team-plan` 和 `$team-dev` 会在任务开始、首次进入相关模块，以及相关规则、命令或约定依据发生变化时检查适用的项目指引。即使任务没有提到 `AGENTS.md`，Lead 也会把有证据且影响当前任务的缺口和建议改动告知用户；文件缺失、内容短或陈旧本身不会触发提议。修改任何目标项目指引文件都需要用户批准具体的路径和规则范围；普通开发授权不包含这项权限。复用已有决定记录，避免重复提出没有变化的建议。详见[项目指引约定](skills/team-core/references/project-rules.md)，其中说明根目录、嵌套目录、覆盖文件及范围限制。这些检查不增加后台监控，也不会自动修改文件。

### 可选的 OpenSpec 集成（审查预览）

工具包可以选择使用外部安装的 OpenSpec **1.13.2** 管理规格，同时保留自身的 Lead、TDD 和验收流程。工具包安装器不会安装或启用它。适配器需要 PowerShell 7 和上游 Node.js 20.19+；配置步骤、支持范围和恢复方式见[集成约定](skills/team-core/references/openspec-integration.md)。未设置启用标记的已有项目不会被修改。首个支持范围不包含自定义 schema 或存储方式。

运行 `tests/test-openspec.ps1` 可执行隔离的约定测试。传入 `-OpenSpecEntry <trusted-installation>/bin/openspec.js` 可增加真实的固定版本 CLI 流程测试；测试期间不会下载依赖。该能力的版本号是 0.7.0，但版本号不表示维护者已批准其稳定发布，也不会更新本地安装。

新应用、多阶段计划和重要结构调整使用 [Project Blueprint](skills/team-core/references/project-blueprint.md)。在记录模块和文件职责前，先了解已有仓库结构。结构性重构必须得到用户明确批准；如果用户拒绝或暂缓，就保留现有结构并记录约束。阶段包会记录 Blueprint 版本、模块 ID、文件范围和入口例外。Blueprint 校验检查文档结构，代码审查检查实际架构。

- 建议的上限是 Lead 整个会话中最多同时打开六个子线程，实际容量较低时以主机限制为准。通常 2–3 个就够；只有工作输入已就绪且彼此独立时才增加并发。超过三个前，先向用户说明原因，并在现有工作记录中写明各自的独立产出、依赖、写入边界和整合安排。详见[自适应并发规则](skills/team-core/references/role-routing.md#adaptive-child-thread-concurrency)。
- 并行开发时，Lead 可以在获得授权后[管理隔离的 Git 工作树](skills/team-core/references/orchestration-cli.md#managed-workspaces)，单独存放测试产物，并通过新的任务分配[交回原作者返工](skills/team-core/references/orchestration-cli.md#repair-and-retest)。
- 每个文件或模块只由一人负责写入。任务进行中如果范围扩大，Lead 可以在安全的交接点[拆分剩余工作](skills/team-core/references/orchestration.md#replanning-active-work)，保留未提交的修改，将互不依赖的工作分配到不同的工作树，或在明确协调后分配主工作区内互不重叠的文件。集成和验收仍由原任务负责。
- 只有输入已就绪且产出彼此独立的工作才适合并行，例如只读检查、负责不同文件或使用隔离测试夹具。共享可变测试状态和有依赖关系的工作应依次进行；修改共享约定前先确定方案。
- 角色应向 Lead 汇报发现、修改文件、验证结果和阻塞项；只有 Lead 负责宣布任务完成。
- Team 工作流会先对照当前工具目录检查所需具名角色，并显式选择角色；任务标签或源 TOML 不能证明角色或模型已实际加载。若角色不可用，应先向用户确认替代方案。最终答复要列出实际调用的子智能体（ID、所选角色、任务和状态），包括创建失败或重试；若没有调用，也要明确写出。无法确认的运行时身份或模型应标为未知。

更多内容请参阅[架构说明](docs/architecture.md)、[角色分配规则](skills/team-core/references/role-routing.md)和[上游来源说明](docs/upstreams.md)。
