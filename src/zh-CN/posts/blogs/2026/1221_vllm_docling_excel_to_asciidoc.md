---
title: 使用自建 vLLM × Docling 将 Excel 设计文档转换为 AsciiDoc 初稿——合并单元格提取与人工校正验证
author: kazuyuki-shiratani
date: 2026-12-21T00:00:00.000Z
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
tags:
  - Docling
  - vLLM
  - Python
  - AsciiDoc
  - Excel
  - スポットインスタンス
  - AWS
  - LLM
  - 生成AI
  - advent2026
image: true
translate: true

---

这是 [is 开发者网站 Advent Calendar 2026](/events/advent-calendar/2026/) 第 21 天的文章。

## 前言

这是一篇实践记录：基于在现场遇到的问题，凭借好奇心搭建并验证了一套方案。

将生成式 AI 应用于开发项目时，既有文档的处理是一个无法回避的问题。尤其是在日本的开发现场，存在大量以所谓“Excel 方格纸”为基础、使用合并单元格和自动形状绘制图示的设计文档。为了让 LLM 读取这些设计文档，我们此前花费了大量时间手动将其重写为 Markdown。

因此，本次基于此前构建的自建 AWS Spot GPU 环境，搭建了一个将复杂 Excel 设计文档转换为 **AsciiDoc** 初稿（草案）的流水线。由于仍会存在文字缺失和图示理解偏差，因此其定位是以人工确认和修正为前提的迁移辅助方案。基础设施已扩展至配备 48GB VRAM 的 `g6e.xlarge`（NVIDIA L40S）。

此外，本文中的转换脚本（如 `src/` 目录下的内容）及转换 API 容器镜像均为验证用途的自有实现，未对外公开。文中展示的代码和命令均为说明设计要点的摘录，并非可直接运行的复现步骤。验证环境使用了 Python 3.12 / Docling v2 系列 / vLLM v0.11 系列 / `asciidoctor-pdf` 2.3 系列 / LibreOffice。

:::info
**相关的过往验证文章（自建 vLLM 基础设施的构建过程）**  
* **第 1 篇**: [使用 AWS×UserData 自动启动 vLLM！停止时成本几乎为零的本地 LLM 环境](/blogs/2026/09/16/vllm_autolaunch/)
* **第 2 篇**: [通过 Open WebUI 将自建 vLLM 连接到 VS Code（Cline）！无 Token 限制地进行开发](/blogs/2026/09/29/vllm_openwebui_cline/)
* **第 3 篇**: [使用 EC2 Spot 实例×vLLM 大幅降低 GPU 成本](/blogs/2026/10/02/vllm_spot_instance/)
* **第 4 篇**: [通过 SSM 强化 EC2 Spot×vLLM 的安全性！零开放端口连接](/blogs/2026/10/09/vllm_ssm_zero_inbound/)
* **第 5 篇**: [将 vLLM 启动功能 Lambda 化！最低价 Spot 搜索与自动故障切换](/blogs/2026/10/14/vllm_lambda_broker/)
* **第 6 篇**: [使用 Terraform 将多区域 GPU 推理基础设施统一代码化](/blogs/2026/10/20/vllm_terraform_iac/)
:::

---

## 为什么不是“直接交给 LLM”，而是“PDF 化 × VLM × AsciiDoc”？

直接从 Excel 文件提取文本并转换为 Markdown 的常见方法，存在结构性局限。

### 1. Excel 方格纸、合并单元格与图示的障碍

Python 的 `openpyxl` 本身可以获取单元格坐标、合并范围（`merged_cells`）及边框信息，但如果采用按行提取单元格值这种朴素的转换方式，视觉上的整体结构会丢失。对于自动形状的处理，以及从方格纸上的边框、箭头符号中重建处理流程的前后关系和分支条件，仅依靠坐标规则构建通用处理逻辑会变得复杂。

如果先通过 **LibreOffice** 等工具渲染为 PDF，就能将其固定为人类在屏幕上看到的“完整布局图像”。通过让 **VLM（Vision-Language Model，视觉语言模型）** 查看这些页面图像，可以在视觉层面理解边框的含义以及横向、纵向单元格合并，因此采用了这一架构。

### 2. Markdown 与 AsciiDoc 的比较

对于转换后的文本格式，本次选择了 **AsciiDoc** 而不是 Markdown。从现场运维的角度比较，两者存在以下区别。

| 比较维度 | Markdown | AsciiDoc |
| :--- | :--- | :--- |
| **合并单元格（colspan/rowspan）** | 没有标准语法，需要混用 HTML 标签 | 可通过 `2+\|` 和 `.3+\|` 等标准语法表达 |
| **打印与 PDF 输出质量** | 需要调整 CSS，格式容易混乱 | 可使用 `asciidoctor-pdf` 输出带目录、封面的文档 |
| **Git 差异管理** | 易于以纯文本方式处理 | 易于以纯文本方式处理 |
| **适合作为 LLM 输入** | 结构简单，Token 效率高 | 标题和表格结构明确，LLM 也可以正常理解 |

