import sys
import os

# Add the repo root to sys.path so `from backend.X import Y` works when
# pytest is invoked from the backend/ directory.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
