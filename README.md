# My AI Year

今年用了多少 Token？哪天最多？和你合作过的工具、Agent 角色和模型有哪些？两种用法，三张中文年报和一份离线网页。

[打开安装页](https://gavinzhao19.github.io/my-ai-year/#skill) · [复制纯 Prompt](https://gavinzhao19.github.io/my-ai-year/) · [查看统计范围](COVERAGE.md)

## 让 AI 安装并生成

复制下面这句话，发给能执行本机命令的 Codex 或 Qoder。首次使用请先看一眼 [Skill 说明与代码](skills/my-ai-year/)，确认可读取的工具范围。建议使用 Node.js 24 和 npm。

> 请用 npx skills add https://github.com/GavinZhao19/my-ai-year --skill my-ai-year 把这个 Skill 安装到当前项目，检查脚本后直接调用，只读统计我今年的 AI 用量，生成年度成绩单、终端年报、AI 玩家图鉴三张 PNG 和离线 HTML。

已安装过的项目直接说「请用 my-ai-year 生成今年的 AI 用量年报」。

<details>
<summary>在终端安装</summary>

在目标项目中选择对应的一条命令。

**Codex**

```sh
npx skills add GavinZhao19/my-ai-year --skill my-ai-year -a codex
```

**Qoder**

```sh
npx skills add GavinZhao19/my-ai-year --skill my-ai-year -a qoder
```

选择当前项目范围，安装后在新会话调用 `my-ai-year`。Codex 可用 `$my-ai-year` 显式调用。Qoder CLI 可运行 `/skills reload`。如果 Qoder 未发现共享目录，可把完整的 [skills/my-ai-year](skills/my-ai-year) 复制到项目下的 `.qoder/skills/my-ai-year/`。

安装命令只准备技能文件。生成时会在临时目录安装锁定版本的绘图依赖，需要可用的 npm 缓存或网络。

</details>

## 复制一段 Prompt

打开 [PROMPT.txt](PROMPT.txt) 复制全文。任何能处理文件的 AI 都可以尝试。能在电脑执行命令时，它会自己查找计量、写统计和绘图代码。只能对话时，它会先引导你准备脱敏数据。无需安装这个项目。实际覆盖面和能否交付文件取决于客户端能力。

[排查清单](COVERAGE.md)包括 Skill 能自动查找的 28 个来源和其他 40 个线索。纯 Prompt 还会要求助手找清单外的记录。实际榜单仅计有原始用量的工具。Skill 会在常用项目目录下按名称补查 Codex 自定义会话目录，具体范围见[统计口径](skills/my-ai-year/references/MEASUREMENT.md)。

## Skill 的带码分享图

根目录保留无二维码的 1080 × 1440 原图，`分享版/` 另存同尺寸带码图。离线网页支持单独开关「带二维码」和「隐藏型号」，单张下载、整包下载和预览保持一致。每张分享图和续页右下角的二维码都指向同一个 Skill 安装页。图片本身仍有用量和日期，介意型号时请先隐藏型号。纯 Prompt 保持独立，不需要生成二维码。

扫码后先复制安装指令，发到电脑上的 AI 助手，确认安装来源和读取权限后再运行。扫码不会传送年报、读取设备或自动安装程序。

维护者可在 [分享设置](shared/share-link.mjs) 中指定公开 HTTPS 地址，保留 `#skill`，不添加追踪参数。首次发布前保持 `preview: true`，此时卡片会标出「预览码」。确认 GitHub 仓库已公开、Pages 的安装页可被手机访问，且复制的安装句指向正确仓库后，再将 `preview` 切为 `false`、运行 `npm run build` 和 `npm run check` 并更新技能包。若更换账号或仓库名，同步修改安装文案与分享设置。已下载的 PNG 仍指向原地址。

## 每张图看什么

| 图 | 内容 |
| --- | --- |
| 年度成绩单 | 年度 Token、最高日和月及用量。Harness、Agent 角色、模型各自列全榜，标明种类数和第一名。 |
| 终端年报 | 日历热力图、12 个月的趋势、工具用量和占比。 |
| AI 玩家图鉴 | 每款工具一张卡片。年内首次记录、活跃天数、模型数和基于实际计量的成就。 |

这两种方式有共同的统计目标。Skill 运行固定解析器并输出 1080 × 1440 原图。纯 Prompt 由助手独立实现，遇到差异先比对截止时间、来源清单和已识别范围。报告只反映能核实的计量，不能替代账单。模型和角色属于同一批用量的不同分组，不能和工具总额叠加。详见[统计口径](skills/my-ai-year/references/MEASUREMENT.md)。

建议只分享复核过的 PNG。网页和核对文件包含完整用量。技能脚本在本机读取计量，不上传日志。AI 客户端可能把它看到的命令或摘要提供给其模型服务。请勿分享聊天、账号信息和原始会话文件。

## 给维护者

- 在仓库根目录运行 `npm ci`、`npm run build`、`npm run check`。提交 `skills/my-ai-year/scripts/year.mjs` 和同目录的两个依赖清单。用户只安装技能子目录时也需要这些文件。
- 生成真实报告后运行 `npm run verify -- "本轮年报目录"`，复核各工具每日用量、峰值、原图尺寸、摘要和 HTML 内嵌图片。
- 两次对账应使用相同来源和带时区的截止时刻。直接告诉助手需要统计到哪一秒。纯 Prompt 不依赖仓库，测试时请在空目录逐次执行，不要将其他轮的报告提供给模型。
- 若仓库更名，请同步更新 `INSTALL.txt`、`shared/share-link.mjs` 和上面的示例，重新构建。代码采用 [MIT](LICENSE)，资源说明见 [第三方许可](THIRD_PARTY.md)。

## 开发和回归测试

运行 `npm test` 可用合成数据检查时间边界、流式去重和 CSV 导入，不读取个人会话。修改源码后运行 `npm ci`、`npm run build` 和 `npm run check`，并一同提交重新构建的 Skill 脚本。