转换后的初稿以人工确认和修正为前提。如果要将其同时作为“LLM 的上下文”和“可用于 A4 打印的文本正本”重新管理，那么能够通过标准语法表达合并单元格的 AsciiDoc 更为合适。

### 3. 在自主管理环境中处理机密设计文档的优势

实际业务中的设计文档包含客户特有的业务逻辑和系统架构。很多项目可以通过 Amazon Bedrock 或 Vertex AI 等私有网络托管 API 处理。另一方面，仍然存在希望避免使用共享推理服务、并希望完全在自主管理实例中完成处理的场景。

使用[此前构建的 Terraform 基础设施](/blogs/2026/10/20/vllm_terraform_iac/)，无需开放入站端口，即可通过 **AWS SSM 端口转发** 连接至自建 EC2 Spot 实例（`g6e.xlarge`）。在实际运维中处理机密设计文档时，应以前提如下的安全设计：

* **私有网络连接架构**：将 EC2 部署在私有子网中，经由 SSM、S3、ECR 的 VPC Endpoint 建立不经过互联网的通信路径。模型权重和容器镜像也预先存放至私有 S3 / ECR，在推理时阻断外部通信。
* **限制公开范围**：通过安全组拒绝所有入站通信，并将 vLLM 和转换 API 的监听地址限制为 `127.0.0.1`。这样便可以使其无法通过 SSM 端口转发以外的路径访问。
* **保存数据的加密与删除**：用于存放临时文件的 EBS 卷使用 AWS KMS 加密。获取产物后立即删除任务数据（或通过较短 TTL 自动删除）。此外，在实例终止时通过 `DeleteOnTermination=true` 连同卷一并销毁，以防止数据残留。

---

## 先尝试仅使用 Docling（不使用 vLLM）

在连接 GPU 服务器或 VLM 之前，首先尝试了只使用开源文档解析库 **Docling**（仅进行 CPU 处理）时可以完成多少转换工作。

### 1. 创建用于验证的虚拟 Excel 设计文档

在本文的验证中，独自创建了一份与真实系统或客户信息无关的虚拟设计文档。通过 `openpyxl` 生成了一个名为“订单管理系统概要设计文档”的三工作表样例工作簿（`order_management_design.xlsx`）。

1. **封面与变更历史工作表**：使用合并单元格构成的标题区域及变更历史表格
2. **界面字段定义工作表**：包含两层横向合并表头（“输入限制”下包含“必填 / 数据类型 / 最大位数”）、类别列纵向合并、单元格内换行的定义表
3. **处理流程工作表**：在 Excel 方格纸（狭窄且均匀的单元格）上绘制使用合并单元格构成的方框、符号箭头以及分支条件的业务流程图

同时，还在 Excel 侧应用了“A4 横向、宽度适配为 1 页”的打印设置，以防止 PDF 化时表格被拆分。

![样例 Excel 的界面字段定义工作表](/img/blogs/2026/1221_vllm_docling_excel_to_asciidoc/sample_excel_screen_spec.png)

![样例 Excel 的处理流程工作表](/img/blogs/2026/1221_vllm_docling_excel_to_asciidoc/sample_excel_flow.png)

### 2. 使用 Docling 单独执行解析

使用 Docling 标准的 `DocumentConverter`，无需调用任何外部 LLM，仅在本地环境中即可解析文档。除直接输入 Excel 外，也可以运行面向中间 PDF 的标准布局解析流水线。

```python
from docling.document_converter import DocumentConverter

# 不使用 GPU / vLLM 的 Docling 单独转换
converter = DocumentConverter()
conv_result = converter.convert(input_path)
html_output = conv_result.document.export_to_html()
```

准备的 CLI 支持指定 `--mode docling_native`。通过该模式，可仅使用 Docling 处理 Word（`.docx`）、PowerPoint（`.pptx`）以及中间 PDF。

```bash
# 通过 Docling 单独模式转换中间 PDF 或 Office 文档
python -m src.converter \
  --input samples/order_management_design.pdf \
  --mode docling_native \
  --output-dir samples
```

### 3. 仅使用 Docling 时“能够做到的事”与“无法做到的事”

针对样例设计文档及相关 Office 文档（`.docx` / `.pptx`）仅使用 Docling 进行验证后，得到如下特性。

**仅使用 Docling 能够做到的事**

* **无需 GPU 的快速转换**：无需启动外部推理服务器，仅通过 CPU 处理即可快速生成结构化 HTML 和 AsciiDoc（每页大约数秒）。
* **稳定提取固定格式表格和正文**：对于封面、变更历史以及一般性的规格列表表格，可在不遗漏文本的情况下转换为表格。
* **与 Word / PowerPoint 的良好兼容性**：对于以项目符号和标准表格为主的 `.docx` 需求定义文档及 `.pptx` 提案文档，也可以通过相同接口清晰地结构化。

**仅使用 Docling 无法做到的事与局限**

