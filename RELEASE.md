# Qwen4 Control 发布版

当前版本：`1.1.0`

## 发布包边界

发布包只包含运行控制面所需的小文件：

- WebUI 源码与帮助词条
- 启动、停止、快捷方式与路径脚本
- 使用文档、快速构建指南、分支审阅记录
- 小型测试脚本

发布包明确排除：

- `.gguf`、`.strata`、`.basalt`、`.safetensors`
- LoRA/视觉投影等权重文件
- 运行日志、`state.json`、测试截图和 benchmark 结果
- `Qwen4小显存改分支` 副本
- llama.cpp、Basalt、Strata、CUDA 的本地安装目录

## 推荐目录

解压后建议放入以下路径：

```text
D:\AI\
  Models\Qwen4\                 <- 发布包解压到这里
    Qwen4-Control.cmd
    README.md
    QUICK-BUILD.md
    webui\
  Strata\
  Basalt\
  Unsloth\
```

整个 `AI` 目录可以移动到其他盘，例如：

```text
E:\AI\
  Models\Qwen4\
  Strata\
  Basalt\
  Unsloth\
```

也可以使用：

```text
E:\AI\
  Qwen4\
  Strata\
  Basalt\
  Unsloth\
```

脚本会识别 `AI\Models\Qwen4` 和 `AI\Qwen4` 两种布局。

## 构建发布 ZIP

先提交 Git：

```powershell
git -C D:\AI\Models\Qwen4 status
git -C D:\AI\Models\Qwen4 add -A
git -C D:\AI\Models\Qwen4 commit -m "release: v1.1.0"
```

只构建控制面源码包：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
  -File D:\AI\Models\Qwen4\tools\build-release.ps1
```

同时收集本机已有的运行时离线包：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
  -File D:\AI\Models\Qwen4\tools\build-release.ps1 -IncludeRuntimeArchives
```

输出：

```text
D:\AI\Models\Qwen4\dist\
  Qwen4-Control-1.1.0.zip
  Qwen4-Control-1.1.0.zip.sha256.txt
  Qwen4-Control-1.1.0-runtime-cache.zip
  Qwen4-Control-1.1.0-runtime-cache.zip.sha256.txt
  release-manifest.json
```

runtime-cache 只收集安装器 ZIP/TAR，不收集模型权重。

## 新电脑安装顺序

1. 安装 NVIDIA 驱动、VC++ x64、Node.js 24、Python 3.12。
2. 创建推荐的 `AI` 目录结构。
3. 解压 Qwen4 Control 发布包到 `AI\Models\Qwen4`。
4. 按 `QUICK-BUILD.md` 解压/安装 Strata、Basalt 或 llama.cpp。
5. 单独下载模型权重到对应 `models` 目录。
6. 运行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
  -File D:\AI\Models\Qwen4\create-shortcuts.ps1

D:\AI\Models\Qwen4\Qwen4-Control.cmd
```

7. 浏览器打开：

```text
http://127.0.0.1:8890/
```

8. OpenAI 兼容接口：

```text
http://127.0.0.1:8890/v1
```

## 发布前检查

```powershell
node --check D:\AI\Models\Qwen4\webui\server.js
git -C D:\AI\Models\Qwen4 status --short
powershell -NoProfile -ExecutionPolicy Bypass `
  -File D:\AI\Models\Qwen4\start-control.ps1 -ValidateOnly
```

建议同时确认 ZIP 中不存在：

```text
*.gguf
*.strata
*.basalt
*.safetensors
webui/logs/*
webui/public/tests/*
Qwen4小显存改分支/*
```

## 路径和环境变量

布局不一致时可设置：

```powershell
$env:QWEN_AI_ROOT = "E:\AI"
$env:STRATA_ROOT = "E:\AI\Strata"
$env:BASALT_ROOT = "E:\AI\Basalt"
$env:QWEN_LLAMA_RUNTIME_DIR = "E:\AI\Unsloth\llama.cpp\build\bin\Release"
$env:QWEN_CUDA_RUNTIME_DIR = "E:\AI\CUDA\runtime"
```

完整环境变量表见 `LAUNCHER.md`。
