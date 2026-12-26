---
title: >-
  Converting Excel Design Documents into AsciiDoc Drafts with Self-Hosted vLLM ×
  Docling: Extracting Merged Cells and Validating Manual Corrections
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

This is the Day 21 article of the [Mamezou Developer Site Advent Calendar 2026](/events/advent-calendar/2026/).

## Introduction

This is a practical memo in which I assembled and validated a configuration inspired by challenges encountered in the field, driven purely by curiosity.

When applying generative AI to development projects, handling existing documentation is unavoidable. In Japanese development environments in particular, many design documents are based on so-called “Excel grid paper,” with diagrams drawn using merged cells and AutoShapes. A considerable amount of time has been spent manually rewriting such documents into Markdown in order to feed them into LLMs.

This time, based on the self-hosted AWS Spot GPU environment I have built so far, I created a pipeline that converts complex Excel design documents into an **AsciiDoc** first draft (rough draft). Since missing characters and incorrect interpretations of diagrams can remain, this is positioned as migration support that assumes human review and correction. The infrastructure has been expanded to `g6e.xlarge` (NVIDIA L40S), equipped with 48 GB of VRAM.

The conversion scripts in this article (such as those under `src/`) and the container image for the conversion API are proprietary implementations for validation and are not publicly available. The code and commands shown are excerpts intended to explain the key design points and are not reproducible instructions that work as-is. The validation environment uses Python 3.12 / Docling v2 series / vLLM v0.11 series / `asciidoctor-pdf` 2.3 series / LibreOffice.

:::info
**Related previous validation articles (the process of building a self-hosted vLLM platform)**  
* **Part 1**: [Automatically Launch vLLM with AWS × UserData! A Local LLM Environment with Almost Zero Cost While Stopped](/blogs/2026/09/16/vllm_autolaunch/)
* **Part 2**: [Connect Self-Hosted vLLM to VS Code (Cline) Through Open WebUI! Develop Without Token Costs](/blogs/2026/09/29/vllm_openwebui_cline/)
* **Part 3**: [Greatly Reduce GPU Costs with EC2 Spot Instances × vLLM](/blogs/2026/10/02/vllm_spot_instance/)
* **Part 4**: [Secure EC2 Spot × vLLM with SSM! Connect with Zero Open Ports](/blogs/2026/10/09/vllm_ssm_zero_inbound/)
* **Part 5**: [Turn vLLM Startup into AWS Lambda! Lowest-Cost Spot Search and Automatic Fallback](/blogs/2026/10/14/vllm_lambda_broker/)
* **Part 6**: [Code a Multi-Region GPU Inference Platform All at Once with Terraform](/blogs/2026/10/20/vllm_terraform_iac/)
:::

---

## Why “PDF Conversion × VLM × AsciiDoc” Instead of Sending It Directly to an LLM?

General approaches that directly extract text from Excel files and convert them to Markdown have structural limitations.

### 1. The Barrier of Excel Grid Paper, Merged Cells, and Diagrams

While Python's `openpyxl` itself can retrieve cell coordinates, merged ranges (`merged_cells`), and border information, a simplistic conversion that extracts cell values in row order loses their visual grouping. Building a general-purpose process based solely on coordinate rules to handle AutoShapes or reconstruct the sequence and branching conditions of a process flow from grid-paper borders and arrow symbols also becomes complex.

By rendering the document into PDF with **LibreOffice**, for example, it can be fixed as the “finished layout image” that people see on screen. By showing those page images to a **VLM (Vision-Language Model)**, I adopted a configuration that lets it visually interpret the meaning of borders and horizontal and vertical cell merges.

### 2. Markdown vs. AsciiDoc Comparison

For the destination text format, I selected **AsciiDoc** rather than Markdown. The following differences emerge when comparing them from an operational perspective.

| Comparison Axis | Markdown | AsciiDoc |
| :--- | :--- | :--- |
| **Merged cells (colspan/rowspan)** | No standard notation; HTML tags must be mixed in | Can be expressed with standard notation such as `2+\|` and `.3+\|` |
| **Print and PDF output quality** | Requires CSS adjustments and formatting is easily disrupted | Can print with a table of contents and cover page using `asciidoctor-pdf` |
| **Diff management in Git** | Easy to handle as plain text | Easy to handle as plain text |
| **Suitability for LLM input** | Simple structure and token-efficient | Heading and table structures are clear, and LLMs can interpret it without issue |

