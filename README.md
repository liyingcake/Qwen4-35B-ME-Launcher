# Qwen4-35B-ME-Launcher

面向 **Qwen4-35B-A3B** 的本地多方案加载器：用一个 WebUI 管理不同推理引擎、
权重方案和资源档位，并通过性能指示器观察吞吐、延迟、显存与内存变化。
项目同时提供环境要求、固定版本组合与从零部署指南，方便在真实机器上复现。

> 当前是面向 Windows x64 的技术预览。发布包只包含启动器、WebUI 和文档，
> 不包含模型权重、LoRA、推理引擎或 CUDA/Python/Node.js 安装包。

## AI 接手时先等待权重订单

如果你让 AI 接管部署、维护或下载权重，**默认先不要猜要装哪一种，也不要立即下载**。
先在 WebUI 的“权重”面板选择方案、目标路径并点击“预约下载 / 生成权重订单”。

接管的 AI 应遵循：

1. 开始时检查项目根目录是否有 `WEIGHT-ORDER.txt`。没有就暂停大文件下载，
   提醒用户先生成订单，然后等待用户明确说“订单已生成，请重新检查根目录”。
2. 再次检查并读取 `WEIGHT-ORDER.txt`，同时核对当前硬件、驱动、磁盘、运行时、
   已有权重与目标路径。
3. 安装或复制前主动提醒用户选择存放位置：C 盘、D 盘、其他盘或当前项目根目录
   （默认），并结合各盘空间与用途说明建议。已有权重时先问用户要复用、复制过来、
   移动，还是让 AI 搜索候选权重；未经确认不大量复制、移动或删除。
4. 先向用户报告所选方案的下载大小、预计显存/内存、可行参数、速度和风险；
   不确定时允许查阅项目资料和当前公开的官方模型卡/文档，但不能编造性能。
5. **只有用户明确批准后**，才下载权重、核对大小或 SHA-256、放到指定路径并配置。
6. 用户可直接把想部署的模式界面截图给 AI。AI 应识别截图中的方案与参数，
   再结合订单、项目资料和实际硬件确认。
7. 拿不准时可点“我不确定，让 AI 为我推荐”，生成 `AI_RECOMMEND` 订单。
   AI 应先盘点硬件，再给首选与备选、理由和预估；在用户选定并批准前不得下载。

完整协议与订单字段见 [AI-WEIGHT-ORDER.md](./docs/AI-WEIGHT-ORDER.md)。
支持项目指令文件的 AI 也会自动读取根目录 [AGENTS.md](./AGENTS.md)。

## 推荐：让本地 AI 先读项目，再为本机部署

仓库内的说明文件足以让本地 AI 编程助手完成环境盘点、安装规划与参数建议。
建议把本机 AI 的工作目录设为本项目根目录，并把下面这段话发给它：

```text
请先阅读 README.md，以及 docs/ 下的 REQUIREMENTS.md、QUICK-BUILD.md、
LAUNCHER.md、DUAL-ENGINE-PROFILES.md、STRATA-TIERS.md、RELEASE.md
和 AI-WEIGHT-ORDER.md。

重要：先检查项目根目录有没有 WEIGHT-ORDER.txt。如果没有，请先暂停下载，
提醒我在 WebUI 生成权重订单；等我明确说“订单已生成，请重新检查根目录”后，
再读取订单并重新检查硬件和环境。如果订单是 AI_RECOMMEND（为我推荐），
请先给我首选与备选方案、大小和性能预估以及理由，等我选定并批准后再下载。
不要在我批准前下载大文件。安装时请提醒我选择放 C 盘、D 盘、其他盘，还是
当前项目根目录（默认）；如果我已有权重，请先问我复用、复制还是让我授权你搜索。

然后只读检查我的系统版本、CPU、内存、GPU 型号与驱动、磁盘剩余空间，
以及已经安装的 Node.js、Python、Strata、Basalt、llama.cpp 和模型权重。
不要猜测硬件，也不要先下载大文件。

请按以下顺序帮助我部署：
1. 给出本机能力结论和缺失项；
2. 推荐最合适的引擎、量化与并发/上下文参数，并说明取舍；
3. 列出将执行的安装、修改和下载，标出体积及风险，等我确认；
4. 优先复用已有环境，完成后运行自检并验证 WebUI 与性能指示器。

不要把密钥、访问令牌或带个人信息的配置写进仓库。
```

