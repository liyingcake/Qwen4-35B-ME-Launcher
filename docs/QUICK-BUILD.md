# Qwen4-35B-ME-Launcher 本地运行环境快速构建指南

核对日期：2026-12-10

这份指南面向 Windows 11 x64，目标是在一台新电脑上重建当前 Qwen4-35B-ME-Launcher / Strata / Basalt /
llama.cpp/WebUI 环境。先按“最少依赖”安装；只有准备运行对应引擎时，才下载该引擎
所需的大型运行包和权重。

## 1. 示例机已验证组合

| 组件 | 示例机版本 | 说明 |
| --- | --- | --- |
| Windows | Windows 11 x64 | 需要 PowerShell 5.1+，推荐另装 PowerShell 7 |
| GPU | RTX 5090 Laptop 24 GB | Blackwell，compute capability 12.0 |
| NVIDIA 驱动 | 616.92 | Basalt 要求 R580+；新版 CUDA 13 驱动更稳妥 |
| Node.js | v24.16.0 | WebUI 只使用 Node 内置模块，没有 npm 第三方依赖 |
| Python | 3.12.10 | Basalt 服务端、Hugging Face 下载工具 |
| Strata Terminal | 0.2.29 / build 0.1.78 | 自带 Python 3.12.15 和依赖 |
| Strata CUDA13 引擎 | 0.1.77 | `q4_lite`，Windows x86_64 |
| Basalt | 0.7.2 | Windows x64，NVIDIA Blackwell |
| llama.cpp | b13019 | 当前 Qwen4 PLE/MTP 兼容构建 |
| Qwen4 官方模型 | `Qwen/Qwen4-35B-A3B` | 35B 总参数、3B 激活参数 MoE |

Node 24、Python 3.12.10、驱动 616.92 是示例机实测值，不是所有组件的硬性最低值。
Strata 自带 Python；只有 Basalt、Hugging Face 下载器和手工运行 Python 工具需要
系统 Python。

## 2. 推荐目录

保持同级结构，WebUI 和启动器可以自动找到依赖：

```text
D:\AI\
  Models\Qwen4-35B-ME-Launcher\
    README.md
    LICENSE.md
    Qwen4-35B-ME-Launcher.cmd
    config\
    docs\
    scripts\
    tools\
    webui\
    Adapters\
    ISTA-DASLab--Qwen4-35B-A3B-GSQ-RCO-GGUF\
    AtomicChat--Qwen4-35B-A3B-Uncensored-GGUF\
  Strata\
    terminal\
    components\
    models\
    setup\
  Basalt\
    0.7.2\
    current\
    models\
    setup\
  Unsloth\
    llama.cpp\build\bin\Release\
    models\Qwen4-35B-A3B-GGUF\
```

可以换到 `E:\AI` 或移动整个 `AI` 目录。移动后运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
  -File <新的 Qwen4-35B-ME-Launcher 目录>\scripts\create-shortcuts.ps1