The converted first draft is intended to be reviewed and corrected by people. If you are going to manage it again as both “LLM context” and a “canonical text source usable for A4 printing,” AsciiDoc is suitable because it can express merged cells with standard notation.

### 3. The Advantage of Processing Confidential Design Documents in a Company-Managed Environment

Practical design documents contain customer-specific business logic and system configurations. Many projects can be handled with private managed APIs such as Amazon Bedrock and Vertex AI. On the other hand, there are still cases where organizations want to avoid using shared inference services themselves and complete processing on instances they manage.

Using the [Terraform platform built previously](/blogs/2026/10/20/vllm_terraform_iac/), you can connect to a self-hosted EC2 Spot instance (`g6e.xlarge`) through **AWS SSM port forwarding** without opening inbound ports. When handling confidential design documents in actual operations, the following security design is assumed.

* **Private connectivity configuration**: Place EC2 in a private subnet and route it through VPC endpoints for SSM, S3, and ECR to establish a communication path that does not traverse the Internet. Store model weights and container images in private S3 / ECR in advance as well, and block external communication during inference.
* **Limited exposure**: Deny all inbound traffic through security groups and restrict listening by vLLM and the conversion API to `127.0.0.1`. This makes the services unreachable through any route other than SSM port forwarding.
* **Encryption and deletion of stored data**: Encrypt EBS volumes that hold temporary files with AWS KMS. Delete job data immediately after retrieving the output (or automatically delete it using a short TTL). In addition, discard the entire volume upon instance termination using `DeleteOnTermination=true` to prevent data remnants.

---

## First, Trying Docling Alone (Without vLLM)

Before immediately connecting a GPU server or VLM, I first tested how much conversion could be achieved using the open-source document analysis library **Docling** alone, with CPU processing only.

### 1. Creating a Dummy Excel Design Document for Validation

For this article's validation, I independently created a fictional design document unrelated to any real system or customer information. Using `openpyxl`, I generated a three-sheet sample workbook (`order_management_design.xlsx`) titled “Order Management System High-Level Design Document.”

1. **Cover and Change History sheet**: A title frame made with merged cells and a change history table
2. **Screen Field Definition sheet**: A two-level horizontally merged header (“Required / Data Type / Maximum Digits” under “Input Constraints”), vertically merged category columns, and a definition table containing line breaks within cells
3. **Process Flow sheet**: A business flow diagram drawn on Excel grid paper (narrow, uniform cells), using merged-cell boxes, symbolic arrows, and branching conditions

I also applied Excel print settings to fit the content to one landscape A4 page wide, preventing tables from being split during PDF conversion.

![Screen field definition sheet in the sample Excel workbook](/img/blogs/2026/1221_vllm_docling_excel_to_asciidoc/sample_excel_screen_spec.png)

![Process flow sheet in the sample Excel workbook](/img/blogs/2026/1221_vllm_docling_excel_to_asciidoc/sample_excel_flow.png)

### 2. Running Analysis with Docling Alone

Using Docling's standard `DocumentConverter`, documents can be parsed entirely in a local environment without calling any external LLM. In addition to direct Excel input, the standard layout analysis pipeline for intermediate PDFs also works.

```python
from docling.document_converter import DocumentConverter

# Docling-only conversion without GPU / vLLM
converter = DocumentConverter()
conv_result = converter.convert(input_path)
html_output = conv_result.document.export_to_html()
```

The prepared CLI supports the `--mode docling_native` option. This processes Word (`.docx`), PowerPoint (`.pptx`), and intermediate PDFs using Docling alone.

```bash
# Convert intermediate PDFs and Office documents in Docling-only mode
python -m src.converter \
  --input samples/order_management_design.pdf \
  --mode docling_native \
  --output-dir samples
```

### 3. What Docling Alone Could and Could Not Do

Testing the sample design document and related Office documents (`.docx` / `.pptx`) with Docling alone produced the following characteristics.

**What Docling Alone Could Do**

* **Fast conversion without a GPU**: It can generate structured HTML and AsciiDoc quickly (several seconds per page) with CPU processing only, without launching an external inference server.
* **Reliable extraction of standard tables and body text**: Cover pages, change histories, and general specification tables can be converted into table structures without missing text.
* **Good compatibility with Word and PowerPoint**: `.docx` requirements specifications and `.pptx` proposal documents centered on bullet points and standard tables can also be cleanly structured through the same interface.