不同机器的显存、内存、驱动和已有权重不同，所以本项目默认把具体参数视为
**候选建议**，而不是对所有硬件都成立的固定答案。

## 项目能力

- **多方案加载器**：为 Strata、Basalt、llama.cpp 以及不同 GGUF、NVFP4、
  原生 pack 方案统一生成配置并启动；可保存自己的参数预设。
- **WebUI 控制面**：切换方案、上下文、并行数、KV 格式、推理档位、视觉位置、
  LoRA 与高级引擎参数，查看日志、服务状态和恢复上次后端。
- **可选 API 认证**：可在 WebUI 勾选“关闭 API 验证”，也可输入/粘贴 12 位 Key
  或一键生成。状态接口不会泄露已保存 Key 的明文。
- **权重路径与预约订单**：可为六类权重手动输入或选择目录/文件，并为任意方案
  （包括尚未安装的方案）生成根目录 `WEIGHT-ORDER.txt`；拿不准时可选择
  “让 AI 为我推荐”，由 AI 按实际硬件先推荐再等待批准。
- **性能指示器**：展示 GPU、内存、服务状态与请求性能；聊天测试可记录
  TTFT、prompt/decode 吞吐、端到端耗时、token 数与资源峰值。
- **环境与部署资料**：说明最小环境、示例机实测组合、推荐目录、环境变量、
  常见故障和跨方案参数取舍。
- **可调本机边界**：始终只监听回环地址；默认拒绝跨站与异常 Host/Origin，
  遇到可信的自有本地路由时可在 WebUI 关闭严格校验。

## 示例机器与配置

文档中的性能数字来自以下**示例机器**，仅用于说明配置和提供起点，不是最低要求：

- NVIDIA GeForce RTX 5090 Laptop GPU，24 GB 显存
- AMD Ryzen 9 9955HX3D，16 核 / 32 线程
- 64 GB 内存
- llama.cpp `b13019`，CUDA 13

示例机上的参考路线：

| 方案 | 典型用途 | 示例机参考 |
| --- | --- | --- |
| ISTA-DASLab GSQ-RCO `IQ3_XXS` + Strata | 大显存长上下文与并行 | 512K×2、固定 int8 KV、DFlash2、CPU 视觉；示例机约 386–408 tok/s |
| Basalt `NVFP4` | Blackwell 原生路线 | 示例机 512K×2、K8V4、DFlash2，约 138 tok/s、约 23.3 GiB 显存 |
| Unsloth `UD-IQ4_XS` + llama.cpp | 兼容回退 | 示例机约 74 tok/s |
| 低显存 CPU-MoE / 自动专家缓存 | 8 GB 级显卡或较小机器 | 使用 128K、较少并发与 CPU 专家；需按实际硬件验证 |

更完整的组合与参数解释见 [DUAL-ENGINE-PROFILES.md](./docs/DUAL-ENGINE-PROFILES.md)
和 [STRATA-TIERS.md](./docs/STRATA-TIERS.md)。

## 快速开始

先确认已有环境，再选择最小控制面或完整推理方案：

```powershell
# 语法与依赖自检
node --version
Get-ChildItem -Force
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-control.ps1 -ValidateOnly

# 启动管理界面
.\Qwen4-35B-ME-Launcher.cmd
```

默认入口：

```text
WebUI       http://127.0.0.1:8890/
OpenAI API  http://127.0.0.1:8890/v1
```

新机器按以下顺序执行：

1. 阅读 [REQUIREMENTS.md](./docs/REQUIREMENTS.md) 确认最小环境。
2. 按 [QUICK-BUILD.md](./docs/QUICK-BUILD.md) 安装 Node.js 及所需引擎、运行库和权重。
3. 把项目放在符合 [LAUNCHER.md](./docs/LAUNCHER.md) 描述的 `AI` 目录中。
4. 运行 `scripts\create-shortcuts.ps1` 或直接启动
   `Qwen4-35B-ME-Launcher.cmd`。
5. 在 WebUI 中选择方案、应用参数并检查性能指示器。

目录布局不同或使用其他盘符时，可通过 `QWEN_AI_ROOT`、`STRATA_ROOT`、
`BASALT_ROOT`、`QWEN_LLAMA_RUNTIME_DIR` 等环境变量覆盖路径。

仓库根目录只保留本说明、许可证和启动入口，其余内容按用途归档：