```

不要在安装包未解压完时删除 `current` 目录。`current` 可指向具体版本目录；
当前 WebUI 也会通过环境变量覆盖实际路径。

## 3. 先安装系统依赖

### 3.1 NVIDIA 驱动

- 官方驱动下载：https://www.nvidia.com/en-us/drivers/
- CUDA Toolkit：https://developer.nvidia.com/cuda-downloads

Basalt NVFP4 仅支持 NVIDIA Blackwell（x64 为 sm_120）。Strata 支持较宽的
NVIDIA 20/30/40/50 系列范围，但具体引擎包必须匹配显卡和 CUDA 版本。

只安装驱动通常能启动已有 CUDA 应用；如果程序提示缺少 CUDA DLL，再安装
CUDA 13.x Toolkit，或把匹配的运行时 DLL 放进程序目录/PATH。

### 3.2 Microsoft Visual C++ 运行库

官方直链：

```text
https://aka.ms/vs/17/release/vc_redist.x64.exe
```

常见缺失文件：

```text
msvcp140.dll
vcruntime140.dll
vcruntime140_1.dll
```

不要从随机“DLL 下载站”补文件。

### 3.3 Node.js

- 官方下载：https://nodejs.org/en/download
- 当前测试版本目录：https://nodejs.org/dist/v24.16.0/
- Windows x64 当前安装包：
  https://nodejs.org/dist/v24.16.0/node-v24.16.0-x64.msi

推荐安装 Node.js 24.x x64。当前 WebUI 使用：

- `http`
- `fs`
- `path`
- `child_process`
- 浏览器原生 HTML/CSS/JavaScript

没有 `npm install` 步骤，也没有 Express、React 或其他第三方包。

检查：

```powershell
node --version
npm --version
```

### 3.4 Python 3.12

- 官方页面：https://www.python.org/downloads/release/python-31210/
- Windows x64 当前安装包：
  https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe

安装时勾选 `Add python.exe to PATH`，然后检查：

```powershell
py -3.12 --version
python --version
```

Basalt 服务端依赖在
`D:\AI\Basalt\current\requirements.txt`，当前关键版本包括：

```text
numpy 2.5.3
jinja2 3.1.6
pypdf 7.0.1
psutil 7.2.2
pillow 12.3.0
pyyaml 6.0.3
regex 2026.9.10
tqdm 4.70.1
```

Strata Terminal 包已经自带 Python 和这些依赖，不需要再用系统 Python 安装
Strata 的运行环境。

### 3.5 下载与解压工具

- Hugging Face CLI：

```powershell
python -m pip install --user --upgrade huggingface_hub hf_xet
```

- 7-Zip：https://www.7-zip.org/download.html
- PowerShell：https://github.com/PowerShell/PowerShell/releases
- Git（源码构建/排查时需要）：https://git-scm.com/download/win
- FFmpeg（只做视频输入时需要，Qwen4 普通文本/图片不依赖）：https://ffmpeg.org/download.html
- CMake（源码构建）：https://cmake.org/download/
- Ninja（源码构建）：https://ninja-build.org/
- Visual Studio 2022 Build Tools（Windows C++ 源码构建）：
  https://visualstudio.microsoft.com/visual-cpp-build-tools/

`hf download` 会自动使用 Xet 分块传输。官方 `huggingface.co` 网络不稳定时，
可临时设置社区镜像：

```powershell
$env:HF_ENDPOINT = "https://hf-mirror.com"
```

镜像只是下载入口，文件仍必须与 Hugging Face 官方 SHA-256 对照。

## 4. 安装 Strata

### 4.1 官方安装入口

- 最新发布：https://github.com/Niko1221/Strata/releases/latest
- 当前固定版本：https://github.com/Niko1221/Strata/releases/tag/v0.2.29
- Windows 桌面安装器：
  https://github.com/Niko1221/Strata/releases/download/v0.2.29/Strata-0.2.29-windows-x64-setup.exe
- Windows Terminal ZIP：
  https://github.com/Niko1221/Strata/releases/download/v0.2.29/strata-control-0.1.78-windows-x86_64.zip
- SHA-256 清单：
  https://github.com/Niko1221/Strata/releases/download/v0.2.29/SHA256SUMS.txt

官方 Terminal 安装命令：

```powershell
irm -TimeoutSec 120 `
  https://github.com/Niko1221/Strata/releases/latest/download/install.ps1 | iex
```

如果新电脑网络无法访问 GitHub，建议在另一台电脑下载 ZIP 后复制过来并校验：

```powershell
Get-FileHash -Algorithm SHA256 .\strata-control-0.1.78-windows-x86_64.zip
Expand-Archive .\strata-control-0.1.78-windows-x86_64.zip D:\AI\Strata\terminal\0.1.78
```

如果没有 `current` 目录，建立指向版本目录的 junction：

```powershell
if (-not (Test-Path D:\AI\Strata\terminal\current)) {
  New-Item -ItemType Junction `
    -Path D:\AI\Strata\terminal\current `
    -Target D:\AI\Strata\terminal\0.1.78
}
```

可选：把 Terminal 的 `bin` 加入用户 PATH：

