# 我的 AI 年报统计口径

两种入口均只读本地原始用量记录。不会从以前的年报、演示数据或 Tokei 补入用量。用本机的系统时区按自然日归档。今年带时间戳的调用截至本次扫描开始时刻，仅含日期或会话累计的数据按可用日期归档，往年截至 12 月 31 日。采用有正数用量的日期计算活跃天数和最长连续天数。最高日、最高月若并列，取最早的日期或月份。首次记录是统计年份中的首次可见记录。

Token 包含可计量的新输入、缓存读写、输出及未归类用量。不同工具可能把缓存计入输入，也可能单列，按来源去重。推理若已计入输出，不能再次相加。展示单位为万、亿、万亿，最多两位小数。汇总 JSON 与网页明细保留原始整数。

## Codex 自定义目录

默认从 `~/.codex` 以及用户目录中的 `codex-home`、`.local/codex-home` 读取。同时在 Desktop、Documents、Downloads、Developer、Projects、workspace、Work、Code、src 和 dev 下，最多向下四层检查名为 `.codex`、`codex-home` 或 `.local/codex-home` 的会话目录。按目录名做有限查找，最多检查 12,000 个项目目录，不跟随符号链接，不扫描任意文件内容，不读取工程代码。无权访问或超出范围的目录可能遗漏。只读取 `sessions` 和 `archived_sessions` 的普通与压缩日志，跨位置沿用同一套去重规则。如果显式把 `CODEX_HOME` 指向其他位置，只读指定位置。限制查找范围也可以减少备份混入。采用新 ID 的副本可能无法识别。

## 三份榜单

- Harness 按有正用量的工具来源区分。不同客户端或地区版本可能分开。
- Agent 按可识别角色区分。主 Agent 计为一种，Explorer、Worker、Plan、General Purpose、Workflow Subagent、Executor、Code Reviewer 等单独归组。没有明确角色的子线程不参与角色种类和排行。子 Agent 实例按工具内部去重，另列可辨认的数量下限。
- 模型按标准化名称合并。只接受解析器可识别的模型名，避免把账户标识和自定义部署名当成模型输出。对已知提供方前缀下的标准型号去掉前缀再合并。路由档位、自动模式、未知别名均不当成模型。
- 三个维度使用同一批 Token，分别按用量降序。未知归属不能给已知成员平分。模型覆盖率与角色覆盖率的分母均为年度总量，分子只计识别成功的用量。低于 100% 时，仅能判断已识别成员的排名。
- 单张成绩单容纳 8 款工具、8 种角色与 20 款模型，超出自动续页。终端图和图鉴每页各可列 8 款工具。图鉴里的成就按实际记录检查，浅色项显示尚未达到的目标。

## 28 个自动发现的来源

`~` 表示用户目录。`APP` 默认是 macOS 的 `~/Library/Application Support`，Windows 优先用 `APPDATA`。`DATA` 默认是 `~/.local/share`，可由 `XDG_DATA_HOME` 覆盖。下表是运行时实际查找的来源。扫描器只读已知路径和表，未用网络查额度、未读取令牌、未按对话字符数估算。

