# Qwen4-35B-A3B 本地权重与运行说明

更新时间：2026-12-09

新电脑从零构建、安装包地址、运行库、依赖链与支持入口见
[QUICK-BUILD.md](./QUICK-BUILD.md)。

小显存分支的功能审阅、已采纳项与未合并项见
[BRANCH-REVIEW.md](./BRANCH-REVIEW.md)。

发布包内容、推荐目录和依赖边界见
[RELEASE.md](./RELEASE.md)。

最小环境与附加项配置见 [REQUIREMENTS.md](./REQUIREMENTS.md)。
发布 ZIP 不包含或下载任何运行时安装器、引擎包或模型权重。

## 结论

本机实测首选为 `ISTA-DASLab` GSQ-RCO `IQ3_XXS` 通过 Strata 运行，
使用固定 int8 KV、11.5 GiB Pinned RAM、DFlash2 和 CPU 视觉。该组合在
512K 每槽、2 并行下能稳定同时解码，鹈鹕 SVG 测试约 386–408 tok/s。

`strata-engine/Qwen4-35B-A3B-Strata` 的 **Balanced + K8V4** 是原厂平衡
路线，仍可在 WebUI 一键切换；本机实测约 17.7 tok/s，当前不作为首选。
Basalt 0.7.2 + NVFP4 是 Blackwell 原生的第二条路线。`unsloth`
`UD-IQ4_XS` 保留作为旧版兼容回退。

三个 Strata 档位的含义见 [STRATA-TIERS.md](./STRATA-TIERS.md)。

当前机器：

- NVIDIA GeForce RTX 5090 Laptop GPU，24 GB 显存
- AMD Ryzen 9 9955HX3D，16 核 / 32 线程
- 64 GB 内存
- llama.cpp `b13019`，CUDA 13

## 已安装的权重

### 1. 兼容回退版：Unsloth UD-IQ4_XS

路径：`D:\AI\Unsloth\models\Qwen4-35B-A3B-GGUF`

- 来源：https://huggingface.co/unsloth/Qwen4-35B-A3B-GGUF
- 主权重两个分片，合计约 29.84 GiB
- `mmproj-BF16.gguf` 约 0.84 GiB
- 目录总计约 30.68 GiB
- 之前已实测约 74 tok/s
- 第 2 分片和 vision projector 与远端当前文件一致
- 第 1 分片是 2026-12-04 的旧修订，SHA-256 为
  `513d029c8c267ee07c9d6742dd9958629bb73d4046604524ce3a6734b813120c`；
  远端在 2026-12-07 更新 MTP 后的 SHA-256 为
  `9ac1d6d207656af457571f7acd06896f0af1a71c40cd14ea1c99d2c1d2bd1832`
- 旧修订仍可运行；若必须追平 Unsloth 远端最新版，应重新下载第 1 个分片

### 2. 新增版：ISTA-DASLab GSQ-RCO IQ3_XXS

路径：
`D:\AI\Models\Qwen4\ISTA-DASLab--Qwen4-35B-A3B-GSQ-RCO-GGUF`

- 来源：https://huggingface.co/ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF
- 模型卡公开基准：五项任务平均为原版 BF16 的 100.2%，推理档位为 `xhigh`
- 主权重：14.47 GiB
- BF16 n-gram 表：38.15 GiB，作为外部 `--ple` 分片，从 SSD 按需读取
- 视觉投影：0.84 GiB
- 权重总计约 53.46 GiB

SHA-256 已与 Hugging Face 的 LFS 内容哈希逐项匹配：

```text
main    6c9edd5ee7913f23bb57160408b0f9c7acf9d92354b84dcaba7bddbc0a0e5b033
ngram   7acac59cc1bc60d702b85cb99bee81f9912a011b91e6051f836af5d45f70ad49
mmproj  93d26db1c905ea7fe0635cd85ff7622c477b94dc5d6fbe3f9926a14ad123d69a
```

本机实测：32K 上下文下约 19.6 GiB 显存占用；一次 96 token
解码耗时 0.813 秒，约 116.9 tok/s。第一次访问超长 n-gram 表时，
prefill 会明显慢于后续请求。

## 启动

### WebUI（推荐）

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File D:\AI\Models\Qwen4\webui\start-webui.ps1 -Open
```

地址：

```text
http://127.0.0.1:8890
```

也可以直接双击：

- 桌面快捷方式：`%USERPROFILE%\Desktop\Qwen4-35B-ME-Launcher.lnk`
- 模型目录快捷方式：`D:\AI\Models\Qwen4\Qwen4-Control.lnk`
- CMD 入口：`D:\AI\Models\Qwen4\Qwen4-Control.cmd`

CMD 会自动关闭旧 WebUI 管理进程、启动最新版控制台、恢复之前运行的模型后端，
然后打开 `http://127.0.0.1:8890/`。只重启管理界面时不会主动替换后端模型；
切换模型仍需在 WebUI 中选择方案并点击“重启并应用”。