* **Excel 方格纸中的空单元格膨胀**：直接读取 `.xlsx` 时，方格纸中细小的列网格会被原样保留，容易生成巨大的空单元格表格。
* **复杂合并单元格的还原偏差**：通过 PDF 解析包含两层合并表头和纵向合并的定义表时，合并范围容易在发生偏移的状态下输出。
* **无法将方格纸流程图代码化**：由单元格边框和箭头符号绘制的处理流程图，会被输出为片段文本或混乱表格，无法转换为 Mermaid 语法等具有语义的图解。

实际使用 `docling_native` 处理样例 PDF（三个工作表）时，虽然总计在 `19.22s` 内完成，但日志中出现了以下警告。

```text
MatchingPostProcessor WARNING  1 of 69 pdf cells matched neither a row nor a column band of the 10x7 grid and were dropped from the table
```

在输出的 AsciiDoc（摘录）中，纵向合并的“表头部分”“明细部分”混入了相邻的“字段名称”列，“页脚部分”的标签也缺失了。此外，处理流程工作表中的图形完全消失，仅保留了底部注释。

```asciidoc
|
| 表头部分 希望交付日期
| delivery_date
...
|
| 明细部分 订单数量
| quantity
...
== 业务处理流程：订单确认、库存预占、支付授信联动

[NOTE]
====
注释：库存 API、支付网关通信超时时最多重试 2 次，如仍未恢复，为保证一致性必须释放临时预占数据。
====
```

由此可见，如果只是提取文字和标准表格，仅使用 Docling 已经足够实用。然而，要像人类一样理解方格纸流程图和复杂合并表格，则需要 VLM 的视觉识别能力。因此，后续将架构扩展为在自建 vLLM 上连接 VLM 的方案。

---

## 自建 vLLM × Docling 的架构与技术选型

包含 VLM 联动的整体转换流水线由以下流程构成。

![自建 vLLM × Docling 的整体架构](/img/blogs/2026/1221_vllm_docling_excel_to_asciidoc/architecture.drawio.svg)

### 将 Docling 与转换处理部署在 EC2 侧的原因

起初也考虑过在本地 PC 上运行 Docling，并通过 SSM 向 EC2 的 vLLM（`:8000`）发送图像的架构。不过，本次选择了 **将 Docling 和 `asciidoctor-pdf` 通过 FastAPI 封装为 API，并与其一同部署在 GPU 实例上的架构**。

1. **不会争抢 VRAM**：使用 `ApiVlmOptions` 时，所有推理均由 vLLM 端负责。Docling 端仅负责 PDF 图像化及 HTTP 通信，不会占用 L40S（48GB）的 VRAM。
2. **减少图像传输的通信负载**：每页的高分辨率 Base64 图像均在 EC2 内部的 `127.0.0.1:8000` 完成处理。本地只需发送中间 PDF（或 `.xlsx` 原文件），从而减轻通信量。
3. **无需搭建本地环境**：通过容器化 FastAPI 服务器，使用者无需在 PC 中安装完整的 `asciidoctor-pdf` 或日文字体。

### 采用 Docling VlmPipeline 与 Qwen3-VL-32B-Instruct-FP8 的原因

在 VLM 联动基础设施中，继续采用 **Docling**。通过 `VlmPipeline` 与 `ApiVlmOptions`，PDF 的每个页面都会自动渲染并发送至 OpenAI 兼容 API（`/v1/chat/completions`）。普通文档（`.docx` / `.pptx`）与包含图示的设计文档也可以在同一流水线中切换处理，这是其优势之一。

实例使用 `g6e.xlarge`（4 vCPU / NVIDIA L40S 48GB）。由于可以在与原 `g6.xlarge` 相同的 G 系列 4 vCPU 配额中将 VRAM 翻倍，因此能够在单个 GPU 上部署 32B 级别的 VLM。

VLM 模型选择了可容纳于单张 48GB VRAM L40S 中的 **`Qwen/Qwen3-VL-32B-Instruct-FP8`**。该模型以约 32～34GB 的 FP8 模型运行，在日文 OCR 和表格结构识别精度方面表现优异。它对可变分辨率的适应能力也很强，可以在不压缩模糊小型注释编号（如 `※1`）及细小表格的情况下完成读取。

### 为什么经由 HTML 以确定性方式转换为 AsciiDoc

也曾考虑让 VLM“直接输出 AsciiDoc”。但在合并单元格较多的表格中，容易出现 `2+|`、`.3+|` 等语法偏移，或漏掉竖线符号的问题。

因此，本流水线使用 Docling 的 `ResponseFormat.HTML`，让 VLM 输出语义化 HTML。提取带有 `rowspan`、`colspan` 的 `<table>` 以及用于图示的 Mermaid 块。随后再通过后段 Python 代码（`adoc_exporter.py`）以确定性方式转换为 AsciiDoc 语法，采用两阶段方案。由于 HTML 的 `rowspan` / `colspan` 已被许多 VLM 学习，输出相对稳定；而转为 AsciiDoc 语法时的格式错误，也可以在 Python 侧得到控制。不过，VLM 本身的文字识别和图示理解依然可能存在错误，因此输出后人工确认仍不可或缺。