**What Docling Alone Could Not Do and Its Limitations**

* **Empty-cell expansion in Excel grid paper**: When directly reading `.xlsx`, the narrow column grid of the grid paper is reflected as-is, which tends to result in huge tables full of empty cells.
* **Misalignment when reproducing complex merged cells**: When analyzing definition tables containing two-level merged headers and vertical merges through PDFs, merged ranges tend to be output with misalignment.
* **Unable to code grid-paper flow diagrams**: Process flow diagrams drawn with cell borders and arrow symbols are output as fragmented text or broken tables and cannot be transformed into meaningful diagrams such as Mermaid syntax.

When the sample PDF (three sheets) was actually processed with `docling_native`, it completed in a total of `19.22s`, but the following warning was printed in the log.

```text
MatchingPostProcessor WARNING  1 of 69 pdf cells matched neither a row nor a column band of the 10x7 grid and were dropped from the table
```

In the output AsciiDoc excerpt below, the vertically merged “Header Section” and “Detail Section” were mixed into the neighboring “Field Name” column, and the “Footer Section” label was also missing. Furthermore, all diagram shapes in the process flow sheet disappeared, leaving only the note at the bottom.

```asciidoc
|
| Header Section Requested Delivery Date
| delivery_date
...
|
| Detail Section Order Quantity
| quantity
...
== Business Process Flow: Order Confirmation, Inventory Allocation, and Payment Authorization Integration

[NOTE]
====
Note: When a communication timeout occurs with the inventory API or payment gateway, retry up to two times. If recovery does not occur, always release temporary allocation data to maintain consistency.
====
```

As shown, Docling alone is sufficiently practical for extracting text and standard tables. However, visual recognition by a VLM is necessary to interpret grid-paper flow diagrams and complex merged tables in the same way that a person does. Therefore, I evolved the configuration to connect a VLM running on self-hosted vLLM to Docling.

---

## Architecture and Technology Selection for Self-Hosted vLLM × Docling

The overall conversion pipeline, including VLM integration, consists of the following flow.

![Overall architecture of self-hosted vLLM × Docling](/img/blogs/2026/1221_vllm_docling_excel_to_asciidoc/architecture.drawio.svg)

### Why Docling and the Conversion Process Were Co-Located on EC2

Initially, I considered a configuration where Docling would run on a local PC and send images to vLLM (`:8000`) on EC2 through SSM. However, this time I chose a configuration where **Docling and `asciidoctor-pdf` are exposed as APIs through FastAPI and co-located on the GPU instance**.

1. **No VRAM contention**: When using `ApiVlmOptions`, all inference is handled by vLLM. The Docling side only handles PDF image rendering and HTTP communication, so it does not consume the L40S's 48 GB of VRAM.
2. **Reduced image-transfer communication load**: High-resolution Base64 images for each page are handled entirely inside EC2 through `127.0.0.1:8000`. Only the intermediate PDF (or the `.xlsx` itself) needs to be sent from the local machine, reducing network traffic.
3. **No local environment setup required**: By containerizing the FastAPI server, users do not need to install `asciidoctor-pdf`, Japanese fonts, and related dependencies on their PCs.

### Why Docling VlmPipeline and Qwen3-VL-32B-Instruct-FP8 Were Chosen

I continued using **Docling** as the VLM integration platform. With `VlmPipeline` and `ApiVlmOptions`, each PDF page is automatically rendered and sent to an OpenAI-compatible API (`/v1/chat/completions`). Another benefit is that regular documents (`.docx` / `.pptx`) and design documents containing diagrams can be switched within the same pipeline.

For the instance, I used `g6e.xlarge` (4 vCPUs / NVIDIA L40S 48 GB). Since it can double VRAM while staying within the same G-series 4-vCPU quota category as the existing `g6.xlarge`, it can host a 32B-class VLM on a single GPU.

For the VLM model, I selected **`Qwen/Qwen3-VL-32B-Instruct-FP8`**, which fits on one L40S GPU with 48 GB of VRAM. It runs as an FP8 model of approximately 32–34 GB and provides excellent Japanese OCR and table structure recognition accuracy. It also handles variable resolutions well, allowing it to read small note markers (such as `※1`) and fine tables without losing detail.

