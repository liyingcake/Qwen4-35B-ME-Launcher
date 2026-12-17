# Qwen4-35B-ME-Launcher 启动器、路径与参数继承

## 启动链路

```text
桌面快捷方式 / Qwen4-35B-ME-Launcher.lnk
  -> Qwen4-35B-ME-Launcher.cmd
  -> scripts/start-control.ps1
  -> webui/start-webui.ps1
  -> node webui/server.js
  -> http://127.0.0.1:8890/
```

启动器只重启 WebUI 管理进程。当前模型后端能保留时会直接保留；如果后端随旧管理
进程退出，启动器会读取旧 `state.json` 并恢复上一次的模型配置。

## 移动目录

只要保持以下同级结构，整个 `AI` 目录可以换盘符、换父目录或搬到另一台机器：

```text
AI\
  Models\Qwen4-35B-ME-Launcher\
  Strata\
  Basalt\
  Unsloth\
```

脚本从 `Models\Qwen4-35B-ME-Launcher` 反向找到 `AI`，不再依赖固定的 `D:\AI`。移动后如果桌面
快捷方式失效，运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
  -File <新的 Qwen4-35B-ME-Launcher 目录>\scripts\create-shortcuts.ps1
```

如果另一台机器不采用上述同级结构，可继承或临时设置这些环境变量：

| 环境变量 | 覆盖对象 |
| --- | --- |
| `QWEN_AI_ROOT` | AI 总目录 |
| `QWEN_ROOT` | Qwen4 模型与 WebUI 目录 |
| `STRATA_ROOT` | Strata 目录 |
| `BASALT_ROOT` | Basalt 目录 |
| `BASALT_EXE` / `BASALT_MODEL` | Basalt 程序与现有权重 |
| `QWEN_LLAMA_RUNTIME_DIR` / `LLAMA_RUNTIME_DIR` | llama.cpp Release 目录 |
| `QWEN_CUDA_RUNTIME_DIR` / `CUDA_RUNTIME_DIR` | CUDA 运行库目录 |
| `QWEN_LLAMA_SERVER_EXE` / `LLAMA_SERVER_EXE` | `llama-server.exe` |
| `QWEN_ISTA_MODEL_DIR` | ISTA GGUF 目录 |
| `QWEN_ATOMIC_MODEL_DIR` | AtomicChat GGUF 目录 |
| `UNSLOTH_MODEL_DIR` | Unsloth GGUF 目录 |

目录可迁移不代表硬件无关：Basalt NVFP4 仍要求 NVIDIA Blackwell，
Strata 仍要求对应的 CUDA/引擎包，模型文件本身也必须完整复制。

## 参数继承

`webui/state.json` 会保存并恢复：

- `runtime`
- `modelId`
- `context`
- `parallel`
- `kv`
- `contextMode`
- `reasoningEffort`
- `mtp`
- `vision`
- `tuningProfile`
- `memoryProfile`
- `basaltExpertCache`
- `strataExpertCache`
- `engine`（Basalt 高级参数覆盖）
- `loraIds`

浏览器还会在 localStorage 保存尚未应用的草稿。启动器恢复后端时使用
`state.json`，不会使用某个聊天客户端的请求参数。

WebUI 的独立安全设置保存在 `webui/settings.json`：`strictRequestGuard` 控制是否
严格拒绝跨站与异常 Host/Origin，`apiKey` 为空表示无需 API Key，非空时用于保护
模型代理入口；`weightPaths` 保存六类权重目录/文件的绝对路径覆盖。该文件属于
本机运行状态，不会进入 Git 或发布归档。权重路径、预约订单与 AI 接管顺序见
[AI-WEIGHT-ORDER.md](./AI-WEIGHT-ORDER.md)。

API 请求中的 `model`、`max_tokens`、`temperature` 等字段由客户端传入；
WebUI 只在启动时设置引擎默认值。命令行参数优先级高于配置和默认值。

专家缓存字段的语义不同：

- Basalt `basaltExpertCache=N` 是实际 GPU 专家槽硬限制，`0` 为自动。
- Strata `strataExpertCache=N` 是 GPU 专家块预算，`0` 为自动。IQ3 权重上
  引擎会按权重把预算换算成实际槽数；示例机 IQ3_XXS 实测 512 → 586 槽，
  因此界面上不把它标成精确槽数。

## 快捷方式

- `%USERPROFILE%\Desktop\Qwen4-35B-ME-Launcher.lnk`
- `D:\AI\Models\Qwen4-35B-ME-Launcher\Qwen4-35B-ME-Launcher.lnk`
- `D:\AI\Models\Qwen4-35B-ME-Launcher\Qwen4-35B-ME-Launcher.cmd`

快捷方式本身保存的是绝对路径；移动目录后重新运行 `scripts\create-shortcuts.ps1`
即可重建。`Qwen4-35B-ME-Launcher.cmd` 与 PowerShell 脚本使用自身目录，不需要修改。