```powershell
setx PATH "$env:PATH;D:\AI\Strata\terminal\current\bin"
```

当前已知哈希：

```text
strata-control-0.1.78-windows-x86_64.zip
012ab7bbba0b38a5f1fec7d7a5bf902e6d3828bca35d6c20148a8f5cfc59ec0d

Strata-0.2.29-windows-x64-setup.exe
ee51b93df5ef0d445b1226ab2429ac0eabbe085385381bc356b684cd36c72d29
```

示例备份：

```text
D:\AI\Strata\setup\strata-control-0.1.78-windows-x86_64.zip
```

### 4.2 Strata 引擎

Terminal 不包含显卡引擎。推荐让 Strata 自动选择：

```powershell
D:\AI\Strata\terminal\current\python\python.exe `
  D:\AI\Strata\terminal\current\strata.py doctor

D:\AI\Strata\terminal\current\python\python.exe `
  D:\AI\Strata\terminal\current\strata.py update
```

当前 RTX 50 系 + CUDA13 对应离线包：

```text
https://github.com/Niko1221/Strata/releases/download/v0.2.29/strata-q4-lite-0.1.77-windows-x86_64-cuda-cuda13.tar.gz
```

已知 SHA-256：

```text
01fadbf3d2e33d00c9a1be936c80a99563525a59e82b1d6fd6141341fc52b808
```

可以直接安装已下载的签名包：

```powershell
strata components install-file <engine-package.tar.gz>
```

不要让 CUDA12 引擎搭配 CUDA13 运行库盲目混用。让 `strata update` 选择是更稳妥的
默认做法。

### 4.3 Strata 模型

- 官方 Strata Qwen4 档位：
  https://huggingface.co/strata-engine/Qwen4-35B-A3B-Strata
- 推荐 GGUF：
  https://huggingface.co/ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF
- 兼容回退：
  https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF

当前 Balanced 路线需要：

```text
Qwen4-35B-A3B-Balanced.strata
Qwen4-35B-A3B-PLE-Q8_0.gguf
Qwen4-35B-A3B-MTP.strata
Qwen4-35B-A3B-Vision.strata
```

示例目录：

```text
D:\AI\Strata\models\qwen4-35b-a3b
```

## 5. 安装 Basalt

### 5.1 官方安装入口

- 项目主页：https://github.com/jesdga95/basalt
- 官网：https://basalt.jgulfo.com
- 最新发布：https://github.com/jesdga95/basalt/releases/latest
- 固定版本：https://github.com/jesdga95/basalt/releases/tag/v0.7.2
- Windows x64：
  https://github.com/jesdga95/basalt/releases/download/v0.7.2/basalt-v0.7.2-windows-x64.zip
- Discord 帮助：https://discord.gg/HMakYWw9G6

当前 ZIP 已知 SHA-256：

```text
5304f24af6e6446ad4208d885775e7c1b40a9d9140ae776e1943d18eefd3ec8d
```

示例备份：

```text
D:\AI\Basalt\setup\basalt-v0.7.2-windows-x64.zip
```

解压示例：

```powershell
Get-FileHash -Algorithm SHA256 .\basalt-v0.7.2-windows-x64.zip
Expand-Archive .\basalt-v0.7.2-windows-x64.zip `
  D:\AI\Basalt\0.7.2