移动整个 `AI` 目录后，用 `create-shortcuts.ps1` 重建快捷方式即可。

这里可以选择 Strata Balanced / Compact / Ultra、ISTA IQ3_XXS、Unsloth
IQ4_XS、Basalt NVFP4，选择 128K / 256K / 512K / 630K / 800K / 1M 上下文、并行数、
K8V4 或其他 KV 格式，并启停服务、查看日志和 GPU 遥测。

另有 **Basalt · 8G 显存 / 32G 内存** 预设，复用已有
`Qwen4-35B-A3B-NVFP4.basalt`，不下载新权重。默认 128K、1 并行、
GPU 专家缓存 auto、int8 KV + `kv-resident 20480`、PLE 直接读 SSD、
CPU 视觉并关闭推测解码。本机实测启动后显存约 6.8 GiB，短请求后约
7.1 GiB，低于 8 GiB。

WebUI 的“Basalt GPU 专家槽”可以在 0–10240 之间调整，其中 0 表示自动；
例如 512、768、1024、1536、2048 会作为精确硬限制传给
`--expert-cache N`。Strata 的“GPU 专家预算”会传给
`--set expert-cache=N`，实际槽数由权重和引擎换算；本机 IQ3_XXS
实测输入 512 得到 586 个实际槽。

WebUI 还有 **ISTA · 8G 显存 / 32G 内存** 预设，使用 llama.cpp 的
`--cpu-moe`，将路由专家留在内存，128K、1 并行、CPU 视觉。

从带 LoRA 的 ISTA 方案切换到 Strata 或 Basalt 时，WebUI 会自动清空
LoRA ID；服务端也会忽略非 llama.cpp 运行时携带的残留 LoRA，不再阻止
Basalt DFlash2 启动。

下划线帮助、参数预设和高级调参来自 `Qwen4小显存改分支`，审阅记录见
[BRANCH-REVIEW.md](./BRANCH-REVIEW.md)。

启动器路径、目录迁移和参数继承规则见
[LAUNCHER.md](./LAUNCHER.md)。

WebUI 还内置了聊天测试和性能追踪：

- “能力自检”快速填入身份、能力和工具调用边界问题
- “30 题综合测验”顺序测试数学、认知、逻辑、脑筋急转弯、知识和时效性
- “＋ 自定义问题”可保存任意按钮标题和问题正文
- 每次请求记录 wall time、TTFT、prompt/decode/端到端 tok/s、token 数、
  草稿接受数、VRAM 峰值和 RAM 最低可用值
- 聊天测试“最多生成”默认 16K（16384）token，手动可调到更高
- 性能表支持 CSV 导出

直接测试接口：

```powershell
node D:\AI\Models\Qwen4\webui\tests\run-benchmark.js
```

性能结果保存到 `webui\public\tests\benchmark-*.json`。

默认运行参数是 **512K 每槽上下文、2 路并行**；两路合计约 1M
KV 容量。K8V4 在 Strata Balanced、ISTA 与 Basalt 方案中可选；实测首选的
Strata IQ3_XXS 固定 KV 方案使用 int8，因为 `--kv-resident` 与 K8V4 不兼容。
WebUI 同时代理一个
OpenAI 兼容提供商：

```text
http://127.0.0.1:8890/v1
```

Strata Balanced 的模型 ID 为 `qwen4-35b-a3b-balanced`。
Basalt NVFP4 的模型 ID 为 `qwen4-35b-a3b-basalt`。

无 LoRA，默认端口 8889：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File D:\AI\Models\Qwen4\start-qwen4-ista.ps1
```

同时挂载多语言修复和 Pi agent LoRA：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File D:\AI\Models\Qwen4\start-qwen4-ista.ps1 `
  -LoraPaths "D:\AI\Models\Qwen4\Adapters\LPFchan--Multilingual-Fix-v3.2\qwen4-35b-a3b-multilingual-fix.gguf,D:\AI\Models\Qwen4\Adapters\AtomicChat--Pi070\adapter.gguf"
