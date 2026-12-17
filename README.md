# Qwen4-35B-ME-Launcher

面向 **Qwen4-35B-A3B** 的本地多方案加载器：用一个 WebUI 管理不同推理引擎、
权重方案和资源档位，并通过性能指示器观察吞吐、延迟、显存与内存变化。
项目同时提供环境要求、固定版本组合与从零部署指南，方便在真实机器上复现。

> 当前是面向 Windows x64 的技术预览。发布包只包含启动器、WebUI 和文档，
> 不包含模型权重、LoRA、推理引擎或 CUDA/Python/Node.js 安装包。

## 推荐：让本地 AI 先读项目，再为本机部署

仓库内的说明文件足以让本地 AI 编程助手完成环境盘点、安装规划与参数建议。
建议把本机 AI 的工作目录设为本项目根目录，并把下面这段话发给它：

```text
请先阅读 README.md、REQUIREMENTS.md、QUICK-BUILD.md、LAUNCHER.md、
DUAL-ENGINE-PROFILES.md、STRATA-TIERS.md 和 RELEASE.md。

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
- **性能指示器**：展示 GPU、内存、服务状态与请求性能；聊天测试可记录
  TTFT、prompt/decode 吞吐、端到端耗时、token 数与资源峰值。
- **环境与部署资料**：说明最小环境、示例机实测组合、推荐目录、环境变量、
  常见故障和跨方案参数取舍。
- **本机安全边界**：管理界面只监听回环地址，并拒绝非本机或跨站管理请求。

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

更完整的组合与参数解释见 [DUAL-ENGINE-PROFILES.md](./DUAL-ENGINE-PROFILES.md)
和 [STRATA-TIERS.md](./STRATA-TIERS.md)。

## 快速开始

先确认已有环境，再选择最小控制面或完整推理方案：

```powershell
# 语法与依赖自检
node --version
Get-ChildItem -Force
powershell -NoProfile -ExecutionPolicy Bypass -File .\start-control.ps1 -ValidateOnly

# 启动管理界面
.\Qwen4-35B-ME-Launcher.cmd
```

默认入口：

```text
WebUI       http://127.0.0.1:8890/
OpenAI API  http://127.0.0.1:8890/v1
```

新机器按以下顺序执行：

1. 阅读 [REQUIREMENTS.md](./REQUIREMENTS.md) 确认最小环境。
2. 按 [QUICK-BUILD.md](./QUICK-BUILD.md) 安装 Node.js 及所需引擎、运行库和权重。
3. 把项目放在符合 [LAUNCHER.md](./LAUNCHER.md) 描述的 `AI` 目录中。
4. 运行 `create-shortcuts.ps1` 或直接启动
   `Qwen4-35B-ME-Launcher.cmd`。
5. 在 WebUI 中选择方案、应用参数并检查性能指示器。

目录布局不同或使用其他盘符时，可通过 `QWEN_AI_ROOT`、`STRATA_ROOT`、
`BASALT_ROOT`、`QWEN_LLAMA_RUNTIME_DIR` 等环境变量覆盖路径。

## 文档入口

| 文件 | 内容 |
| --- | --- |
| [REQUIREMENTS.md](./REQUIREMENTS.md) | 最小控制面、各引擎和可选工具要求 |
| [QUICK-BUILD.md](./QUICK-BUILD.md) | 从零部署、固定版本、下载入口与故障排查 |
| [LAUNCHER.md](./LAUNCHER.md) | 启动链、路径覆盖、环境变量与参数继承 |
| [DUAL-ENGINE-PROFILES.md](./DUAL-ENGINE-PROFILES.md) | Strata、Basalt、llama.cpp 的档位取舍 |
| [STRATA-TIERS.md](./STRATA-TIERS.md) | Strata Balanced、Compact、Ultra 的差异 |
| [BRANCH-REVIEW.md](./BRANCH-REVIEW.md) | 低显存经验的审阅、合并与舍弃记录 |
| [RELEASE.md](./RELEASE.md) | 发布包边界、构建与 GitHub Release 流程 |
| [SECURITY.md](./SECURITY.md) | 本机安全边界与漏洞报告方式 |

## 安全边界

- 管理界面固定使用回环地址 `127.0.0.1`、`localhost` 或 `::1`，不会为方便远程
  访问而接受 `0.0.0.0` 或局域网地址。
- `/api/*` 管理请求必须来自本机回环连接，`Host` 与 `Origin` 必须是当前端口下
  的本机同源地址；跨站网页不能启停模型或修改参数。
- `/v1` 是给本机客户端使用的 OpenAI 兼容代理，不应当作公网 API 暴露。
- 仓库忽略日志、运行状态、PID、密钥、`.env`、凭据和模型文件。不要把真实令牌
  放进配置、截图、日志或提交历史。

如果只是个人在可信本机使用，默认配置已经够用。需要远程访问时，应通过额外
的认证反向代理或安全隧道实现，而不是改绑 `0.0.0.0`。

## 发布包与版本

`VERSION`、`webui/package.json` 和发布清单使用同一版本号。发布 ZIP 由
`tools/build-release.ps1` 从干净的 Git 提交生成，只含控制面源码和文档。
模型权重、运行引擎、测试截图、日志、运行配置及凭据不进入归档。

构建和发布步骤见 [RELEASE.md](./RELEASE.md)。正式 GitHub Release 应同时
提供 ZIP、SHA-256 和 `release-manifest.json`。

## 许可证

本项目原创的启动器、控制面、WebUI、测试和文档采用
[Apache License 2.0](./LICENSE)，版权归“蛋糕龙与大肥鱼”所有。

该许可证不覆盖用户另行获取的 Qwen 权重、社区量化、LoRA 或第三方运行时；
它们遵循各自模型卡和软件许可证。项目与 Qwen、Strata、Basalt、Unsloth、
llama.cpp 官方没有隶属关系，详见 [NOTICE](./NOTICE)。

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