```

如果解压后的实际版本目录名是
`basalt-v0.7.2-windows-x64`，建立 `current` junction：

```powershell
if (-not (Test-Path D:\AI\Basalt\current)) {
  New-Item -ItemType Junction `
    -Path D:\AI\Basalt\current `
    -Target D:\AI\Basalt\0.7.2\basalt-v0.7.2-windows-x64
}
```

运行前必须有：

- NVIDIA Blackwell GPU
- R580 或更新驱动
- CUDA 13 runtime：`cudart64_13.dll`
- cuBLAS：`cublas64_13.dll`、`cublasLt64_13.dll`
- Visual C++ 2015-2022 x64 runtime
- Python 3.12+

### 5.2 Basalt Python 环境

在 Basalt 目录创建独立环境：

```powershell
cd D:\AI\Basalt\current
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\pip.exe install -r requirements.txt
```

如果新电脑没有 Python，也可以暂时复用 Strata 自带解释器，但不建议作为长期构建
方式。WebUI 当前会同时把 Strata Python、CUDA runtime 和 Basalt `bin` 放进子进程
PATH。

### 5.3 Basalt 模型

- 模型卡：https://huggingface.co/jesdga/Qwen4-35B-A3B-Basalt
- 文件：

```text
Qwen4-35B-A3B-NVFP4.basalt
```

下载：

```powershell
hf download jesdga/Qwen4-35B-A3B-Basalt `
  Qwen4-35B-A3B-NVFP4.basalt `
  --local-dir D:\AI\Basalt\models
```

文件大小：

```text
34,384,266,513 bytes / 32.02 GiB
SHA-256 09bc931b1a7b8e2544fcc2b9d8c567f72e778fd4b4cbad0d7c21f7a74e3d07c0
```

这是自包含 pack，不需要另下 mmproj 或 drafter。

## 6. 安装 llama.cpp

### 6.1 当前固定构建

- Release 页面：https://github.com/ggml-org/llama.cpp/releases/tag/b13019
- Windows x64 CUDA13.5：
  https://github.com/ggml-org/llama.cpp/releases/download/b13019/llama-b13019-bin-win-cuda-13.5-x64.zip
- 对应 CUDA DLL：
  https://github.com/ggml-org/llama.cpp/releases/download/b13019/cudart-llama-bin-win-cuda-13.5-x64.zip

解压后必须保留同一目录中的：

```text
llama-server.exe
llama-server-impl.dll
ggml.dll
ggml-base.dll
ggml-cuda.dll
llama.dll
```

如果 `ggml-cuda.dll` 报缺少 CUDA DLL，再把 cudart ZIP 内的
`cudart64_13.dll`、`cublas64_13.dll`、`cublasLt64_13.dll` 等放在同一目录或 PATH。
不需要把 CUDA12 和 CUDA13 DLL 混在一起。

### 6.2 Qwen4 GGUF

ISTA-DASLab：

```powershell
hf download ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF `
  --include "*IQ3_XXS*.gguf" "ngram/*BF16*" "mmproj-*" `
  --local-dir D:\AI\Models\Qwen4-35B-ME-Launcher\ISTA-DASLab--Qwen4-35B-A3B-GSQ-RCO-GGUF
```

Unsloth：

```powershell
hf download unsloth/Qwen4-35B-A3B-GGUF `
  --local-dir D:\AI\Unsloth\models\Qwen4-35B-A3B-GGUF
```

AtomicChat Uncensored：

```powershell
hf download AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF `
  --include "*AD-IQ2_XS*.gguf" "mmproj-Qwen4-35B-A3B-BF16.gguf" `
  --local-dir D:\AI\Models\Qwen4-35B-ME-Launcher\AtomicChat--Qwen4-35B-A3B-Uncensored-GGUF
```

## 7. 安装 WebUI

WebUI 不需要 npm 包：

```powershell
cd D:\AI\Models\Qwen4-35B-ME-Launcher\webui
node --check server.js
node server.js
```

打开：

```text
http://127.0.0.1:8890/
```

若使用桌面快捷方式，运行一次：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
  -File D:\AI\Models\Qwen4-35B-ME-Launcher\scripts\create-shortcuts.ps1