| 名称与键 | 默认位置 | 主口径和限制 |
| --- | --- | --- |
| Codex · `codex` | `~/.codex/{sessions,archived_sessions}/**/*.jsonl[.zst / .zstd / .gz]` | 另检查项目自定义会话目录。先认逐调用用量，以回复 ID 去重。输入含缓存，输出含推理。可读取未压缩、gzip 或 Zstandard 归档。兼容累计快照、双写、已知分叉和归档。详见下节。 |
| Claude Code · `claude` | `~/.claude/projects/**/*.jsonl` | 助手消息，缓存读写在输入之外。优先按消息 ID 合并重复与流式记录。 |
| Qoder CLI · `qodercli` | `~/.qoder/projects/**/*.jsonl`、`~/.qoder/logs/**/*.jsonl` | 助手消息及有请求 ID 和正用量的 `model.response.completed` 事件。按同一请求 ID 取最大用量一次，缓存是输入子集。事件缺少角色时不推断。 |
| Qoder CN · `qodercli_cn` | `~/.qoder-cn/{projects,logs}/**/*.jsonl` | 与 Qoder CLI 分开。只有积分或空值时不推算。 |
| Qoder Desktop · `qoder` | `APP/Qoder/SharedClientCache/cache/db/local.db` | `chat_message.token_info`，输入含缓存。 |
| QoderWork · `qoderwork` | `APP/QoderWork/data/agents.db` | 只看助手的 metadata 中实际提供的输入与输出。全零显示无计量。 |
| Gemini CLI · `gemini` | `~/.gemini/tmp/*/chats/session-*.json` | messages 中 tokens 的缓存属输入，总量可信时按总量拆分。 |
| Antigravity · `antigravity` | `~/.gemini/{antigravity,antigravity-cli}/…/conversations/*.db`、`~/.t3/userdata/providers/antigravity/*/antigravity-acp/conversations/*.db` | 逐条解析 `gen_metadata`，比对 `steps.metadata` 的独立用量，跨库去重。新输入与缓存读取分列，输出按回复加思考计算。缺少回复字段时取已知输出与思考中的较大值。优先用生成时间，缺失时查关联步骤，两者都没有则跳过。 |
| Hermes · `hermes` | `~/.hermes/state.db`、`profiles/*/state.db` | 优先会话模型用量表，主任务缺失时取会话汇总。按会话级日期，不参加最晚记录。 |
| DeepSeek Harness · `deepseek_harness` | `~/.dsh/sessions/**/session[.vN].jsonl[.zst / .zstd]` | 识别最终 assistant/message 和多帧压缩。缓存分列，不重复计算流式片段。 |
| Pi · `pi` | `~/.pi/agent/sessions/**/*.jsonl` | 会话内按事件 ID 去重，缓存分列。 |
| Prime Agent · `prime_agent` | `~/.prime/agent/{sessions,session-artifacts}/**/*.jsonl` | 取助手逐条用量，跳过父级汇总。 |
| OpenCode · `opencode` | `DATA/opencode` 或 `APP/opencode` 下同名前缀数据库、`storage/message/*/msg_*.json` | 分别读取 `session_message`、`message` 的可用列和旧文件，同一会话按消息 ID 去重。输入、缓存、输出和推理分别计入。若某版本的输出已含推理，合计可能偏高。 |
| MiMoCode · `mimocode` | `DATA/mimocode` 或 `APP/mimocode` 对应路径 | 与 OpenCode 同类结构，单独计量。 |
| OpenHarness · `openharness` | `~/.openharness/data/sessions/**/*.json` | 逐会话用 `session_id` 去重，取输入和输出合计最大的快照。只有会话累计时归在创建日，跨日会话会影响日月分布，不推算活跃时刻。 |
| OpenClaw · `openclaw` | `~/.openclaw/agents/*/agent/openclaw-agent.sqlite`、`*/sessions/*.jsonl` | 逐条合并 `transcript_events`（JSON 或 Zstd）和 JSONL。同一会话优先按消息或回复 ID，其次按事件 ID 去重。一端缺 ID 时按时间和消息内容摘要一一配对。保留各自独有的记录。时间或内容发生变化时，缺 ID 的副本可能重复计入。 |
| 千问办公 · `qwenwork` | `~/.qwenworkcn/projects/**/*.jsonl`、`~/.qwenworkcn/.harness/*/qwenwork/qwenwork.db` | 实验支持，仅计助手消息的已知用量。旧日志取 `usage`，缓存属于输入，优先用请求 ID。新库按 OpenCode 结构读取 `tokens`，缓存分列。两端按共同的请求或消息 ID 去重，没有共同标识时可能重复计入。缺失日期和云端任务不估算，与 Qwen Code 分开统计。 |
| Qwen Code · `qwencode` | `~/.qwen/usage/token-usage-*.jsonl` 和 `usage_record.jsonl` | 输入含缓存，思考另计。取每会话最新累计快照和不重叠的独立运行，抵扣已知请求后补正差额，不猜差额发生时刻。 |
| Kimi Code · `kimicode` | `~/.kimi-code/sessions/**/wire.jsonl`、`~/.kimi/sessions/**/wire.jsonl` | 支持 usage.record 和带 token_usage 的 StatusUpdate，为每个独立会话记录计量。 |
| WorkBuddy · `workbuddy` | `~/.workbuddy/projects/**/*.jsonl` | 读助手 usage 和 providerData。 |
| WorkBuddy Intl. · `workbuddy_ai` | `~/.workbuddy-ai/projects/**/*.jsonl` | 同上，地区版分开。 |
| CodeBuddy Code · `codebuddy` | `~/.codebuddy/projects/**/*.jsonl` | 读消息与 providerData.rawUsage 等字段，按可用 ID 去重。 |
| Command Code · `cmdcode` | `~/.commandcode/projects/**/*.jsonl` | 读助手消息，支持顶层 usage。 |
| Muse Code · `musecode` | `DATA/muse/sessions/**/session.jsonl` | 只统计 model_completed，使用可用运行 ID 去重。 |
| Copilot CLI · `copilot_cli` | `~/.copilot/session-state/*/events.jsonl` | **仅会话结束事件中可见的输出**。不把请求次数、额度和上下文大小当输入。 |
| ZCode · `zcode` | `~/.zcode/cli/db/db.sqlite` | model_usage 表按调用时间统计，缓存是输入的子集。 |
| MiniMax Code · `minimax` | `~/.minimax/v2/sqlite/runtime-state.sqlite` | local_runtime_token_usage 表的输入、输出、缓存读取与写入。忽略 raw、模型和已包含的推理。 |
| Grok Build · `grok` | `~/.grok/logs/unified.jsonl`、`sessions/*/*/usage.json`、`agent-host*/sessions/*/usage.json` | 输入含缓存，输出含推理。同一会话优先保留计量多的一种日志，总量相等取逐调用。无 Token 的上下文快照跳过。 |

