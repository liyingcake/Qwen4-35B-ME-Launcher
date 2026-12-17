# Qwen4-35B-ME-Launcher 环境要求

本文只声明依赖，不下载、不捆绑安装器或模型权重。具体官方地址见
`QUICK-BUILD.md`。

## A. 最小控制面

只启动 WebUI、查看参数和帮助、管理已经安装好的后端：

| 项目 | 最低要求 |
| --- | --- |
| 系统 | Windows 10 1903+ / Windows 11 x64 |
| Shell | Windows PowerShell 5.1+ |
| Node.js | 24.x x64，已验证 24.16.0 |
| npm 第三方包 | 不需要 |
| GPU | WebUI 本身不要求 GPU |
| 模型权重 | 不包含在发布包内 |

最小启动：

```powershell
node D:\AI\Models\Qwen4-35B-ME-Launcher\webui\server.js
```

## B. Strata 最小环境

| 项目 | 要求 |
| --- | --- |
| Strata Terminal | 单独获取，自带 Python 3.12.15 与运行依赖 |
| 显卡驱动 | 对应 NVIDIA / AMD / Intel 的最新稳定驱动 |
| 引擎包 | 由 `strata update` 选择，或单独安装签名的引擎包 |
| 模型 | Strata pack 或兼容 GGUF，单独下载 |
| Python | Terminal 路线不需要系统 Python |

安装后自检：

```powershell
strata doctor
strata components engines
```

## C. Basalt 最小环境

| 项目 | 要求 |
| --- | --- |
| GPU | NVIDIA Blackwell，x64 对应 sm_120 |
| 驱动 | R580 或更新 |
| CUDA runtime | CUDA 13：`cudart64_13.dll`、`cublas64_13.dll`、`cublasLt64_13.dll` |
| Python | 3.12+ |
| C++ runtime | Microsoft Visual C++ 2015-2022 x64 |
| RAM | 至少足够容纳未进入 VRAM 的专家；8 GB 卡建议 32 GB RAM |
| 模型 | `Qwen4-35B-A3B-NVFP4.basalt`，单独下载 |

Basalt 的 Python 依赖由归档内 `requirements.txt` 声明，不随本发布包提供。

## D. llama.cpp 最小环境

| 项目 | 要求 |
| --- | --- |
| 程序 | 带 CUDA/ggml 的 `llama-server.exe` 和同目录 DLL |
| CUDA runtime | 与构建匹配的 CUDA 12/13 DLL |
| C++ runtime | Microsoft Visual C++ 2015-2022 x64 |
| 模型 | GGUF 分片、mmproj、PLE/MTP 视模型而定 |

## E. 附加项

这些不是所有用户都需要：

- **Git**：版本管理、发布归档、更新源码。
- **7-Zip**：便于处理 ZIP/TAR.GZ；Windows 自带 `tar` 也可。
- **PowerShell 7**：更好的终端体验；启动器兼容 PowerShell 5.1。
- **FFmpeg 6-9**：只有视频输入需要，普通文本和图片不需要。
- **CUDA Toolkit**：只有运行库 DLL 缺失或本地编译 CUDA 程序时需要。
- **CMake、Ninja、VS 2022 Build Tools**：只有从源码构建 Basalt/llama.cpp 时需要。
- **Hugging Face CLI + hf_xet**：只有下载或校验模型时需要。

## F. 推荐目录

```text
AI\
  Models\
    Qwen4-35B-ME-Launcher\
      Qwen4-35B-ME-Launcher.cmd
      config\
      docs\
      scripts\
      tools\
      webui\
      LICENSE.md
      README.md
  Strata\
    terminal\
    components\
    models\
  Basalt\
    current\
    models\
  Unsloth\
    llama.cpp\
    models\
```

模型权重可以放在任何独立大容量磁盘，通过 `BASALT_MODEL`、
`UNSLOTH_MODEL_DIR`、`QWEN_ISTA_MODEL_DIR` 等环境变量指向；不要放进
控制面发布 ZIP。

## G. 发布包边界

发布 ZIP 只包含：

- WebUI 与帮助词条
- 启动和路径脚本
- 文档、小型测试

发布 ZIP 不包含：

- 模型权重
- 引擎安装器
- Node.js/Python/CUDA 安装器
- 日志、运行状态、截图和测试产物