```

OpenAI 兼容地址：

```text
http://127.0.0.1:8890/v1
```

默认后端端口：

```text
127.0.0.1:18889
```

## 8. 推荐启动方式

### 示例机 24 GB / 质量优先

llama.cpp / Strata / Basalt 共用同一个 WebUI 提供商入口：

```text
http://127.0.0.1:8890/v1
```

优先预设：

```text
Strata · IQ3_XXS 省显存
```

512K/槽、2 并行、固定 int8 KV、11.5 GiB Pinned RAM、DFlash2。

### 8 GB VRAM / 32 GB RAM

选择 WebUI 预设：

```text
Basalt · 8G 显存 / 32G 内存
```

默认参数：

```text
--max-context 131072
--max-running 1
--kv int8
--kv-resident 20480
--expert-cache 1024
--resident-experts
--resident-budget-gib 18
--vram-reserve-mib 768
--ram-reserve-mib 4096
--ple-io direct
--vision cpu
--spec 0
```

专家槽可以从 0–10240 调整。`0` 表示自动；1024 以下更省显存，以上可提高缓存命中。
32 GB 内存机上放不下的专家会继续从 SSD 读取。

## 9. 一次完成的环境自检

```powershell
node --version
py -3.12 --version
nvidia-smi
Test-Path D:\AI\Strata\terminal\current\python\python.exe
Test-Path D:\AI\Basalt\current\bin\basalt.exe
Test-Path D:\AI\Models\Qwen4-35B-ME-Launcher\webui\server.js

node --check D:\AI\Models\Qwen4-35B-ME-Launcher\webui\server.js
Invoke-RestMethod http://127.0.0.1:8890/api/status
```

安装包和权重都应保留哈希记录。推荐校验方式：

```powershell
Get-FileHash -Algorithm SHA256 <文件路径>
```

## 10. 常见故障

### `node` 不是内部或外部命令

安装 Node.js 24 x64，重新打开终端，确认安装器已写入 PATH。

### `cudart64_13.dll` 或 `cublas64_13.dll` 缺失

安装 NVIDIA CUDA 13 runtime，或下载 llama.cpp 的
`cudart-llama-bin-win-cuda-13.5-x64.zip`，把 DLL 放到所用引擎目录。

### Basalt 启动后找不到 CUDA 设备

检查：

- 是否 Blackwell GPU；
- 驱动是否 R580+；
- `nvidia-smi` 是否正常；
- PATH 是否同时含 Basalt `bin`、CUDA runtime 和 VC++ runtime；
- 是否误用了 CPU 版引擎。

### Strata 终端包存在但引擎缺失

运行：

```powershell
strata doctor
strata update
```

离线时下载 `strata-q4-lite-0.1.77-windows-x86_64-cuda-cuda13.tar.gz` 后用
`strata components install-file` 安装。

### Basalt Python 模块缺失

```powershell
cd D:\AI\Basalt\current
.\.venv\Scripts\pip.exe install -r requirements.txt
```

### 端口被占用

查看：

```powershell
Get-NetTCPConnection -LocalPort 8890,18889 |
  Select-Object LocalAddress,LocalPort,OwningProcess
```

通过 Qwen4 控制台的停止/重启按钮释放旧实例，不要直接删除 pid 文件。

## 11. 依赖链与借物链

```text
Qwen/Qwen4-35B-A3B 官方基础权重
  ├─ Strata 官方 pack
  │    └─ Strata Terminal
  │         ├─ 自带 Python 3.12.15
  │         ├─ numpy/pillow/psutil/textual/rich 等
  │         └─ signed q4_lite CUDA engine
  ├─ ISTA-DASLab GSQ-RCO GGUF
  │    └─ llama.cpp + ggml CUDA + CUDA runtime
  ├─ Unsloth GGUF
  ├─ Basalt NVFP4
  │    ├─ Basalt engine
  │    ├─ Basalt Python server requirements
  │    └─ NVIDIA CUDA 13 / Blackwell driver
  └─ AtomicChat Uncensored GGUF

Node.js 24
  └─ Qwen4 WebUI
       ├─ 8890 OpenAI-compatible provider
       ├─ 18889 backend proxy
       └─ child process launcher for Strata/Basalt/llama.cpp
