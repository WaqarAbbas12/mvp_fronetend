"""
Restricted Deserialization and Security Module for SeroDeep AI (Layer 1)
Safely deserializes pickle and joblib files by enforcing strict allowlists of
trusted scikit-learn, numpy, and scipy modules and classes.
Guards against arbitrary code execution (CVE/pickle exploits) for both
uncompressed pickle files and compressed/uncompressed joblib archives.
"""

import io
import pickle
from pathlib import Path
from typing import Any, Set, Union
import joblib
import joblib.numpy_pickle as jnp


class SecurityException(Exception):
    """Raised when an untrusted or malicious object is detected during deserialization."""
    pass


# Allowed safe module prefixes and exact namespaces
SAFE_MODULE_PREFIXES = (
    "sklearn.",
    "numpy.",
    "numpy",
    "scipy.sparse",
    "scipy",
    "joblib.numpy_pickle",
)

SAFE_BUILTINS: Set[str] = {
    "bytearray",
    "bytes",
    "dict",
    "list",
    "set",
    "frozenset",
    "tuple",
    "int",
    "float",
    "bool",
    "str",
    "slice",
    "complex",
    "NoneType",
    "range",
    "object",
}

# Forbidden callables and dangerous modules
BLOCKED_NAMES = {
    "eval",
    "exec",
    "compile",
    "system",
    "popen",
    "spawn",
    "fork",
    "subprocess",
    "posix",
    "nt",
    "os",
    "shutil",
    "builtins.open",
    "importlib",
    "socket",
    "urllib",
    "requests",
    "http",
}


def check_allowed_class(module: str, name: str) -> None:
    """
    Validates whether a class or callable from (module, name) is authorized.
    Raises SecurityException if unauthorized.
    """
    full_qual = f"{module}.{name}"

    # Check if explicitly blocked
    if (
        full_qual in BLOCKED_NAMES
        or name in BLOCKED_NAMES
        or module in BLOCKED_NAMES
        or any(f"{b}." in full_qual for b in BLOCKED_NAMES)
    ):
        raise SecurityException(
            f"Security alert: blocked dangerous callable or module '{full_qual}' detected."
        )

    # Builtins check
    if module == "builtins":
        if name in SAFE_BUILTINS:
            return
        raise SecurityException(f"Security alert: disallowed builtin '{name}'.")

    # Safe library namespaces check
    if any(module == prefix or module.startswith(prefix) for prefix in SAFE_MODULE_PREFIXES):
        return

    raise SecurityException(
        f"Security alert: unauthorized class '{name}' from module '{module}' rejected."
    )


class RestrictedUnpickler(pickle.Unpickler):
    """
    Pickle Unpickler that enforces a strict allowlist of classes.
    Rejects any callable or class outside scikit-learn, numpy, scipy, or builtins.
    """

    def find_class(self, module: str, name: str) -> Any:
        check_allowed_class(module, name)

        if module == "builtins":
            return getattr(__builtins__, name) if hasattr(__builtins__, name) else super().find_class(module, name)

        try:
            mod = __import__(module, fromlist=[name])
            klass = getattr(mod, name)
            return klass
        except Exception:
            return super().find_class(module, name)


def safe_unpickle(data_or_file: Any) -> Any:
    """
    Safely loads a serialized model using the RestrictedUnpickler.
    Accepts bytes, a file-like object, or a filepath string.
    """
    if isinstance(data_or_file, (bytes, bytearray)):
        file_obj = io.BytesIO(data_or_file)
    elif isinstance(data_or_file, (str, Path)):
        file_obj = open(str(data_or_file), "rb")
    elif hasattr(data_or_file, "read"):
        file_obj = data_or_file
    else:
        raise ValueError("Unsupported input type for safe unpickle.")

    try:
        unpickler = RestrictedUnpickler(file_obj)
        model = unpickler.load()
        return model
    finally:
        if isinstance(data_or_file, (str, Path)) and not file_obj.closed:
            file_obj.close()


def safe_load_artifact(data_or_path: Union[bytes, bytearray, str, Path]) -> Any:
    """
    Loads .pkl or .joblib artifact safely.
    Works for both raw pickle streams and compressed/uncompressed joblib archives.
    Secures joblib deserialization by enforcing class-level allowlists.
    """
    # 1. Attempt standard restricted unpickling first
    try:
        return safe_unpickle(data_or_path)
    except SecurityException:
        # Re-raise security exceptions immediately
        raise
    except Exception:
        pass

    # 2. Fall back to joblib loading with an active security guard on NumpyUnpickler
    orig_find_class = jnp.NumpyUnpickler.find_class

    def restricted_numpy_find_class(self, module: str, name: str):
        check_allowed_class(module, name)
        return orig_find_class(self, module, name)

    jnp.NumpyUnpickler.find_class = restricted_numpy_find_class
    try:
        if isinstance(data_or_path, (bytes, bytearray)):
            return joblib.load(io.BytesIO(data_or_path))
        else:
            return joblib.load(str(data_or_path))
    finally:
        jnp.NumpyUnpickler.find_class = orig_find_class
