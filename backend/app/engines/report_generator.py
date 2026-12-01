"""
Report and Document Generation Engine for SeroDeep AI (Layer 9)
Renders a polished, professional Word document (.docx) containing the full
reconstruction report, provenance-tagged facts, tables, and narrative walkthrough.
"""

from pathlib import Path
from datetime import datetime, timezone
import json
import uuid
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import parse_xml, OxmlElement
from docx.oxml.ns import nsdecls, qn
from app.core.config import settings
from app.schemas.pipeline_schema import ReconstructedPipeline


def set_cell_background(cell, fill_hex: str):
    """Sets background color of a table cell."""
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    tc_pr.append(shd)


class ReportGenerator:
    """
    Layer 9: Report & Document Generation Engine
    """

    @classmethod
    def generate_docx_report(
        cls,
        pipeline: ReconstructedPipeline,
        file_name: str = "model.pkl",
        output_dir: Path | None = None,
    ) -> Path:
        """
        Builds a comprehensive, publication-quality Word (.docx) report.
        """
        doc = docx.Document()

        # Set standard margins (1 inch)
        sections = doc.sections
        for section in sections:
            section.top_margin = Inches(1)
            section.bottom_margin = Inches(1)
            section.left_margin = Inches(1)
            section.right_margin = Inches(1)

        # 1. Document Title
        title_p = doc.add_paragraph()
        title_run = title_p.add_run("SERODEEP AI — PIPELINE RECONSTRUCTION REPORT")
        title_run.font.size = Pt(20)
        title_run.font.bold = True
        title_run.font.color.rgb = RGBColor(16, 44, 87) # Deep Blue
        title_p.paragraph_format.space_after = Pt(4)

        sub_p = doc.add_paragraph()
        sub_run = sub_p.add_run(f"Reverse-Engineering Analysis for: {file_name}")
        sub_run.font.size = Pt(12)
        sub_run.font.italic = True
        sub_run.font.color.rgb = RGBColor(100, 110, 120)
        sub_p.paragraph_format.space_after = Pt(18)

        # 2. Executive Metadata Box (Table)
        meta_table = doc.add_table(rows=4, cols=2)
        meta_table.style = 'Light Shading Accent 1' if 'Light Shading Accent 1' in [s.name for s in doc.styles] else 'Table Grid'
        meta_data = [
            ("Target Model Type", f"{pipeline.model_type} [Detected]"),
            ("Container Status", f"{pipeline.unwrapped_from or 'Bare Estimator (Standalone)'} [Detected]"),
            ("Overall Confidence Score", f"{pipeline.confidence_score:.1%} [Reconstructed]"),
            ("Generated At", datetime.now().strftime("%Y-%m-%d %H:%M:%S UTC")),
        ]
        for row_idx, (k, v) in enumerate(meta_data):
            cell_k = meta_table.cell(row_idx, 0)
            cell_v = meta_table.cell(row_idx, 1)
            cell_k.text = k
            cell_v.text = v
            cell_k.paragraphs[0].runs[0].font.bold = True
            set_cell_background(cell_k, "F0F4F8")
            set_cell_background(cell_v, "FAFCFF")

        doc.add_paragraph().paragraph_format.space_after = Pt(12)

        # 3. Reconstructed Pipeline Sequence
        h1 = doc.add_heading("1. Reconstructed Training Pipeline Flow", level=1)
        h1.paragraph_format.space_before = Pt(14)

        flow_p = doc.add_paragraph()
        flow_p.add_run("Reconstructed Pipeline Order: ").bold = True
        order_str = "  ➔  ".join(pipeline.reconstructed.pipeline_order)
        flow_p.add_run(order_str)

        desc_p = doc.add_paragraph(pipeline.reconstructed.data_flow_description)
        desc_p.runs[0].font.italic = True

        # 4. GenAI Executive Summary & Narrative
        if pipeline.genai_narrative:
            h2 = doc.add_heading("2. Generative-AI Pipeline Narrative", level=1)
            h2.paragraph_format.space_before = Pt(14)

            # Executive Summary
            p_ex = doc.add_paragraph()
            p_ex.add_run("Executive Summary: ").bold = True
            p_ex.add_run(pipeline.genai_narrative.executive_summary)

            # Model Architecture
            p_arch = doc.add_paragraph()
            p_arch.add_run("Model Architecture & Hyperparameter Analysis: ").bold = True
            p_arch.add_run(pipeline.genai_narrative.model_architecture)

            # Preprocessing Analysis
            p_prep = doc.add_paragraph()
            p_prep.add_run("Preprocessing & Feature Engineering Signatures: ").bold = True
            p_prep.add_run(pipeline.genai_narrative.preprocessing_analysis)

            # Training Data Signature
            p_data = doc.add_paragraph()
            p_data.add_run("Training Data Volume & Distribution Inferences: ").bold = True
            p_data.add_run(pipeline.genai_narrative.training_data_signature)

            # Recommendations & Caveats
            p_rec = doc.add_paragraph()
            p_rec.add_run("Recommendations & Auditing Caveats: ").bold = True
            p_rec.add_run(pipeline.genai_narrative.recommendations_and_caveats)

        # 5. Inferred Facts Table (Layer 6)
        h3 = doc.add_heading("3. Statistically Inferred Facts (Layer 6 ML Meta-Model)", level=1)
        h3.paragraph_format.space_before = Pt(14)

        if pipeline.inferred:
            inf_table = doc.add_table(rows=len(pipeline.inferred) + 1, cols=4)
            inf_table.style = 'Table Grid'
            headers = ["Inferred Claim", "Inferred Value", "Confidence", "Supporting Evidence"]
            for col_idx, h in enumerate(headers):
                cell = inf_table.cell(0, col_idx)
                cell.text = h
                cell.paragraphs[0].runs[0].font.bold = True
                set_cell_background(cell, "E3F2FD")

            for r_idx, claim in enumerate(pipeline.inferred, start=1):
                inf_table.cell(r_idx, 0).text = str(claim.claim)
                inf_table.cell(r_idx, 1).text = str(claim.value)
                inf_table.cell(r_idx, 2).text = f"{claim.confidence:.1%}"
                inf_table.cell(r_idx, 3).text = str(claim.evidence or "")

                # Alternate row shading
                if r_idx % 2 == 0:
                    for c_idx in range(4):
                        set_cell_background(inf_table.cell(r_idx, c_idx), "F9FBFC")

        # 6. Detected Hyperparameters Table
        h4 = doc.add_heading("4. Detected Constructor Hyperparameters (Layer 3)", level=1)
        h4.paragraph_format.space_before = Pt(14)

        params_items = list(pipeline.detected.hyperparameters.items())
        if params_items:
            param_table = doc.add_table(rows=len(params_items) + 1, cols=3)
            param_table.style = 'Table Grid'
            p_headers = ["Hyperparameter", "Configured Value", "Provenance"]
            for col_idx, h in enumerate(p_headers):
                cell = param_table.cell(0, col_idx)
                cell.text = h
                cell.paragraphs[0].runs[0].font.bold = True
                set_cell_background(cell, "E8F5E9")

            for r_idx, (k, v) in enumerate(params_items, start=1):
                param_table.cell(r_idx, 0).text = str(k)
                param_table.cell(r_idx, 1).text = str(v)
                param_table.cell(r_idx, 2).text = "Detected (100%)"

        # 7. Fitted Attributes & Learned Parameters Table
        h5 = doc.add_heading("5. Fitted Model Attributes (Learned State)", level=1)
        h5.paragraph_format.space_before = Pt(14)

        fitted_items = list(pipeline.detected.fitted_attributes.items())
        if fitted_items:
            fit_table = doc.add_table(rows=len(fitted_items) + 1, cols=3)
            fit_table.style = 'Table Grid'
            f_headers = ["Fitted Attribute", "Extracted Value / Summary", "Provenance"]
            for col_idx, h in enumerate(f_headers):
                cell = fit_table.cell(0, col_idx)
                cell.text = h
                cell.paragraphs[0].runs[0].font.bold = True
                set_cell_background(cell, "FFF3E0")

            for r_idx, (k, v) in enumerate(fitted_items, start=1):
                fit_table.cell(r_idx, 0).text = str(k)
                fit_table.cell(r_idx, 1).text = str(v)
                fit_table.cell(r_idx, 2).text = "Detected (100%)"

        # Footer
        doc.add_paragraph().paragraph_format.space_before = Pt(20)
        footer_p = doc.add_paragraph()
        footer_run = footer_p.add_run("Generated by SeroDeep AI Engine — Reverse Engineering & Backtracking Suite")
        footer_run.font.size = Pt(9)
        footer_run.font.color.rgb = RGBColor(150, 150, 150)
        footer_p.alignment = WD_ALIGN_PARAGRAPH.CENTER

        # Save document
        report_id = f"report_{uuid.uuid4().hex[:10]}"
        report_directory = output_dir or settings.REPORT_OUTPUT_DIR
        report_directory.mkdir(parents=True, exist_ok=True)
        output_path = report_directory / f"{report_id}.docx"
        doc.save(output_path)
        metadata = {
            "filename": output_path.name,
            "artifact_name": file_name,
            "model_type": pipeline.model_type,
            "pipeline_wrapper_status": "Detected" if pipeline.unwrapped_from else "Not detected",
            "confidence": pipeline.confidence_score,
            "provenance_summary": {
                "detected": (
                    len(pipeline.detected.hyperparameters)
                    + len(pipeline.detected.fitted_attributes)
                    + len(pipeline.detected.preprocessing_steps)
                ),
                "reconstructed": len(pipeline.reconstructed.pipeline_order),
                "inferred": len(pipeline.inferred),
            },
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        output_path.with_suffix(".json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
        return output_path