```

参数：

- `-Context 32768`：上下文，默认 32768
- `-Port 8889`：服务端口
- `-ReasoningEffort off|low|high|xhigh`：推理档位，默认 `high`
- `-MmprojCpu`：显存不足时把视觉投影移到 CPU

OpenAI 兼容接口：

```text
http://127.0.0.1:8889/v1
```

模型 ID：

```text
Qwen4-35B-A3B-ISTA-IQ3_XXS
```

## 已下载的小型社区适配器

### 多语言串字修复 LoRA

- 路径：`D:\AI\Models\Qwen4\Adapters\LPFchan--Multilingual-Fix-v3.2`
- 来源：https://huggingface.co/LPFchan/Qwen4-35B-A3B-Multilingual-Fix-LoRA
- 体积：17.67 MiB
- 作用：降低非中文回复中混入简体中文、跨文字系统串字和多余英文的问题
- 已与 IQ3_XXS 一起加载验证成功

### Pi agent LoRA

- 路径：`D:\AI\Models\Qwen4\Adapters\AtomicChat--Pi070`
- 来源：https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Pi-LoRA
- 体积：0.20 MiB
- 作者公开测试：UltraTerminal 成功次数 85/96，对比基座 79/96
- 已与 IQ3_XXS 一起加载验证成功

## Strata 安装位置

- Terminal 0.1.78：`D:\AI\Strata\terminal\0.1.78`
- CUDA13 q4_lite 引擎 0.1.77：`D:\AI\Strata\components`
- Balanced 权重目录：`D:\AI\Strata\models\qwen4-35b-a3b`
- Balanced、Q8 lookup、MTP、Vision 均与发布清单 SHA-256 匹配

当前首选 Strata IQ3_XXS 固定 KV 方案报告每槽 512K、2 slots、int8 KV，
10,240 个专家槽全部进入显存。双请求并发实测同时运行 9.121 秒，监控采样到
`["decoding","decoding"]`，没有请求排队。Strata 对 512K 给出“超过目录的
256K 训练基准、使用实验性 RoPE 扩展”的提示；启动与并行能力已验证，
接近 512K 的检索质量仍应单独压测。

Balanced + K8V4 路线在本机也能启动并创建 2 个槽，但长上下文吞吐约
17.7 tok/s，因此只保留为原厂格式测试和对照方案。

## Basalt 安装位置

- Basalt 0.7.2：`D:\AI\Basalt\0.7.2`
- NVFP4 自包含权重：`D:\AI\Basalt\models\Qwen4-35B-A3B-NVFP4.basalt`
- 权重已与模型卡 SHA-256 校验
- 本机实测 512K 每槽、2 并发、K8V4、DFlash2、CPU 视觉
- 90 token 解码约 138 tok/s，显存约 23.3 GiB

Basalt 与 Strata 共用 WebUI 的 HTTP 入口，但同时只能选择一个运行时，
因为两者会竞争同一块 24 GB 显卡。

双工具的具体启动档位与调参含义见
[DUAL-ENGINE-PROFILES.md](./DUAL-ENGINE-PROFILES.md)。

## AtomicChat Uncensored

- 来源：https://huggingface.co/AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF
- 本机量化：`AD-IQ2_XS`
- 路径：
  `D:\AI\Models\Qwen4\AtomicChat--Qwen4-35B-A3B-Uncensored-GGUF`
- 权重：12.71 GB + 11.52 GB PLE 尾分片
- 视觉：0.90 GB BF16 projector
- WebUI 预设：`AtomicChat Uncensored · IQ2_XS`
- 默认：每槽 512K、2 并行、K8V4、CPU 视觉
- PLE：`mmap + lazy-mode on`，Shard 2 按需读取
- 独立启动：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
  -File D:\AI\Models\Qwen4\start-qwen4-atomic-uncensored.ps1
```

这是对齐行为被有意修改的 abliterated/uncensored 修订，不等同于官方
Qwen4 权重。IQ2_XS 是本机在 24 GB 显存、512K×2 目标下更现实的档位；
IQ3_S 约 28.95 GiB，IQ4_XS 约 33 GiB，会明显增加 CPU/SSD 换入。

## 官方权重

官方仓库：

- BF16：https://huggingface.co/Qwen/Qwen4-35B-A3B
- FP8：https://huggingface.co/Qwen/Qwen4-35B-A3B-FP8

官方 safetensors 总大小：

- BF16：105.84 GiB（113.65 GB）
- FP8：56.03 GiB（60.17 GB）

这两套文件不是 llama.cpp 的 GGUF 格式，在 24 GB 笔记本显卡上不能
完整驻留。为了避免无用途的大体积下载，本机只归档了官方模型卡、配置、
tokenizer 配置和索引文件：

`D:\AI\Models\Qwen4\official-Qwen4-35B-A3B-metadata`

## 其他社区版本判断

- `AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF`：已安装 `AD-IQ2_XS` 并接入
  WebUI；它改变了模型的拒答和对齐行为，只适合明确需要这种行为的场景。
- `strata-engine/Qwen4-35B-A3B-Strata`：已安装和启用，Balanced 为默认档。
- `jesdga/Qwen4-35B-A3B-Basalt`：面向 Blackwell 的原生引擎，NVFP4
  单文件 34.4 GB，适合愿意使用另一套推理框架的场景。
- `turboderp/Qwen4-35B-A3B-exl3`：ExLlamaV3 格式，质量档位多，但本机
  目前已有一套更直接的 Strata/llama.cpp 工作链路，暂未下载。

AtomicChat Uncensored 的说明占位继续保留：
`D:\AI\Models\Qwen4\AtomicChat--Qwen4-35B-A3B-Uncensored-PLACEHOLDER`。

## 模型事实与许可

Qwen4-35B-A3B 是带视觉编码器的 35B 总参数、3B 激活参数 MoE，另带
20B n-gram 表和多 token 预测头，原生上下文 1,048,576 token。
官方及上述 GGUF 量化权重采用 Apache-2.0 许可。