---

## vLLM 联动的实现与运行确认

### 1. 在 AWS 侧同时启动 vLLM 与 FastAPI 容器

基于[之前文章](/blogs/2026/10/20/vllm_terraform_iac/)中创建的 `startup.sh`，准备了用于同时启动 VLM 与转换 API 的 `startup_vlm.sh`。为使 32B-FP8 模型在 L40S（48GB）上稳定运行，对内存上限及 KV 缓存格式进行了调整。

```bash
# 1) 启动 vLLM 容器（为支持 Qwen3-VL，使用 vLLM v0.11.0 以上版本）
docker run -d \
    --name "vllm-server" \
    --restart unless-stopped \
    --gpus all \
    --ipc=host \
    -p "8000:8000" \
    -v "${LOCAL_MODEL_ROOT}:/models" \
    "${DOCKER_IMAGE}" \
    --model "/models/Qwen/Qwen3-VL-32B-Instruct-FP8" \
    --served-model-name "Qwen/Qwen3-VL-32B-Instruct-FP8" \
    --tensor-parallel-size 1 \
    --gpu-memory-utilization 0.92 \
    --kv-cache-dtype fp8 \
    --max-model-len 8192 \
    --max-num-seqs 2 \
    --limit-mm-per-prompt '{"image": 2, "video": 0}' \
    --mm-processor-kwargs '{"max_pixels": 1003520}' \
    --trust-remote-code

# 2) 启动 FastAPI + Docling + asciidoctor-pdf 转换 API 容器
docker run -d \
    --name "docling-api" \
    --restart unless-stopped \
    --network host \
    -e VLLM_API_BASE="http://127.0.0.1:8000/v1" \
    -e VLLM_MODEL_NAME="Qwen/Qwen3-VL-32B-Instruct-FP8" \
    -e API_PORT="8080" \
    -v "/data/docling_jobs:/tmp/docling_jobs" \
    "${API_DOCKER_IMAGE}"
```

由于仅处理静态图像（PDF 页面），因此通过 `--limit-mm-per-prompt` 指定 `video: 0`，省去为视频帧预留的内存。此外，通过适用于 L40S Ada Lovelace 世代的 FP8 运算和 `--kv-cache-dtype fp8`，将 KV 缓存所需内存减半。转换 API 容器以 `--network host` 启动，并以低延迟连接 EC2 内部的 `http://127.0.0.1:8000/v1`。

需要注意的是，摘录代码中的 `-p "8000:8000"` 和 `--network host`，以前提为 EC2 的安全组已拒绝全部外部入站流量。在实际运行中，应使用如 `-p "127.0.0.1:8000:8000"` 的方式将监听限制在回环地址，并在获取完成后删除加密 EBS 上的 `/data/docling_jobs`。

### 2. Docling VlmPipeline 与 FastAPI 端点

Python 侧的 `docling_vlm.py` 调用部署在同一实例上的 vLLM 端点。因此，需要在 `VlmPipelineOptions` 中设置 `enable_remote_services=True`。

```python
vlm_options = ApiVlmOptions(
    url=config.chat_completions_url,
    headers={"Authorization": f"Bearer {config.vllm_api_key}"},
    params={
        "model": config.vllm_model_name,
        "max_tokens": config.vllm_max_tokens,
        "temperature": 0.0,
        "repetition_penalty": config.vllm_repetition_penalty,
    },
    prompt=VLM_HTML_PROMPT,
    timeout=config.vllm_timeout,
    concurrency=config.vllm_concurrency,
    scale=config.docling_image_scale,  # 2.0 ≒ 144 DPI
    response_format=ResponseFormat.HTML,
)

pipeline_options = VlmPipelineOptions(
    enable_remote_services=True,
    vlm_options=vlm_options,
)
```

在 `VLM_HTML_PROMPT` 中，作为针对 VLM 的 HTML 输出规范，指示了以下三点。

* **保持表格结构**：不要省略单元格合并，以带有 `rowspan` 和 `colspan` 的 `<table>` 标签输出。
* **将图示代码化**：对于使用边框和箭头绘制的流程图，应读取处理顺序及分支，并转换为 `<pre><code class="language-mermaid">` 块。
* **防止文本遗漏**：标题和注释（如 `※1`）不得进行摘要，应按原文输出为 HTML 元素。

此外，在 `src/api.py` 中准备了一个端点，用于接收中间 PDF 等文件，并一体化执行 AsciiDoc 生成以及通过 `asciidoctor-pdf` 再生成 PDF 的全过程。