### Why Convert Deterministically to AsciiDoc Through HTML?

One possible approach is to instruct the VLM to “output AsciiDoc directly.” However, tables with many merged cells are prone to syntax errors such as malformed `2+|` or `.3+|` notation and missing pipe symbols.

Therefore, in this pipeline, I use Docling's `ResponseFormat.HTML` to have the VLM output semantic HTML. Tables with `rowspan` and `colspan`, along with Mermaid blocks for diagrams, are extracted. Then, a subsequent Python program (`adoc_exporter.py`) deterministically converts them into AsciiDoc notation. Because `rowspan` / `colspan` in HTML are already familiar to many VLMs, their output is relatively stable, and syntax conversion errors when moving to AsciiDoc notation can be controlled on the Python side. However, errors in the VLM's own character recognition and diagram interpretation remain, so human review after output is essential.

---

## Implementing and Verifying vLLM Integration

### 1. Co-Locating and Starting the vLLM and FastAPI Containers on AWS

Based on the `startup.sh` created in a [previous article](/blogs/2026/10/20/vllm_terraform_iac/), I prepared `startup_vlm.sh`, which starts the VLM and conversion API simultaneously. Memory limits and KV cache formats are adjusted to operate the 32B-FP8 model stably on an L40S with 48 GB.

```bash
# 1) Start the vLLM container (use vLLM v0.11.0 or later for Qwen3-VL support)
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

# 2) Start the FastAPI + Docling + asciidoctor-pdf conversion API container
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

Since only still images (PDF pages) are handled, `video: 0` is specified in `--limit-mm-per-prompt`, eliminating memory reservations for video frames. In addition, FP8 operations for the Ada Lovelace generation L40S and `--kv-cache-dtype fp8` halve the memory required for the KV cache. The conversion API container is started with `--network host` and connects to `http://127.0.0.1:8000/v1` within EC2 with low latency.

Note that `-p "8000:8000"` and `--network host` in the excerpted code assume that all external incoming traffic is denied by the EC2 security group. In actual operations, listening should be restricted to loopback, such as `-p "127.0.0.1:8000:8000"`, and `/data/docling_jobs` on encrypted EBS should also be deleted after retrieval is complete.

### 2. Docling VlmPipeline and the FastAPI Endpoint

On the Python side, `docling_vlm.py` calls the co-located vLLM endpoint. Therefore, `enable_remote_services=True` is configured in `VlmPipelineOptions`.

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

`VLM_HTML_PROMPT` instructs the VLM on the following three HTML output rules.

* **Preserve table structures**: Do not omit merged cells; output them as `<table>` tags with `rowspan` and `colspan`.
* **Convert diagrams into code**: Read the processing order and branches in flow diagrams drawn with borders and arrows, and convert them into `<pre><code class="language-mermaid">` blocks.
* **Prevent missing text**: Output headings and notes (such as `※1`) as HTML elements exactly as written, without summarizing them.

In addition, `src/api.py` provides an endpoint that consistently handles receiving intermediate PDFs and similar files, generating AsciiDoc, and regenerating PDFs with `asciidoctor-pdf`.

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

Conversion jobs are executed in a thread pool so processing does not block, and the `.adoc` and regenerated `_rendered.pdf` can be retrieved through download URLs.

LibreOffice is also included in the container. Therefore, when an `.xlsx` is submitted directly, it is automatically converted into an intermediate PDF on the server before VLM analysis proceeds. If you need to precisely preserve drawing behavior specific to Windows Excel, convert it into an intermediate PDF locally; if convenience is the priority, direct submission of `.xlsx` is also available.

### 3. Logic for Converting HTML Merged Cells into AsciiDoc Notation

In `adoc_exporter.py`, the `<table>` returned by the VLM is scanned as a row-column grid, and the number of columns is calculated while tracking occupied cells. It then mechanically maps `colspan` and `rowspan` to AsciiDoc cell specifiers.