同一工具记录拆分到多个账户、历史库在两个位置各保留一份、一次会话跨年而又只有最终汇总时，任何去重或归日规则都可能有偏差。不要依赖这个结果做结算。

- 支持的工具根目录环境变量有 `CODEX_HOME`、`CLAUDE_CONFIG_DIR`、`T3CODE_HOME`、`HERMES_HOME`、`PI_CODING_AGENT_DIR`、`QWEN_RUNTIME_DIR`、`KIMI_CODE_HOME`、`KIMI_SHARE_DIR`、`COPILOT_HOME`、`OPENCLAW_STATE_DIR` 和 `GROK_HOME`。
- 目录扫描限制递归深度，不遍历遇到的符号链接或已知附件、工具输出目录。单条 JSONL 超过 48 MiB 会被跳过。当前格式只解析可识别的计量记录。SQLite 以只读连接打开。文件缺失和没有提供 Token 是不同情况。
- 目前没有从 Cursor Dashboard、网页聊天或其他设备自动导入的入口。只统计上表能读取的本机记录。

## 特别容易算重的地方

1. Codex 同一回复可能同时留下 `token_usage_record` 和 `event_msg/token_count`。先按回复 ID 认领记录，再用累计总量和单次用量匹配快照。压缩后基线可能变化，同一文件内允许按计量分项一一匹配。旧日志优先取单次用量，只有累计值时求差。跳过未变的累计快照，对有父会话标识的重放历史再扣重。缺失父 ID、乱序写入或同量调用可能造成歧义。
2. Antigravity 会在多个库中保留同一段历史。有可信请求标识时，合并同日、同请求、计量分项相同的生成记录。没有标识时，仅合并生成内容、时间、行号和行内序号都相同的记录。生成时间缺失时从字段 2 解出变长步骤索引，关联 `steps.metadata` 的时间。步骤字段 9 若有独立的请求标识和完整的输入、输出计量，且核对后不与任何生成记录或其他步骤冲突，则补入相应请求，不猜型号。记录被改写、跨日或改过标识时可能无法可靠合并。`replayCount` 和 `replayTokens` 记录剔除的跨库副本，`stepOnlyCount` 和 `stepOnlyTokens` 记录只在步骤表找到的有效请求。所有请求标识和摘要仅用于本次处理。
3. 直接扫描仅使用本机客户端记录，不叠加外部账本或之前生成的年报。即便当前文件夹有旧图、导出文件或示例，也只扫描上述来源。
4. 脚本不会把服务端用量、清理过的日志或其他机器上的记录推算进本机统计。项目名、消息正文、请求 ID、会话 ID 和路径不写进结果。
5. 若要自行对账，可在源码根目录用 `npm run verify -- <本次年报目录>` 复核实际结果。