```python
@app.post("/api/convert")
async def convert_document(
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    mode: ConversionMode = Form(default="auto"),
    mock: bool = Form(default=False),
    render_pdf: bool = Form(default=True),
) -> JSONResponse:
    job_id = uuid4().hex
    job_dir = _get_jobs_dir() / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    input_path = job_dir / Path(file.filename or "document.pdf").name
    input_path.write_bytes(await file.read())

    result = await run_in_threadpool(
        execute_conversion_pipeline,
        input_path,
        job_dir,
        _get_config(),
        THEMES_DIR,
        title=title,
        mode=mode,
        mock=mock,
        render_pdf=render_pdf,
    )
    return JSONResponse(content={
        "job_id": job_id,
        "mode_used": result["mode_used"],
        "adoc_download_url": f"/api/jobs/{job_id}/download/adoc",
        "pdf_download_url": f"/api/jobs/{job_id}/download/pdf" if result["pdf_available"] else None,
        "timings": result["timings"],
    })
```

为避免处理发生阻塞，转换任务在线程池中执行，并设计为可通过下载 URL 获取 `.adoc` 与再生成的 `_rendered.pdf`。

此外，容器中也内置了 LibreOffice。当直接提交 `.xlsx` 时，服务端会先自动将其转换为中间 PDF，再进入 VLM 解析。如果希望严格保留 Windows 版 Excel 特有的绘制效果，可以在本地生成中间 PDF；如果更重视便利性，也可以直接提交 `.xlsx`。

### 3. 将 HTML 的合并单元格转换为 AsciiDoc 语法的逻辑

在 `adoc_exporter.py` 中，对 VLM 返回 HTML 内的 `<table>` 按矩阵网格进行遍历，在追踪已占用单元格的同时计算列数。随后，将 `colspan` 和 `rowspan` 机械映射为 AsciiDoc 的单元格指定符。

```python
def _build_cell_prefix(colspan: int, rowspan: int, is_header_cell: bool) -> str:
    """构建 AsciiDoc 单元格指定符（例如：2+|、.3+|、2.3+h|）。"""
    span_part = ""
    if colspan > 1 and rowspan > 1:
        span_part = f"{colspan}.{rowspan}+"
    elif colspan > 1:
        span_part = f"{colspan}+"
    elif rowspan > 1:
        span_part = f".{rowspan}+"

    style_part = "h" if is_header_cell else ""
    return f"{span_part}{style_part}|"
```

对于两层表头，通过为各表头单元格添加 `h` 指定符（如 `.2+h|` 或 `3+h|`），后续的 `asciidoctor-pdf` 也能按预期绘制表头背景色。此外，以 `<pre><code class="language-mermaid">` 形式提取的流程图会原样转换为 `[mermaid]` 块。

实际转换后的界面字段定义表区域，其 AsciiDoc 输出示例如下。

```asciidoc
[cols="1,1,1,1,1,1,1"]
|===
.2+h| 分类
.2+h| 字段名称（界面显示）
.2+h| 物理字段名
3+h| 输入限制
.2+h| 规格、校验与备注

h| 必填
h| 数据类型
h| 最大位数

.3+| 表头部分
| 客户代码
| customer_code
| ○
| 半角字母数字
| 12
| 可从客户主数据查询模态框中选择。 +
如果代码不存在，则显示错误 E-ORD-001（※1）。
|===
```

对实机测得的处理时间明细，将仅使用 Docling 与联合使用 vLLM 的结果进行比较如下。

| 目标文档与模式 | 预处理（PDF 化） | 解析 | AsciiDoc 格式化 | PDF 再生成 | 合计 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 样例 3 工作表 PDF（`docling_native`） | — | `19.16s` | `0.02s` | — | `19.22s` |
| 样例 3 工作表 `.xlsx`（`vlm` 直接提交） | 约 `0.50s` | `134.345s` | `0.014s` | `3.368s` | `138.229s` |
| 参考：实际业务相当的 18 页界面规格文档 PDF（`vlm`） | — | `1219.824s` | `0.545s` | `3.883s` | `1224.367s` |

整体时间的 97～99.6% 均由 VLM 推理占据，而后续 AsciiDoc 格式化和 PDF 再生成即使在 18 页规模下也仅需合计约 4.4 秒。

### 4. 通过 SSM 执行转换并下载产物

从本地 PC 使用 AWS SSM Session Manager 将 EC2 的 `8080` 端口转发至本地。之后只需用 `curl` 发送中间 PDF，并通过返回的下载 URL 获取 `.adoc` 和再生成的 PDF。

```bash
# 1. SSM 端口转发（在另一个终端中保持运行）
aws ssm start-session \
  --target <EC2_INSTANCE_ID> \
  --document-name AWS-StartPortForwardingSession \
  --parameters '{"portNumber":["8080"],"localPortNumber":["8080"]}'

# 2. 上传中间 PDF 并执行转换
curl -s -X POST http://localhost:8080/api/convert \
  -F "file=@samples/order_management_design.pdf" \
  -F "mode=vlm" \
  -F "render_pdf=true" | tee response.json

# 3. 使用响应中的 job_id 下载 AsciiDoc 和再生成 PDF
curl -s -o order_management_design.adoc "http://localhost:8080/api/jobs/<job_id>/download/adoc"
curl -s -o order_management_design_rendered.pdf "http://localhost:8080/api/jobs/<job_id>/download/pdf"
```

