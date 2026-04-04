import hashlib
import numpy as np
import os
import json

# Optionally load salt from environment, or use hardcoded default for demo
SYSTEM_SALT = os.getenv("PRIVACY_SALT", "nexusguard_super_secret_salt")

def vaultless_tokenize(pii_string: str) -> str:
    """
    Deterministically tokenizes a raw PII string (like Name or Account Number)
    using SHA-256 and a system-wide salt.
    """
    if not pii_string:
        return "UNKNOWN"
        
    salted_string = f"{pii_string}:{SYSTEM_SALT}"
    hashed = hashlib.sha256(salted_string.encode('utf-8')).hexdigest()
    # Create a nice recognizable token format
    return f"TOK_{hashed[:12].upper()}"


def apply_differential_privacy(amount: float, epsilon: float = 1.0) -> float:
    """
    Applies Edge Discretization and bounded Laplacian noise to provide 
    plausible deniability to transaction structures.
    """
    # 1. Edge Discretization (Bucketing)
    # Tiers: 0-500, 500-2000, 2000-10000, 10000+
    if amount < 500:
        base = 250
        scale = 50 
    elif amount < 2000:
        base = 1000
        scale = 200
    elif amount < 10000:
        base = 5000
        scale = 500
    else:
        base = 20000
        scale = 1000
        
    # 2. Laplacian Noise Injection
    # sensitivity / epsilon ensures differential privacy characteristics
    sensitivity = scale
    noise = np.random.laplace(loc=0.0, scale=sensitivity / epsilon)
    
    noisy_amount = base + noise
    
    # Ensure we don't accidentally create negative amounts due to noise tracking
    return max(0.0, round(noisy_amount, 2))

if __name__ == "__main__":
    # Simple isolated verification execution when run directly
    raw = "Alice Cooper"
    tok = vaultless_tokenize(raw)
    raw_amt = 52300
    safe_amt = apply_differential_privacy(raw_amt)
    
    print(f"Privacy Test:")
    print(f"  Raw PII: '{raw}' -> Token: {tok}")
    print(f"  Raw Amt: ${raw_amt} -> DP Edge: ${safe_amt}")
