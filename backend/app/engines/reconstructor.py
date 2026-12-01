"""
Rule-Based Pipeline Reconstruction Engine for SeroDeep AI (Layer 5)
Assembles extracted facts (Layers 2-4) and inferred facts (Layer 6) into an
ordered, evidence-backed Directed Acyclic Graph (DAG) and Mermaid diagram.
"""

from typing import Dict, Any, List
from app.schemas.pipeline_schema import (
    PipelineGraph,
    PipelineNode,
    PipelineEdge,
    ProvenanceEnum,
    ReconstructedFacts,
)


class PipelineReconstructor:
    """
    Layer 5: Rule-Based Reconstruction Engine
    """

    @classmethod
    def reconstruct_pipeline(
        cls,
        model_family: str,
        canonical_name: str,
        unwrapped_from: str,
        detected_steps: List[Dict[str, Any]],
        hyperparameters: Dict[str, Any],
        fitted_attributes: Dict[str, Any],
        inferred_claims: List[Any],
    ) -> Dict[str, Any]:
        """
        Builds the reconstructed pipeline sequence, DAG nodes/edges, and Mermaid visualization.
        """
        nodes: List[PipelineNode] = []
        edges: List[PipelineEdge] = []
        pipeline_order: List[str] = []

        n_features = fitted_attributes.get("n_features_in_", 20)
        classes = fitted_attributes.get("classes_", None)

        # 1. Node: Input Data
        node_input_id = "node_input_data"
        nodes.append(
            PipelineNode(
                id=node_input_id,
                label=f"Input Dataset ({n_features} Features)",
                category="Input",
                provenance=ProvenanceEnum.DETECTED,
                confidence=1.0,
                details={
                    "n_features_in": n_features,
                    "evidence": "Extracted from model.n_features_in_",
                },
            )
        )
        pipeline_order.append(f"InputFeatures({n_features})")
        prev_node_id = node_input_id

        # 2. Preprocessing Nodes (Detected or Inferred)
        if len(detected_steps) > 0:
            # Deterministically detected from Pipeline
            for i, step in enumerate(detected_steps):
                step_id = f"node_prep_{i}_{step['name']}"
                step_label = f"{step['transformer_class']} ('{step['name']}')"
                nodes.append(
                    PipelineNode(
                        id=step_id,
                        label=step_label,
                        category="Preprocessing",
                        provenance=ProvenanceEnum.DETECTED,
                        confidence=1.0,
                        details={
                            "params": step.get("params", {}),
                            "fitted": step.get("fitted_attributes", {}),
                            "evidence": f"Found explicitly in {unwrapped_from} steps",
                        },
                    )
                )
                edges.append(PipelineEdge(from_node=prev_node_id, to_node=step_id, label="Raw Features"))
                pipeline_order.append(step["transformer_class"])
                prev_node_id = step_id
        else:
            # Look at Inferred preprocessing
            prep_claim = next((c for c in inferred_claims if c.claim == "preprocessing_applied"), None)
            prep_type = prep_claim.value if prep_claim else "none"
            prep_conf = prep_claim.confidence if prep_claim else 0.70
            prep_ev = prep_claim.evidence if prep_claim else "Statistical parameter signature"

            if prep_type != "none":
                scaler_name_map = {
                    "standard": "StandardScaler",
                    "minmax": "MinMaxScaler",
                    "robust": "RobustScaler",
                }
                transformer_name = scaler_name_map.get(prep_type, f"{prep_type.capitalize()}Scaler")
                node_prep_id = "node_prep_inferred"
                nodes.append(
                    PipelineNode(
                        id=node_prep_id,
                        label=f"{transformer_name} (Likely Applied)",
                        category="Preprocessing",
                        provenance=ProvenanceEnum.INFERRED,
                        confidence=prep_conf,
                        details={
                            "inferred_type": prep_type,
                            "evidence": prep_ev,
                        },
                    )
                )
                edges.append(
                    PipelineEdge(
                        from_node=prev_node_id,
                        to_node=node_prep_id,
                        label=f"Features ({prep_conf:.0%} conf)"
                    )
                )
                pipeline_order.append(transformer_name)
                prev_node_id = node_prep_id

        # 3. Estimator Node
        node_model_id = "node_estimator"
        key_params = cls._format_key_hyperparams(hyperparameters, canonical_name)
        nodes.append(
            PipelineNode(
                id=node_model_id,
                label=f"{canonical_name} ({key_params})",
                category="Estimator",
                provenance=ProvenanceEnum.DETECTED,
                confidence=1.0,
                details={
                    "model_class": canonical_name,
                    "hyperparameters": hyperparameters,
                    "evidence": "Fitted estimator deserialized from artifact",
                },
            )
        )
        edges.append(PipelineEdge(from_node=prev_node_id, to_node=node_model_id, label="Transformed Matrix"))
        pipeline_order.append(canonical_name)
        prev_node_id = node_model_id

        # 4. Target / Output Node
        node_output_id = "node_output"
        if classes is not None:
            out_label = f"Classification Output (Classes: {classes})"
        else:
            out_label = "Continuous Target Output (Regression)"

        nodes.append(
            PipelineNode(
                id=node_output_id,
                label=out_label,
                category="Output",
                provenance=ProvenanceEnum.DETECTED,
                confidence=1.0,
                details={"classes": classes, "target_type": "Classification" if classes is not None else "Regression"},
            )
        )
        edges.append(PipelineEdge(from_node=prev_node_id, to_node=node_output_id, label="Predictions"))

        # Build Mermaid diagram
        mermaid_code = cls._build_mermaid(nodes, edges)

        reconstructed_facts = ReconstructedFacts(
            pipeline_order=pipeline_order,
            data_flow_description=f"Raw Data -> {' -> '.join(pipeline_order)} -> Output Predictions",
        )

        return {
            "reconstructed_facts": reconstructed_facts,
            "graph": PipelineGraph(nodes=nodes, edges=edges, mermaid=mermaid_code),
        }

    @classmethod
    def _format_key_hyperparams(cls, params: Dict[str, Any], model_name: str) -> str:
        """Formats the top 2-3 hyperparameters for node labels."""
        if "Linear" in model_name:
            return f"fit_intercept={params.get('fit_intercept', True)}"
        if "Logistic" in model_name:
            return f"C={params.get('C', 1.0)}, penalty={params.get('penalty', 'l2')}"
        if "DecisionTree" in model_name:
            return f"max_depth={params.get('max_depth', 'None')}, criterion='{params.get('criterion', 'gini')}'"
        if "RandomForest" in model_name:
            return f"n_estimators={params.get('n_estimators', 100)}, max_depth={params.get('max_depth', 'None')}"
        return ""

    @classmethod
    def _build_mermaid(cls, nodes: List[PipelineNode], edges: List[PipelineEdge]) -> str:
        """Generates clean Mermaid graph flowchart."""
        lines = ["flowchart TD"]
        for node in nodes:
            safe_label = node.label.replace('"', "'")
            # Style by category
            if node.provenance == ProvenanceEnum.INFERRED:
                lines.append(f'    {node.id}["{safe_label} [Inferred]"]')
            else:
                lines.append(f'    {node.id}["{safe_label}"]')

        for edge in edges:
            if edge.label:
                lines.append(f'    {edge.from_node} -->|"{edge.label}"| {edge.to_node}')
            else:
                lines.append(f'    {edge.from_node} --> {edge.to_node}')

        # Styling
        lines.append("    classDef detected fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;")
        lines.append("    classDef inferred fill:#fff3e0,stroke:#f57c00,stroke-width:2px,stroke-dasharray: 5 5;")
        return "\n".join(lines)