容器内的 `asciidoctor-pdf` 已集成日文字体主题（`themes/ja-theme.yml`）。因此，只需调用一次 API，即可同时获取 AsciiDoc 源文件和用于确认的 PDF。

对于 Mermaid 块的 PDF 绘制，在容器中内置了 `asciidoctor-diagram` 和 `@mermaid-js/mermaid-cli`（`mmdc`）。由于完全不发送至外部服务器，而是以 PNG 格式嵌入，因此可在私有网络环境中生成带图示的 PDF。

实际直接提交 `.xlsx` 后再生成的界面字段定义（第 2 页，双层表头放置于第 1 页末尾）以及业务处理流程（Mermaid PNG 绘制结果）如下。

![再生成 PDF 的界面字段定义页面](/img/blogs/2026/1221_vllm_docling_excel_to_asciidoc/rendered_pdf_screen_spec.png)

![再生成 PDF 的处理流程页面](/img/blogs/2026/1221_vllm_docling_excel_to_asciidoc/rendered_pdf_flow.png)

在此样例中，可以保持纵向合并单元格及两层表头的表格结构，方格纸流程图也被渲染为了带背景色的 Mermaid 图。不过，也出现了注释中缺少一个字符（`重试` → `试`）以及箭头汇合的理解偏差（`有库存` 和 `预占请求` 同时进入库存 API 的位置）等问题。此外，由于使用等宽列指定，物理字段名会在中途换行，因此实际运行时还需要调整列宽比例和分页（`<<<`）。其质量尚不能直接作为正式正本，因此输出仅应视为初稿，并以人工与原始文档对照、修正为前提。

---

## 验证后发现的问题与优化要点

### 1. Excel 打印设置与图像分辨率（`scale`）之间的平衡

生成中间 PDF 时，如果保持默认设置，宽度较大的定义表会被拆分到 2 页以上。由此可能导致 VLM 侧失去列之间的对应关系。通过在 Excel 的打印设置中指定宽度适配为 1 页，可以避免表格被拆分。

此外，结合使用了 Docling 的 `scale=2.0`（约 144 DPI）与 vLLM 侧选项 `max_pixels: 1003520`。在 Qwen3-VL 的图像处理器（`patch_size=16`、`merge_size=2`）中，1 个视觉 Token 相当于 `32×32`（1,024）像素。因此，`max_pixels: 1003520` 相当于每页最多约 980 个 Token（`980×32×32` 像素）。本次沿用了源自旧世代的配置值；如果更重视可读性，将其提高至 `1310720`（`1280×32×32`）等值也是有效的调整方案。

### 2. `asciidoctor-pdf` 的日文乱码与规避 `.ttc`

在 Ubuntu / WSL2 环境中生成日文 PDF 时，直接在主题 YAML 中指定 `fonts-noto-cjk` 的 `.ttc`（TrueType Collection）文件需要注意。已知存在内部字体解析器读取失败的现象。

在主题设置（`themes/ja-theme.yml`）中，指定了以单独 `.ttf` 文件形式部署的 `fonts-ipafont-gothic`（`ipagp.ttf` / `ipag.ttf`）。通过这种方式，构建了可避免方块乱码、并获得稳定 PDF 输出的配置。

### 3. Mermaid 解析错误与高密度页面超时的应对

在实机验证中，遇到了两个直接影响运维的问题。

1. **VLM 输出的 Mermaid 语法错误**：实机中的 `Qwen3-VL-32B-Instruct-FP8` 输出了未加引号的圆括号或原始换行，导致 `mmdc` 报错。为 `adoc_exporter.py` 添加了清理器，通过自动加引号、转换 `<br>` 及转义尖括号进行处理。同时，为避免 SVG 中日文缺失，使用 `mermaid-format=png` 进行嵌入。
2. **长页面的 180 秒超时**：高密度 18 页规格文档的平均速度约为 `21.2 tokens/s`。由于在 `max_tokens=4096` 附近会超过 180 秒，因此设置了 `VLLM_TIMEOUT=300`、`repetition_penalty=1.05` 及 `concurrency=2`。对于页数较多的设计文档，使用 `curl --max-time 1800` 执行会更稳定。

### 4. 处理时间、VRAM 实测值与 Spot GPU 成本感

`g6e.xlarge`（NVIDIA L40S 48GB）的 Spot 实例，在美国区域等环境中可以以每小时约 `$0.7～1.0` 的价格获取。通过实机采集 `nvidia-smi` 和 vLLM 日志，得到如下结果。