```python
def _build_cell_prefix(colspan: int, rowspan: int, is_header_cell: bool) -> str:
    """Build an AsciiDoc cell specifier (for example: 2+|, .3+|, 2.3+h|)."""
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

For two-level headers, adding the `h` specifier (`.2+h|` or `3+h|`) to each header cell ensures that the header background color is rendered as intended in subsequent `asciidoctor-pdf` processing as well. Flow diagrams extracted as `<pre><code class="language-mermaid">` are converted directly into `[mermaid]` blocks.

The following is an example of the actual AsciiDoc output for the screen field definition table.

```asciidoc
[cols="1,1,1,1,1,1,1"]
|===
.2+h| Category
.2+h| Field Name (Screen Display)
.2+h| Physical Field Name
3+h| Input Constraints
.2+h| Specifications, Validation, and Notes

h| Required
h| Data Type
h| Maximum Digits

.3+| Header Section
| Customer Code
| customer_code
| ○
| Half-width alphanumeric
| 12
| Can be selected from the customer master search modal. +
Display error E-ORD-001 for a nonexistent code (※1).
|===
```

The results of comparing the measured processing-time breakdown between Docling alone and vLLM integration on an actual machine are as follows.

| Target Document / Mode | Preprocessing (PDF Conversion) | Analysis | AsciiDoc Formatting | PDF Regeneration | Total |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Sample three-sheet PDF (`docling_native`) | — | `19.16s` | `0.02s` | — | `19.22s` |
| Sample three-sheet `.xlsx` (direct `vlm` submission) | Approx. `0.50s` | `134.345s` | `0.014s` | `3.368s` | `138.229s` |
| Reference: 18-page practical screen specification PDF (`vlm`) | — | `1219.824s` | `0.545s` | `3.883s` | `1224.367s` |

VLM inference accounted for 97–99.6% of the total, while subsequent AsciiDoc formatting and PDF regeneration completed in approximately 4.4 seconds combined even for the 18-page document.

### 4. Running Conversions Through SSM and Downloading Outputs

From a local PC, forward EC2 port `8080` to the local machine using AWS SSM Session Manager. Then simply send the intermediate PDF with `curl` and retrieve the `.adoc` and regenerated PDF from the returned download URLs.

```bash
# 1. SSM port forwarding (keep running in a separate terminal)
aws ssm start-session \
  --target <EC2_INSTANCE_ID> \
  --document-name AWS-StartPortForwardingSession \
  --parameters '{"portNumber":["8080"],"localPortNumber":["8080"]}'

# 2. Upload an intermediate PDF and run conversion
curl -s -X POST http://localhost:8080/api/convert \
  -F "file=@samples/order_management_design.pdf" \
  -F "mode=vlm" \
  -F "render_pdf=true" | tee response.json