```

软件借物/上游来源：

- Qwen4 基础模型：https://huggingface.co/Qwen/Qwen4-35B-A3B
- Strata：https://github.com/Niko1221/Strata
- Strata Qwen4 pack：
  https://huggingface.co/strata-engine/Qwen4-35B-A3B-Strata
- Basalt：https://github.com/jesdga95/basalt
- Basalt Qwen4 pack：
  https://huggingface.co/jesdga/Qwen4-35B-A3B-Basalt
- ISTA-DASLab：
  https://huggingface.co/ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF
- Unsloth：
  https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF
- AtomicChat Uncensored：
  https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF
- llama.cpp/ggml：https://github.com/ggml-org/llama.cpp
- Infernix（Basalt 内核借物来源之一）：
  https://github.com/Wallawalla47/Infernix
- NInfer（Basalt FP8/int8/expert 内核借物来源之一）：
  https://github.com/Neroued/ninfer
- Node.js：https://nodejs.org/
- Python：https://www.python.org/
- NVIDIA 驱动/CUDA：
  https://www.nvidia.com/en-us/drivers/
  https://developer.nvidia.com/cuda-downloads
- Microsoft Visual C++：
  https://learn.microsoft.com/cpp/windows/latest-supported-vc-redist

许可证以各项目仓库和模型卡为准。Qwen4、Basalt、Strata、Unsloth、AtomicChat
和 llama.cpp 的上游与模型卡分别列出其 MIT、Apache-2.0 或其他许可。
Basalt 本地第三方许可证清单：

```text
D:\AI\Basalt\current\THIRD_PARTY_LICENSES
```

## 12. 支持链路

按这个顺序排查，通常最快：

1. `nvidia-smi`：驱动和 GPU 是否正常。
2. `node --version`、`python --version`：基础运行时是否存在。
3. `strata doctor` / `strata update`：Strata 终端、引擎、模型是否分开缺失。
4. Basalt：检查 `basalt.exe --version`、Python requirements、CUDA DLL。
5. llama.cpp：检查 `llama-server.exe --version`、`ggml-cuda.dll`、CUDA runtime。
6. WebUI：`node --check server.js`，再请求 `http://127.0.0.1:8890/api/status`。
7. 模型下载：用 `Get-FileHash -Algorithm SHA256` 对照模型卡或发布清单。

支持入口：

- Strata Issues：https://github.com/Niko1221/Strata/issues
- Strata Troubleshooting：
  https://github.com/Niko1221/Strata/blob/main/docs/TROUBLESHOOTING.md
- Basalt Issues：https://github.com/jesdga95/basalt/issues
- Basalt Discord：https://discord.gg/HMakYWw9G6
- Basalt 运行文档：
  https://github.com/jesdga95/basalt/blob/main/docs/running.md
- llama.cpp Issues：https://github.com/ggml-org/llama.cpp/issues
- Qwen4 模型卡：https://huggingface.co/Qwen/Qwen4-35B-A3B
- Node.js 文档：https://nodejs.org/docs/latest/api/
- Python Windows 文档：https://docs.python.org/3/using/windows.html

报告问题时应附上：

- GPU 型号、显存、驱动版本；
- `node --version`、`python --version`；
- 引擎和权重版本；
- 完整启动命令；
- 错误日志前后 50 行；
- 是否发生 OOM、缺 DLL、哈希不匹配或网络中断。

## 13. 本地离线备份清单

建议将以下小中型文件随项目一起备份：

```text
D:\AI\Strata\setup\strata-control-0.1.78-windows-x86_64.zip
D:\AI\Basalt\setup\basalt-v0.7.2-windows-x64.zip
D:\AI\Models\Qwen4-35B-ME-Launcher\webui\
D:\AI\Models\Qwen4-35B-ME-Launcher\scripts\runtime-paths.ps1
D:\AI\Models\Qwen4-35B-ME-Launcher\scripts\start-control.ps1
D:\AI\Models\Qwen4-35B-ME-Launcher\Qwen4-35B-ME-Launcher.cmd
D:\AI\Models\Qwen4-35B-ME-Launcher\scripts\create-shortcuts.ps1
```

权重大文件建议分别保留目录和 SHA-256 记录，不必复制进 WebUI 仓库。Strata 引擎、
Basalt 权重、llama.cpp CUDA DLL 和 Node.js 安装包应一并保存到离线介质，避免新电脑
因网络或镜像缺失无法启动。