* **VRAM 使用量**：`42,033 MiB / 46,068 MiB`（约 91.2%。与 `--gpu-memory-utilization 0.92` 的设计一致，`VLLM::EngineCore` 常驻）
* **KV 缓存使用率与生成速度**：单任务时的 KV 缓存为 `2.9～7.6%`，平均生成吞吐量约为 `21.2 tokens/s`
* **样例 3 工作表（直接提交 `.xlsx`）**：总计 `138.229s`（约 46 秒/页 ≒ 约 80 页/小时，按 Spot 单价换算约 `$0.03～0.04`）
* **参考：18 页界面规格文档 PDF**：总计 `1224.367s`（约 68 秒/页 ≒ 约 53 页/小时，按 Spot 单价换算约 `$0.24～0.34`）

如果以同样密度批量处理 1,000 页，估算约需 **12.5～19 小时、约 `$9～19`**。无需将所有页面都交给 VLM；固定格式页面可以交由 Docling 单独处理。仅将包含复杂合并表格或方格纸图示的页面分配给 VLM，可以进一步降低成本和时间。

---

## 与云 OCR API、商用 LLM API 的比较

除本次自建架构外，也可以选择使用云服务商提供的文档解析 API 或商用多模态 LLM。本文的实机验证仅针对自建 AWS Spot GPU 架构及单独使用 Docling 进行，其他方式并未在相同样例上进行实测。以下根据各厂商的官方价格及规格（截至 2026 年 12 月 20 日确认）整理桌面估算与一般功能特性的比较。

首先，作为比较对象的各服务与模型的官方标准价格及适用条件如下。

| 分类 | 服务 / 模型名称 | 官方标准价格（按量计费、USD） | 主要适用条件与提供方式（截至 2026 年 12 月 20 日确认） |
| :--- | :--- | :--- | :--- |
| **云 OCR** | Amazon Textract | `$15.00` / 1,000 页 | `AnalyzeDocument`（Tables）月处理量低于 100 万页时的单价（仅文字为 `$1.50`） |
| **云 OCR** | Google Document AI | `$10.00` / 1,000 页 | `Layout Parser` 标准单价（基础 OCR 为 `$1.50`，`Form Parser` 为 `$30.00`） |
| **云 OCR** | Azure Document Intelligence | `$10.00` / 1,000 页 | `Layout` 模型按量单价（`Read` 为 `$1.50`，高分辨率等附加项另计） |
| **商用 LLM（轻量级）** | Claude Haiku 5.5 | 输入 `$0.10` / 输出 `$0.50`（每 1M tokens） | Anthropic API 中输入低于 10 万 Token 时的单价（超出时为 `$0.50` / `$2.50`）。也通过 Bedrock、Vertex AI 提供 |
| **商用 LLM（轻量级）** | GPT-6 Luna | 输入 `$0.10` / 输出 `$0.50`（每 1M tokens） | OpenAI API 标准档单价（超过 27.2 万 Token 时为 `$0.20` / `$0.75`）。也通过 Azure（Microsoft Foundry）提供 |
| **商用 LLM（轻量级）** | Gemini 3.5 Flash-Lite | 输入 `$0.30` / 输出 `$2.50`（每 1M tokens） | Gemini API / Vertex AI 标准按需单价（使用 Batch 时半价） |
| **商用 LLM（标准级）** | Gemini 4 Hydrogen | 输入 `$1.50` / 输出 `$7.50`（每 1M tokens） | Gemini API / Vertex AI 标准按需单价（支持最长 1M 上下文） |
| **商用 LLM（标准级）** | Claude Sonnet 5.5 | 输入 `$2.00` / 输出 `$10.00`（每 1M tokens） | Anthropic API / Bedrock / Vertex AI 标准单价（支持最长 1M 上下文） |
| **商用 LLM（标准级）** | GPT-6.2 Sol | 输入 `$2.00` / 输出 `$10.00`（每 1M tokens） | OpenAI API 中输入低于 27.2 万 Token 时的单价（超出时为 `$4.00` / `$15.00`）。也通过 Azure 提供 |

基于上述价格表，对处理 1,000 页时的成本估算与运维特性，以四种方案比较如下。

| 比较项目 | 云 OCR（表格提取类） | 商用 LLM API（轻量级） | 商用 LLM API（标准级） | 本次架构（自建 AWS Spot GPU） |
| :--- | :--- | :--- | :--- | :--- |
| **验证状态** | 未验证（基于官方规格与价格整理） | 未验证（基于官方规格与价格整理） | 未验证（基于官方规格与价格整理） | **已完成实机验证与测量** |
| **1,000 页估算** | `$10.00～15.00`（桌面估算） | 约 `$0.95～4.35`（※1、桌面估算） | 约 `$14.25～19.00`（※1、桌面估算） | 约 `$9～19`（※2、按实测换算） |
| **表格与图示处理** | 按规格支持印刷体表格单元格提取。不包含转换为 Mermaid 图的功能 | 支持图像输入，预计可完成表格及图示转换，但该样例下的精度尚未验证 | 预期比轻量级模型更能应对复杂表格与图示，但该样例下的精度尚未验证 | 已确认可生成合并单元格表及流程图初稿。存在文字缺失等问题，需人工修正（实测） |
| **处理时间与准备** | 无需启动服务器。实际速度取决于 API 限制和页面构成（未测量） | 无需启动服务器。实际速度取决于输出 Token 数及并发数（未测量） | 无需启动服务器。预计会根据输出 Token 数和推理负载耗费时间（未测量） | 等待启动数分钟后，每页约 46～68 秒（实测） |
| **数据管理与私有网络性** | 可通过各云服务的 VPC Endpoint 等支持私有网络连接 | 经由 Bedrock / Vertex AI / Azure 时，可选择私有网络连接和不用于训练（※3） | 经由 Bedrock / Vertex AI / Azure 时，可选择私有网络连接和不用于训练（※3） | 推理在自有 VPC、EC2 内完成（以前提为私有网络、加密与删除设计） |

