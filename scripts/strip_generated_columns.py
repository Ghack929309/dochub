#!/usr/bin/env python3
"""
Strip generated columns from a Supabase auth.users INSERT SQL file.

Supabase's `confirmed_at` column is GENERATED ALWAYS AS ... STORED —
PostgreSQL won't accept an explicit value for it. This script removes
the column (and its corresponding value in every VALUES tuple) so the
INSERT can be executed cleanly.

Usage:
    python3 scripts/strip_generated_columns.py users_rows.sql > users_rows_clean.sql
"""
import re
import sys

GENERATED_COLUMNS = {"confirmed_at"}


def tokenize_values(s):
    """
    Tokenize a SQL values string into individual tokens, respecting:
    - single-quoted strings (including escaped quotes '' and \')
    - nested parentheses
    - commas as delimiters at depth 0

    Returns a list of raw token strings (with surrounding whitespace stripped).
    """
    tokens = []
    current = []
    depth = 0
    in_quote = False
    i = 0
    while i < len(s):
        c = s[i]
        if in_quote:
            current.append(c)
            if c == "'" :
                # check for escaped quote ''
                if i + 1 < len(s) and s[i + 1] == "'":
                    current.append(s[i + 1])
                    i += 2
                    continue
                else:
                    in_quote = False
            elif c == "\\" and i + 1 < len(s):
                current.append(s[i + 1])
                i += 2
                continue
        else:
            if c == "'":
                in_quote = True
                current.append(c)
            elif c == "(":
                depth += 1
                current.append(c)
            elif c == ")":
                depth -= 1
                current.append(c)
            elif c == "," and depth == 0:
                tokens.append("".join(current).strip())
                current = []
                i += 1
                continue
            else:
                current.append(c)
        i += 1
    if current:
        tokens.append("".join(current).strip())
    return tokens


def process_insert(sql):
    """
    Given the full INSERT statement text, remove GENERATED_COLUMNS from
    the column list and the corresponding positional values from each tuple.
    """
    # Extract column list
    col_match = re.search(r"INSERT INTO\s+\S+\s*\(([^)]+)\)", sql, re.IGNORECASE)
    if not col_match:
        return sql

    raw_cols = col_match.group(1)
    cols = [c.strip().strip('"') for c in raw_cols.split(",")]

    # Find indices to drop
    drop_indices = {i for i, c in enumerate(cols) if c in GENERATED_COLUMNS}
    if not drop_indices:
        return sql  # nothing to do

    new_cols = [c for i, c in enumerate(cols) if i not in drop_indices]
    new_col_str = ", ".join(f'"{c}"' for c in new_cols)

    # Replace column list in the statement
    sql = sql[: col_match.start(1)] + new_col_str + sql[col_match.end(1) :]

    # Now process each VALUES tuple
    # Find the VALUES keyword and then process each (...) tuple
    values_pos = re.search(r"\bVALUES\b", sql, re.IGNORECASE)
    if not values_pos:
        return sql

    after_values = sql[values_pos.end():]
    prefix = sql[: values_pos.end()]

    # Collect all top-level tuples
    result_tuples = []
    i = 0
    while i < len(after_values):
        c = after_values[i]
        if c == "(":
            # Find the matching closing paren
            depth = 0
            j = i
            in_q = False
            while j < len(after_values):
                ch = after_values[j]
                if in_q:
                    if ch == "'":
                        if j + 1 < len(after_values) and after_values[j + 1] == "'":
                            j += 2
                            continue
                        else:
                            in_q = False
                    elif ch == "\\" and j + 1 < len(after_values):
                        j += 2
                        continue
                else:
                    if ch == "'":
                        in_q = True
                    elif ch == "(":
                        depth += 1
                    elif ch == ")":
                        depth -= 1
                        if depth == 0:
                            break
                j += 1

            tuple_content = after_values[i + 1 : j]
            tokens = tokenize_values(tuple_content)

            new_tokens = [t for idx, t in enumerate(tokens) if idx not in drop_indices]
            result_tuples.append("(" + ", ".join(new_tokens) + ")")
            i = j + 1
        elif c in (",", " ", "\n", "\t", ";"):
            i += 1
        else:
            i += 1

    return prefix + " " + ",\n".join(result_tuples) + ";"


def main():
    if len(sys.argv) < 2:
        print("Usage: strip_generated_columns.py <input.sql>", file=sys.stderr)
        sys.exit(1)

    with open(sys.argv[1], "r", encoding="utf-8") as f:
        content = f.read()

    # Process each INSERT statement (there may be multiple)
    # Split on INSERT INTO boundaries, preserving the keyword
    parts = re.split(r"(?=INSERT INTO)", content, flags=re.IGNORECASE)
    out = []
    for part in parts:
        stripped = part.strip()
        if re.match(r"INSERT INTO", stripped, re.IGNORECASE):
            out.append(process_insert(stripped))
        else:
            if stripped:
                out.append(stripped)

    print("\n".join(out))


if __name__ == "__main__":
    main()
