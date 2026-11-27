import argparse

from .data import fetch

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data")
    a = ap.parse_args()
    print("Downloaded to", fetch(a.out))
