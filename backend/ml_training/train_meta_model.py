"""Feature extraction shared by SeroDeep's model analysis engine."""

import numpy as np


def extract_features_from_model(model):
    """Extract the ordered statistical signature expected by the inference artifact."""
    features = {}
    name = model.__class__.__name__
    features["is_linear"] = float("Linear" in name or "Ridge" in name or "Lasso" in name)
    features["is_logistic"] = float("Logistic" in name)
    features["is_tree"] = float("DecisionTree" in name)
    features["is_forest"] = float("RandomForest" in name)
    features["n_features_in"] = float(getattr(model, "n_features_in_", 20))

    has_coef = hasattr(model, "coef_")
    features["has_coef"] = float(has_coef)
    if has_coef and model.coef_ is not None:
        coefficients = np.asarray(model.coef_).ravel()
        absolute = np.abs(coefficients)
        features["coef_mean"] = float(np.mean(coefficients))
        features["coef_std"] = float(np.std(coefficients))
        features["coef_min"] = float(np.min(coefficients))
        features["coef_max"] = float(np.max(coefficients))
        features["coef_range"] = float(np.ptp(coefficients))
        features["coef_abs_mean"] = float(np.mean(absolute))
        features["coef_abs_std"] = float(np.std(absolute))
        features["coef_abs_median"] = float(np.median(absolute))
        features["coef_abs_max"] = float(np.max(absolute))
        features["coef_abs_iqr"] = float(np.percentile(absolute, 75) - np.percentile(absolute, 25))
        features["coef_sparsity"] = float(np.mean(absolute < 1e-5))
        features["coef_cv"] = float(np.std(absolute) / (np.mean(absolute) + 1e-9))
    else:
        for key in (
            "coef_mean", "coef_std", "coef_min", "coef_max", "coef_range",
            "coef_abs_mean", "coef_abs_std", "coef_abs_median", "coef_abs_max",
            "coef_abs_iqr", "coef_sparsity", "coef_cv",
        ):
            features[key] = 0.0

    has_intercept = hasattr(model, "intercept_")
    features["has_intercept"] = float(has_intercept)
    if has_intercept and model.intercept_ is not None:
        intercept = np.asarray(model.intercept_).ravel()
        features["intercept_mean"] = float(np.mean(intercept))
        features["intercept_std"] = float(np.std(intercept)) if len(intercept) > 1 else 0.0
    else:
        features["intercept_mean"] = 0.0
        features["intercept_std"] = 0.0

    has_tree = hasattr(model, "tree_")
    has_estimators = hasattr(model, "estimators_") and len(model.estimators_) > 0
    features["has_tree"] = float(has_tree or has_estimators)
    thresholds = []
    root_samples = []
    node_counts = []
    max_depths = []
    trees = [model] if has_tree else list(model.estimators_[:15]) if has_estimators else []
    for estimator in trees:
        tree = estimator.tree_ if estimator is not model else estimator.tree_
        valid = tree.feature != -2
        if np.any(valid):
            thresholds.extend(tree.threshold[valid].tolist())
        root_samples.append(tree.n_node_samples[0])
        node_counts.append(tree.node_count)
        max_depths.append(tree.max_depth)

    if thresholds:
        values = np.asarray(thresholds)
        features["thresh_count"] = float(len(values))
        features["thresh_min"] = float(np.min(values))
        features["thresh_max"] = float(np.max(values))
        features["thresh_mean"] = float(np.mean(values))
        features["thresh_std"] = float(np.std(values))
        features["thresh_median"] = float(np.median(values))
        features["thresh_iqr"] = float(np.percentile(values, 75) - np.percentile(values, 25))
        features["thresh_in_0_1_fraction"] = float(np.mean((values >= 0.0) & (values <= 1.0)))
        features["thresh_negative_fraction"] = float(np.mean(values < 0.0))
        features["thresh_abs_max"] = float(np.max(np.abs(values)))
    else:
        for key in (
            "thresh_count", "thresh_min", "thresh_max", "thresh_mean", "thresh_std",
            "thresh_median", "thresh_iqr", "thresh_in_0_1_fraction",
            "thresh_negative_fraction", "thresh_abs_max",
        ):
            features[key] = 0.0

    if root_samples:
        features["root_samples_mean"] = float(np.mean(root_samples))
        features["node_count_mean"] = float(np.mean(node_counts))
        features["max_depth_mean"] = float(np.mean(max_depths))
    else:
        features["root_samples_mean"] = 0.0
        features["node_count_mean"] = 0.0
        features["max_depth_mean"] = 0.0

    has_importances = hasattr(model, "feature_importances_")
    features["has_feature_importances"] = float(has_importances)
    if has_importances and model.feature_importances_ is not None:
        importances = np.asarray(model.feature_importances_).ravel()
        features["fi_mean"] = float(np.mean(importances))
        features["fi_std"] = float(np.std(importances))
        features["fi_max"] = float(np.max(importances))
        features["fi_gini"] = float(np.sum(importances ** 2))
        features["fi_sparsity"] = float(np.mean(importances < 1e-4))
    else:
        features["fi_mean"] = 0.0
        features["fi_std"] = 0.0
        features["fi_max"] = 0.0
        features["fi_gini"] = 0.0
        features["fi_sparsity"] = 0.0

    return features
