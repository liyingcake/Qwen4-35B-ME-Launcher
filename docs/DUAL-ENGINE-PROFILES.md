# Qwen4-35B-ME-Launcher 多方案与参数建议

当前 WebUI 把 Strata 和 Basalt 放在同一个控制面板中。二者共享
`http://127.0.0.1:8890/v1`，但同一时间只能启动一个，因为它们都使用
GPU 0，并且需要占用完整的 24 GB 级显存。

## 方案 A：Strata Balanced 原厂格式档

- 模型：`Qwen4-35B-A3B-Balanced.strata`
- lookup：Q8_0
- 上下文：每槽 512K
- 并行：2
- KV：K8V4
- MTP：Auto
- 视觉：CPU
- 原生 pack 与 K8V4 的对照方案

这个方案已经在示例机启动成功，负载约为 23.4 GiB 显存。适合保持 Qwen4
原版行为谱系，同时测试 512K 长上下文。长上下文实测吞吐约 17.7 tok/s，
因此它不是示例机实测首选的性能档。

## 方案 B：Strata IQ3_XXS 省显存/常驻内存档（实测首选）

- 模型：GSQ-RCO IQ3_XXS
- 上下文：每槽 512K
- 并行：2（该引擎会报告实际可执行的槽数）
- KV：int8 + `--kv-resident 20480`
- `STRATA_KV_GROW=0`
- `--adapt-async 1`
- `--draft-conf 0.50`
- `--resident-budget-gib 11.5`
- `--pool-workers 6`
- DFlash2 草稿
- DFlash2 转换包：
  `D:\AI\Strata\dflash2\qwen4-35b-a3b-dflash2.q4_0-selq4.pack`
- DFlash2 包 SHA-256：
  `5998c27230a728413d0011a3f9522ea9f856b1ccd8d7f078c4a3335b62ff008b`

这对应截图中“固定 KV / Pinned RAM / 异步专家调度”的方向。K8V4 与
KV resident 不兼容，因此此方案明确使用 int8 KV。它适合把尽可能多的
专家固定在 RAM，减少专家、KV 与 SSD 之间的抖动。

启动日志会给出单请求提示，但 0.1.77 的实际调度已经验证为 2 路并行：
两个各 1,200 token 的请求重叠执行 9.121 秒，监控连续采样到
`["decoding","decoding"]`，最大 busy slot 数为 2，没有排队。冷启动另测为
75.666 秒；Pelican SVG 生成 2,853 token，引擎解码 408 tok/s。

## 方案 C：Basalt NVFP4 平衡档

- 模型：Qwen4-35B-A3B-NVFP4.basalt
- 上下文：每槽 512K
- 并行：2
- KV：K8V4
- 草稿：引擎自动选择 DFlash2/MTP
- 视觉：CPU

这是对 Blackwell 最直接的路线，一份模型文件同时包含 tokenizer、
视觉塔、MTP 与 DFlash2。

## 方案 D：Basalt NVFP4 极速档

- KV：int8 Elastic KV
- 上下文：每槽 512K
- 并行：2
- `--drafter dflash2`
- `--spec 5`

示例机实测 Balanced 标准配置下的 Basalt 90 token 解码约 138 tok/s；
DFlash2 参与了草稿生成。Basalt 0.7.2 不接受 Strata 的 `--draft-conf`
参数，因此极速档使用 Basalt 自身的 DFlash2 草稿策略，避免启动失败。
快速方案的另一轮短输出实测为 122.7 tok/s，80 个输出 token 的草稿
接受数为 72/72。

## 方案 E：AtomicChat Uncensored IQ2_XS

- 模型：`AtomicChat/Qwen4-35B-A3B-Uncensored-GGUF`
- 量化：`AD-IQ2_XS`
- 文件：12.71 GB 主权重 + 11.52 GB PLE 尾分片 + 0.90 GB BF16 mmproj
- 每槽上下文：512K
- 并行：2
- KV：K8V4
- 视觉：CPU
- PLE：`mmap + lazy-mode on`
- MTP：关闭
- 采样：temp 0.35、top-p 0.9、top-k 20、min-p 0

该版本有意移除原版的拒答与部分对齐行为，不能当作官方 Qwen4 的等价替代。
IQ2_XS 是在 24 GB 显存和 512K×2 目标下比 IQ3_S / IQ4_XS 更现实的量化档。
示例机实测单请求约 10.9 tok/s，双请求聚合约 9.5 tok/s；当前 CUDA 构建会把
K8V4 转为 F16 参与 FlashAttention，因此它适合行为需求而不是首选吞吐路线。
独立入口：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
  -File D:\AI\Models\Qwen4-35B-ME-Launcher\scripts\start-qwen4-atomic-uncensored.ps1
```

## 方案 F：Basalt NVFP4 · 8G 显存 / 32G 内存

- 权重：复用现有 `Qwen4-35B-A3B-NVFP4.basalt`，不下载额外权重
- 上下文：128K
- 并行：1
- KV：int8，`kv-resident 20480`
- GPU 专家缓存：auto（可在 WebUI 改成 512、768、1024、1536、2048 等固定槽数）
- RAM 专家预算：最多 18 GiB，引擎会按 RAM 安全余量自动缩小
- `vram-reserve-mib 768`
- `ram-reserve-mib 4096`
- PLE：`direct`，从 SSD 按需读取
- 视觉：CPU
- 推测解码：关闭

8 GB 实机上固定 1024 槽可能被拒绝，auto 会按桌面已占用显存后的余量适配；
示例机 24 GB 测试档的短请求显存约 7.1 GiB。
WebUI 可把 1024 改成 512、768、1536、2048 或 0（自动）等值；Basalt
使用精确的 `--expert-cache N`。Strata 路线同样可填 GPU 专家预算，
它通过 `--set expert-cache=N` 传入；实际槽数由权重和引擎换算，示例机
IQ3_XXS 实测 512 预算得到 586 个槽。
独立入口：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass `
  -File D:\AI\Models\Qwen4-35B-ME-Launcher\scripts\start-basalt-8g32g.ps1
```

另有 **ISTA · 8G 显存 / 32G 内存** 路线：llama.cpp 使用 `--cpu-moe`，
路由专家留在内存，128K、1 并行、CPU 视觉。

Strata IQ3_XXS 优化档示例机实测：

- 三次 180 token 顺序请求：墙钟 0.51 / 0.34 / 0.35 秒
- 引擎报告解码速度约 538.6 / 563.9 / 562.3 tok/s
- 两个 180 token 请求同时执行：总墙钟 1.302 秒
- 两路分别约 186.5 / 161.2 tok/s，聚合约 277 tok/s
- 显存约 21.4 GiB，剩余约 2.7 GiB
- 10,240 个专家槽全部在显存
- KV 使用 int8 并采用 20,480 cells 的 resident 窗口
- 2 个并行槽均创建成功

## 使用方式

打开：

```text
http://127.0.0.1:8890
```

从“快速方案”选择：

- Strata Balanced
- Strata · IQ3_XXS 省显存
- Basalt · NVFP4 极速
- Basalt · 8G 显存 / 32G 内存
- AtomicChat Uncensored · IQ2_XS
- ISTA 标准
- ISTA + 多语言修复
- ISTA + Pi Agent
- ISTA + 双 LoRA

切换方案时先使用“重启并应用”，避免同时加载两套模型。
