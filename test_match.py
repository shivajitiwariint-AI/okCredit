#!/usr/bin/env python3
with open('E:/Demo Website/ok-credit-nextjs/app/admin/page.js', 'r', encoding='utf-8') as f:
    content = f.read()

# Test the exact old_marker from the replace_admin.py
old_marker = "  if (!user) return <div className=\"empty\">Opening admin dashboard\u2026</div>;\\n\\n  const stats = data?.stats || {};"

print(f"Looking for: {repr(old_marker[:50])}")
print(f"In content: {old_marker in content}")

# Find the actual position
idx = content.find('if (!user) return')
print(f"Found 'if (!user) return' at index: {idx}")
if idx >= 0:
    print(f"Context: {repr(content[idx:idx+100])}")

# Also try with three dots
old_marker3 = "  if (!user) return <div className=\"empty\">Opening admin dashboard...</div>;\\n\\n  const stats = data?.stats || {};"
print(f"Three dots match: {old_marker3 in content}")
if idx >= 0:
    print(f"Three dots context: {repr(content[idx:idx+100])}")