# 3. Use the job_id from the response to download the AsciiDoc and regenerated PDF
curl -s -o order_management_design.adoc "http://localhost:8080/api/jobs/<job_id>/download/adoc"
curl -s -o order_management_design_rendered.pdf "http://localhost:8080/api/jobs/<job_id>/download/pdf"
```

A Japanese font theme (`themes/ja-theme.yml`) is included in `asciidoctor-pdf` inside the container. Therefore, a single API call retrieves both the AsciiDoc source and a PDF for review.

For PDF rendering of Mermaid blocks, `asciidoctor-diagram` and `@mermaid-js/mermaid-cli` (`mmdc`) are included in the container. Because diagrams are embedded in PNG format without sending anything to an external server, PDFs containing diagrams can be generated while remaining in a private environment.

The following are the regenerated screen field definition (page 2; the two-level header is placed at the end of page 1) and business process flow (Mermaid PNG rendering result) produced by directly submitting the `.xlsx`.

![Screen field definition page in the regenerated PDF](/img/blogs/2026/1221_vllm_docling_excel_to_asciidoc/rendered_pdf_screen_spec.png)

![Process flow page in the regenerated PDF](/img/blogs/2026/1221_vllm_docling_excel_to_asciidoc/rendered_pdf_flow.png)

In this sample, the table structure of vertically merged cells and two-level headers was preserved, and the grid-paper flow diagram was rendered as Mermaid with background colors. However, a missing character in a note (`retry` → `try`) and an incorrect interpretation of merged arrows (where `In Stock` and `Allocation Request` both enter the inventory API) also occurred. In addition, physical field names wrap midway with equal-width column specifications, so adjustments to column-width ratios and page breaks (`<<<`) are necessary in actual operation. The quality is not sufficient to use as a canonical source as-is; the output should be treated strictly as a first draft, with comparison against the original and correction by humans assumed.

---

## Challenges Identified Through Validation and Key Implementation Techniques

### 1. Balancing Excel Print Settings and Image Resolution (`scale`)

When generating an intermediate PDF, wide definition tables are split across two or more pages under default settings. As a result, the VLM may lose track of column correspondence. Specifying that the page width should fit on one page in Excel print settings prevents table splitting.

I also combine Docling's `scale=2.0` (approximately 144 DPI) with the vLLM option `max_pixels: 1003520`. In the Qwen3-VL image processor (`patch_size=16`, `merge_size=2`), one visual token corresponds to `32×32` (1,024) pixels. Therefore, `max_pixels: 1003520` operates as a maximum of approximately 980 tokens per page (`980×32×32` pixels). This time, I used a configuration value inherited from an older generation, but increasing it to `1310720` (`1280×32×32`), for example, is also effective when readability should be prioritized further.

### 2. Preventing Japanese Garbled Text in `asciidoctor-pdf` and Avoiding `.ttc`

When generating Japanese PDFs in Ubuntu / WSL2 environments, care is required if `.ttc` (TrueType Collection) files from `fonts-noto-cjk` are specified directly in the theme YAML. A known issue is that the internal font parser may fail to load them.

In the theme configuration (`themes/ja-theme.yml`), I specified `fonts-ipafont-gothic` (`ipagp.ttf` / `ipag.ttf`), which is deployed as standalone `.ttf` files. This configuration prevents garbled square characters and enables stable PDF output.

### 3. Countermeasures for Mermaid Parse Errors and Timeouts on Dense Pages

During validation on the actual machine, I encountered two issues directly relevant to operations.

1. **Mermaid syntax errors in VLM output**: The actual `Qwen3-VL-32B-Instruct-FP8` output unquoted parentheses and raw line breaks, causing errors in `mmdc`. I added a sanitizer to `adoc_exporter.py` to handle this through automatic quoting, `<br>` conversion, and angle-bracket escaping. In addition, diagrams are embedded with `mermaid-format=png` to prevent missing Japanese text in SVG.
2. **180-second timeout on long pages**: The average speed for a dense 18-page specification document was approximately `21.2 tokens/s`. Since processing exceeded 180 seconds near `max_tokens=4096`, I configured `VLLM_TIMEOUT=300`, `repetition_penalty=1.05`, and `concurrency=2`. For design documents with many pages, execution is stable when using `curl --max-time 1800`.

### 4. Measured Processing Times, VRAM Usage, and Spot GPU Cost Estimates

A `g6e.xlarge` (NVIDIA L40S 48 GB) Spot instance can be procured for approximately `$0.7–1.0` per hour in US regions and similar locations. When collecting `nvidia-smi` and vLLM logs on the actual machine, the following results were obtained.

* **VRAM usage**: `42,033 MiB / 46,068 MiB` (approximately 91.2%; `VLLM::EngineCore` remained resident as designed by `--gpu-memory-utilization 0.92`)
* **KV cache utilization and generation speed**: KV cache usage during single processing was `2.9–7.6%`, with average generation throughput of approximately `21.2 tokens/s`
* **Sample three sheets (direct `.xlsx` submission)**: Total `138.229s` (approximately 46 seconds/page ≒ approximately 80 pages/hour, approximately `$0.03–0.04` at the Spot rate)
* **Reference: 18-page screen specification PDF**: Total `1224.367s` (approximately 68 seconds/page ≒ approximately 53 pages/hour, approximately `$0.24–0.34` at the Spot rate)

For processing 1,000 pages of the same density in bulk, the estimate is approximately **12.5–19 hours and approximately `$9–19`**. Rather than sending every page to the VLM, standard pages can be handled by Docling alone. Routing only pages with complex merged tables or grid-paper diagrams to the VLM can further reduce cost and processing time.

---

## Comparison with Cloud OCR APIs and Commercial LLM APIs

Besides the self-hosted configuration used here, options include cloud-provider document analysis APIs and commercial multimodal LLMs. The hands-on validation in this article covers only the self-hosted AWS Spot GPU configuration and Docling alone; the other approaches have not been measured using the same sample. The following summarizes estimated calculations based on official pricing and specifications from each vendor, confirmed as of December 20, 2026, as well as general functional characteristics.

First, the official standard prices and applicable conditions for the services and models used for comparison are as follows.

| Category | Service / Model Name | Official Standard Pricing (Pay-as-You-Go, USD) | Main Conditions and Delivery Model (Confirmed December 20, 2026) |
| :--- | :--- | :--- | :--- |
| **Cloud OCR** | Amazon Textract | `$15.00` / 1,000 pages | Unit price for `AnalyzeDocument` (Tables) at under 1 million pages/month (`$1.50` for text only) |
| **Cloud OCR** | Google Document AI | `$10.00` / 1,000 pages | Standard price for `Layout Parser` (basic OCR is `$1.50`; `Form Parser` is `$30.00`) |
| **Cloud OCR** | Azure Document Intelligence | `$10.00` / 1,000 pages | Pay-as-you-go rate for the `Layout` model (`Read` is `$1.50`; high-resolution and other add-ons are separate) |
| **Commercial LLM (lightweight tier)** | Claude Haiku 5.5 | Input `$0.10` / Output `$0.50` (per 1M tokens) | Rate for up to 100,000 input tokens through the Anthropic API (`$0.50` / `$2.50` when exceeded). Also available through Bedrock and Vertex AI |
| **Commercial LLM (lightweight tier)** | GPT-6 Luna | Input `$0.10` / Output `$0.50` (per 1M tokens) | Standard OpenAI API rate (over 272,000 tokens: `$0.20` / `$0.75`). Also available through Azure (Microsoft Foundry) |
| **Commercial LLM (lightweight tier)** | Gemini 3.5 Flash-Lite | Input `$0.30` / Output `$2.50` (per 1M tokens) | Standard on-demand pricing for Gemini API / Vertex AI (half price when using Batch) |
| **Commercial LLM (standard tier)** | Gemini 4 Hydrogen | Input `$1.50` / Output `$7.50` (per 1M tokens) | Standard on-demand pricing for Gemini API / Vertex AI (supports up to 1M context) |
| **Commercial LLM (standard tier)** | Claude Sonnet 5.5 | Input `$2.00` / Output `$10.00` (per 1M tokens) | Standard pricing for Anthropic API / Bedrock / Vertex AI (supports up to 1M context) |
| **Commercial LLM (standard tier)** | GPT-6.2 Sol | Input `$2.00` / Output `$10.00` (per 1M tokens) | Rate for up to 272,000 input tokens through the OpenAI API (overage: `$4.00` / `$15.00`). Also available through Azure |

Based on the pricing table above, the following compares estimated costs and operational characteristics for processing 1,000 pages across four approaches.

| Comparison Item | Cloud OCR (Table Extraction) | Commercial LLM API (Lightweight Tier) | Commercial LLM API (Standard Tier) | This Configuration (Self-Hosted AWS Spot GPU) |
| :--- | :--- | :--- | :--- | :--- |
| **Validation Status** | Not validated (organized based on official specifications and pricing) | Not validated (organized based on official specifications and pricing) | Not validated (organized based on official specifications and pricing) | **Validated and measured on an actual machine** |
| **Estimate for 1,000 Pages** | `$10.00–15.00` (estimated) | Approx. `$0.95–4.35` (Note 1; estimated) | Approx. `$14.25–19.00` (Note 1; estimated) | Approx. `$9–19` (Note 2; extrapolated from measurements) |
| **Handling of Tables and Diagrams** | Per specifications, supports extraction of printed table cells. Mermaid conversion for diagrams is outside its scope | Supports image input and is expected to convert tables and diagrams, but accuracy on this sample is unverified | Expected to handle more complex tables and diagrams than the lightweight tier, but accuracy on this sample is unverified | Confirmed creation of first drafts for merged-cell tables and flow diagrams. Missing characters and similar issues mean manual correction is required (measured) |
| **Processing Time and Preparation** | No server startup required. Actual speed depends on API limits and page composition (not measured) | No server startup required. Actual speed depends on output-token volume and parallelism (not measured) | No server startup required. Expected to require time according to output-token volume and inference load (not measured) | After several minutes of startup wait time, processes approximately 46–68 seconds per page (measured) |
| **Data Management and Private Connectivity** | Supports private connectivity through VPC endpoints and similar services in each cloud | Private connectivity and non-use for training can be selected through Bedrock / Vertex AI / Azure (Note 3) | Private connectivity and non-use for training can be selected through Bedrock / Vertex AI / Azure (Note 3) | Inference is completed within the company's own VPC and EC2 environment (assuming private-network, encryption, and deletion design) |

Note 1: These are estimated values calculated from the standard prices in the table above, assuming 2,000 input tokens and 1,500 output tokens per page. Cache discounts, Batch discounts, and long-context surcharges are not included.  
Note 2: These are converted values based on measured throughput (approximately 53–80 pages/hour) and estimated Spot pricing of `$0.7–1.0/h` in US regions and similar locations (confirmed December 20, 2026). They vary by region, page density, and Spot market conditions.  
Note 3: When using managed platforms (Bedrock / Vertex AI / Azure), available regions and pricing conditions may differ from each vendor's direct API.

### Differences from Conventional AI OCR

General AI OCR systems such as DX Suite, Amazon Textract, and Document AI read text and coordinates from invoices and application forms. Extracted values are output in CSV or JSON format, making them suitable for integration with business systems and RPA.

In contrast, this configuration is intended for unstructured design documents. The VLM interprets structure from visual information across the entire page and converts it into an AsciiDoc and Mermaid first draft. The purpose is not simple transcription, but migration to a canonical text source that can be used for Git management and LLM input after human review.

| Comparison Axis | General AI OCR | This Configuration (VLM × Docling × AsciiDoc) |
| :--- | :--- | :--- |
| **Primary Purpose** | Accurately extract specified fields from forms | Create a first draft (rough draft) of a structured canonical text source from design documents |
| **Output Format** | CSV / JSON / key-value format | AsciiDoc (merged tables and headings) + Mermaid diagrams |
| **Diagrams and Flowcharts** | Generally out of scope (only fragments of text within diagrams are extracted) | Reads arrow and branch context and converts it into code (manual correction of interpretation differences is assumed) |
| **Predefined Templates** | Often requires coordinate definitions for each form layout | Supports diverse layouts without prior definitions |
| **Accuracy Characteristics** | Coordinate-based, making hallucinations less likely. Strong with handwriting and checkboxes | Strong at contextual completion, but assumes human review to compensate for missing characters and differences in arrow interpretation |
| **Processing Speed and Operations** | Low latency without inference wait time. Suitable for recurring batches and RPA integration | Approximately 46–68 seconds per page (32B-FP8 measured). Suitable for bulk migration and inventory processing |

For standardized field extraction where even a single character error is unacceptable, such as invoices and receipts, conventional AI OCR is appropriate. In contrast, for creating first drafts of canonical text sources from design documents containing Excel grid paper and diagrams, a VLM configuration combined with human review is effective. In practical work, it is also realistic to combine the two approaches: assign strict field extraction to AI OCR and use VLMs to supplement diagram interpretation and document organization.

### Guidelines for Choosing Between Them

Based on the comparison above, the selection criteria by use case are as follows.

* **Coordinate extraction from standardized forms and tabular data**: Cloud OCR APIs such as Textract / Document AI / Azure DI are appropriate. They have no startup wait time, provide low latency, and reliably return structured JSON.
* **Prioritizing convenience and cost efficiency in a managed environment**: A configuration using lightweight-tier models through Bedrock, Vertex AI, or Azure is a strong candidate. It can be tried inexpensively while verifying conversion accuracy with real data, without infrastructure management, while satisfying private connectivity and non-use for training.
* **Prioritizing completion within company-managed instances and model flexibility**: The self-hosted AWS Spot GPU configuration used here is effective. Even where requirements prohibit shared managed APIs, processing can be completed within the organization's EC2 environment, and repeated validation is easy with time-based billing.

---

## Conclusion

This time, after first confirming the limitations of analysis with Docling alone, I assembled a mechanism that integrates it with a self-hosted vLLM platform on AWS (`Qwen/Qwen3-VL-32B-Instruct-FP8`).

Rather than extracting text directly from Excel files, the documents are first visually fixed as PDFs and then passed to the VLM. In addition, by using HTML as an intermediary for conversion into AsciiDoc, it is possible to create a first draft of a canonical text source from Japanese design documents that mix merged cells and diagrams. Because missing characters and incorrect diagram interpretations remain, comparison with the original and manual correction are indispensable. Even so, this reduces the burden of manually rewriting documents from scratch and provides a starting point for consolidating PDF regeneration and LLM context input into the same source.

I hope this serves as a useful example of how to use the “ephemeral self-hosted GPU platform that starts only when needed” built so far, and offers hints for everyday document organization.