※1 假设每页输入 2,000、输出 1,500 Token，并根据上表标准单价计算得出的桌面估算值。未包含缓存折扣、Batch 折扣及长文本加价。  
※2 基于实测吞吐量（约 53～80 页/小时）以及美国区域等环境中 Spot 单价约 `$0.7～1.0/h`（截至 2026 年 12 月 20 日确认）换算得出。会随区域、页面密度及 Spot 市场行情而变化。  
※3 通过托管平台（Bedrock / Vertex AI / Azure）使用时，提供区域及价格条件可能与各厂商直销 API 不同。

### 与传统 AI-OCR 的差异

DX Suite、Amazon Textract、Document AI 等常见 AI-OCR，会从发票和申请表中读取文字及坐标。提取出的值会以 CSV、JSON 格式输出，适合与业务系统或 RPA 集成。

另一方面，本次架构面向非固定格式的设计文档。VLM 从整个页面的视觉信息中理解结构，并转换为 AsciiDoc 和 Mermaid 的初稿。其目的并非单纯的文字转录，而是经过人工审查后，迁移为可用于 Git 管理和 LLM 输入的文本正本。

| 比较维度 | 常见 AI-OCR | 本次架构（VLM × Docling × AsciiDoc） |
| :--- | :--- | :--- |
| **主要目标** | 从表单中准确提取指定字段 | 从设计文档生成结构化文本正本的初稿（草案） |
| **输出格式** | CSV / JSON / 键值形式 | AsciiDoc（合并表格、标题）＋ Mermaid 图解 |
| **图示与流程图** | 基本不属于处理对象（仅获取图中文字片段） | 读取箭头及分支的上下文并代码化（以前提为人工修正理解偏差） |
| **预先模板** | 通常需要按表单格式定义坐标 | 无需预定义即可适应多样化布局 |
| **准确性特征** | 基于坐标，不易产生幻觉。对于手写内容及勾选栏也较强 | 擅长补全文脉，但以前提为通过人工审查弥补文字缺失和箭头理解偏差 |
| **处理速度与运维** | 无需等待推理，低延迟。适合定期批处理和 RPA 集成 | 每页约 46～68 秒（32B-FP8 实测）。适合迁移、盘点时的批量处理 |

对于发票或收据等不允许一个字符出错的固定字段提取，传统 AI-OCR 更为合适。相对地，从包含 Excel 方格纸和图示的设计文档中生成文本正本初稿的场景中，结合人工审查的 VLM 架构更为有效。在实际业务中，将严格的字段提取交给 AI-OCR，并使用 VLM 辅助图示理解和文档整理，这种组合方式也很现实。

### 选型参考

基于以上比较，针对不同用途的选型标准如下。

* **固定格式表单或表格数据的坐标提取**：适合使用 Textract / Document AI / Azure DI 等云 OCR API。无需等待启动，低延迟，并且可以稳定获取结构化 JSON。
* **在托管环境中重视便利性和性价比**：通过 Bedrock、Vertex AI 或 Azure 使用轻量级模型的架构是有力候选方案。在满足私有网络连接与不用于训练的同时，无需管理基础设施即可尝试，因此可以在确认实际数据转换精度的过程中低成本试验。
* **优先考虑在自主管理实例中完成处理或模型自由度**：本次自建 AWS Spot GPU 架构更具优势。即使存在无法使用共享托管 API 的要求，也可以完全在自有 EC2 中完成处理，并且便于按时间计费进行反复验证。

---

## 结语

本次首先确认了单独使用 Docling 时的解析局限，然后构建了与 AWS 上自建 vLLM 基础设施（`Qwen/Qwen3-VL-32B-Instruct-FP8`）联动的机制。

不直接从 Excel 文件提取文本，而是先将其作为 PDF 在视觉上固定后交给 VLM。再通过 HTML 作为中介转换为 AsciiDoc，从而可以从混合了合并单元格与图示的日文设计文档中生成文本正本的初稿。由于仍会存在文字遗漏和图示理解偏差，与原始文档核对及人工修正必不可少。即便如此，它仍可减轻从零开始手动重写的负担，并成为将 PDF 再生成和 LLM 上下文输入汇集到同一源文件的起点。

希望这一案例能够作为此前构建的“仅在需要时启动的临时型自建 GPU 基础设施”的应用示例，为日常文档整理提供一些参考。