```text
Qwen4-35B-ME-Launcher/
  README.md / AGENTS.md / LICENSE.md
  Qwen4-35B-ME-Launcher.cmd   <- 启动入口
  config/                     <- VERSION
  docs/                       <- 部署、安全、发布与参数文档
  scripts/                    <- 启动、路径与快捷方式脚本
  tools/                      <- 发布构建工具
  webui/                      <- WebUI、性能指示器与本机设置
```

## 文档入口

| 文件 | 内容 |
| --- | --- |
| [docs/REQUIREMENTS.md](./docs/REQUIREMENTS.md) | 最小控制面、各引擎和可选工具要求 |
| [docs/QUICK-BUILD.md](./docs/QUICK-BUILD.md) | 从零部署、固定版本、下载入口与故障排查 |
| [docs/LAUNCHER.md](./docs/LAUNCHER.md) | 启动链、路径覆盖、环境变量与参数继承 |
| [docs/DUAL-ENGINE-PROFILES.md](./docs/DUAL-ENGINE-PROFILES.md) | Strata、Basalt、llama.cpp 的档位取舍 |
| [docs/STRATA-TIERS.md](./docs/STRATA-TIERS.md) | Strata Balanced、Compact、Ultra 的差异 |
| [docs/BRANCH-REVIEW.md](./docs/BRANCH-REVIEW.md) | 低显存经验的审阅、合并与舍弃记录 |
| [docs/RELEASE.md](./docs/RELEASE.md) | 发布包边界、构建与 GitHub Release 流程 |
| [docs/SECURITY.md](./docs/SECURITY.md) | 本机安全边界、API Key 与漏洞报告方式 |
| [docs/AI-WEIGHT-ORDER.md](./docs/AI-WEIGHT-ORDER.md) | 权重订单格式、路径规则与 AI 接管协议 |

## 安全边界

- 管理界面固定使用回环地址 `127.0.0.1`、`localhost` 或 `::1`，不会为方便远程
  访问而接受 `0.0.0.0` 或局域网地址。
- 默认开启“严格拒绝跨站与异常 Host”。此时 `/api/*` 还必须来自当前端口下的
  本机同源地址；关闭后仍只允许回环连接，供可信的自有本地路由使用。
- `/v1` 是给本机客户端使用的 OpenAI 兼容代理。API Key 可留空，也可在 WebUI
  输入或生成 12 位值；勾选“关闭 API 验证”即无需认证。启用后支持
  `Authorization: Bearer <key>` 或 `X-API-Key`。
- 仓库忽略日志、运行状态、PID、密钥、`.env`、凭据和模型文件。不要把真实令牌
  放进配置、截图、日志或提交历史。

如果只是个人在可信本机使用，默认配置已经够用。需要远程访问时，应通过额外
的认证反向代理或安全隧道实现，而不是改绑 `0.0.0.0`。

## 发布包与版本

`config/VERSION`、`webui/package.json` 和发布清单使用同一版本号（当前
`1.1.2`）。发布 ZIP 由
`tools/build-release.ps1` 从干净的 Git 提交生成，只含控制面源码和文档。
模型权重、运行引擎、测试截图、日志、运行配置及凭据不进入归档。

构建和发布步骤见 [docs/RELEASE.md](./docs/RELEASE.md)。正式 GitHub Release 应同时
提供 ZIP、SHA-256 和 `release-manifest.json`。

## 许可证

本项目原创的启动器、控制面、WebUI、测试和文档采用
[Apache License 2.0](./LICENSE.md)，版权归“蛋糕龙与大肥鱼”所有。

该许可证不覆盖用户另行获取的 Qwen 权重、社区量化、LoRA 或第三方运行时；
它们遵循各自模型卡和软件许可证。项目与 Qwen、Strata、Basalt、Unsloth、
llama.cpp 官方没有隶属关系，详见 [docs/NOTICE.md](./docs/NOTICE.md)。

## 上游与模型来源

- Qwen4-35B-A3B：<https://huggingface.co/Qwen/Qwen4-35B-A3B>
- Strata：<https://github.com/Niko1221/Strata>
- Basalt：<https://github.com/jesdga95/basalt>
- llama.cpp：<https://github.com/ggml-org/llama.cpp>
- Unsloth GGUF：<https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF>
- ISTA GSQ-RCO：<https://huggingface.co/ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF>
- AtomicChat Uncensored：
  <https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF>

部分社区量化会改变模型行为或输出分布，使用前请阅读对应模型卡与许可证。
